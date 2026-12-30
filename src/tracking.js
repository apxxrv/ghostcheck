let expandedCompanies = [],
  expandedJobs = [],
  coverageData,
  coverageError,
  trackingBusy = false;
const batchCode = (batch) =>
  batch
    .replace(
      /^(Winter|Summer|Spring|Fall) 20(\d\d)$/,
      (_, season, y) =>
        ({ Winter: "W", Summer: "S", Spring: "P", Fall: "F" })[season] + y,
    )
    .replace(/[^a-zA-Z0-9 ]/g, "");
function trackingLabel() {
  if (!report) return "Checked Dec 23, 2026";
  if (coverageError) return "Some companies couldn’t load";
  return coverageData
    ? "Last checked " +
        fmt([coverageData.day, report.day].sort().at(-1))
    : publicDirectory && report.insights
      ? "Loading more companies…"
      : "Checked " + fmt(report.day);
}
async function loadCoverage() {
  if (trackingBusy) return;
  trackingBusy = true;
  coverageError = false;
  try {
    const response = await fetch("/api/tracking");
    if (!response.ok) throw Error("No tracking data");
    const data = await response.json();
    const seed = new Map(report.boards.map((b) => [b.co, b]));
    const extra = [],
      rows = [],
      logs = {};
    for (const c of [...data.companies, ...(data.followUp || [])]) {
      const s = seed.get(c.slug);
      let r = data.records[c.id];
      const url = "https://www.ycombinator.com/companies/" + c.slug + "/jobs";
      if (
        s &&
        s.jobs &&
        (!r?.checked ||
          (s.checked || report.day) > r.checked ||
          ((s.checked || report.day) === r.checked &&
            s.jobs.some((j) => j.role)))
      ) {
        r = {
          jobs: s.jobs,
          checked: s.checked || report.day,
          failed: !!s.checked,
        };
      }
      if (!r?.checked) continue;
      if (s) continue;
      extra.push({
        ...c,
        key: c.slug,
        batch: batchCode(c.batch),
        teamDate: data.updated.slice(0, 10),
        yc: url,
        checked: r.checked,
        extended: true,
      });
      logs[c.slug] = r.log;
      const toJob = (j, archived) => ({
        ...j,
        co: c.slug,
        checked: r.checked,
        id: "j-" + c.slug + "-" + j.url.split("/").pop().split("-")[0],
        archived,
      });
      for (const j of r.jobs) rows.push(toJob(j, false));
      for (const j of r.closed || []) rows.push(toJob(j, true));
    }
    expandedCompanies = extra;
    expandedJobs = rows;
    coverageData = {
      day: data.day,
      logs,
    };
  } catch {
    coverageError = true;
  } finally {
    trackingBusy = false;
    render();
  }
}
