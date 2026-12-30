// Read-only access to the job data.
// As an MCP server (how Claude and Codex call outside tools): node query.mjs FILE
// For one query: node query.mjs FILE --once "SELECT ..."
import { DatabaseSync } from "node:sqlite";
import { createInterface } from "node:readline";

const [file, once, sql] = process.argv.slice(2);
const db = new DatabaseSync(file, { readOnly: true });

function query(text, limit = 100) {
  if (!/^\s*(select|with)\b/i.test(text)) throw Error("Only SELECT queries are allowed.");
  const rows = [];
  for (const row of db.prepare(text).iterate()) if (rows.push(row) >= limit) break;
  return rows;
}

if (once) {
  process.stdout.write(JSON.stringify(query(sql, 2000)));
} else {
  const tool = {
    name: "query",
    description: "Run one read-only SQLite SELECT on the job data. Returns up to 100 rows as JSON.",
    inputSchema: { type: "object", properties: { sql: { type: "string" } }, required: ["sql"], additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  };
  const answer = (m) => {
    if (m.method === "initialize")
      return { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "jobs", version: "1.0.0" } };
    if (m.method === "tools/list") return { tools: [tool] };
    if (m.method === "ping") return {};
    if (m.method === "tools/call") {
      try {
        return { content: [{ type: "text", text: JSON.stringify(query(m.params.arguments.sql)) }] };
      } catch (e) {
        return { isError: true, content: [{ type: "text", text: e.message }] };
      }
    }
  };
  createInterface({ input: process.stdin }).on("line", (line) => {
    const m = JSON.parse(line);
    if (m.id === undefined) return;
    const result = answer(m);
    console.log(JSON.stringify({ jsonrpc: "2.0", id: m.id, ...(result ? { result } : { error: { code: -32601, message: "Unknown method" } }) }));
  });
}
