// Works out when each job was first posted, and keeps that date for as long as we track the job.
// YC says "29 days" and later only "about 1 month", so the exact day is saved while it is known.
// A job taken down and posted again within 31 days, same title and place, keeps its first date.
import { roughDays } from "../worker/index.js";
import { between, identity } from "./log.js";

const role = (j) => (j.title.trim() + "|" + (j.where || "").trim()).toLowerCase();
const back = (day, n) => new Date(Date.parse(day) - n * 86400000).toISOString().slice(0, 10);

function fromAge(label, seen) {
  return /\b(minute|hour|day)s?\b/.test(label || "")
    ? { date: back(seen, roughDays(label)), basis: "yc" }
    : {};
}
function origin(j) {
  if (!j.date) return fromAge(j.ageLabel, j.seen);
  return {
    date: j.date,
    ...(j.basis && { basis: j.basis }),
    ...(j.reposted && { reposted: true }),
  };
}

const pick = (...found) => found.find((f) => f.date) || {};

// The best posting date for a job last seen on "seen": exact when we have it, else from YC's rough age.
export function posting(j) {
  const days = roughDays(j.ageLabel);
  return pick(origin(j), days != null ? { date: back(j.seen, days), basis: "rough" } : {});
}

export function carryDates(jobs, before, day) {
  const known = new Map(before.map((j) => [identity(j), j]));
  const listed = new Set(jobs.map(identity));
  const gone = before.filter((j) => !listed.has(identity(j)) && between(j.seen, day) <= 31);
  return jobs.map((j) => {
    const own = j.date ? {} : fromAge(j.ageLabel, day);
    const same = known.get(identity(j));
    if (same) {
      if (j.date && !same.reposted) return j;
      return { ...j, ...pick(origin(same), own) };
    }
    const match = gone.findIndex((g) => role(g) === role(j));
    if (match < 0) return { ...j, ...own };
    const [old] = gone.splice(match, 1);
    return { ...j, ...pick(posting(old), own), reposted: true };
  });
}
