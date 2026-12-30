// Turns the live site's data into a small SQLite file that Claude and Codex can query.
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { roughDays, dataset, fall } from "../worker/index.js";

const site = "https://will-they-ghost-you.vercel.app";
const root = join(import.meta.dirname, "..");

export const schema = `
companies(slug, name, batch, year, team, industry, location, description,
  checked,      -- date we last read its jobs page, or NULL if we haven't yet
  open_jobs,    -- NULL if not checked
  quiet_days)   -- days since its newest open job was posted; NULL if no dated job
  One row per company YC marks as hiring. Use "checked IS NOT NULL" for any claim about jobs.
jobs(slug, company, title, place, type, role, experience, visa, pay, url,
  days,         -- days since posted, NULL if unknown
  exact)        -- 1 if days comes from a real date, 0 if from YC's rough age such as "3 months"
  One row per job that is open now.
changes(slug, company, kind, title, day)
  kind is 'opened' or 'taken down'. Empty or short at first: recording started 2026-12-28.
about(day, hiring, checked)  -- one row: date of the data, companies marked hiring, companies checked`;

// The page carries the daily report for the first companies we tracked, as the argument of its script.
function reportIn(page) {
  const start = page.lastIndexOf(')({"insights"');
  if (start < 0) throw Error("The live page has changed, so its report can’t be read.");
  let depth = 0, quoted = false;
  for (let i = start + 2; i < page.length; i++) {
    const c = page[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "{") depth++;
    else if (c === "}" && !--depth) return JSON.parse(page.slice(start + 2, i + 1));
  }
  throw Error("The live page’s report is cut off.");
}

async function get(path) {
  const r = await fetch(site + path, { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw Error(`The live site answered ${r.status}.`);
  return r;
}

// Downloads the newest data into a new file and returns {day, hiring, checked, logos, names}.
export async function build(file) {
  const [page, tracking, directory] = await Promise.all([
    get("/").then((r) => r.text()),
    get("/api/tracking").then((r) => r.json()),
    get("/api/companies").then((r) => r.json()),
  ]);
  const report = reportIn(page);
  const day = [tracking.day, report.day].sort().at(-1);
  const rows = new Map();
  for (const c of directory.companies)
    if (c.hiring) rows.set(c.slug, { ...c, logo: c.logo && directory.logoPrefix + c.logo, jobs: null });
  for (const c of tracking.companies) {
    const r = tracking.records[c.id];
    if (r?.checked && rows.has(c.slug)) Object.assign(rows.get(c.slug), { jobs: r.jobs, checked: r.checked, log: r.log });
  }
  // The daily report also reads these companies' own job boards, so it wins over the YC page alone.
  for (const c of [...fall().companies, ...dataset().companies]) {
    if (report.failures.includes(c.key)) continue;
    const known = rows.get(c.key) || { slug: c.key, name: c.name, batch: c.batch, team: c.team, description: "", industry: "", location: "" };
    const mark = `assets/companies/${c.key}.png`;
    rows.set(c.key, {
      ...known,
      logo: known.logo || (existsSync(join(root, mark)) ? "/" + mark : ""),
      jobs: report.jobs.filter((j) => j.co === c.key && !j.archived),
      checked: report.day,
      log: report.insights.logs[c.key],
    });
  }

  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE companies(slug TEXT, name TEXT, batch TEXT, year INT, team INT, industry TEXT, location TEXT, description TEXT, checked TEXT, open_jobs INT, quiet_days INT);
    CREATE TABLE jobs(slug TEXT, company TEXT, title TEXT, place TEXT, type TEXT, role TEXT, experience TEXT, visa TEXT, pay TEXT, url TEXT, days INT, exact INT);
    CREATE TABLE changes(slug TEXT, company TEXT, kind TEXT, title TEXT, day TEXT);
    CREATE TABLE about(day TEXT, hiring INT, checked INT); BEGIN`);
  const company = db.prepare("INSERT INTO companies VALUES (?,?,?,?,?,?,?,?,?,?,?)"),
    job = db.prepare("INSERT INTO jobs VALUES (?,?,?,?,?,?,?,?,?,?,?,?)"),
    change = db.prepare("INSERT INTO changes VALUES (?,?,?,?,?)");
  const text = (v) => (v == null || v === "" ? null : Array.isArray(v) ? v.join(", ") : String(v));
  let checked = 0;
  for (const c of rows.values()) {
    const ages = [];
    for (const j of c.jobs || []) {
      const exact = j.date ? Math.max(0, Math.round((Date.parse(day) - Date.parse(j.date)) / 864e5)) : null;
      const days = exact ?? roughDays(j.ageLabel) ?? null;
      if (days != null && !j.generic && !j.past) ages.push(days);
      job.run(c.slug, c.name, j.title, text(j.where), text(j.type), text(j.role), text(j.experience), text(j.visa), text(j.salary), j.url, days, exact == null ? 0 : 1);
    }
    if (c.jobs) checked++;
    const year = Number(String(c.batch).match(/20\d\d/)?.[0]) || (/^[A-Z]\d\d$/.test(c.batch) ? 2000 + Number(c.batch.slice(1)) : null);
    company.run(c.slug, c.name, text(c.batch), year, Number(c.team) || null, text(c.industry), text(c.location), text(c.description), c.checked || null, c.jobs ? c.jobs.length : null, ages.length ? Math.min(...ages) : null);
    for (const [kind, list] of [["opened", c.log?.opens], ["taken down", c.log?.closes]])
      for (const x of list || []) change.run(c.slug, c.name, kind, x.title, x.day);
  }
  db.prepare("INSERT INTO about VALUES (?,?,?)").run(day, directory.hiring, checked);
  db.exec("COMMIT");
  db.close();
  return {
    day,
    hiring: directory.hiring,
    checked,
    companies: Object.fromEntries([...rows.values()].filter((c) => c.jobs).map((c) => [c.slug, { name: c.name, logo: c.logo || "" }])),
  };
}
