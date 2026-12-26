import test from "node:test";
import assert from "node:assert/strict";
import { runTask, validateSteps } from "../src/lib/orchestrator.ts";

const s = (id, after = [], x = {}) => ({ id, agentId: id, role: "r", instruction: "", after, status: "pending", ...x });
const task = steps => ({ id: "t", teamName: "x", request: "q", status: "Draft", steps, calls: 0, log: [], created: "" });
const run = (steps, exec, limits = {}) => runTask(task(steps), exec, { maxCalls: 10, concurrency: 2, retries: 1, ...limits }, () => {}, () => false, async () => {});

test("parallel then dependent step, with message log", async () => {
  const order = []; let active = 0, peak = 0;
  const out = await run([s("a"), s("b"), s("c", ["a", "b"])], async (id, prompt) => {
    order.push(id); peak = Math.max(peak, ++active); await Promise.resolve(); active--;
    if (id === "c") assert.ok(prompt.includes("out-a") && prompt.includes("out-b"));
    return `out-${id}`;
  });
  assert.deepEqual(order, ["a", "b", "c"]);
  assert.equal(peak, 2);
  assert.equal(out.status, "Completed");
  assert.equal(out.log.length, 2);
});
test("approval blocks until given", async () => {
  const out = await run([s("a", [], { needsApproval: true })], async () => "ok");
  assert.equal(out.status, "Waiting for Approval");
  assert.equal(out.calls, 0);
});
test("retry limit, call budget, review gate", async () => {
  const limited = async () => { throw Object.assign(new Error("429"), { code: "rate_limit" }); };
  assert.equal((await run([s("a")], limited)).calls, 2);
  assert.equal((await run([s("a"), s("b", ["a"])], async () => "ok", { maxCalls: 1 })).status, "Failed");
  const gated = await run([s("a", [], { gate: true }), s("b", ["a"])], async () => "REJECT bad");
  assert.equal(gated.steps[1].status, "pending");
});
test("loops are rejected", () => assert.notEqual(validateSteps([s("a", ["b"]), s("b", ["a"])]), ""));
