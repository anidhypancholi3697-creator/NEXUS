#!/usr/bin/env node
// stdio MCP <-> local hub. Needs NEXUS_TOKEN (agent token) in the environment.
import { createInterface } from "node:readline";
const url = (process.env.NEXUS_HUB || "http://localhost:8790") + "/mcp";
let queue = Promise.resolve();
createInterface({ input: process.stdin }).on("line", line => {
  queue = queue.then(async () => {
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    try {
      const res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${process.env.NEXUS_TOKEN}`, "content-type": "application/json" }, body: line, signal: AbortSignal.timeout(15000) });
      if (res.status === 202) return;
      const data = await res.json();
      process.stdout.write(JSON.stringify(data.jsonrpc ? data : { jsonrpc: "2.0", id: msg.id, error: { code: -32000, message: data.error?.message ?? "Hub error" } }) + "\n");
    } catch {
      if (msg.id !== undefined) process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code: -32000, message: "Hub se connection nahi. server.mjs chalu hai?" } }) + "\n");
    }
  });
});
