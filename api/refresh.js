import { syncTargets } from "../lib/tracking.js";
import { refreshDirectory } from "../lib/directory.js";
import { withArchive, reports, insert } from "../lib/archive.js";
import { collectReport } from "../lib/collect.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (
    req.method !== "GET" ||
    !process.env.CRON_SECRET ||
    req.headers.authorization !== "Bearer " + process.env.CRON_SECRET
  )
    return res.status(401).end();
  const [jobs, directory] = await Promise.allSettled([
    refreshJobs(),
    refreshDirectory().then(async (summary) => {
      await syncTargets();
      return summary;
    }),
  ]);
  for (const task of [jobs, directory]) {
    if (task.status === "rejected") console.error(task.reason?.message);
  }
  return res
    .status(
      jobs.status === "fulfilled" && directory.status === "fulfilled"
        ? 200
        : 503,
    )
    .json({
      ...jobs.value,
      directory: directory.value ?? null,
      jobsUpdated: jobs.status === "fulfilled",
    });
}

function refreshJobs() {
  return withArchive(async (db) => {
    const prior = reports(db).at(-1);
    const report = await collectReport(prior);
    const refreshed = report.snapshots.filter((s) => !s.checked).length;
    if (prior.day === report.day) {
      for (const s of report.snapshots) {
        if (s.checked === report.day) delete s.checked;
      }
    }
    insert(db, report);
    return {
      date: report.day,
      refreshed,
      archivedDays: reports(db).length,
      successful: report.snapshots.filter((s) => !s.checked).length,
    };
  }, true);
}
