// Keeps the live job data in a local SQLite file, so questions are one short query.
//   npm run db                  list the reports
//   npm run db sync             pull the latest checks now
//   npm run db over             run a report
//   npm run db "select ..."     run any read-only query (first 40 rows)
// Reports and queries sync first when the last sync is over a day old.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = process.env.GHOSTCHECK_URL || "https://will-they-ghost-you.vercel.app";
const folder = fileURLToPath(new URL("../data/", import.meta.url));
const file = process.env.GHOSTCHECK_DB || folder + "ghostcheck.db";
const rowLimit = 40;
const syncEvery = 24 * 3600;
const now = () => Math.floor(Date.now() / 1000);

// "age" is days at the company's last check. "about 1 month" can mean up to 44 days,
// so "fresh" only counts jobs whose age YC gives in hours or days, up to 30.
const schema = `
create table if not exists companies (
  id integer primary key, slug text, name text, batch text, team integer,
  industry text, hiring integer, checked text);
create table if not exists jobs (
  key text primary key, company integer, title text, place text, role text, type text,
  experience text, visa text, salary text, equity text, url text,
  age integer, age_label text, fresh integer, first_seen text, last_seen text);
create index if not exists jobs_company on jobs (company);
create table if not exists syncs (day text primary key, companies integer, jobs integer);
create view if not exists open_jobs as
  select c.name, c.team, c.batch, c.slug, j.* from jobs j
  join companies c on c.id = j.company
  where c.hiring = 1 and j.last_seen = c.checked;
create view if not exists gone_jobs as
  select c.name, c.team, c.batch, c.slug, j.* from jobs j
  join companies c on c.id = j.company where j.last_seen < c.checked;
create view if not exists company_stats as
  select name, slug, team, batch, count(*) open, sum(fresh) new30,
    count(distinct case when fresh then title end) new_titles,
    min(age) newest, max(age) oldest
  from open_jobs group by company;`;

const reports = {
  summary: [
    "Coverage and headline numbers",
    `select count(*) companies, sum(open) jobs, sum(new30) new30, sum(new30 = 0) none_new,
      sum(newest >= 180) quiet_6mo from company_stats`,
  ],
  over: [
    "Most new jobs in 30 days for their team size",
    `select name, team, new30, new_titles, open, round(1.0 * new30 / team, 1) per_person
      from company_stats where team > 0 and new30 >= 4 order by 1.0 * new30 / team desc limit 15`,
  ],
  most: [
    "Most new jobs in 30 days",
    "select name, team, new30, new_titles, open from company_stats order by new30 desc limit 15",
  ],
  quiet: [
    "Nothing new on YC in 6 months, biggest teams first",
    `select name, team, open, newest newest_days from company_stats
      where newest >= 180 order by team desc limit 20`,
  ],
  oldest: [
    "Oldest jobs still up on YC",
    "select name, title, age_label, url from open_jobs order by age desc limit 15",
  ],
  gone: [
    "Jobs that came down most recently",
    "select name, title, age_label, last_seen from gone_jobs order by last_seen desc limit 20",
  ],
};

export function ageOf(label) {
  const m = /(\d+) (minute|hour|day|week|month|year)s?\b/.exec(label || "");
  if (!m) return { age: null, fresh: 0 };
  const age = m[1] * { minute: 0, hour: 0, day: 1, week: 7, month: 30, year: 365 }[m[2]];
  return { age, fresh: Number(["minute", "hour", "day"].includes(m[2]) && age <= 30) };
}

// The first companies on the site are checked by a separate daily job. Their current lists and dated
// openings are only in the page itself, and /api/tracking keeps an old copy of them.
export function readDaily(page) {
  const start = page.lastIndexOf(')({"insights":');
  const end = page.indexOf(");</script>", start);
  if (start < 0 || end < 0) throw new Error("the page has no daily lists");
  const { day, boards, insights } = JSON.parse(page.slice(start + 2, end));
  return { day, boards, logs: insights.logs };
}

// Swaps in the daily list wherever it is newer, which is the same rule the site uses.
export function addDaily(data, { day, boards, logs }) {
  const ids = new Map([...data.companies, ...(data.followUp || [])].map((c) => [c.slug, c.id]));
  const records = { ...data.records };
  for (const b of boards) {
    const id = ids.get(b.co), old = records[id], checked = b.checked || day;
    if (!id || !b.jobs || (old?.checked && old.checked >= checked)) continue;
    const before = new Map((old?.jobs || []).map((j) => [listing(j.url), j.first]));
    const { since, opens = [], closes = [] } = logs[b.co] || {};
    const opened = new Map(opens.map((j) => [j.key, j.day]));
    records[id] = {
      checked,
      jobs: b.jobs.map((j) => {
        const key = listing(j.url);
        return { ...j, opened: opened.get(key), first: opened.get(key) || before.get(key) || checked };
      }),
      // Ashby listings have long ids with dashes. Only YC jobs belong here.
      ended: closes.filter((j) => !j.key.includes("-"))
        .map((j) => ({ ...j, first: opened.get(j.key) || since })),
    };
  }
  return { ...data, records };
}

const listing = (url) => url.split("/").pop().split("-")[0];

