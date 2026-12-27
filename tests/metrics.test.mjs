import test from "node:test";
import assert from "node:assert/strict";
import { alerts, costOf, summarize, toCsv } from "../src/lib/metrics.ts";
import { ClaudeAdapter } from "../server/adapters/claude.mjs";

const c = (ms, ok = true, extra = {}) => ({ time: "2027-01-05T00:00:00Z", provider: "claude", project: "p", model: "m", ok, ms, ...extra });
const prices = { claude: { input: 1, output: 5 } };

test("stats, cost and unavailable values", () => {
  const s = summarize([c(100, true, { input: 1e6, output: 1e6 }), c(300), c(5, false, { code: "timeout" })], prices);
  assert.equal(s.avgMs, 200);
  assert.equal(s.medianMs, 200);
  assert.equal(s.cost, 6);
  assert.equal(s.unpriced, 1);
  assert.deepEqual(s.errors, { timeout: 1 });
  assert.equal(costOf(c(1, true, { input: 1, output: 1 }), {}), null);
});
test("budget alert and safe CSV", () => {
  const calls = [c(1, true, { input: 1e6, output: 0 })];
  assert.equal(alerts(calls, { prices, budget: 1 }, new Date("2027-01-20T00:00:00Z")).length, 1);
  assert.equal(alerts(calls, { prices, budget: 1 }, new Date("2027-02-20T00:00:00Z")).length, 0);
  assert.ok(toCsv([c(1, true, { project: "=HYPERLINK(1)" })]).includes("\"'=HYPERLINK(1)\""));
});
test("adapter returns provider usage", async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ content: [{ type: "text", text: "ok" }], usage: { input_tokens: 3, output_tokens: 4 } }));
  const r = await ClaudeAdapter({ apiKey: "k", fetchImpl }).chat([{ role: "user", content: "hi" }], "", "s");
  assert.deepEqual(r.usage, { input: 3, output: 4 });
});
