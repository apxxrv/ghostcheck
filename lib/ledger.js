// The permanent record of every company, job and check, kept in one SQLite file. No row is ever deleted.
// It reads what the daily checks already saved, so running it twice, or skipping one run, loses nothing.
// If the file is missing it is rebuilt from the saved daily copies.
import { copy, list } from "@vercel/blob";
import { reports, withArchive, withDatabase } from "./archive.js";
import { posting } from "./dates.js";
import { directory } from "./directory.js";
import { identity } from "./log.js";
import { coverage, read, root, write } from "./tracking.js";

const file = "snapshots/ledger.sqlite";

export function openLedger(db) {
  const ready = db.prepare("SELECT 1 FROM sqlite_master WHERE name='checks'").get();
  db.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY, slug TEXT, name TEXT, batch TEXT, industry TEXT, team INTEGER
    );
    CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER PRIMARY KEY, company INTEGER NOT NULL, source TEXT NOT NULL, key TEXT NOT NULL,
      title TEXT, place TEXT, role TEXT, type TEXT, experience TEXT, salary TEXT, equity TEXT,
      visa TEXT, skills TEXT, url TEXT, posted TEXT, basis TEXT, reposted INTEGER,
      first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, closed TEXT,
      UNIQUE(company, source, key)
    );
    CREATE TABLE IF NOT EXISTS checks (
      company INTEGER, source TEXT, day TEXT, ok INTEGER, open INTEGER,
      PRIMARY KEY(company, source, day)
    ) WITHOUT ROWID;
  `);
  return !ready;
}

export function ledgerWriter(db) {
  const company = db.prepare(`INSERT INTO companies VALUES(?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET slug=excluded.slug, name=excluded.name, batch=excluded.batch,
      industry=excluded.industry, team=excluded.team`);
  const failed = db.prepare("INSERT INTO checks VALUES(?,?,?,0,NULL) ON CONFLICT DO NOTHING");
  const worked = db.prepare(`INSERT INTO checks VALUES(?,?,?,1,?)
    ON CONFLICT DO UPDATE SET ok=1, open=excluded.open`);
  const latest = db.prepare("SELECT max(day) day FROM checks WHERE company=? AND source=? AND ok=1");
  const columns = `INSERT INTO jobs(company, source, key, title, place, role, type, experience, salary,
    equity, visa, skills, url, posted, basis, reposted, first_seen, last_seen, closed)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;
  const better = `excluded.posted IS NOT NULL AND
    (jobs.posted IS NULL OR (jobs.basis='rough' AND excluded.basis IS NOT 'rough'))`;
  const seen = db.prepare(`${columns} ON CONFLICT(company, source, key) DO UPDATE SET
    title=excluded.title, place=excluded.place, role=coalesce(excluded.role, role),
    type=coalesce(excluded.type, type), experience=coalesce(excluded.experience, experience),
    salary=coalesce(excluded.salary, salary), equity=coalesce(excluded.equity, equity),
    visa=coalesce(excluded.visa, visa), skills=coalesce(excluded.skills, skills), url=excluded.url,
    posted=CASE WHEN ${better} THEN excluded.posted ELSE posted END,
    basis=CASE WHEN ${better} THEN excluded.basis ELSE basis END,
    reposted=max(reposted, excluded.reposted), first_seen=min(first_seen, excluded.first_seen),
    last_seen=excluded.last_seen, closed=NULL`);
  const missed = db.prepare(`${columns} ON CONFLICT DO NOTHING`);
  const close = db.prepare(`UPDATE jobs SET closed=?
    WHERE company=? AND source=? AND closed IS NULL AND last_seen<?`);
  const row = (id, source, j, first, last, closed) => {
    const { date, basis } = posting({ ...j, seen: last });
    return [
      id, source, identity(j), j.title, j.where || "", j.role, j.type, j.experience, j.salary, j.equity,
      j.visa, j.skills && JSON.stringify(j.skills), j.url, date, basis, j.reposted ? 1 : 0, first, last, closed,
    ].map((v) => v ?? null);
  };
  return {
    company: (c) => company.run(c.id, c.slug, c.name, c.batch ?? null, c.industry ?? null, c.team ?? null),
    check(id, source, day, jobs, gone = []) {
      if (!jobs) return failed.run(id, source, day);
      const last = latest.get(id, source).day;
      worked.run(id, source, day, jobs.length);
      if (last > day) return;
      for (const j of jobs) seen.run(...row(id, source, j, j.first || day, day, null));
      close.run(day, id, source, day);
      for (const j of gone) {
        const until = j.seen || j.first || j.closed;
        missed.run(...row(id, source, j, j.first || until, until, j.closed));
      }
    },
  };
}

export function addCoverage(to, state) {
  for (const c of [...state.companies, ...(state.followUp || [])]) to.company(c);
  for (const [id, r] of Object.entries(state.records)) {
    if (r.checked) to.check(Number(id), "yc", r.checked, r.jobs, r.closed);
    if (r.failed) to.check(Number(id), "yc", r.attempt, null);
  }
}

export function addReports(to, history, index) {
  const bySlug = new Map(index.companies.map((c) => [c.slug, c]));
  for (const report of history) {
    if (report.baseline) continue;
    for (const s of report.snapshots) {
      const c = bySlug.get(s.co);
      if (!c) continue;
      to.company(c);
      const source = s.url.includes("ashbyhq") ? "ashby" : "yc";
      to.check(c.id, source, report.day, s.checked ? null : s.jobs);
    }
  }
}

export function ledgerSummary(db) {
  return {
    ...db.prepare(`SELECT min(day) since, max(CASE WHEN ok THEN day END) day, count(*) checks,
      count(*) - sum(ok) failed FROM checks`).get(),
    ...db.prepare("SELECT count(*) jobs, count(*) - count(closed) open FROM jobs").get(),
    ...db.prepare("SELECT count(*) companies FROM companies").get(),
  };
}

async function savedCopies() {
  const days = [];
  for (let cursor, more = true; more; ) {
    const page = await list({ prefix: root + "daily/", cursor });
    days.push(...page.blobs.map((b) => b.pathname.slice(root.length, -3)));
    ({ cursor, hasMore: more } = page);
  }
  return days.sort();
}

export async function saveLedger() {
  const [current, index, history] = await Promise.all([coverage(), directory(), withArchive(reports)]);
  const summary = await withDatabase(
    file,
    async (db) => {
      const copies = openLedger(db) ? await savedCopies() : [];
      const to = ledgerWriter(db);
      db.exec("BEGIN");
      for (const name of copies) addCoverage(to, (await read(name)).data);
      addCoverage(to, current);
      addReports(to, history, index);
      db.exec("COMMIT");
      return ledgerSummary(db);
    },
    true,
  );
  const weekday = new Date().toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  await copy(file, `snapshots/ledger-backups/${weekday.toLowerCase()}.sqlite`, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
  });
  await write("ledger", summary, (await read("ledger")).etag);
  return summary;
}
