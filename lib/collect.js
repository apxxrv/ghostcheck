import { parseJobs } from "./yc.js";
import { carryDates } from "./dates.js";
import { dataset, fall, currentBoard } from "../worker/index.js";
export async function collectReport(previous) {
  const companies = [...fall().companies, ...dataset().companies];
  const feeds = companies.map((c) => [c.key, c.yc]);
  for (const c of companies) {
    const board = c.key === "gatherhq" ? "gather" : c.board;
    if (board)
      feeds.push([
        c.key,
        "https://api.ashbyhq.com/posting-api/job-board/" + board,
      ]);
  }

  const snapshots = [];
  const day = new Date().toISOString().slice(0, 10);
  const known = currentBoard(previous).map((j) => ({ ...j, seen: j.checked }));
  let paused = false;
  async function collect() {
    while (feeds.length) {
      const [co, url] = feeds.shift();
      const isYC = url.startsWith("https://www.ycombinator.com/");
      if (isYC && !paused)
        await new Promise((resolve) => setTimeout(resolve, 3150));
      try {
        if (isYC && paused) throw Error("Rate limited");
        const response = await fetch(url, {
          signal: AbortSignal.timeout(12000),
        });
        if (isYC && [429, 403].includes(response.status)) paused = true;
        if (!response.ok) throw Error(String(response.status));
        const body = await response.text();
        const ashby = url.includes("ashbyhq");
        let jobs;
        if (ashby) {
          jobs = JSON.parse(body)
            .jobs.filter((j) => j.isListed !== false)
            .map((j) => ({
              title: j.title,
              where: j.location,
              url: j.jobUrl,
              date: j.publishedAt?.slice(0, 10),
            }));
        } else {
          jobs = parseJobs(body, url);
        }
        if (
          jobs.some(
            (j) =>
              !j.title ||
              !j.url?.startsWith(
                ashby ? "https://jobs.ashbyhq.com/" : url + "/",
              ),
          )
        )
          throw Error("Unexpected listing");
        const before = known.filter(
          (j) => j.co === co && j.url.includes("ycombinator.com") === isYC,
        );
        snapshots.push({ co, url, jobs: carryDates(jobs, before, day) });
      } catch (e) {
        console.warn(co, e.message.slice(0, 64));
        const prior = previous.snapshots.find((s) => s.url === url);
        snapshots.push({
          co,
          url,
          jobs: prior?.jobs ?? null,
          checked: prior?.checked || previous.day,
        });
      }
    }
  }
  await collect();
  if (!snapshots.some((s) => s.jobs && !s.checked))
    throw Error("No usable feeds");
  const report = {
    day,
    snapshots: snapshots.sort((a, b) => a.url.localeCompare(b.url)),
  };
  const prior = currentBoard(previous).filter((j) => j.id.startsWith("j-"));
  const active = new Set(currentBoard(report).map((j) => j.id));
  report.archive = prior.filter((j) => !active.has(j.id));
  return report;
}
