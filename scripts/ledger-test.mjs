// Checks the permanent record: what each kind of check writes, and the full save against a pretend Blob store.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { gunzipSync, gzipSync } from "node:zlib";

const store = (globalThis.blobs = new Map());
const fake = `
const s = globalThis.blobs; let n = 0;
export const get = async (p) => s.has(p) ? { stream: new Blob([s.get(p).body]).stream(), blob: { etag: s.get(p).etag } } : null;
export const put = async (p, body, o = {}) => {
  if (s.has(p) && !o.allowOverwrite) throw Error("exists " + p);
  if (o.ifMatch && s.get(p)?.etag !== o.ifMatch) throw Error("changed " + p);
  s.set(p, { body, etag: "e" + ++n });
};
export const copy = async (a, b) => s.set(b, { ...s.get(a) });
export const list = async ({ prefix, cursor }) => {
  const all = [...s.keys()].filter((k) => k.startsWith(prefix)), at = Number(cursor || 0);
  return { blobs: all.slice(at, at + 1).map((pathname) => ({ pathname })), hasMore: at + 1 < all.length, cursor: String(at + 1) };
};`;
registerHooks({
  resolve: (name, context, next) =>
    name === "@vercel/blob"
      ? { url: "data:text/javascript," + encodeURIComponent(fake), shortCircuit: true }
      : next(name, context),
});
const { openLedger, ledgerWriter, addCoverage, addReports, ledgerSummary, saveLedger } = await import("../lib/ledger.js");
const { merge } = await import("../lib/tracking.js");
const { saveDirectory } = await import("../lib/directory.js");
const { withDatabase, insert, seed } = await import("../lib/archive.js");
const { daily } = await import("../worker/index.js");

const base = "https://www.ycombinator.com/companies/test/jobs/";
const job = (id, ageLabel, more) => ({ title: "Agent " + id, where: "NY", role: "Engineering", url: base + id + "-agent", ageLabel, ...more });
const firm = { id: 1, slug: "test", name: "Test", batch: "Fall 2026", industry: "B2B", team: 4 };
const targets = { updated: "x", companies: [firm] };
const scan = (state, day, result) => merge(state, targets, new Map([[1, { slug: "test", ...result }]]), day);
const start = { companies: [], records: {} };
const fresh = () => {
  const db = new DatabaseSync(":memory:");
  assert.equal(openLedger(db), true);
  assert.equal(openLedger(db), false);
  return [db, ledgerWriter(db)];
};
const all = (db, sql) => db.prepare(sql).all().map((r) => ({ ...r }));

const [db, to] = fresh();
const one = scan(start, "2027-01-01", { jobs: [job("a", "29 days"), job("b", "3 months")] });
const two = scan(one, "2027-01-02", { error: "HTTP 500" });
const three = scan(two, "2027-01-03", { jobs: [job("b", "3 months"), job("c", "1 day")] });
const four = scan(three, "2027-01-04", { jobs: [job("a", "about 1 month"), job("b", "4 months")] });
for (const state of [one, two, three, three, four]) addCoverage(to, state);
addCoverage(to, one);
assert.deepEqual(all(db, "SELECT day, ok, open FROM checks ORDER BY day"), [
  { day: "2027-01-01", ok: 1, open: 2 },
  { day: "2027-01-02", ok: 0, open: null },
  { day: "2027-01-03", ok: 1, open: 2 },
  { day: "2027-01-04", ok: 1, open: 2 },
]);
assert.deepEqual(all(db, "SELECT key, posted, basis, first_seen f, last_seen l, closed FROM jobs ORDER BY key"), [
  { key: "a", posted: "2026-12-03", basis: "yc", f: "2027-01-01", l: "2027-01-04", closed: null },
  { key: "b", posted: "2026-10-03", basis: "rough", f: "2027-01-01", l: "2027-01-04", closed: null },
  { key: "c", posted: "2027-01-02", basis: "yc", f: "2027-01-03", l: "2027-01-03", closed: "2027-01-04" },
]);

const [late, toLate] = fresh();
addCoverage(toLate, four);
assert.deepEqual(all(late, "SELECT key, closed FROM jobs WHERE closed IS NOT NULL"), [{ key: "c", closed: "2027-01-04" }]);
addCoverage(toLate, merge(four, { updated: "y", companies: [] }, new Map(), "2027-03-01"));
assert.equal(ledgerSummary(late).jobs, 3);

const [two26, to26] = fresh();
const index = { companies: [{ ...firm, slug: "resend", id: 9 }] };
const board = { co: "resend", url: "https://api.ashbyhq.com/posting-api/job-board/resend" };
const role = { title: "Dev", where: "", url: "https://jobs.ashbyhq.com/resend/x-1", date: "2026-11-01" };
addReports(to26, [
  { day: "2026-12-23", baseline: true, snapshots: [{ co: "resend", url: "original", jobs: [role, role] }] },
  { day: "2026-12-28", snapshots: [{ ...board, jobs: [role] }] },
  { day: "2026-12-29", snapshots: [{ ...board, jobs: [role], checked: "2026-12-28" }] },
], index);
assert.deepEqual(all(two26, "SELECT source, day, ok FROM checks"), [
  { source: "ashby", day: "2026-12-28", ok: 1 },
  { source: "ashby", day: "2026-12-29", ok: 0 },
]);
assert.deepEqual(all(two26, "SELECT key, posted, basis FROM jobs"), [{ key: "x-1", posted: "2026-11-01", basis: null }]);
console.log("Checks, failures, closings, returns and dates in the permanent record passed");

