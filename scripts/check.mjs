import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import app, { html, fall, dataset } from "../worker/index.js";
const f = fall(),
  compare = dataset();
assert.equal(f.jobs.length, 53);
assert.equal(f.companies.length, 21);
assert.equal(f.jobs.filter((j) => j.date).length, 36);
for (const j of f.jobs) {
  assert(j.url.includes("/" + j.co + "/jobs/"));
  if (j.date) assert(j.source?.startsWith("https://"));
}
assert.equal(new Set(f.jobs.map((j) => j.url)).size, 53);
const doc = {},
  mock = (k) =>
    (doc[k] ??= {
      innerHTML: "",
      insertAdjacentHTML() {},
      addEventListener() {},
      focus() {},
      scrollIntoView() {},
      showModal() {
        this.open = true;
      },
      close() {
        this.open = false;
      },
    });
const d = { querySelector: mock, addEventListener() {}, getElementById: mock };
let code = html()
  .split("<script>")[1]
  .split("</script>")[0]
  .replace(
    /init\(\);?\s*}\)\(\);/,
    "init(); return {detail,help,companyView,render,get:()=>jobs}})();",
  );
const appui = new Function(
  "document",

  code.replace(" (function client", " return (function client"),
)(d);
assert.equal(mock("main").innerHTML.match(/data-row="job:/g).length, 21);
let stats = {};
for (const j of appui.get()) {
  appui.detail(j.id);
  assert(mock("dialog").innerHTML.includes("Checked "));
  if (j.id.startsWith("f")) stats[j.level] = (stats[j.level] || 0) + 1;
}
for (const c of [...f.companies, ...compare.companies])
  appui.companyView(c.key);
appui.help();
console.log(stats);
for (const [id, value] of [
  ["batch", ""],
  ["company", "crustdata"],
  ["sort", "Oldest first"],
])
  d.onchange({ target: { id, value } });
assert(mock("main").innerHTML.includes("Senior Data Platform Engineer"));
assert.equal(mock("main").innerHTML.match(/data-row=/g).length, 8);
const response = await app.fetch(new Request("https://example.com/"));
assert.equal(response.status, 200);
globalThis.fetch = async (url) => {
  assert(url.endsWith("/resend"));
  return Response.json({
    jobs: [
      {
        title: "Test",
        location: "NY",
        jobUrl: "https://jobs.ashbyhq.com/resend/1",
        publishedAt: "2026-10-12",
      },
      {
        title: "Hidden",
        isListed: false,
        jobUrl: "https://jobs.ashbyhq.com/resend/a",
      },
    ],
  });
};
let b = await (
  await app.fetch(new Request("https://example.com/api/board/resend"))
).json();
assert.equal(b.jobs.length, 1);
console.log("All checks passed");
let click;
const uiDoc = {
  ...d,
  addEventListener(type, fn) {
    if (type === "click")
      click = (k) =>
        fn({ target: { closest: () => ({ dataset: { act: k } }) } });
  },
};
let fields = {};
const form = {};
mock("dialog").querySelector = () => form;
class TestData {
  *[Symbol.iterator]() {
    yield* Object.entries(fields);
  }
}
const load = (page) =>
  new Function(
    "document",
    "FormData",
    page.split("<script>")[1].split("</script>")[0],
  )(uiDoc, TestData);
load(html());

const mainText = () => mock("main").innerHTML;
const visibleIDs = () =>
  [...mainText().matchAll(/data-row="job:([^"]+)"/g)].map((m) => m[1]);
const search = (value) => mock("#q").oninput({ target: { value } });
const filter = (overrides) => {
  click("filters");
  fields = {
    company: "",
    location: "",
    experience: "",
    visa: "",
    type: "",
    age: "",
    minimum: "",
    ...overrides,
  };
  form.onsubmit({ preventDefault() {} });
};
click("home");
assert.equal(visibleIDs().length, 21);
assert(!html().includes("__MARKS__"));
assert.equal(html().match(/data:image\/png;base64/g).length, 26);
assert.equal(html().match(/data:font\/woff2/g).length, 3);
assert(!mainText().includes("undefined"));
const found = [...visibleIDs()];
click("next");
found.push(...visibleIDs());
click("next");
found.push(...visibleIDs());
assert.deepEqual(found.sort(), f.jobs.map((j) => j.id).sort());
click("home");
for (const key of [
  "Engineering",
  "Design",
  "Recruiting",
  "Science",
  "Product",
  "Operations",
  "Sales",
  "Marketing",
  "Legal",
  "Finance",
  "All",
]) {
  click("role:" + key);
  assert(
    mainText().includes('data-act="role:' + key + '" aria-pressed="true"'),
  );
}
search("Crustdata");
assert(!visibleIDs().length);
assert(mainText().includes('data-act="expand"'));
click("expand");
assert.equal(visibleIDs().length, 8);
click("home");
filter({ age: "unknown" });
assert.equal(visibleIDs().length, 17);
click("unset:age");
filter({ location: "remote", type: "Internship" });
assert.deepEqual(visibleIDs(), ["f35"]);
click("resetfilters");
click("resetfilters");
filter({ minimum: "150", visa: "Will sponsor" });
assert(visibleIDs().includes("f10"));
assert(!visibleIDs().includes("f12"));
click("resetfilters");
click("role:Engineering");
search("python");
assert(visibleIDs().includes("f47"));
click("job:f47");
assert(mock("dialog").innerHTML.includes("C++"));
assert(mock("dialog").innerHTML.includes("New grads OK"));
for (const j of f.jobs) {
  click("job:" + j.id);
  const details = mock("dialog").innerHTML;
  assert(details.includes('<img src="data:image/png;base64,'));
  assert(details.includes('class="specifics"'));
  assert(!details.includes("undefined"));
}
console.log(
  "F26 pagination, roles, cross-batch search, filters, assets and detail views passed",
);


// Shared links show the card, and the card file exists at the size the page promises.
assert(html().includes('<meta property="og:image" content="https://will-they-ghost-you.vercel.app/card.png">'));
const card = readFileSync(new URL("../public/card.png", import.meta.url));
assert.deepEqual([card.readUInt32BE(16), card.readUInt32BE(20)], [1200, 630]);

// Saving, applications and logging are gone for good.
for (const gone of ["Log application", "Saved", "go:Applications", "localStorage"]) assert(!html().includes(gone), gone);
const rankRows = () =>
  [
    ...mainText().matchAll(
      /class="rankline" data-act="co:([^"]+)" data-position="([^"]+)"/g,
    ),
  ].map((m) => [m[1], m[2]]);
click("home");
click("go:Rankings");
assert(mainText().includes('data-act="rankby:latest" aria-pressed="true"'));
click("rankby:age");
assert.equal(rankRows().length, 21);
assert.equal(rankRows().filter((r) => r[1] === "unranked").length, 14);
assert.deepEqual(rankRows().slice(0, 3), [
  ["the-subvocal-company", "1"],
  ["spine", "2"],
  ["preload", "3"],
]);
assert.equal(mainText().match(/class="podiumrow"/g).length, 6);
assert(mainText().includes("73 days"));
click("rankorder:low");
assert.deepEqual(rankRows()[0], ["verdun", "1"]);
search("spine");
assert.deepEqual(rankRows(), [["spine", "6"]]);
search("crustdata");
assert.equal(rankRows().length, 0);
click("expand");
assert.deepEqual(rankRows(), [["crustdata", "11"]]);
click("view:crustdata");
assert.equal(visibleIDs().length, 8);
click("rankhow");
assert(mock("dialog").innerHTML.includes("share a rank"));
click("close");
console.log("Company rankings, exclusions, batch scope and ties passed");

// YC gives most jobs a rough age and no date. Each company must still get a read and a rank.
const rough = (co, ageLabels) => ({
  co,
  url: "https://www.ycombinator.com/companies/" + co + "/jobs",
  jobs: ageLabels.map((ageLabel, i) => ({
    title: "Rough role " + i,
    where: "Remote",
    url: "https://www.ycombinator.com/companies/" + co + "/jobs/rough" + i + "-role",
    ageLabel,
  })),
});
load(html({
  day: "2026-12-29",
  archive: [],
  snapshots: [
    rough("spine", ["over 8 years", "almost 2 years"]),
    rough("preload", ["about 1 month", "6 months"]),
    rough("reason", ["about 5 hours"]),
    rough("jinko", ["5 months"]),
    rough("avout", ["6 months"]),
    rough("covera", [undefined]),
    rough("verdun", []),
  ],
}));
click("go:Rankings");
const read = (key) => {
  click("co:" + key);
  return mock("dialog").innerHTML.match(/class="pulse (\w+)"><span title="([^"]+)"/).slice(1);
};
assert.deepEqual(read("spine"), ["red", "Its newest open job was posted almost 2 years ago."]);
assert.deepEqual(read("preload"), ["green", "Its newest open job was posted about 1 month ago."]);
assert.deepEqual(read("reason"), ["green", "Its newest open job was posted today."]);
assert.equal(read("jinko")[0], "amber");
assert.equal(read("avout")[0], "red");
assert.deepEqual(read("covera"), ["muted", "None of its open jobs has a posting date."]);
assert.deepEqual(read("verdun"), ["muted", "We found no open jobs at the last check."]);
click("close");
assert.deepEqual(rankRows().slice(0, 2), [["spine", "1"], ["avout", "2"]]);
assert(mainText().includes("~730 days"));
click("go:Jobs");
uiDoc.onchange({ target: { id: "activity", value: "Stale" } });
assert.deepEqual([...new Set([...mainText().matchAll(/class="company" data-act="co:([^"]+)"/g)].map((m) => m[1]))].sort(), ["avout", "spine"]);
click("job:" + mainText().match(/data-act="job:(j-spine[^"]+)"/)[1]);
assert(mock("dialog").innerHTML.includes("Ask if it’s still open before you apply."));
click("go:Rankings");
click("rankby:age");
assert.deepEqual(rankRows()[0], ["spine", "1"]);
assert(mainText().includes("~1,825 days"));
console.log("Rough YC ages, company reads and their rankings passed");

// Insights: picking companies swaps the general feed for facts about just those companies.
load(html(
  { day: "2026-12-29", archive: [], snapshots: [rough("spine", ["over 8 years", "almost 2 years"]), rough("reason", ["about 5 hours"])] },
  { logs: {} },
));
click("go:Insights");
const heads = () => [...mainText().matchAll(/<h3>(.*?)<\/h3>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
click("insight:pick-spine");
assert(heads().length && heads().every((h) => h.includes("Spine")));
assert(mainText().includes("<mark>over 8 years ago</mark>"));
click("insight:pick-reason");
assert.equal(heads()[0], "Time since each company last posted a new job");
assert(heads().some((h) => h.includes("Reason")));
click("insight:pick-spine");
assert(heads().every((h) => h.includes("Reason")));
click("insight:none");
assert(mainText().includes("Kinds of facts"));
click("facts:reason");
assert(heads().length && heads().every((h) => h.includes("Reason")));
console.log("Insights company picker passed");

// A repost keeps its first date, and a company nobody could check for a week loses its label.
const hosted = (co, jobs, extra) => ({ ...rough(co, []), jobs: jobs.map((j, i) => ({ ...rough(co, ["1 day"]).jobs[0], url: rough(co, []).url + "/n" + i + "-role", ...j })), ...extra });
const later = (today) => load(html({
  day: "2027-03-10",
  archive: [],
  snapshots: [
    hosted("spine", [{ date: "2026-08-01", basis: "rough", reposted: true }]),
    hosted("reason", [{ date: "2027-02-28", basis: "yc" }]),
    hosted("jinko", [{ ageLabel: "3 days" }], { checked: "2027-03-01" }),
    hosted("avout", [{ ageLabel: "3 days" }], { checked: "2027-03-03" }),
  ],
}, { logs: {} }, false, today));
later("2027-03-10");
assert.deepEqual(read("spine"), ["red", "Its newest open job was first posted about 7 months ago, then reposted."]);
assert.deepEqual(read("reason"), ["green", "Its newest open job was posted 10 days ago."]);
assert.deepEqual(read("jinko"), ["muted", "We haven’t been able to check this company in over a week."]);
assert.equal(read("avout")[0], "green");
click("job:j-spine-n0");
assert(mock("dialog").innerHTML.includes("First posted about 7 months ago, then reposted"));
assert(mock("dialog").innerHTML.includes("took this job down") || mock("dialog").innerHTML.includes("Nobody has posted"));
click("job:j-reason-n0");
assert(mock("dialog").innerHTML.includes("worked out from the age YC showed"));
click("go:Rankings");
assert(rankRows().some(([k, n]) => k === "jinko" && n === "unranked"));
assert(mainText().includes("Not checked recently"));
click("facts:jinko");
assert(mainText().includes("Nothing to say yet"));
later(undefined);
assert.equal(read("jinko")[0], "green");
console.log("Reposts, saved dates and expired checks passed");
