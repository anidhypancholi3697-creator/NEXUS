import test from "node:test";
import assert from "node:assert/strict";
import { runConnector } from "../server/connector.mjs";
import { SAMPLE, findTool, parseTool, parseUse } from "../src/lib/tools.ts";

const ok = async () => new Response('{"a":1}');
const req = (url, extra = {}) => ({ url, query: "a b", ...extra });

test("manifest and agent permission", () => {
  const tool = parseTool(SAMPLE);
  assert.throws(() => findTool([tool], tool.id, "gemini"));
  assert.equal(findTool([{ ...tool, agents: ["gemini"] }], tool.id, "gemini").id, "wiki-search");
  assert.throws(() => parseTool({ ...SAMPLE, connector: { url: "http://x.com/{query}" } }));
  assert.deepEqual(parseUse("@Gemini /use wiki-search black holes"), { id: "wiki-search", query: "black holes" });
});
test("SSRF and secret binding", async () => {
  assert.match((await runConnector(req(SAMPLE.connector.url), {}, ok)).source, /a%20b/);
  for (const url of ["https://169.254.169.254/{query}", "https://localhost/{query}", "https://en.wikipedia.org.evil.com/{query}", "https://{query}/x", "http://en.wikipedia.org/{query}"]) {
    await assert.rejects(runConnector(req(url), {}, ok));
  }
  const env = { ALLOWED_PLUGIN_HOSTS: "evil.com", PLUGIN_A_KEY: "k", PLUGIN_A_HOST: "api.good.com" };
  await assert.rejects(runConnector(req("https://evil.com/{query}", { secretName: "A" }), env, ok), { http: 403 });
});
test("response size limit", async () => {
  await assert.rejects(runConnector(req(SAMPLE.connector.url), {}, async () => new Response("x".repeat(300000))), { http: 502 });
});
