import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const hashAsync = promisify(scrypt);
const sha = s => createHash("sha256").update(String(s)).digest("hex");
const fail = (message, http = 400) => Object.assign(new Error(message), { http, code: "account" });
const DAY = 86400000;

export const ROLES = {
  owner: ["view", "ai", "automation", "users"], admin: ["view", "ai", "automation", "users"],
  developer: ["view", "ai", "automation"], member: ["view", "ai"], viewer: ["view"]
};
export const can = (role, permission) => ROLES[role]?.includes(permission) ?? false;

/** One backend = one workspace. Passwords: scrypt. Session and invite tokens are stored only as hashes. */
export function createAuth({ setupToken, file, clock = Date.now }) {
  let db = { users: [], sessions: [], invites: [], audit: [] };
  if (file) try { db = JSON.parse(readFileSync(file, "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
  const save = () => { if (!file) return; writeFileSync(file + ".tmp", JSON.stringify(db), { mode: 0o600 }); renameSync(file + ".tmp", file); };
  const log = (actor, event) => { db.audit = [{ time: new Date(clock()).toISOString(), actor, event }, ...db.audit].slice(0, 500); };
  const fails = new Map();
  const view = u => ({ id: u.id, email: u.email, name: u.name, role: u.role });
  const password = p => { if (typeof p !== "string" || p.length < 10 || p.length > 200) throw fail("Password 10 se 200 characters ka rakho."); return p; };
  const hash = async (p, salt) => (await hashAsync(p, salt, 64)).toString("hex");
  const matches = async (u, p) => timingSafeEqual(Buffer.from(await hash(String(p ?? "").slice(0, 200), u.salt), "hex"), Buffer.from(u.hash, "hex"));

  function session(token) {
    const s = db.sessions.find(x => x.hash === sha(token) && x.expires > clock());
    const u = s && db.users.find(x => x.id === s.userId);
    return u ? view(u) : null;
  }
  function open(u) {
    const token = randomBytes(32).toString("hex");
    db.sessions = [...db.sessions.filter(s => s.expires > clock()), { userId: u.id, hash: sha(token), expires: clock() + 7 * DAY }];
    return { token, user: view(u) };
  }

  async function action(body, token) {
    const { action: name } = body;
    const email = String(body.email ?? "").trim().toLowerCase();

    if (name === "register") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) throw fail("Email sahi likho.");
      const display = String(body.name ?? "").trim().slice(0, 60) || email.split("@")[0];
      const salt = randomBytes(16).toString("hex");
      const digest = await hash(password(body.password), salt);
      // Checks happen after the await so two parallel requests cannot reuse one invite.
      const code = String(body.code ?? "");
      const hasOwner = db.users.some(u => u.role === "owner");
      const invite = db.invites.find(i => i.hash === sha(code) && i.expires > clock());
      const role = !hasOwner && setupToken && sha(code) === sha(setupToken) ? "owner" : invite?.role;
      if (!role) throw fail("Invite code galat ya expire ho gaya. (Pehla account: APP_ACCESS_TOKEN.)", 403);
      if (db.users.some(u => u.email === email)) throw fail("Ye email pehle se registered hai.", 409);
      db.invites = db.invites.filter(i => i !== invite);
      const u = { id: randomUUID(), email, name: display, role, salt, hash: digest };
      db.users.push(u); log(u.id, `register:${role}`);
      const result = open(u); save(); return result;
    }
    if (name === "login") {
      const f = fails.get(email);
      if (f && f.count >= 5 && clock() - f.time < 15 * 60000) throw fail("Bahut galat koshish. 15 minute baad try karo.", 429);
      const u = db.users.find(x => x.email === email);
      if (!u || !(await matches(u, body.password))) {
        if (fails.size > 1000) fails.clear();
        fails.set(email, { count: (f && clock() - f.time < 15 * 60000 ? f.count : 0) + 1, time: clock() });
        log(u?.id ?? "unknown", "login_failed"); save();
        throw fail("Email ya password galat hai.", 401);
      }
      fails.delete(email); log(u.id, "login");
      const result = open(u); save(); return result;
    }

    const me = session(token);
    if (!me) throw fail("Login karo.", 401);
    const u = db.users.find(x => x.id === me.id);
    const manage = () => { if (!can(me.role, "users")) throw fail("Permission nahi hai.", 403); };
    const target = () => {
      manage();
      const t = db.users.find(x => x.id === body.userId);
      if (!t || t.id === me.id || t.role === "owner" || (t.role === "admin" && me.role !== "owner")) throw fail("Is user ko badalne ki permission nahi.", 403);
      return t;
    };
    const assignable = r => { if (!Object.hasOwn(ROLES, r) || r === "owner" || (r === "admin" && me.role !== "owner")) throw fail("Ye role nahi de sakte.", 403); return r; };
    let result = { ok: true };

    if (name === "me") result = { user: me, members: can(me.role, "users") ? db.users.map(view) : [], audit: can(me.role, "users") ? db.audit.slice(0, 50) : [] };
    else if (name === "logout") db.sessions = db.sessions.filter(s => s.hash !== sha(token));
    else if (name === "logout_all") db.sessions = db.sessions.filter(s => s.userId !== me.id);
    else if (name === "invite") {
      manage();
      const role = assignable(body.role);
      const code = randomBytes(9).toString("base64url");
      db.invites = [...db.invites.filter(i => i.expires > clock()), { hash: sha(code), role, expires: clock() + 2 * DAY }];
      result = { code, role };
    } else if (name === "revoke_invites") { manage(); db.invites = []; }
    else if (name === "set_role") { const t = target(); t.role = assignable(body.role); }
    else if (name === "remove") { const t = target(); db.users = db.users.filter(x => x !== t); db.sessions = db.sessions.filter(s => s.userId !== t.id); }
    else if (name === "change_password") {
      if (!(await matches(u, body.password))) throw fail("Purana password galat hai.", 401);
      u.salt = randomBytes(16).toString("hex"); u.hash = await hash(password(body.newPassword), u.salt);
      db.sessions = db.sessions.filter(s => s.userId !== me.id);
    } else if (name === "export") result = { user: me, audit: db.audit.filter(a => a.actor === me.id) };
    else if (name === "delete_account") {
      if (me.role === "owner") throw fail("Owner account delete nahi ho sakta.", 403);
      if (!(await matches(u, body.password))) throw fail("Password galat hai.", 401);
      db.users = db.users.filter(x => x.id !== me.id); db.sessions = db.sessions.filter(s => s.userId !== me.id);
    } else throw fail("Unknown action.");
    if (!["me", "export"].includes(name)) log(me.id, name);
    save();
    return result;
  }
  return { action, session };
}
