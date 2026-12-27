import test from "node:test";
import assert from "node:assert/strict";
import { nextProvider, thread } from "../src/lib/failover.ts";
import { createHub } from "../desktop-server/hub.mjs";

test("switching and separate threads", () => {
  const all = ["gemini", "chatgpt", "claude"];
  assert.equal(nextProvider("rate_limit", ["gemini"], all, false), "chatgpt");
  assert.equal(nextProvider("rate_limit", all, all, false), null);
  assert.equal(nextProvider("rate_limit", ["gemini"], all, true), null);
  assert.equal(nextProvider("bad_request", ["gemini"], all, false), null);
  const m = [{ author: "you", recipients: ["gemini"] }, { author: "gemini" }, { author: "claude" }];
  assert.equal(thread(m, "gemini").length, 2);
});
test("pairing: one-time, expiry, limited rights, revoke", () => {
  let now = 1;
  const hub = createHub({ ownerToken: "o", clock: () => now });
  let { code } = hub.run("o", "pair_code");
  assert.throws(() => hub.pair({ code: "WRONG" }), { http: 401 });
  const { token } = hub.pair({ code, device: "tab" });
  assert.throws(() => hub.pair({ code }), { http: 401 });
  assert.equal(hub.run(token, "state").memory, undefined);
  assert.throws(() => hub.run(token, "add_agent", { name: "evil" }), { http: 403 });
  hub.run("o", "revoke_device", { id: hub.run("o", "state").devices[0].id });
  assert.throws(() => hub.run(token, "state"), { http: 401 });
  ({ code } = hub.run("o", "pair_code"));
  now += 6 * 60000;
  assert.throws(() => hub.pair({ code }), { http: 401 });
});