export function load(db, data) {
  const company = db.prepare(`insert into companies values (?,?,?,?,?,?,?,?)
    on conflict (id) do update set slug=excluded.slug, name=excluded.name, batch=excluded.batch,
    team=excluded.team, industry=excluded.industry, hiring=excluded.hiring, checked=excluded.checked`);
  const job = db.prepare(`insert into jobs values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    on conflict (key) do update set title=excluded.title, place=excluded.place, role=excluded.role,
    type=excluded.type, experience=excluded.experience, visa=excluded.visa, salary=excluded.salary,
    equity=excluded.equity, url=excluded.url, age=excluded.age, age_label=excluded.age_label,
    fresh=excluded.fresh, last_seen=excluded.last_seen`);
  // Jobs that opened and closed between two syncs. The site keeps them for 31 days.
  const missed = db.prepare(
    "insert or ignore into jobs values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,date(?, '-1 day'))",
  );
  // For the daily companies: the day a job was first listed, and jobs that have since come down.
  const opened = db.prepare("update jobs set first_seen = ? where key = ?");
  const ended = db.prepare(`insert into jobs (key, company, title, place, age, fresh, first_seen, last_seen)
    values (?,?,?,?,?,0,?,date(?, '-1 day'))
    on conflict (key) do update set last_seen = excluded.last_seen`);
  const values = (c, r, j) => {
    const { age, fresh } = ageOf(j.ageLabel);
    const key = c.id + ":" + listing(j.url);
    return [key, c.id, j.title, j.where || null, j.role || null, j.type || null,
      j.experience || null, j.visa || null, j.salary || null, j.equity || null, j.url,
      age, j.ageLabel || null, fresh, j.first || r.checked];
  };
  // Companies that just stopped hiring are still checked for a week.
  const left = new Set((data.followUp || []).map((c) => c.id));
  let checked = 0,
    jobs = 0;
  db.exec("begin");
  try {
    db.exec("update companies set hiring = 0");
    for (const c of [...data.companies, ...(data.followUp || [])]) {
      const r = data.records[c.id];
      if (!r?.checked) continue;
      checked++;
      company.run(c.id, c.slug, c.name, c.batch, c.team || null, c.industry || null,
        Number(!left.has(c.id)), r.checked);
      for (const j of r.jobs) {
        jobs++;
        job.run(...values(c, r, j), r.checked);
        if (j.opened) opened.run(j.opened, c.id + ":" + listing(j.url));
      }
      for (const j of r.closed || []) missed.run(...values(c, r, j), j.closed);
      for (const j of r.ended || [])
        ended.run(c.id + ":" + j.key, c.id, j.title, j.where || null, j.age ?? null, j.first, j.day);
    }
    if (!checked) throw new Error("The live data has no checked companies");
    db.prepare("insert or replace into syncs values (?,?,?)").run(data.day, checked, jobs);
    db.exec("pragma user_version = " + now());
    db.exec("commit");
  } catch (error) {
    db.exec("rollback");
    throw error;
  }
  return { checked, jobs };
}

export function open(path) {
  const db = new DatabaseSync(path);
  db.exec(schema);
  return db;
}

function print(rows) {
  if (!rows.length) return console.log("No rows.");
  console.log(Object.keys(rows[0]).join(" | "));
  for (const r of rows.slice(0, rowLimit)) console.log(Object.values(r).join(" | "));
  if (rows.length > rowLimit) console.log(`… ${rows.length - rowLimit} more rows`);
}

async function get(path) {
  const res = await fetch(source + path, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error("the live site returned " + res.status);
  return res;
}

async function sync() {
  const [tracking, page] = await Promise.all([
    get("/api/tracking").then((r) => r.json()),
    get("/").then((r) => r.text()),
  ]);
  const data = addDaily(tracking, readDaily(page));
  mkdirSync(folder, { recursive: true });
  const db = open(file);
  const { checked, jobs } = load(db, data);
  const old = db.prepare(`select name from companies
    where hiring = 1 and checked < date(?, '-2 day') order by name`).all(data.day);
  return `Synced ${jobs} jobs at ${checked} companies, as of ${data.day}.` +
    (old.length ? ` ${old.length} not checked in over 2 days: ${old.map((c) => c.name).join(", ")}.` : "");
}

// When the last sync finished, in seconds. 0 means there is no data yet.
function lastSync() {
  if (!existsSync(file)) return 0;
  return new DatabaseSync(file, { readOnly: true }).prepare("pragma user_version").get().user_version;
}

async function main(ask) {
  if (!ask) {
    for (const [name, [about]] of Object.entries(reports)) console.log(name.padEnd(9) + about);
    return;
  }
  if (ask === "sync") return console.log(await sync());
  if (now() - lastSync() > syncEvery)
    try {
      console.error(await sync());
    } catch (error) {
      if (!lastSync()) throw error;
      const days = ((now() - lastSync()) / 86400).toFixed(1);
      console.error(`Sync failed (${error.message}). Using data from ${days} days ago.`);
    }
  print(new DatabaseSync(file, { readOnly: true }).prepare(reports[ask]?.[1] || ask).all());
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  main(process.argv.slice(2).join(" ")).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
