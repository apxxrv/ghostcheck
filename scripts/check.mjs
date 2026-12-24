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
    "init(); return {detail,counts,validate,help,companyView,render,get:()=>jobs}})();",
  );
const appui = new Function(
  "document",
  "localStorage",
  code.replace(" (function client", " return (function client"),
)(d, { getItem: () => null });
assert(mock("main").innerHTML.includes("Founding Flight Software Engineer"));
let stats = {};
for (const j of appui.get()) {
  appui.detail(j.id);
  assert(mock("dialog").innerHTML.includes("Last checked"));
  if (j.id.startsWith("f")) stats[j.level] = (stats[j.level] || 0) + 1;
}
for (const c of [...f.companies, ...compare.companies])
  appui.companyView(c.key);
appui.help();
console.log(stats);
for (const [id, value] of [
  ["batch", ""],
  ["company", "crustdata"],
  ["risk", "older"],
  ["sort", "Oldest first"],
])
  d.onchange({ target: { id, value } });
assert(mock("main").innerHTML.includes("Senior Data Platform Engineer"));
assert.equal(mock("main").innerHTML.match(/data-row=/g).length, 7);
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
let run = new Function(
  "document",
  "localStorage",
  code
    .replace(" (function client", " return (function client")
    .replace("return {detail,", "return {checkAction,detail,"),
)(d, { getItem: () => null, setItem() {} });
run.checkAction("absent", "f4");
assert.equal(run.get().length, 95);
run.checkAction("undo", "f4");
assert.equal(run.get().length, 96);
run.checkAction("present", "f4");
assert(run.get().find((j) => j.id === "f4").observed);
console.log("Observation checks passed");
const early = {
  name: "Company",
  title: "Role",
  applied: "2026-11-20",
  reply: "2026-11-21",
  interview: "2026-11-23",
};
const onTime = { applied: "2026-12-09", reply: "2026-12-23" };
const late = { applied: "2026-12-01", reply: "2026-12-21" };
const recent = { applied: "2026-12-20", reply: "2026-12-22" };
const silent = { applied: "2026-12-04", confirmed: true };
const unchecked = { applied: "2026-11-01" };
assert.deepEqual(
  appui.counts([early, onTime, late, recent, silent, unchecked], "2026-12-23"),
  {
    total: 6,
    n: 4,
    yes: 2,
    pending: 1,
    missing: 1,
    interviews: 1,
    offers: 0,
    median: 7.5,
  },
);
assert.equal(appui.counts([]).n, 0);
assert.equal(appui.validate(early, "2026-12-23"), "");
assert(appui.validate({ ...early, reply: "2026-11-17" }, "2026-12-23"));
assert(appui.validate({ ...early, confirmed: true }, "2026-12-23"));
assert(
  appui.validate(
    {
      ...early,
      applied: "2026-12-20",
      reply: "",
      interview: "",
      confirmed: true,
    },
    "2026-12-23",
  ),
);
let click;
const uiDoc = {
  ...d,
  addEventListener(type, fn) {
    if (type === "click")
      click = (k) =>
        fn({ target: { closest: () => ({ dataset: { act: k } }) } });
  },
};
const storage = {
  getItem: () =>
    JSON.stringify({
      apps: [{ ...early, id: "f4", co: "orca-aerospace", route: "YC" }],
    }),
  setItem() {},
};
let logUi = new Function(
  "document",
  "localStorage",
  code.replace(" (function client", " return (function client"),
)(uiDoc, storage);
click("filter:older");
assert.equal(mock("main").innerHTML.match(/data-row=/g).length, 6);
click("filter:hires");
assert.equal(mock("main").innerHTML.match(/data-row=/g).length, 2);
click("filter:reply");
assert.equal(mock("main").innerHTML.match(/data-row=/g).length, 1);
click("go:Applications");
assert(mock("main").innerHTML.includes("By application channel"));
click("go:Jobs");
assert(mock("main").innerHTML.includes("7-day reply pledge"));
click("job:f45");
assert(mock("dialog").innerHTML.includes("Other roles filled"));
click("job:f47");
assert(mock("dialog").innerHTML.includes("Kairox"));
click("go:Companies");
assert(mock("main").innerHTML.includes("Helios Intelligence"));
console.log("Metrics and navigation passed");
let fields = {},
  savedState = {},
  savedName = "";
