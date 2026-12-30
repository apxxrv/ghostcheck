import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check } from "./agents.mjs";

const folder = mkdtempSync(join(tmpdir(), "boo-test-")), db = join(folder, "jobs.db");
const d = new DatabaseSync(db);
d.exec("CREATE TABLE companies(name TEXT, quiet_days INT); INSERT INTO companies VALUES ('83 Sciences', 9), ('Ditto', 2190), ('Resend', 1234)");
d.close();
const post = (head, sql, line = "") => check(db, { head, line, sql }, ["83 Sciences"]);
const all = "SELECT count(*) n, sum(quiet_days >= 180) quiet, 6 months FROM companies";

assert((await post("2 of 3 haven’t posted in 6 months.", all)).ok);
assert.deepEqual((await post("2 of 4 haven’t posted in 6 months.", all)).missing, [4]);
assert.deepEqual((await post("2 of 3.", all, "That’s 67%.")).missing, [67], "The detail line is checked too");
assert((await post("83 Sciences posted 9 days ago.", "SELECT quiet_days FROM companies WHERE name LIKE '83%'")).ok, "Numbers in names don’t count");
assert((await post("Resend waited 1,234 days.", "SELECT quiet_days FROM companies WHERE name = 'Resend'")).ok, "Commas are fine");
assert(!(await post("No companies.", "SELECT * FROM companies WHERE 0")).ok, "An empty result proves nothing");
assert((await post("5 jobs.", "SELECT 5")).error, "A query must read the data");
for (const sql of ["DELETE FROM companies", "WITH a AS (SELECT 1 FROM companies) DELETE FROM companies"]) assert((await post("x", sql)).error, "Nothing can be changed");
assert.equal((await post("3", "SELECT count(*) FROM companies")).ok, true);

// The way Claude and Codex reach the data.
const server = spawn(process.execPath, [join(import.meta.dirname, "query.mjs"), db]);
const lines = [];
server.stdout.on("data", (x) => lines.push(...String(x).trim().split("\n").map((l) => JSON.parse(l))));
for (const m of [
  { id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } },
  { method: "notifications/initialized" },
  { id: 2, method: "tools/list" },
  { id: 3, method: "tools/call", params: { name: "query", arguments: { sql: "SELECT count(*) n FROM companies" } } },
  { id: 4, method: "tools/call", params: { name: "query", arguments: { sql: "DROP TABLE companies" } } },
]) server.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
server.stdin.end();
await new Promise((r) => server.on("close", r));
assert.deepEqual(lines.map((l) => l.id), [1, 2, 3, 4]);
assert.equal(lines[2].result.content[0].text, '[{"n":3}]');
assert(lines[3].result.isError);
rmSync(folder, { recursive: true });
console.log("Boo number checks and data access passed");
