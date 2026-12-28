import { dataset, fall, currentBoard } from "../worker/index.js";
import { readFileSync, writeFileSync } from "node:fs";
const companies = [...fall().companies, ...dataset().companies];
const feeds = companies.map(c => [c.key,c.yc]);
for (const c of companies) {
  const board = c.key === 'gatherhq' ? 'gather' : c.board;
  if (board) feeds.push([c.key, 'https://api.ashbyhq.com/posting-api/job-board/'+board]);
}
const previous = JSON.parse(readFileSync("src/daily.json","utf8"));
const snapshots = [];
async function collect() {
  while(feeds.length) {
    const [co,url] = feeds.shift();
    try {
      const response = await fetch(url,{signal:AbortSignal.timeout(20000)});
      if (!response.ok) throw Error(String(response.status));
      const body = await response.text();
      const ashby = url.includes("ashbyhq");
      let jobs;
      if (ashby) {
        jobs = JSON.parse(body).jobs.filter(j=>j.isListed!==false).map(j=>({
          title:j.title, where:j.location, url:j.jobUrl, date:j.publishedAt?.slice(0,10)
        }));
      } else {
        const page = body.match(/data-page="([^"]+)"/)?.[1];
        const data = JSON.parse(page.replaceAll("&quot;",'"').replaceAll("&#39;","'").replaceAll("&amp;","&").replaceAll("&lt;","<").replaceAll("&gt;",">"));
        jobs = data.props.jobPostings.map(j=>({
          title:j.title, where:j.location, url:new URL(j.url,url).href, salary:j.salaryRange
        }));
      }
      if (jobs.some(j=>!j.title || !j.url?.startsWith(ashby?'https://jobs.ashbyhq.com/':url+'/'))) throw Error('Unexpected listing');
      snapshots.push({co,url,jobs});
      console.log(co,jobs.length);
    } catch(e) {
      console.warn(co,e.message.slice(0,64));
      const prior = previous.snapshots.find(s=>s.url===url);
      snapshots.push({co,url,jobs:prior?.jobs ?? null,checked:prior?.checked || previous.day});
    }
  }
}
await Promise.all([collect(),collect(),collect()]);
if(!snapshots.some(s=>s.jobs && !s.checked)) throw Error("No usable feeds");
const day = new Date().toISOString().slice(0,10);
const report = {day,snapshots:snapshots.sort((a,b)=>a.url.localeCompare(b.url))};
const prior = currentBoard(previous).filter(j=>j.id.startsWith("j-"));
const active = new Set(currentBoard(report).map(j=>j.id));
report.archive = prior.filter(j=>!active.has(j.id));
writeFileSync("src/daily.json",JSON.stringify(report,null,2)+"\n");
