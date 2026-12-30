// YC and Ashby sometimes syndicate the same role. Retain both raw observations.
export function currentBoard(report) {
  const original = [...fall().jobs, ...dataset().jobs];
  const jobs = [];
  const known = [...original,...(report.archive || [])];
  const seen = new Set();
  const slug = s => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
  const key = j => j.co + ":" + slug(j.title);
  const primary = new Set();
  const sources = [...report.snapshots].sort((a,b)=>Number(a.url.includes("ashbyhq"))-Number(b.url.includes("ashbyhq")));
  for (const source of sources) {
    const {co, url, jobs: rows} = source;
    const board = url.includes("ashbyhq");
    const previous = known.filter(j=>j.co===co && j.url.includes("ycombinator.com")!==board);
    for (const row of rows ?? previous.filter(j=>!j.archived)) {
      const item = {...row,co};
      if (board && primary.has(key(item))) continue;
      if (!board) primary.add(key(item));
      const old = previous.find(j=>(!board && j.url.split("/").pop().split("-")[0]===row.url.split("/").pop().split("-")[0]) ||
        (j.url===row.url && (!board || key(j)===key(item))) ||
        (board && j.url.endsWith("/"+row.url.split("/").pop()))) ||
        (board && previous.find(j=>key(j)===key(item)&&!seen.has(j.id)));
      const id = old?.id || "j-"+co+"-"+(board ? row.url.split("/").pop() : row.url.split("/").pop().split("-")[0]);
      if (seen.has(id)) continue;
      seen.add(id);
      jobs.push({...old,...item,id,archived:false,source:board ? row.url : old?.source,date:row.date || old?.date || null,
        checked:source.checked || report.day});
    }
  }
  return [...jobs,...known.filter(j=>!seen.has(j.id)).map(j=>({...j,archived:true}))];
}

export async function record(db,report) {
  await db.prepare("CREATE TABLE IF NOT EXISTS job_history (day TEXT, company TEXT, source TEXT, listings TEXT, PRIMARY KEY(day,company,source))").run();
  const status = await db.prepare("SELECT count(listings) AS total FROM job_history WHERE day=?").bind(report.day).all();
  if (status.results[0].total === report.snapshots.length) return;
  const query = db.prepare("INSERT INTO job_history VALUES (?, ?, ?, ?) ON CONFLICT(day,company,source) DO UPDATE SET listings=excluded.listings WHERE job_history.listings IS NULL");
  const baseline = [...fall().jobs,...dataset().jobs];
  const writes = [...new Set(baseline.map(j=>j.co))].map(co=>
    query.bind("2026-12-23",co,"original",JSON.stringify(baseline.filter(j=>j.co===co))));
  for (const s of report.snapshots) {
    writes.push(query.bind(report.day,s.co,s.url,s.checked || !s.jobs ? null : JSON.stringify(s.jobs)));
  }
  await db.batch(writes);
}
