import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { manifest, merge } from "../lib/tracking.js";

const [directoryFile, sampleFile] = process.argv.slice(2);
const directory = manifest(JSON.parse(readFileSync(directoryFile)));
let summary = { companies: [], records: {} };
const samples = new Map();
for (const line of readFileSync(sampleFile, "utf8").trim().split("\n")) {
  const s = JSON.parse(line);
  if (!s.jobs) continue;
  if (!samples.has(s.day)) samples.set(s.day, new Map());
  samples.get(s.day).set(s.id, s);
}
for (const [day, records] of [...samples].sort())
  summary = merge(summary, directory, records, day);
if (!Object.keys(summary.records).length) throw Error("Empty baseline");
writeFileSync("lib/baseline.gz", gzipSync(JSON.stringify(summary)));
console.log(directory.companies.length, Object.keys(summary.records).length);
