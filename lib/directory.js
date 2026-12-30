import { withDatabase } from "./archive.js";

const database = "snapshots/yc-companies.sqlite";
const origin = "https://yc-oss.github.io/api/";
const logoPrefix = "https://bookface-images.s3.amazonaws.com/small_logos/";

async function download(file) {
  const response = await fetch(origin + file, {
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw Error("YC directory HTTP " + response.status);
  return response.json();
}

export function parseDirectory(meta, records) {
  const updated = new Date(meta.last_updated).toISOString();
  if (
    !Array.isArray(records) ||
    !records.length ||
    records.length !== meta.companies.all.count
  )
    throw Error("Incomplete YC directory download");
  const companies = [];
  const ids = new Set();
  for (const item of records) {
    if (!Number.isInteger(item.id) || ids.has(item.id) || !item.status)
      throw Error("Missing or duplicate YC company identity");
    ids.add(item.id);
    if (item.status !== "Active") continue;
    if (
      !item.name ||
      !/^[a-z0-9_-]+$/i.test(item.slug) ||
      typeof item.isHiring !== "boolean"
    )
      throw Error("Unexpected active company record");
    const logo = item.small_logo_thumb_url || "";
    companies.push({
      id: item.id,
      slug: item.slug,
      name: item.name,
      batch: item.batch || "Unspecified",
      industry: item.industry || "Unspecified",
      location: item.all_locations || "",
      description: item.one_liner || "",
      team: item.team_size || null,
      hiring: item.isHiring,
      logo: logo.startsWith(logoPrefix) ? logo.slice(logoPrefix.length) : "",
    });
  }
  if (!companies.length) throw Error("Missing active company records");
  return { updated, companies };
}

export function saveDirectory(db, { updated, companies }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS imports (updated TEXT PRIMARY KEY, active INTEGER, hiring INTEGER);
    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY, profile TEXT NOT NULL,
      first_seen TEXT NOT NULL, last_seen TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS company_snapshot ON companies(last_seen);
    CREATE TABLE IF NOT EXISTS company_changes (
      id INTEGER, updated TEXT, profile TEXT, PRIMARY KEY(id,updated)
    );
  `);
  const latest = db
    .prepare("SELECT * FROM imports ORDER BY updated DESC LIMIT 1")
    .get();
  if (latest && latest.updated >= updated) return latest;
  const previous = new Map(
    db
      .prepare("SELECT id,profile FROM companies WHERE last_seen=?")
      .all(latest?.updated ?? "")
      .map((r) => [r.id, r.profile]),
  );
  const change = db.prepare("INSERT INTO company_changes VALUES(?,?,?)");
  const upsert = db.prepare(`INSERT INTO companies VALUES(?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET profile=excluded.profile, last_seen=excluded.last_seen`);
  const hiring = companies.filter((c) => c.hiring).length;
  db.exec("BEGIN");
  try {
    for (const c of companies) {
      const profile = JSON.stringify(c);
      if (previous.get(c.id) !== profile) change.run(c.id, updated, profile);
      previous.delete(c.id);
      upsert.run(c.id, profile, updated, updated);
    }
    // Absence only means the company left the public Active set.
    for (const id of previous.keys()) change.run(id, updated, null);
    db.prepare("INSERT INTO imports VALUES(?,?,?)").run(
      updated,
      companies.length,
      hiring,
    );
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return { updated, active: companies.length, hiring };
}
export function readDirectory(db) {
  const latest = db
    .prepare("SELECT * FROM imports ORDER BY updated DESC LIMIT 1")
    .get();
  const companies = db
    .prepare("SELECT profile FROM companies WHERE last_seen=?")
    .all(latest.updated)
    .map((r) => JSON.parse(r.profile));
  return { ...latest, logoPrefix, companies };
}
export async function refreshDirectory() {
  const [meta, companies] = await Promise.all([
    download("meta.json"),
    download("companies/all.json"),
  ]);
  const index = parseDirectory(meta, companies);
  return withDatabase(database, (db) => saveDirectory(db, index), true);
}
export function directory() {
  return withDatabase(database, readDirectory);
}
