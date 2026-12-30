// Reads the live site and exits with an error when its job data has gone stale.
import { readFileSync } from "node:fs";
import { boardFrom, freshness } from "../lib/freshness.js";

const site = process.env.SITE || "https://will-they-ghost-you.vercel.app";
async function load(path) {
  const response = await fetch(site + path, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw Error(`${path} returned HTTP ${response.status}`);
  return response;
}
const daily = JSON.parse(readFileSync(new URL("../src/daily.json", import.meta.url)));
const original = new Set(daily.snapshots.map((s) => s.co));
const [tracking, page, ledger] = await Promise.all([
  load("/api/tracking").then((r) => r.json()),
  load("/").then((r) => r.text()),
  load("/api/ledger").then((r) => r.json()).catch(() => null),
]);
const today = new Date().toISOString().slice(0, 10);
const { fresh, expected, problems } = freshness(tracking, boardFrom(page), original, today, ledger);
if (ledger) console.log(`Permanent record: ${ledger.jobs} jobs and ${ledger.checks} checks since ${ledger.since}.`);
console.log(`${fresh} of ${expected} hiring companies have a good check from today or yesterday.`);
for (const problem of problems) console.error("::error::" + problem);
if (problems.length) process.exitCode = 1;
