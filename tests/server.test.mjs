import test from "node:test";
import assert from "node:assert/strict";
import { GeminiAdapter } from "../server/adapters/gemini.mjs";
import { OpenAIAdapter } from "../server/adapters/openai.mjs";
import { ClaudeAdapter } from "../server/adapters/claude.mjs";
import { createServer } from "../server/index.mjs";

const reply = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });
const history = [{ role: "user", content: "hi" }];
const samples = [
  [GeminiAdapter, { candidates: [{ content: { parts: [{ text: "ok" }] } }] }, "x-goog-api-key"],
  [OpenAIAdapter, { output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: "ok" }] }] }, "authorization"],
  [ClaudeAdapter, { content: [{ type: "text", text: "ok" }] }, "x-api-key"]
];

test("adapters: auth header and response parsing", async () => {
  for (const [Adapter, body, header] of samples) {
    let sent;
    const fetchImpl = async (url, init) => { sent = { url, init }; return reply(body)(); };
    const out = await Adapter({ apiKey: "k", fetchImpl }).chat(history, "", "sys");
    assert.equal(out.text, "ok");
    assert.ok(sent.init.headers[header].includes("k"));
    assert.ok(!sent.url.includes("key="));
  }
});

test("adapters: errors", async () => {
  const run = (fetchImpl, model = "") => ClaudeAdapter({ apiKey: "k", fetchImpl }).chat(history, model, "s");
  for (const [status, code] of [[401, "invalid_key"], [403, "auth_failed"], [429, "rate_limit"], [404, "unsupported_model"], [500, "unavailable"]]) {
    await assert.rejects(run(reply({}, status)), { code });
  }
  await assert.rejects(run(async () => { throw new TypeError("offline"); }), { code: "unavailable" });
  await assert.rejects(run(async () => { throw new DOMException("t", "TimeoutError"); }), { code: "timeout" });
  await assert.rejects(run(reply({ content: [] })), { code: "empty_response" });
  await assert.rejects(run(reply({}), "../../x"), { code: "unsupported_model" });
  await assert.rejects(ClaudeAdapter({}).test(), { code: "config_required" });
});

test("server: token, configuration, chat, duplicate, no key leak", async t => {
  const token = "test-token-1234567890";
  const server = createServer({ APP_ACCESS_TOKEN: token, ANTHROPIC_API_KEY: "sk-secret" }, reply({ content: [{ type: "text", text: "yo" }] }));
  await new Promise(r => server.listen(0, r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const req = async (path, body, auth = token) => {
    const r = await fetch(base + path, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${auth}` }, body: body && JSON.stringify(body) });
    return { status: r.status, text: await r.text() };
  };
  assert.equal((await req("/api/providers", null, "wrong")).status, 401);
  const list = await req("/api/providers");
  assert.ok(!list.text.includes("sk-secret"));
  assert.equal(JSON.parse(list.text).providers.gemini.configured, false);
  const chat = { provider: "claude", messages: history, requestId: "r1" };
  assert.equal((await req("/api/chat", chat)).status, 200);
  assert.equal((await req("/api/chat", chat)).status, 409);
  assert.equal((await req("/api/chat", { ...chat, provider: "gemini", requestId: "r2" })).status, 503);
  assert.equal((await req("/api/chat", { ...chat, provider: "__proto__" })).status, 400);
});
