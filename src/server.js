export function html() {
  return (
    layout[0] +
    feed.toString() +
    "; const links=" +
    JSON.stringify(links) +
    "; " +
    dataset.toString() +
    " " +
    fall.toString() +
    " (" +
    client.toString() +
    ")();" +
    layout[1]
  );
}
export { dataset, fall };
export default {
  async fetch(request) {
    const { pathname: path } = new URL(request.url);
    if (!["GET", "HEAD"].includes(request.method))
      return new Response("Method not allowed", { status: 405 });
    if (path.startsWith("/api/board/")) return feed(path.slice(11));
    if (path !== "/" && path !== "/index.html")
      return new Response("Not found", { status: 404 });
    return new Response(request.method === "HEAD" ? null : html(), {
      headers: {
        "Content-Type": "text/html;charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });
  },
};
