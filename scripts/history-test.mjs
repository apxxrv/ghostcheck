import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker, {daily,currentBoard,html} from "../worker/index.js";
const sql = new DatabaseSync(":memory:");
const DB = {
  prepare(statement) {
    const stmt = sql.prepare(statement);
    return {
      bind(...values) { return {run:()=>stmt.run(...values),all:()=>({results:stmt.all(...values)})}; },
      run:()=>stmt.run(), all:()=>({results:stmt.all()})
    };
  },
  batch: statements=>statements.map(s=>s.run())
};
const api = async path => (await worker.fetch(new Request("https://example.org/api/history"+path),{DB})).json();
await api("");
const summary = await api("");
assert.equal(summary.length,2);
assert.equal(summary[1].listings,96);
assert.equal(summary[0].sources,30);
assert.equal((await api("?day="+daily.day)).length,30);
const jobs=currentBoard(daily);
assert.equal(new Set(jobs.map(j=>j.id)).size,jobs.length);
const code=html(daily).split("<script>")[1].split("</script>")[0]
  .replace(/init\(\);?\s*}\)\(/,"init(); return {detail,get:()=>jobs}})(")
  .replace(" (function client"," return (function client");
const mock=()=>({innerHTML:"",insertAdjacentHTML(){},focus(){},scrollIntoView(){},addEventListener(){},showModal(){},close(){},classList:{add(){},remove(){}}});
const app=new Function("document","localStorage",code)({querySelector:mock,addEventListener(){},getElementById:mock},{getItem:()=>null});
assert.equal(app.get().length,jobs.filter(j=>!j.archived).length);
for(const j of app.get()) app.detail(j.id);
console.log(summary,app.get().length,"active listings");
