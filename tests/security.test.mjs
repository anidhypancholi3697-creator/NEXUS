import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createServer } from "../server/index.mjs";
import { createAutomations } from "../server/automations.mjs";

const token = "setup-token-1234567890";
async function start(t, env = {}, fetchImpl) {
  const server = createServer({ APP_ACCESS_TOKEN: token, ...env }, fetchImpl);
  await new Promise(r => server.listen(0, r));
  t.after(() => server.close());
  return server.address().port;
}

test("split UTF-8 bytes survive; oversize rejected", async t => {
  let sent;
  const port = await start(t, { ANTHROPIC_API_KEY: "k" }, async (_u, init) => { sent = JSON.parse(init.body); return new Response(JSON.stringify({ content: [{ type: "text", text: "ok" }] })); });
  const bytes = Buffer.from(JSON.stringify({ provider: "claude", requestId: "1", messages: [{ role: "user", content: "नमस्ते" }] }));
  const cut = bytes.indexOf(Buffer.from("न")) + 1;
  await new Promise((resolve, reject) => {
    const req = http.request({ port, path: "/api/chat", method: "POST", headers: { authorization: `Bearer ${token}` } }, res => { res.resume(); res.on("end", resolve); });
    req.on("error", reject); req.write(bytes.subarray(0, cut)); setTimeout(() => req.end(bytes.subarray(cut)), 20);
  });
  assert.equal(sent.messages[0].content, "नमस्ते");
  const big = await fetch(`http://127.0.0.1:${port}/api/auth`, { method: "POST", body: "x".repeat(5000) });
  assert.equal(big.status, 413);
});
test("rate limit is per client", async t => {
  const port = await start(t, { TRUST_PROXY: "1", RATE_LIMIT_PER_MINUTE: "2" });
  const get = ip => fetch(`http://127.0.0.1:${port}/api/providers`, { headers: { authorization: `Bearer ${token}`, "x-forwarded-for": ip } }).then(r => r.status);
  assert.deepEqual([await get("1.1.1.1"), await get("1.1.1.1"), await get("1.1.1.1"), await get("2.2.2.2")], [200, 200, 429, 200]);
});
test("daily cap survives delete and recreate", async () => {
  const a = createAutomations({ adapters: { gemini: { chat: async () => ({ text: "x" }) } }, maxRunsPerDay: 1 });
  const make = async () => {
    await a.action({ action: "create", automation: { name: "n", trigger: { type: "manual" }, steps: [{ provider: "gemini", instruction: "i" }] } });
    const { id } = a.state().automations[0];
    await a.action({ action: "run", id });
    await new Promise(r => setTimeout(r, 10));
    const status = a.state().runs[0].status;
    await a.action({ action: "delete", id });
    return status;
  };
  assert.equal(await make(), "completed");
  assert.equal(await make(), "failed");
});
