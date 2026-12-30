import worker, { html, daily } from "../worker/index.js";
import { reports, withArchive } from "../lib/archive.js";
import { insights } from "../lib/insights.js";
export default async function handler(req, res) {
  if (!["GET", "HEAD"].includes(req.method)) return res.status(405).end();
  if (req.query.board) {
    const path = "/api/board/" + encodeURIComponent(req.query.board);
    const response = await worker.fetch(
      new Request("https://local.invalid" + path),
    );
    return res
      .status(response.status)
      .setHeader("Content-Type", "application/json")
      .send(await response.text());
  }
  let body;
  const today = new Date().toISOString().slice(0, 10);
  try {
    body = await withArchive((db) => {
      const history = reports(db);
      return html(
        history.at(-1),
        insights(history),
        req.query.view === "insights",
        today,
      );
    });
    res.setHeader(
      "Vercel-CDN-Cache-Control",
      "public,s-maxage=600,stale-while-revalidate=90",
    );
  } catch (error) {
    console.error("Could not load job history", error.name);
    body = html(daily, undefined, false, today);
    res.setHeader("Cache-Control", "no-store");
  }
  return res.setHeader("Content-Type", "text/html; charset=utf-8").send(body);
}
