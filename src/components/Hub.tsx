import { useState } from "react";
import { call, type Backend } from "../lib/api";

type State = { agents: { id: string; name: string; online: boolean }[]; tasks: { id: string; text: string; status: string; replies: { from: string; text: string }[] }[] };

export default function Hub() {
  const [hub, setHub] = useState<Backend>({ url: "http://localhost:8790", token: "" });
  const [state, setState] = useState<State | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function run(body: object) {
    if (!/^(https:\/\/|http:\/\/localhost(:\d+)?\/?$)/.test(hub.url)) { setError("Hub URL https:// ya http://localhost ho."); return; }
    try { await call(hub, "/api", body); setState(await call<State>(hub, "/api", { action: "state" })); setError(""); }
    catch (e) { setError((e as Error).message); setState(null); }
  }
  return (
    <section className="agents-view">
      <div className="conn-card">
        <b>Desktop Agent Hub</b>
        <label>Hub URL<input value={hub.url} onChange={e => setHub({ ...hub, url: e.target.value })} /></label>
        <label>Owner token (save nahi hota)<input type="password" value={hub.token} onChange={e => setHub({ ...hub, token: e.target.value })} /></label>
        <button className="primary-btn" onClick={() => run({ action: "state" })}>Connect / Refresh</button>
        {error && <div className="plugin-error">{error}</div>}
        {state && <>
          <span className="muted">{state.agents.map(a => `${a.online ? "●" : "○"} ${a.name}`).join("  ") || "Koi agent nahi. Hub dashboard me add karo."}</span>
          <label>Task<input value={message} onChange={e => setMessage(e.target.value)} placeholder="@Claude ..." /></label>
          <button className="secondary-btn" onClick={() => { void run({ action: "send", message }); setMessage(""); }}>Send</button>
          {state.tasks.slice(0, 10).map(t => <div className="bubble" key={t.id}>[{t.status}] {t.text}{t.replies.map(r => `\n${r.from}: ${r.text}`).join("")}</div>)}
        </>}
      </div>
    </section>
  );
}
