import { scan } from "../../lib/tracking.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (
    req.method !== "GET" ||
    !process.env.CRON_SECRET ||
    req.headers.authorization !== "Bearer " + process.env.CRON_SECRET
  )
    return res.status(401).end();
  if (!/^(?:[0-9]|1[0-9]|2[0-3])$/.test(String(req.query.slot)))
    return res.status(400).end();
  const result = await scan(Number(req.query.slot));
  return res
    .status(result.successful === result.scheduled ? 200 : 503)
    .json(result);
}
