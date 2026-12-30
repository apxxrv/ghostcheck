import { get, put } from "@vercel/blob";
import { gzipSync, gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { checkBoards } from "./yc.js";
import { advance, startLog } from "./log.js";
import { carryDates } from "./dates.js";
import { daily } from "../worker/index.js";
import { directory, refreshDirectory } from "./directory.js";

export const root = "snapshots/coverage-v1/";
const original = new Set(daily.snapshots.map((s) => s.co));
const date = () => new Date().toISOString().slice(0, 10);
const key = (j) => j.url.split("/").pop().split("-")[0];
export const slotOf = (c) => (c.id % 23) + (c.id % 23 >= 13 ? 1 : 0);

export async function read(name) {
  const result = await get(root + name + ".gz", {
    access: "private",
    useCache: false,
  });
  if (!result) return {};
  const buffer = Buffer.from(await new Response(result.stream).arrayBuffer());
  return { data: JSON.parse(gunzipSync(buffer)), etag: result.blob.etag };
}
export function write(name, value, etag) {
  return put(root + name + ".gz", gzipSync(JSON.stringify(value)), {
    access: "private",
    contentType: "application/gzip",
    addRandomSuffix: false,
    ...(etag ? { allowOverwrite: true, ifMatch: etag } : {}),
  });
}
export function manifest({ updated, companies }) {
  return {
    updated,
    companies: companies
      .filter((c) => c.hiring)
      .map(({ id, slug, name, batch, team, industry, description }) => ({
        id,
        slug,
        name,
        batch,
        team,
        industry,
        description,
      })),
  };
}

export async function syncTargets() {
  const old = await read("targets");
  const next = manifest(await directory());
  if (!old.data || next.updated > old.data.updated)
    await write("targets", next, old.etag);
  return next;
}

export function observe(prev, result, day) {
  if (!result.jobs) return { ...prev, attempt: day, failed: true };
  const prior = new Map((prev?.jobs || []).map((j) => [key(j), j]));
  const before = [
    ...(prev?.closed || []).map((j) => ({ ...j, seen: j.seen || j.closed })),
    ...(prev?.jobs || []).map((j) => ({ ...j, seen: prev.checked })),
  ];
  const jobs = carryDates(result.jobs, before, day).map((j) => ({
    ...j,
    first: prior.get(key(j))?.first || day,
  }));
  const log = prev?.checked
    ? advance(prev.log || startLog(prev.checked), prev.jobs, result.jobs, prev.checked, day)
    : startLog(day);
  // Preserve the last successful comparison across retries. A first scan is a baseline.
  if (!prev?.checked || prev.checked === day)
    return {
      jobs,
      checked: day,
      attempt: day,
      delta: prev?.delta,
      closed: prev?.closed,
      log,
    };
  const ids = new Set(jobs.map(key));
  const removed = prev.jobs.filter((j) => !ids.has(key(j)));
  const renamed = jobs
    .filter((j) => prior.has(key(j)) && prior.get(key(j)).title !== j.title)
    .map((job) => ({ previous: prior.get(key(job)), job }));
  const added = jobs.filter((j) => !prior.has(key(j)));
  const closed = [
    ...(prev.closed || []),
    ...removed.map((j) => ({ ...j, closed: day, seen: prev.checked })),
  ].filter(
    (j) =>
      !ids.has(key(j)) &&
      Date.parse(day) - Date.parse(j.closed) <= 31 * 86400000,
  );
  return {
    jobs,
    checked: day,
    attempt: day,
    closed,
    log,
    delta: {
      start: prev.checked,
      end: day,
      from: prior.size,
      to: jobs.length,
      added,
      removed,
      renamed,
    },
  };
}

function initial() {
  return JSON.parse(
    gunzipSync(readFileSync(new URL("./baseline.gz", import.meta.url))),
  );
}
export async function coverage() {
  return (await read("current")).data || initial();
}

// When a hiring flag switches off, give the board a week of follow-up
// checks. Only the board itself can confirm that a listing disappeared.
export function followUp(prev, targets, day) {
  const active = new Set(targets.companies.map((c) => c.id));
  const slugs = new Set(targets.companies.map((c) => c.slug));
  return [...prev.companies, ...(prev.followUp || [])]
    .filter(
      (c) =>
        !active.has(c.id) &&
        !slugs.has(c.slug) &&
        !original.has(c.slug) &&
        prev.records[c.id]?.checked &&
        (!c.left || Date.parse(day) - Date.parse(c.left) < 7 * 86400000),
    )
    .map((c) => ({ ...c, left: c.left || day }));
}
export function merge(prev, targets, results, day) {
  const records = {};
  const follow = followUp(prev, targets, day);
  for (const c of [...targets.companies, ...follow]) {
    const last = prev.records[c.id];
    const before = last?.slug === c.slug ? last : undefined;
    const result = results.get(c.id);
    if (result?.slug === c.slug)
      records[c.id] = { slug: c.slug, ...observe(before, result, day) };
    else if (before) records[c.id] = before;
  }
  const worked = [...results.values()].some((r) => r.jobs);
  return {
    updated: targets.updated,
    day: !worked || prev.day > day ? prev.day : day,
    companies: targets.companies,
    followUp: follow,
    records,
  };
}

// The last scan of the day also takes any hiring company that has no good check yet, whatever its hour.
export const lastSlot = 23;
export function queueFor(prev, targets, slot, day) {
  const known = (c) => prev.records[c.id]?.checked && prev.records[c.id].slug === c.slug;
  return [...targets.companies, ...followUp(prev, targets, day)]
    .filter(
      (c) =>
        !original.has(c.slug) &&
        (slotOf(c) === slot || (slot === lastSlot && !known(c))) &&
        !(known(c) && prev.records[c.id].checked === day),
    )
    .sort((a, b) =>
      (prev.records[a.id]?.attempt || "").localeCompare(
        prev.records[b.id]?.attempt || "",
      ),
    );
}

// A failed directory download must not stop the scan, so it falls back to the saved list.
async function findNew() {
  try {
    await refreshDirectory();
    return await syncTargets();
  } catch (error) {
    console.error("Could not look for new companies", error.message);
  }
}

export async function scan(slot) {
  const deadline = Date.now() + 273000;
  const day = date();
  const targets =
    (slot === lastSlot && (await findNew())) ||
    (await read("targets")).data ||
    (await syncTargets());
  let current = await read("current");
  const prev = current.data || initial();
  const queue = queueFor(prev, targets, slot, day);
  const results = new Map();
  const { stopped } = await checkBoards(
    queue,
    (c, r) => results.set(c.id, { ...r, slug: c.slug }),
    { pace: 3150, deadline },
  );
  // Concurrent edge-of-hour runs merge against the newest snapshot on ETag conflict.
  for (let retry = 0; ; retry++) {
    const latest = current.data || prev;
    const next = merge(
      latest,
      latest.updated > targets.updated ? latest : targets,
      results,
      day,
    );
    try {
      await write("current", next, current.etag);
    } catch (error) {
      if (retry >= 2) throw error;
      current = await read("current");
      continue;
    }
    if (slot === lastSlot) {
      const name = "daily/" + day;
      const prior = await read(name);
      if (!prior.data) await write(name, next);
    }
    break;
  }
  const successful = [...results.values()].filter((r) => r.jobs).length;
  return {
    slot,
    day,
    scheduled: queue.length,
    attempted: results.size,
    successful,
    stopped,
  };
}
