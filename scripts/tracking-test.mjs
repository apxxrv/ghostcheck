import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { observe, slotOf, merge } from "../lib/tracking.js";
import { insights } from "../lib/insights.js";
import { carryDates } from "../lib/dates.js";
import { freshness, boardFrom } from "../lib/freshness.js";
import { html, daily } from "../worker/index.js";
import { checkBoards, parseJobs, jobsUrl } from "../lib/yc.js";
import scan from "../api/scan/[slot].js";

const initial = JSON.parse(gunzipSync(readFileSync("lib/baseline.gz")));
const cron = JSON.parse(readFileSync("vercel.json")).crons;
assert.equal(cron.length, 24);
assert.equal(new Set(cron.map((c) => c.schedule)).size, 24);
const scheduled = new Set(cron.map((c) => c.path));
assert(initial.companies.every((c) => scheduled.has("/api/scan/" + slotOf(c))));
const job = { title: "Agent", url: jobsUrl("test") + "/A-agent", where: "NY" };
const first = observe(null, { jobs: [job] }, "2026-01-01");
assert(!first.delta);
const failure = observe(first, { error: "unavailable" }, "2026-01-02");
assert.equal(failure.checked, "2026-01-01");
assert.deepEqual(failure.jobs, first.jobs);
const next = observe(
  failure,
  { jobs: [{ ...job, title: "Analyst", url: jobsUrl("test") + "/A-analyst" }] },
  "2026-01-03",
);
assert.equal(next.jobs[0].first, "2026-01-01");
assert.equal(next.delta.renamed.length, 1);
assert.equal(next.delta.added.length, 0);
const empty = observe(next, { jobs: [] }, "2026-01-04");
assert.equal(empty.delta.removed.length, 1);
assert.equal(empty.closed.length, 1);
const returns = observe(empty, { jobs: [job] }, "2026-01-05");
assert.equal(returns.delta.added.length, 1);
assert.equal(returns.closed.length, 0);
assert.equal(returns.jobs[0].first, "2026-01-05");
const m = merge(initial, initial, new Map(), "2026-12-30");
assert.equal(
  Object.keys(m.records).length,
  Object.keys(initial.records).length,
);
assert.throws(() => parseJobs("", "https://example.org/"));
let called = 0;
const status = await checkBoards(
  initial.companies.slice(0, 5),
  () => called++,
  { pace: 5, fetcher: async () => new Response("", { status: 429 }) },
);
assert(status.stopped && called === 1);
let code;
await scan(
  { method: "GET", headers: {} },
  {
    setHeader() {},
    status(n) {
      code = n;
      return this;
    },
    end() {},
  },
);
assert.equal(code, 401);
console.log(
  "Cron coverage, auth, partial checks, rate limit, renames, removals and returns passed",
);

const removedCompany = initial.companies.find(
  (c) =>
    initial.records[c.id]?.checked &&
    !JSON.parse(readFileSync("src/daily.json")).snapshots.some(
      (s) => s.co === c.slug,
    ),
);
const rest = {
  ...initial,
  companies: initial.companies.filter((c) => c !== removedCompany),
};
const follow = merge(initial, rest, new Map(), "2026-12-30");
assert.equal(follow.followUp[0].id, removedCompany.id);
assert(follow.records[removedCompany.id].jobs.length > 0);
assert.equal(merge(follow, rest, new Map(), "2027-01-06").followUp.length, 0);
assert.equal(
  merge(follow, initial, new Map(), "2026-12-31").followUp.length,
  0,
);
console.log("Hiring flag exit and re-entry passed");

