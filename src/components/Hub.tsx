import { useState } from "react";
import { call, type Backend } from "../lib/api";
import bridge from "../../connector/bridge.mjs?raw";
import guide from "../../connector/README.md?raw";

type State = { agents: { id: string; name: string; online: boolean }[]; tasks: { id: string; text: string; status: string; replies: { from: string; text: string }[] }[] };

export default function Hub() {
  const [hub, setHub] = useState<Backend>(() => {
    try { return JSON.parse(localStorage.getItem("ainexus.hub.v1") ?? "") as Backend; } catch { return { url: "http://localhost:8790", token: "" }; }
  });
  const [code, setCode] = useState("");
  const [state, setState] = useState<State | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const valid = () => /^(https:\/\/|http:\/\/localhost(:\d+)?\/?$)/.test(hub.url);
  const keep = (next: Backend) => { setHub(next); localStorage.setItem("ainexus.hub.v1", JSON.stringify(next)); };
  async function pair() {
    if (!valid()) { setError("Hub URL https:// ya http://localhost ho."); return; }
    try {
      const r = await call<{ token: string }>({ url: hub.url, token: "none" }, "/pair", { code, device: "Android" });
      keep({ url: hub.url, token: r.token }); setCode(""); setError("Pair ho gaya.");
    } catch (e) { setError((e as Error).message); }
  }
  const copy = (value: string) => navigator.clipboard.writeText(value).then(() => setError("Copy ho gaya."), () => setError("Copy fail."));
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
        <label>Pairing code (Hub dashboard → Pair phone)<input value={code} onChange={e => setCode(e.target.value)} /></label>
        <div className="conn-actions">
          <button className="secondary-btn" onClick={pair}>Pair</button>
          {hub.token && <button className="secondary-btn" onClick={() => { keep({ url: hub.url, token: "" }); setState(null); }}>Unpair</button>}
          <button className="secondary-btn" onClick={() => copy(bridge)}>Copy connector</button>
          <button className="secondary-btn" onClick={() => copy(guide)}>Copy setup guide</button>
        </div>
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
