import { useEffect, useState } from "react";
import { call, type Backend } from "../lib/api";

type User = { id: string; email: string; name: string; role: string };
type Me = { user: User; members: User[]; audit: { time: string; actor: string; event: string }[] };
const ROLES = ["admin", "developer", "member", "viewer"];

export default function Account({ backend, onBackend }: { backend: Backend; onBackend: (b: Backend) => void }) {
  const [url, setUrl] = useState(backend.url);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [role, setRole] = useState("member");
  const [me, setMe] = useState<Me | null>(null);
  const [msg, setMsg] = useState("");
  const send = <T,>(body: object, b = backend) => call<T>(b, "/api/auth", body);
  const refresh = () => send<Me>({ action: "me" }).then(setMe, () => setMe(null));
  useEffect(() => { if (backend.url && backend.token) void refresh(); else setMe(null); }, [backend]);

  async function run(body: object, done = "Ho gaya.") {
    try { const r = await send<{ code?: string }>(body); setMsg(r.code ? `Invite code (48 ghante, ek baar): ${r.code}` : done); await refresh(); return true; }
    catch (e) { setMsg((e as Error).message); return false; }
  }
  async function enter(action: "login" | "register") {
    const target = url.trim();
    if (!/^(https:\/\/|http:\/\/localhost)/.test(target)) { setMsg("Backend URL https:// se shuru ho."); return; }
    try {
      // "none" is a placeholder: login and register do not need a token.
      const r = await send<{ token: string }>({ action, email, password, name, code }, { url: target, token: "none" });
      setPassword(""); setCode(""); setMsg(""); onBackend({ url: target, token: r.token });
    } catch (e) { setMsg((e as Error).message); }
  }
  const signOut = async (action: string, extra = {}) => { if (await run({ action, ...extra })) { onBackend({ url: backend.url, token: "" }); setPassword(""); setNewPassword(""); } };

  return (
    <section className="agents-view">
      <div className="conn-card">
        <b>Account</b>
        {msg && <div className="bubble muted">{msg}</div>}
        {!me ? <>
          <label>Backend URL<input value={url} onChange={e => setUrl(e.target.value)} /></label>
          <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
          <label>Password (10+)<input type="password" value={password} onChange={e => setPassword(e.target.value)} /></label>
          <label>Naam (sirf register)<input value={name} onChange={e => setName(e.target.value)} /></label>
          <label>Invite code (sirf register)<input value={code} onChange={e => setCode(e.target.value)} /></label>
          <div className="conn-actions"><button className="primary-btn" onClick={() => enter("login")}>Login</button><button className="secondary-btn" onClick={() => enter("register")}>Register</button></div>
        </> : <>
          <span>{me.user.name} · {me.user.email} · <b>{me.user.role}</b></span>
          <div className="conn-actions">
            <button className="secondary-btn" onClick={() => signOut("logout")}>Logout</button>
            <button className="secondary-btn" onClick={() => signOut("logout_all")}>Sab devices se logout</button>
            <button className="secondary-btn" onClick={async () => { try { await navigator.clipboard.writeText(JSON.stringify(await send({ action: "export" }), null, 2)); setMsg("Account data copy ho gaya."); } catch { setMsg("Export fail."); } }}>Export</button>
          </div>
          <label>Current password<input type="password" value={password} onChange={e => setPassword(e.target.value)} /></label>
          <label>Naya password<input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} /></label>
          <div className="conn-actions">
            <button className="secondary-btn" onClick={() => signOut("change_password", { password, newPassword })}>Password badlo</button>
            {me.user.role !== "owner" && <button className="secondary-btn" onClick={() => { if (window.confirm("Account hamesha ke liye delete karein?")) void signOut("delete_account", { password }); }}>Delete account</button>}
          </div>
          {(me.user.role === "owner" || me.user.role === "admin") && <>
            <label>Invite role<select value={role} onChange={e => setRole(e.target.value)}>{ROLES.map(r => <option key={r}>{r}</option>)}</select></label>
            <div className="conn-actions"><button className="primary-btn" onClick={() => run({ action: "invite", role })}>Invite code banao</button><button className="secondary-btn" onClick={() => run({ action: "revoke_invites" })}>Sab invites cancel</button></div>
            {me.members.filter(m => m.id !== me.user.id).map(m => <div className="conn-actions" key={m.id}>
              <span>{m.email}</span>
              {m.role === "owner" ? <span>owner</span> : <>
                <select value={m.role} onChange={e => run({ action: "set_role", userId: m.id, role: e.target.value })}>{ROLES.map(r => <option key={r}>{r}</option>)}</select>
                <button className="secondary-btn" onClick={() => { if (window.confirm("Member hatayein?")) void run({ action: "remove", userId: m.id }); }}>Remove</button>
              </>}
            </div>)}
            <details><summary>Audit log</summary>{me.audit.map((a, i) => <div className="muted" key={i}>{a.time.slice(0, 16)} · {me.members.find(m => m.id === a.actor)?.email ?? a.actor.slice(0, 8)} · {a.event}</div>)}</details>
          </>}
        </>}
      </div>
    </section>
  );
}
