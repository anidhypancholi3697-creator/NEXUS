import test from "node:test";
import assert from "node:assert/strict";
import { createAutomations, nextRun, validate } from "../server/automations.mjs";

const flush = () => new Promise(r => setTimeout(r, 10));
const adapters = { gemini: { chat: async () => ({ text: "A" }) }, claude: { chat: async m => ({ text: "B:" + m[0].content.includes("A") }) } };
const auto = (trigger, approval = false) => ({ name: "x", approval, trigger, steps: [{ provider: "gemini", instruction: "one" }, { provider: "claude", instruction: "two" }] });

test("daily time with India offset", () => {
  const now = Date.UTC(2027, 0, 1, 0, 0);
  assert.equal(nextRun({ type: "daily", time: "09:00", tzOffset: 330 }, now), Date.UTC(2027, 0, 1, 3, 30));
  assert.equal(nextRun({ type: "daily", time: "05:00", tzOffset: 330 }, now), Date.UTC(2027, 0, 1, 23, 30));
  assert.throws(() => validate(auto({ type: "interval", minutes: 1 }), now));
});
test("schedule runs once, sequential steps", async () => {
  let now = 1000;
  const a = createAutomations({ adapters, clock: () => now });
  await a.action({ action: "create", automation: auto({ type: "interval", minutes: 15 }) });
  now += 3600000; a.tick(); a.tick(); await flush();
  const { runs } = a.state();
  assert.equal(runs.length, 1);
  assert.equal(runs[0].status, "completed");
  assert.equal(runs[0].outputs[1].text, "B:true");
});
test("approval, webhook secret, daily cap", async () => {
  const a = createAutomations({ adapters, maxRunsPerDay: 0 });
  await a.action({ action: "create", automation: auto({ type: "manual" }, true) });
  const [item] = a.state().automations;
  assert.equal(a.hook(item.id, "wrong"), 401);
  assert.equal(a.hook(item.id, item.hookSecret), 202);
  assert.equal(a.hook(item.id, item.hookSecret), 409);
  const run = a.state().runs[0];
  assert.equal(run.status, "approval");
  await a.action({ action: "approve", id: run.id }); await flush();
  assert.equal(a.state().runs[0].status, "failed");
});