const node = { textContent: "", style: {} };
const form = {
  elements: {
    confirmed: { checked: false, parentElement: node },
    applied: { value: "2026-12-01" },
    reply: { value: "" },
  },
  querySelector: () => node,
};
mock("dialog").querySelector = () => form;
class TestData {
  *[Symbol.iterator]() {
    yield* Object.entries(fields);
  }
}
const testStorage = {
  getItem: () => null,
  setItem: (key, value) => {
    savedName = key;
    savedState = JSON.parse(value);
  },
};
new Function("document", "localStorage", "FormData", "setTimeout", code)(
  uiDoc,
  testStorage,
  TestData,
  () => {},
);
click("log:f4");
fields = {
  applied: "2026-12-01",
  route: "YC",
  reply: "2026-12-03",
  interview: "2026-12-05",
  offer: "",
  decision: "In progress",
};
form.onsubmit({ preventDefault() {} });
assert.equal(savedState.apps[0].name, "Orca Aerospace");
assert.equal(savedState.apps[0].date, "2026-09-07");
assert.equal(savedName, "gc-v1");
click("log:f4");
fields.offer = "2026-12-09";
form.onsubmit({ preventDefault() {} });
assert.equal(savedState.apps.length, 1);
assert.equal(savedState.apps[0].decision, "Offered");
click("log");
fields = {
  ...fields,
  name: "Example Co",
  title: "Software Engineer",
  route: "Referral",
};
form.onsubmit({ preventDefault() {} });
assert.equal(savedState.apps.length, 2);
click("go:Applications");
assert(mock("main").innerHTML.includes("Referral"));
click("remove:f4");
assert.equal(savedState.apps.length, 1);
console.log("Application create, edit, channel breakdown and removal passed");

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
    signal: "",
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
filter({ signal: "policy", experience: "grad" });
assert.equal(visibleIDs().length, 2);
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
click("save:f47");
click("go:Saved");
assert.deepEqual(visibleIDs(), ["f47"]);
click("save:f47");
assert.equal(visibleIDs().length, 0);
for (const j of f.jobs) {
  click("job:" + j.id);
  const details = mock("dialog").innerHTML;
  assert(details.includes('class="logo" src="data:image/png;base64,'));
  assert(details.includes('class="specifics"'));
  assert(details.includes("About the role</h3>\n <p>"));
  assert(!details.includes("undefined"));
}
console.log(
  "F26 pagination, roles, cross-batch search, filters, bookmarks, assets and detail views passed",
);

const rankRows = () =>
  [
    ...mainText().matchAll(
      /class="rankline" data-act="rankdetail:([^"]+)" data-position="([^"]+)"/g,
    ),
  ].map((m) => [m[1], m[2]]);
function loadBoard(data) {
  return new Function("document", "localStorage", code)(uiDoc, {
    getItem: () => JSON.stringify(data),
    setItem() {},
  });
}
loadBoard({});
click("go:Rankings");
assert.equal(rankRows().length, 21);
assert.equal(rankRows().filter((r) => r[1] === "unranked").length, 14);
assert.deepEqual(rankRows().slice(0, 3), [
  ["the-subvocal-company", "1"],
  ["spine", "2"],
  ["preload", "3"],
]);
assert.equal(mainText().match(/class="podiumrow"/g).length, 6);
assert(mainText().includes("72.5 days"));
click("rankorder:low");
assert.deepEqual(rankRows()[0], ["verdun", "1"]);
search("spine");
assert.deepEqual(rankRows(), [["spine", "6"]]);
click("rankdetail:spine");
assert(mock("dialog").innerHTML.includes("Median age · 72.5 days"));
click("close");
search("crustdata");
assert.equal(rankRows().length, 0);
click("expand");
assert.deepEqual(rankRows(), [["crustdata", "11"]]);
click("rankdetail:crustdata");
assert(mock("dialog").innerHTML.includes("Median age · 348 days"));
assert(!mock("dialog").innerHTML.includes("Summer 2026"));
click("view:crustdata");
assert.equal(visibleIDs().length, 8);
click("home");
click("go:Rankings");
click("rankby:reply");
assert(mainText().includes("Start a private reply ranking"));
click("rankby:age");
assert.equal(rankRows().length, 21);
click("rankhow");
assert(mock("dialog").innerHTML.includes("Equal scores share a rank"));
click("close");
const fakeApps = [];
function addCheck(co, reply, confirmed = false) {
  fakeApps.push({
    co,
    id: "test-" + fakeApps.length,
    title: "Role " + fakeApps.length,
    name: co || "Custom team",
    applied: "2020-01-01",
    reply,
    confirmed,
  });
}
for (const key of ["reason", "spine", "preload", ""]) {
  addCheck(key, "2020-01-15");
  addCheck(key, key === "reason" ? "2020-01-16" : "2020-01-03");
  addCheck(key, "", true);
  addCheck(key, "");
}
addCheck("jinko", "2020-01-02");
loadBoard({ apps: fakeApps });
click("go:Rankings");
click("rankby:reply");
assert.deepEqual(
  rankRows().map((r) => r[1]),
  ["1", "2", "2", "2", "unranked"],
);
assert.equal(rankRows()[0][0], "reason");
assert(mainText().includes("66.7%"));
click("rankorder:low");
assert.deepEqual(
  rankRows().map((r) => r[1]),
  ["1", "1", "1", "4", "unranked"],
);
click("rankdetail:reason");
assert(mock("dialog").innerHTML.includes("1 of 3 received a reply"));
assert(mock("dialog").innerHTML.includes("1 unchecked"));
click("close");
uiDoc.onchange({ target: { id: "batch", value: "F26" } });
assert.equal(rankRows().length, 4);
click("rankby:age");
click("rankdetail:orca-aerospace");
assert(mock("dialog").innerHTML.includes("Unranked"));
click("close");
console.log(
  "Company rankings, exclusions, batch scope, ties, late replies and private outcomes passed",
);
