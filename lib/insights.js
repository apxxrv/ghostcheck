import { advance, startLog } from "./log.js";

// Builds the opened and closed record for the original companies from the saved daily reports.
// The hand-collected Dec 23 baseline is skipped, since its gaps would look like closed jobs.
export function insights(history) {
  const feeds = new Map();
  for (const report of history) {
    if (report.baseline) continue;
    for (const s of report.snapshots) {
      if (!s.jobs || s.checked || s.url === "original") continue;
      const last = feeds.get(s.url);
      feeds.set(s.url, {
        co: s.co,
        jobs: s.jobs,
        seen: report.day,
        log: last
          ? advance(last.log, last.jobs, s.jobs, last.seen, report.day)
          : startLog(report.day),
      });
    }
  }
  // Some companies post on YC and Ashby. Use the fuller board so no job counts twice.
  const best = {};
  for (const f of feeds.values())
    if (!best[f.co] || f.jobs.length > best[f.co].jobs.length) best[f.co] = f;
  return {
    logs: Object.fromEntries(Object.entries(best).map(([co, f]) => [co, f.log])),
  };
}
