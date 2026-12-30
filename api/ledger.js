// Totals from the permanent record. The daily GitHub check reads this to confirm it is still growing.
import { read } from "../lib/tracking.js";

export default async function handler(req, res) {
  if (!["GET", "HEAD"].includes(req.method)) return res.status(405).end();
  const { data } = await read("ledger");
  if (!data) return res.status(503).json({ error: "No record saved yet" });
  res.setHeader("Vercel-CDN-Cache-Control", "public,s-maxage=900,stale-while-revalidate=60");
  return res.json(data);
}