// The opened/closed record: a failed check, a rename or a listing that returns is not an event.
assert.deepEqual(first.log, { since: "2026-01-01", opens: [], closes: [] });
assert.deepEqual(failure.log, first.log);
assert.deepEqual(next.log, first.log);
assert.equal(empty.log.closes.length, 1);
assert.deepEqual(returns.log, first.log);
const post = (id, title, ageLabel) => ({ title, ageLabel, where: "NY", url: jobsUrl("test") + "/" + id + "-x" });
let run = observe(null, { jobs: [post("a", "Agent", "2 months"), post("b", "Baker", "3 days")] }, "2026-02-01");
// A second look on the same day still counts what changed.
run = observe(run, { jobs: [post("a", "Agent", "2 months"), post("c", "Cook", "1 day")] }, "2026-02-01");
run = observe(run, { jobs: [post("c", "Cook", "2 days"), post("d", "Agent", "1 day")] }, "2026-02-02");
assert.deepEqual(run.log.opens.map((e) => e.key), ["c", "d"]);
assert.deepEqual(run.log.closes.map((e) => [e.key, e.age]), [["b", 3], ["a", 60]]);
// Records saved before this existed start counting from their last check.
const { log: _, ...legacy } = observe(null, { jobs: [post("a", "Agent")] }, "2026-02-01");
assert.equal(observe(legacy, { jobs: [] }, "2026-02-02").log.since, "2026-02-01");
const feed = (co, url, ids, extra) => ({ co, url, jobs: ids.map((id) => ({ ...post(id, id), url: url + "/" + id })), ...extra });
const { logs } = insights([
  { day: "2025-12-23", baseline: true, snapshots: [feed("x", "https://y/x", ["old1", "old2"])] },
  { day: "2026-01-01", snapshots: [feed("x", "https://y/x", ["a", "b"]), feed("x", "https://y/small", ["z"])] },
  { day: "2026-01-02", snapshots: [feed("x", "https://y/x", [], { checked: "2026-01-01" })] },
  { day: "2026-01-03", snapshots: [feed("x", "https://y/x", ["b", "c", "d"]), feed("x", "https://y/small", ["z"])] },
]);
assert.equal(logs.x.since, "2026-01-01");
assert.deepEqual(logs.x.opens.map((e) => e.title), ["c", "d"]);
assert.deepEqual(logs.x.closes.map((e) => e.title), ["a"]);
console.log("Opened and closed job history passed");

const build = Function("const day=86400000;" + readFileSync("src/posts.js", "utf8") + ";return buildPosts")();
const firm = { key: "acme", name: "Acme", yc: "https://y", checked: "2026-03-01", team: 10 };
const at = (days, title = "Role " + days) => ({
  title,
  days,
  on: new Date(Date.parse("2026-03-01") - days * 86400000).toISOString().slice(0, 10),
});
const facts = (row, picked) => build([{ c: firm, jobs: [], gone: [], ...row }], picked).map((p) => p.head + " " + p.line);
assert.deepEqual(facts({ jobs: [at(45), at(50)] }), [
  "It’s been 6 weeks since Acme posted a new job. It still has 2 open. The newest is “Role 45”.",
]);
assert.deepEqual(facts({ jobs: [{ ...at(2190, "Cook"), approx: true, ageLabel: "about 6 years" }] }), [
  "Acme posted its “Cook” job about 6 years ago. It’s still up.",
]);
assert.deepEqual(facts({ jobs: [at(20)] }), []);
assert(facts({ jobs: [at(20)] }, true).length);
// A newer job that already came down must stop a false "gone quiet".
assert.deepEqual(facts({ jobs: [at(100), at(110)], gone: [at(10)] }), []);
const event = (n, d, more) => ({ key: "k" + n, title: "Job " + n, where: "", day: d, ...more });
const opens = Array.from({ length: 6 }, (_, i) => event(i, "2026-02-0" + (i + 1)));
const closes = [14, 15, 20, 25, 31, 35].map((age, i) => event(10 + i, "2026-02-10", { age }));
assert(
  facts({ log: { since: "2026-01-30", opens, closes } }).includes(
    "On average, Acme opens a new job every 5 days. Jobs usually come down after 2 weeks to 4 weeks.",
  ),
);
assert.deepEqual(facts({ log: { since: "2026-02-10", opens, closes } }), []);
assert.deepEqual(
  facts({ log: { since: "2026-02-20", opens: [event(1, "2026-02-25")], closes: [{ ...event(1, "2026-02-24"), key: "z", age: 4 }] } }),
  ["Acme took down its “Job 1” job, then posted it again. Same title, same location, new listing."],
);
assert.deepEqual(build([], true), []);
console.log("Insight facts, cutoffs, pace and reposts passed");

// "Last checked" only moves when a check works, so an outage can't look like fresh data.
const target = { id: 1, slug: "test", name: "Test" };
const scanned = (state, result, day) =>
  merge(state, { updated: day, companies: [target] }, new Map([[1, { slug: "test", ...result }]]), day);
const good = scanned({ companies: [], records: {} }, { jobs: [job] }, "2026-03-01");
assert.equal(good.day, "2026-03-01");
const down = scanned(good, { error: "No jobs page" }, "2026-03-02");
assert.equal(down.day, "2026-03-01");
assert.equal(down.records[1].attempt, "2026-03-02");
assert.equal(scanned(down, { jobs: [] }, "2026-03-03").day, "2026-03-03");

