import { roughDays } from "../worker/index.js";

const dayMs = 86400000;
export const between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / dayMs);

// The listing ID in a job URL. A renamed job keeps its ID, a reposted job gets a new one.
export const identity = (j) => {
  const last = j.url.split("/").pop();
  return j.url.includes("ycombinator.com") ? last.split("-")[0] : last;
};
export const startLog = (day) => ({ since: day, opens: [], closes: [] });

// Adds one successful check to a company's record of jobs opened and closed.
// Never call it for a failed check: every missing job would count as closed.
// The Insights pace, take-down and repost lines all come from this record.
export function advance(log, before, after, seen, day) {
  const had = new Set(before.map(identity)),
    has = new Set(after.map(identity));
  const entry = (j) => ({ key: identity(j), title: j.title, where: j.where || "", day });
  const closes = [...log.closes],
    opens = [...log.opens];
  for (const j of before) {
    if (has.has(identity(j))) continue;
    const age = j.date ? between(j.date, seen) : roughDays(j.ageLabel);
    closes.push({ ...entry(j), age: age >= 0 ? age : null });
  }
  for (const j of after) {
    if (had.has(identity(j))) continue;
    // The same listing coming back means it never really closed.
    const back = closes.findIndex((c) => c.key === identity(j));
    if (back >= 0) closes.splice(back, 1);
    else opens.push(entry(j));
  }
  const recent = (e) => between(e.day, day) <= 365;
  return { since: log.since, opens: opens.filter(recent), closes: closes.filter(recent) };
}
