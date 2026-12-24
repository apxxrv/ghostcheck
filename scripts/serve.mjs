import http from "node:http";
import worker from "../worker/index.js";
const port = Number(process.env.PORT || 4173);
const root = "http://127.0.0.1:" + port;
http
  .createServer(async (req, res) => {
    try {
      const r = await worker.fetch(
        new Request(new URL(req.url, root), { method: req.method }),
      );
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch {
      res.writeHead(400);
      res.end("Invalid request");
    }
  })
  .listen(port, "127.0.0.1", () => console.log(root));
