// "today" is set on the live site only. It lets old checks expire, which the bundled sample never does.
export function html(report, insights, openInsights=false, today) {
  const seen = {};
  for (const s of report?.snapshots || []) {
    const on = s.checked || report.day;
    if (s.jobs && !(seen[s.co] > on)) seen[s.co] = on;
  }
  const board = report ? {insights, openInsights,day:report.day, today, seen, jobs:currentBoard(report),
    boards:insights ? report.snapshots.filter(s=>s.url.startsWith("https://www.ycombinator.com/companies/")):undefined,
    failures:report.snapshots.filter(s=>!s.jobs || s.checked).map(s=>s.co)} : null;
  return (
    layout[0] +
    roughDays.toString() +
    "; const links=" +
    JSON.stringify(links) +
    "; " +
    dataset.toString() +
    " " +
    fall.toString() +
    " (" +
    client.toString() +
    ")(" + (board ? JSON.stringify(board) : "").replaceAll("<", "\\u003c") + ");" +
    layout[1]
  );
}
export { dataset, fall, roughDays };
export default {
  async fetch(request, env) {
    const { pathname: path } = new URL(request.url);
    if (!["GET", "HEAD"].includes(request.method))
      return new Response("Method not allowed", { status: 405 });
    if (path.startsWith("/api/board/")) return feed(path.slice(11));
    if (path === "/api/history") {
      if (!env?.DB) return new Response("Database unavailable", {status:503});
      await record(env.DB,daily);
      const day = new URL(request.url).searchParams.get("day");
      const result = day
        ? await env.DB.prepare("SELECT company,source,listings FROM job_history WHERE day=?").bind(day).all()
        : await env.DB.prepare("SELECT day,count(*) sources,count(listings) successful,sum(json_array_length(listings)) listings FROM job_history GROUP BY day ORDER BY day DESC").all();
      return Response.json(result.results.map(row=>day?{...row,listings:JSON.parse(row.listings)}:row));
    }
    if (path !== "/" && path !== "/index.html")
      return new Response("Not found", { status: 404 });
    if (env?.DB) {
      try { await record(env.DB,daily); }
      catch (error) { console.error("History write failed",error.message); }
    }
    return new Response(request.method === "HEAD" ? null : html(daily), {
      headers: {
        "Content-Type": "text/html;charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });
  },
};
