import { directory } from "../lib/directory.js";

export default async function handler(req, res) {
  if (!["GET", "HEAD"].includes(req.method)) return res.status(405).end();
  try {
    const index = await directory();
    res.setHeader(
      "Vercel-CDN-Cache-Control",
      "public,s-maxage=1800,stale-while-revalidate=60",
    );
    return res.json(index);
  } catch (error) {
    console.error("Company index unavailable", error.name);
    return res.status(503).json({ error: "Company index unavailable" });
  }
}
