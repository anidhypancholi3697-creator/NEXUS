import test from "node:test";
import assert from "node:assert/strict";
import { createAuth } from "../server/auth.mjs";
import { createServer } from "../server/index.mjs";

const setupToken = "setup-token-1234567890";
const user = (email, code, password = "password-123456") => ({ action: "register", email, code, password });

test("register, invite, roles, escalation, sessions", async () => {
  const auth = createAuth({ setupToken });
  await assert.rejects(auth.action(user("x@a.com", "bad")), { http: 403 });
  const owner = await auth.action(user("o@a.com", setupToken));
  assert.equal(owner.user.role, "owner");
  await assert.rejects(auth.action(user("second@a.com", setupToken)), { http: 403 });
  const { code } = await auth.action({ action: "invite", role: "admin" }, owner.token);
  const admin = await auth.action(user("ad@a.com", code));
  await assert.rejects(auth.action(user("again@a.com", code)), { http: 403 });
  await assert.rejects(auth.action({ action: "invite", role: "admin" }, admin.token), { http: 403 });
  await assert.rejects(auth.action({ action: "set_role", userId: owner.user.id, role: "viewer" }, admin.token), { http: 403 });
  await assert.rejects(auth.action({ action: "login", email: "o@a.com", password: "wrong-password" }), { http: 401 });
  await auth.action({ action: "logout" }, admin.token);
  assert.equal(auth.session(admin.token), null);
});
test("login lockout", async () => {
  const auth = createAuth({ setupToken });
  const attempt = () => auth.action({ action: "login", email: "n@a.com", password: "nope" });
  for (let i = 0; i < 5; i++) await assert.rejects(attempt(), { http: 401 });
  await assert.rejects(attempt(), { http: 429 });
});
test("backend enforces role on API routes", async t => {
  const server = createServer({ APP_ACCESS_TOKEN: setupToken });
  await new Promise(r => server.listen(0, r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, token = "none") => fetch(base + path, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const owner = await (await post("/api/auth", user("o@a.com", setupToken))).json();
  const { code } = await (await post("/api/auth", { action: "invite", role: "viewer" }, owner.token)).json();
  const viewer = await (await post("/api/auth", user("v@a.com", code))).json();
  assert.equal((await post("/api/test", { provider: "claude" }, viewer.token)).status, 403);
  assert.equal((await post("/api/automations", {}, viewer.token)).status, 403);
  assert.equal((await fetch(base + "/api/providers", { headers: { authorization: `Bearer ${viewer.token}` } })).status, 200);
  assert.equal((await post("/api/test", { provider: "claude" })).status, 401);
});
