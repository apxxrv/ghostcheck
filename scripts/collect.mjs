import { readFileSync, writeFileSync } from "node:fs";
import { collectReport } from "../lib/collect.js";
const previous = JSON.parse(readFileSync("src/daily.json", "utf8"));
const report = await collectReport(previous);
writeFileSync("src/daily.json", JSON.stringify(report, null, 2) + "\n");
console.log(
  report.day,
  report.snapshots.filter((s) => !s.checked).length,
  "successful sources",
);
