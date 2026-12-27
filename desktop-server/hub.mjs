import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { createHash, randomBytes, randomUUID } from "node:crypto";

const sha = s => createHash("sha256").update(String(s)).digest("hex");
export const fail = (message, http = 400) => Object.assign(new Error(message), { http });
const DAY = 86400000;
const text = (v, max = 8000) => { if (typeof v !== "string" || !v.trim() || v.length > max) throw fail(`Text 1 se ${max} characters ka ho.`); return v.trim(); };

export function createHub({ ownerToken, file, clock = Date.now }) {
  let db = { agents: [], tasks: [], memory: [], audit: [], devices: [] };
  let pairing = null; // one active code, memory only
  if (file) try { db = { devices: [], ...JSON.parse(readFileSync(file, "utf8")) }; } catch (e) { if (e.code !== "ENOENT") throw e; }
  const save = () => { if (!file) return; writeFileSync(file + ".tmp", JSON.stringify(db), { mode: 0o600 }); renameSync(file + ".tmp", file); };
  const log = (actor, event) => { db.audit = [{ time: new Date(clock()).toISOString(), actor, event }, ...db.audit].slice(0, 500); };

  function auth(token) {
    if (ownerToken && sha(token) === sha(ownerToken)) return { owner: true, name: "user" };
    const d = db.devices.find(x => x.hash === sha(token) && x.expires > clock());
    if (d) return { device: true, name: d.name };
    const a = db.agents.find(x => x.hash === sha(token) && x.expires > clock());
    if (!a) throw fail("Token galat ya expire.", 401);
    a.lastSeen = clock();
    return a;
  }
  const publicAgent = ({ hash, ...a }) => ({ ...a, online: clock() - (a.lastSeen ?? 0) < 120000 });
  const expire = () => db.tasks.forEach(t => { if (t.status === "pending" && clock() - t.created > DAY) t.status = "timeout"; });

  /** Only @mentioned agents (or @all) receive a task; otherwise only the default agent, if one is set. */
  function route(message, project) {
    const names = [...message.matchAll(/(?<=^|\s)@([\w-]+)/g)].map(m => m[1].toLowerCase());
    const members = db.agents.filter(a => a.projects.includes(project));
    if (!names.length) return members.filter(a => a.isDefault);
    return members.filter(a => names.includes("all") || names.includes(a.name.toLowerCase()) || a.groups.some(g => names.includes(g)));
  }

  /** Exchanges a short-lived, one-time code for a revocable device token. */
  function pair({ code, device }) {
    if (!pairing || pairing.expires < clock() || pairing.tries >= 5) throw fail("Pairing code expire. Naya banao.", 401);
    if (sha(String(code).toUpperCase()) !== pairing.hash) { pairing.tries++; throw fail("Pairing code galat.", 401); }
    pairing = null;
    const token = randomBytes(24).toString("hex");
    db.devices.push({ id: randomUUID(), name: String(device || "Device").slice(0, 30), hash: sha(token), expires: clock() + 30 * DAY });
    log("pairing", "device_paired"); save();
    return { token };
  }

  const owner = {
    pair_code() {
      const code = randomBytes(5).toString("hex").toUpperCase();
      pairing = { hash: sha(code), expires: clock() + 5 * 60000, tries: 0 };
      return { code };
    },
    revoke_device({ id }) { db.devices = db.devices.filter(d => d.id !== id); return {}; },
    add_agent({ name, platform, projects, groups, canSuggest, isDefault }) {
      if (!/^[\w-]{2,30}$/.test(name ?? "") || name.toLowerCase() === "all") throw fail("Agent naam: 2-30 letters/numbers.");
      if (db.agents.some(a => a.name.toLowerCase() === name.toLowerCase())) throw fail("Ye naam pehle se hai.", 409);
      const token = randomBytes(24).toString("hex");
      const list = v => (Array.isArray(v) ? v : []).filter(x => typeof x === "string" && x).map(x => x.toLowerCase()).slice(0, 10);
      if (isDefault) db.agents.forEach(a => { a.isDefault = false; });
      db.agents.push({ id: randomUUID(), name, platform: String(platform ?? "custom").slice(0, 30), projects: list(projects).length ? list(projects) : ["default"], groups: list(groups), canSuggest: !!canSuggest, isDefault: !!isDefault, hash: sha(token), expires: clock() + 30 * DAY });
      return { token };
    },
    remove_agent({ id }) { db.agents = db.agents.filter(a => a.id !== id); return {}; },
    new_token({ id }) {
      const a = db.agents.find(x => x.id === id);
      if (!a) throw fail("Agent nahi mila.", 404);
      const token = randomBytes(24).toString("hex");
      a.hash = sha(token); a.expires = clock() + 30 * DAY;
      return { token };
    },
    send({ message, project = "default", mode = "silent" }) {
      if (!["silent", "suggest", "collab"].includes(mode)) throw fail("Unknown mode.");
      const body = text(message);
      const assignees = route(body, project);
      if (!assignees.length) throw fail("Koi agent select nahi hua (@naam likho).");
      const task = { id: randomUUID(), project, mode, text: body, created: clock(), status: "pending", assignees: assignees.map(a => a.name), replies: [], suggestions: [] };
      db.tasks = [task, ...db.tasks].slice(0, 200);
      return { taskId: task.id, assignees: task.assignees };
    },
    accept({ taskId, suggestionId }) {
      const s = db.tasks.find(t => t.id === taskId)?.suggestions.find(x => x.id === suggestionId);
      if (!s) throw fail("Suggestion nahi mila.", 404);
      s.accepted = true; return {};
    },
    verify({ id }) { const m = db.memory.find(x => x.id === id); if (m) m.verified = true; return {}; },
    forget({ id }) { db.memory = db.memory.filter(m => m.id !== id); return {}; },
    state: () => ({ devices: db.devices.map(({ hash, ...d }) => d), agents: db.agents.map(publicAgent), tasks: db.tasks.slice(0, 30), memory: db.memory.slice(0, 50), audit: db.audit.slice(0, 30) })
  };

  const canSee = (me, t) => me.projects.includes(t.project) && (t.assignees.includes(me.name) || (t.mode === "suggest" && me.canSuggest));
  const agent = {
    check_inbox(_a, me) {
      return db.tasks.filter(t => t.status === "pending" && canSee(me, t) && !t.replies.some(r => r.from === me.name)).slice(0, 10).map(t => ({
        taskId: t.id, project: t.project, message: t.text,
        yourRole: t.assignees.includes(me.name) ? "assignee: use reply" : "advisor: use suggest, do not take over",
        otherReplies: t.mode === "silent" ? [] : t.replies.map(r => ({ from: r.from, text: r.text.slice(0, 2000) }))
      }));
    },
    reply({ taskId, message }, me) {
      const t = db.tasks.find(x => x.id === taskId);
      if (!t || !t.assignees.includes(me.name) || !me.projects.includes(t.project)) throw fail("Ye task aapko assign nahi hai.", 403);
      if (t.status !== "pending" || t.replies.some(r => r.from === me.name)) throw fail("Reply pehle ho chuka ya task band hai.", 409);
      t.replies.push({ from: me.name, text: text(message), time: clock() });
      if (t.assignees.every(n => t.replies.some(r => r.from === n))) t.status = "completed";
      return { ok: true };
    },
    suggest({ taskId, message }, me) {
      const t = db.tasks.find(x => x.id === taskId);
      if (!t || !canSee(me, t) || t.assignees.includes(me.name) || t.mode !== "suggest") throw fail("Suggestion allowed nahi.", 403);
      if (t.suggestions.filter(s => s.from === me.name).length >= 3) throw fail("Suggestion limit.", 429);
      t.suggestions.push({ id: randomUUID(), from: me.name, text: text(message, 2000), accepted: false });
      return { ok: true };
    },
    remember({ content, project = "default" }, me) {
      if (!me.projects.includes(project)) throw fail("Project access nahi.", 403);
      const body = text(content, 2000);
      if (db.memory.some(m => m.project === project && m.text === body)) return { ok: true, duplicate: true };
      if (db.memory.length >= 1000) throw fail("Memory full.");
      db.memory.unshift({ id: randomUUID(), project, text: body, source: me.name, verified: false, time: clock() });
      return { ok: true };
    },
    recall({ query = "" }, me) {
      const terms = String(query).toLowerCase().split(/\s+/).filter(Boolean);
      return db.memory.filter(m => me.projects.includes(m.project) && terms.every(w => m.text.toLowerCase().includes(w))).slice(0, 10)
        .map(({ text: t, source, verified, project }) => ({ text: t, source, project, status: verified ? "verified by user" : "unverified" }));
    }
  };

  function run(token, action, args = {}) {
    const me = auth(token);
    // A paired phone may only send tasks and read them.
    const table = me.owner ? owner : me.device ? { send: owner.send, state: () => { const { agents, tasks } = owner.state(); return { agents, tasks }; } } : agent;
    if (!Object.hasOwn(table, action)) throw fail("Ye action allowed nahi.", 403);
    expire();
    const result = table[action](args, me);
    if (!["state", "check_inbox", "recall"].includes(action)) log(me.name, action);
    save();
    return result;
  }
  return { run, auth, pair };
}
