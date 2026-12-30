import { scan } from "../../lib/tracking.js";
import { saveLedger } from "../../lib/ledger.js";

// With the 13 UTC refresh, these two light hours save the permanent record three times a day.
// Each company is checked once a day, so one missed save never loses a check.
const saves = new Set([9, 21]);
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
  const slot = Number(req.query.slot);
  const result = await scan(slot);
  if (saves.has(slot))
    result.ledger = await saveLedger().catch((error) => {
      console.error("Could not save the permanent record", error.message);
      return null;
    });
  return res
    .status(result.successful === result.scheduled && result.ledger !== null ? 200 : 503)
    .json(result);
}
