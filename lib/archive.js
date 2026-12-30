import { get, put } from "@vercel/blob";
import { DatabaseSync } from "node:sqlite";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { daily, fall, dataset } from "../worker/index.js";

const path = "snapshots/history.sqlite";
export function insert(db, report) {
  db.prepare(
    "INSERT INTO snapshots(day, report) VALUES(?,?) ON CONFLICT(day) DO UPDATE SET report=excluded.report",
  ).run(report.day, gzipSync(JSON.stringify(report)));
}
export function reports(db) {
  return db
    .prepare("SELECT report FROM snapshots ORDER BY day")
    .all()
    .map((row) => JSON.parse(gunzipSync(row.report)));
}
export function seed(db) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS snapshots(day TEXT PRIMARY KEY,report BLOB NOT NULL)",
  );
  if (db.prepare("SELECT 1 FROM snapshots LIMIT 1").get()) return;
  const jobs = [...fall().jobs, ...dataset().jobs];
  const companies = [...fall().companies, ...dataset().companies];
  insert(db, {
    day: "2026-12-23",
    baseline: true,
    snapshots: companies.map((c) => {
      const rows = jobs.filter((j) => j.co === c.key);
      return {
        co: c.key,
        url: rows.every((j) => j.url.startsWith(c.yc + "/"))
          ? c.yc
          : "original",
        jobs: rows,
      };
    }),
  });
  insert(db, daily);
}
export function withArchive(callback, write = false) {
  return withDatabase(
    path,
    (db) => {
      seed(db);
      return callback(db);
    },
    write,
  );
}

export async function withDatabase(path, callback, write = false) {
  const result = await get(path, { access: "private", useCache: false });
  const folder = await mkdtemp(join(tmpdir(), "jobs-"));
  const file = join(folder, "history.db");
  let db;
  try {
    if (result)
      await writeFile(
        file,
        Buffer.from(await new Response(result.stream).arrayBuffer()),
      );
    db = new DatabaseSync(file);
    const value = await callback(db);
    db.close();
    db = null;
    if (write)
      await put(path, await readFile(file), {
        access: "private",
        addRandomSuffix: false,
        contentType: "application/vnd.sqlite3",
        ...(result ? { allowOverwrite: true, ifMatch: result.blob.etag } : {}),
      });
    return value;
  } finally {
    db?.close();
    await rm(folder, { recursive: true, force: true });
  }
}