const save = (name, value) => store.set("snapshots/coverage-v1/" + name + ".gz", { body: gzipSync(JSON.stringify(value)), etag: name });
save("daily/2027-01-01", one);
save("daily/2027-01-03", three);
save("current", four);
const originals = [...new Set(daily.snapshots.map((s) => s.co))];
const profile = (slug, id) => ({ ...firm, id, slug, hiring: true });
await withDatabase("snapshots/yc-companies.sqlite", (d) => saveDirectory(d, { updated: "2027-01-04", companies: [firm, ...originals.map((s, i) => profile(s, i + 100))] }), true);
await withDatabase("snapshots/history.sqlite", (d) => (seed(d), insert(d, { ...daily, day: "2027-01-04" })), true);
const saved = await saveLedger();
assert.equal(saved.companies, 27);
assert.equal(saved.day, "2027-01-04");
const listed = daily.snapshots.reduce((n, s) => n + (s.checked ? 0 : s.jobs.length), 0);
assert.equal(saved.jobs, 3 + listed);
assert.deepEqual(await saveLedger(), saved);
assert.equal([...store.keys()].filter((k) => k.startsWith("snapshots/ledger-backups/")).length, 1);
await withDatabase("snapshots/ledger.sqlite", (d) => {
  assert.equal(d.prepare("SELECT closed FROM jobs WHERE company=1 AND key='c'").get().closed, "2027-01-04");
  assert.equal(d.prepare("SELECT count(*) n FROM checks WHERE company=1 AND ok=1").get().n, 3);
});
store.delete("snapshots/ledger.sqlite");
assert.deepEqual({ ...(await saveLedger()), failed: 0 }, { ...saved, failed: 0 });
console.log("Saving, backing up and rebuilding the permanent record passed");

// The last scan finds a company added to YC today and checks it now, not at its own hour.
const { scan: runScan, queueFor } = await import("../lib/tracking.js");
const today = new Date().toISOString().slice(0, 10);
const entry = (id, slug, isHiring = true) => ({ id, slug, name: slug, status: "Active", isHiring, batch: "Winter 2027", industry: "B2B" });
const listing = (slug) =>
  `<div data-page="${JSON.stringify({ props: { jobPostings: [{ title: "Agent", url: `/companies/${slug}/jobs/n-agent`, createdAt: "1 day" }] } }).replaceAll('"', "&quot;")}">`;
const unzip = (name) => JSON.parse(gunzipSync(store.get("snapshots/coverage-v1/" + name + ".gz").body));
const web = (records, asked) => async (url) => {
  url = String(url);
  if (url.endsWith("meta.json")) return records ? Response.json({ last_updated: "2027-02-01T04:00:00Z", companies: { all: { count: records.length } } }) : new Response("", { status: 500 });
  if (url.endsWith("all.json")) return Response.json(records || []);
  asked.push(url.split("/").at(-2));
  return new Response(listing(asked.at(-1)));
};
const realFetch = globalThis.fetch;
const known = { slug: "test", jobs: [], checked: "2027-01-31", attempt: "2027-01-31" };
const night = () => {
  store.clear();
  save("targets", { updated: "2027-01-31T04:00:00.000Z", companies: [firm] });
  save("current", { updated: "2027-01-31T04:00:00.000Z", day: "2027-01-31", companies: [firm], records: { 1: known } });
};
try {
  night();
  const asked = [];
  globalThis.fetch = web([entry(1, "test"), entry(2, "brand-new"), entry(3, "not-hiring", false)], asked);
  const result = await runScan(23);
  assert.deepEqual(asked, ["brand-new"]);
  assert.deepEqual([result.scheduled, result.successful], [1, 1]);
  assert.equal(unzip("current").records[2].checked, today);
  assert.equal(unzip("daily/" + today).records[2].jobs.length, 1);
  assert.deepEqual(unzip("targets").companies.map((c) => c.slug), ["test", "brand-new"]);
  // If the YC list can't be downloaded, the scan still runs on the saved list.
  night();
  globalThis.fetch = web(null, []);
  const error = console.error;
  console.error = () => {};
  assert.equal((await runScan(23)).scheduled, 0);
  console.error = error;
  assert(store.has("snapshots/coverage-v1/daily/" + today + ".gz"));
} finally {
  globalThis.fetch = realFetch;
}
// Other hours keep to their own companies, a failed first check is tried again, and new ones go first.
const slugs = (records, slot) =>
  queueFor({ companies: [], records }, { companies: [firm, { id: 2, slug: "brand-new" }, { id: 22, slug: "late" }] }, slot, "2027-02-01").map((c) => c.slug);
const lateSeen = { slug: "late", checked: "2027-01-31", attempt: "2027-01-31" };
assert.deepEqual(slugs({ 1: known, 22: lateSeen }, 5), []);
assert.deepEqual(slugs({ 1: known, 22: lateSeen }, 23), ["brand-new", "late"]);
assert.deepEqual(slugs({ 1: known, 2: { slug: "brand-new", attempt: "2027-02-01", failed: true }, 22: lateSeen }, 23), ["late", "brand-new"]);
console.log("New companies in the last scan passed");