// The daily alert: quiet when data is fresh, and one clear problem for each way it can go stale.
const names = new Set(["old"]);
const live = (checked) => ({
  companies: [{ id: 0, slug: "old" }, ...checked.map((_, i) => ({ id: i + 1, slug: "c" + i }))],
  records: Object.fromEntries(checked.map((d, i) => [i + 1, { checked: d }])),
});
const nine = Array(9).fill("2026-03-09");
const shown = { insights: {}, day: "2026-03-10", failures: [] };
const alerts = (checked, board = shown, ledger = { day: "2026-03-09" }) => freshness(live(checked), board, names, "2026-03-10", ledger).problems;
assert.deepEqual(alerts([...nine, "2026-03-01"]), []);
assert.match(alerts([...nine.slice(1), "2026-03-08", undefined])[0], /^Only 8 of 10/);
assert.equal(alerts([]).length, 1);
assert.match(alerts(nine, shown, null)[0], /could not be read/);
assert.match(alerts(nine, shown, { day: "2026-03-08" })[0], /updated on 2026-03-08/);
assert.match(alerts(nine, null)[0], /bundled sample/);
assert.match(alerts(nine, { ...shown, day: "2026-03-08" })[0], /last checked on 2026-03-08/);
assert.match(alerts(nine, { ...shown, failures: ["old", "old"] })[0], /^1 of the 1/);
assert.equal(boardFrom(html(daily, { logs: {} })).day, daily.day);
assert.equal(boardFrom(html(daily)), null);
console.log("Last checked date and the stale data alert passed");

// Posting dates: exact while YC gives days, kept once it only says "about 1 month", and kept through a repost.
const ad = (id, ageLabel, more) => ({ ...post(id, "Agent", ageLabel), ...more });
const steps = (...checks) => checks.reduce((prev, [day, ...jobs]) => observe(prev, { jobs }, day), null).jobs[0];
const kept = steps(["2027-01-01", ad("a", "29 days")], ["2027-01-15", ad("a", "about 1 month")]);
assert.deepEqual([kept.date, kept.basis, kept.reposted], ["2026-12-03", "yc", undefined]);
const { date: _d, basis: _b, ...unsaved } = observe(null, { jobs: [ad("a", "29 days")] }, "2027-01-01").jobs[0];
assert.equal(observe({ jobs: [unsaved], checked: "2027-01-01" }, { jobs: [ad("a", "about 1 month")] }, "2027-01-15").jobs[0].date, "2026-12-03");
assert.equal(steps(["2027-01-01", ad("a", "3 months")]).date, undefined);
const again = steps(["2027-01-01", ad("a", "5 days")], ["2027-01-02", ad("b", "1 day")]);
assert.deepEqual([again.date, again.reposted], ["2026-12-27", true]);
const gap = steps(["2027-01-01", ad("a", "5 months")], ["2027-01-02"], ["2027-01-20", ad("b", "1 day")], ["2027-01-21", ad("b", "2 days")]);
assert.deepEqual([gap.date, gap.basis, gap.reposted], ["2026-08-04", "rough", true]);
assert.equal(steps(["2027-01-01", ad("a", "5 days")], ["2027-01-02"], ["2027-02-15", ad("b", "1 day")]).reposted, undefined);
assert.equal(steps(["2027-01-01", ad("a", "5 days")], ["2027-01-02", ad("b", "1 day", { where: "Paris" })]).reposted, undefined);
const both = observe(observe(null, { jobs: [ad("a", "5 days")] }, "2027-01-01"), { jobs: [ad("b", "1 day"), ad("c", "1 day")] }, "2027-01-02").jobs;
assert.deepEqual(both.map((j) => !!j.reposted), [true, false]);
const board = carryDates([{ title: "Agent", where: "NY", url: "https://jobs.ashbyhq.com/x/2", date: "2027-01-05" }],
  [{ title: "Agent", where: "NY", url: "https://jobs.ashbyhq.com/x/1", date: "2026-09-01", seen: "2027-01-04" }], "2027-01-05");
assert.deepEqual([board[0].date, board[0].reposted], ["2026-09-01", true]);
const sourced = carryDates([ad("b", "1 day")], [{ ...ad("a"), date: "2026-09-06", seen: "2027-01-04" }], "2027-01-05")[0];
assert.deepEqual([sourced.date, sourced.basis, sourced.reposted], ["2026-09-06", undefined, true]);
console.log("Saved posting dates and reposts passed");
