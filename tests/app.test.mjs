import test from "node:test";
import assert from "node:assert/strict";
import { route } from "../src/lib/routing.ts";
import { buildContext } from "../src/lib/context.ts";
import { validatePlugin } from "../src/lib/plugins.ts";

const agents = [{ id: "gemini", name: "Gemini" }, { id: "chatgpt", name: "ChatGPT" }, { id: "claude", name: "Claude" }];
const msg = (id, author, text, extra = {}) => ({ id, author, text, time: "", ...extra });

test("routing: only mentioned agents", () => {
  assert.deepEqual(route("@Gemini explain AI", agents).targets, ["gemini"]);
  assert.deepEqual(route("@Claude same topic", agents).targets, ["claude"]);
  assert.deepEqual(route("@openai hi", agents).targets, ["chatgpt"]);
  assert.deepEqual(route("hello all", agents).targets, []);
  assert.deepEqual(route("mail a@claude.ai", agents).targets, []);
  assert.deepEqual(route("@Nobody hi", agents).unknown, ["Nobody"]);
  assert.equal(route("/private @Claude secret", agents).private, true);
});

test("context: private messages, system notes, duplicates", () => {
  const list = [
    msg("1", "you", "public"), msg("1", "you", "public"), msg("2", "system", "notice"),
    msg("3", "you", "secret", { visibility: "direct", recipients: ["claude"] })
  ];
  assert.ok(!JSON.stringify(buildContext("gemini", list)).includes("secret"));
  assert.ok(JSON.stringify(buildContext("claude", list)).includes("secret"));
  assert.equal(JSON.stringify(buildContext("claude", list)).split("public").length - 1, 1);
  assert.ok(!JSON.stringify(buildContext("claude", list)).includes("notice"));
});

test("context: limit keeps newest and digests older", () => {
  const list = Array.from({ length: 30 }, (_, i) => msg(String(i), i % 2 ? "claude" : "you", `m${i}`));
  const turns = buildContext("claude", list, { maxMessages: 4, maxChars: 1000, digestChars: 200 });
  assert.equal(turns[0].role, "user");
  assert.match(turns[0].content, /Earlier conversation/);
  assert.equal(turns.at(-1).content, "m29");
});

test("plugin manifest validation", () => {
  const ok = { schemaVersion: 1, id: "a.b", name: "n", version: "1", provider: "p", description: "d", capabilities: [], script: "evil()" };
  assert.equal(validatePlugin(ok).script, undefined);
  assert.throws(() => validatePlugin({ ...ok, id: "Bad Id" }));
  assert.throws(() => validatePlugin({ ...ok, schemaVersion: 2 }));
  assert.throws(() => validatePlugin({ ...ok, permissions: ["read:api-keys"] }));
});
