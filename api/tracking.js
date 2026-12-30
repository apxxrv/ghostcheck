import { coverage } from "../lib/tracking.js";
import { directory } from "../lib/directory.js";
import { gzipSync } from "node:zlib";
export default async function handler(req, res) {
  if (!["GET", "HEAD"].includes(req.method)) return res.status(405).end();
  // Logos come from the directory. Without it the board still loads, with letters instead.
  const [data, index] = await Promise.all([coverage(), directory().catch(() => null)]);
  const logos = new Map(
    index?.companies.filter((c) => c.logo).map((c) => [c.id, index.logoPrefix + c.logo]),
  );
  for (const c of [...data.companies, ...(data.followUp || [])])
    if (data.records[c.id] && logos.has(c.id)) c.logo = logos.get(c.id);
  res.setHeader(
    "Vercel-CDN-Cache-Control",
    "public,s-maxage=900,stale-while-revalidate=60",
  );
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Vary", "Accept-Encoding");
  if (/\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
    res.setHeader("Content-Encoding", "gzip");
    return res.end(gzipSync(JSON.stringify(data)));
  }
  return res.end(JSON.stringify(data));
}
