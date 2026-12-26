import { useState } from "react";
import { call, type Backend, type ProviderId } from "../lib/api";

export type Connection = { model: string; status: "disconnected" | "connected" | "error"; error: string; models: string[] };
export type Connections = Record<ProviderId, Connection>;

export const PROVIDERS: { id: ProviderId; name: string; company: string }[] = [
  { id: "gemini", name: "Gemini", company: "Google" },
  { id: "chatgpt", name: "OpenAI", company: "ChatGPT" },
  { id: "claude", name: "Claude", company: "Anthropic" }
];

const blank = (): Connection => ({ model: "", status: "disconnected", error: "", models: [] });
export const emptyConnections = (): Connections => ({ gemini: blank(), chatgpt: blank(), claude: blank() });

type Props = {
  backend: Backend; onBackend: (b: Backend) => void;
  connections: Connections; onChange: (id: ProviderId, patch: Partial<Connection>) => void;
};

export default function ConnectionsView({ backend, onBackend, connections, onChange }: Props) {
  const [busy, setBusy] = useState("");
  const [form, setForm] = useState(backend);
  const [info, setInfo] = useState(backend.url ? "" : "Configuration required: backend URL aur access token daalo.");

  async function saveBackend() {
    const next = { url: form.url.trim(), token: form.token.trim() };
    if (next.url && !/^(https:\/\/|http:\/\/localhost)/.test(next.url)) { setInfo("Backend URL https:// se shuru hona chahiye."); return; }
    onBackend(next);
    PROVIDERS.forEach(p => onChange(p.id, { status: "disconnected", error: "", models: [] }));
    try {
      const r = await call<{ providers: Record<string, { configured: boolean; model: string }> }>(next, "/api/providers");
      PROVIDERS.forEach(p => onChange(p.id, {
        model: connections[p.id].model || r.providers[p.id].model,
        error: r.providers[p.id].configured ? "" : "Backend me is provider ki API key set nahi hai."
      }));
      setInfo("Backend mil gaya. Ab har provider ko Connect karo.");
    } catch (e) { setInfo((e as Error).message); }
  }

  async function test(id: ProviderId) {
    setBusy(id);
    try {
      const r = await call<{ model: string; models: string[] }>(backend, "/api/test", { provider: id, model: connections[id].model });
      onChange(id, { status: "connected", error: "", model: r.model, models: r.models });
    } catch (e) { onChange(id, { status: "error", error: (e as Error).message }); }
    setBusy("");
  }

  return (
    <section className="agents-view">
      <div className="chat-heading"><div><h1>Connections</h1><p>API keys sirf backend par rehti hain, app me nahi.</p></div></div>
      <div className="conn-card">
        <label>Backend URL<input value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="https://your-backend.onrender.com" /></label>
        <label>Access token (APP_ACCESS_TOKEN)<input type="password" value={form.token} onChange={e => setForm({ ...form, token: e.target.value })} /></label>
        <button className="primary-btn" onClick={saveBackend}>Save & check</button>
        {info && <div className="muted">{info}</div>}
      </div>
      <div className="agent-grid">
        {PROVIDERS.map(p => {
          const c = connections[p.id];
          return <article className="conn-card" key={p.id}>
            <h3>{p.name} <small>{p.company}</small></h3>
            <span className={`status-label ${c.status === "connected" ? "online" : "paused"}`}>
              {c.status === "connected" ? "● Connected" : c.status === "error" ? "✕ Disconnected (error)" : "○ Disconnected"}
            </span>
            <label>Model
              <input list={`models-${p.id}`} value={c.model} placeholder="Backend default"
                onChange={e => onChange(p.id, { model: e.target.value, status: "disconnected" })} />
              <datalist id={`models-${p.id}`}>{c.models.map(m => <option key={m} value={m} />)}</datalist>
            </label>
            {c.error && <div className="plugin-error">{c.error}</div>}
            <div className="conn-actions">
              {c.status === "connected"
                ? <button className="secondary-btn" onClick={() => onChange(p.id, { status: "disconnected", error: "" })}>Disconnect</button>
                : <button className="primary-btn" disabled={!!busy} onClick={() => test(p.id)}>Connect</button>}
              <button className="secondary-btn" disabled={!!busy} onClick={() => test(p.id)}>{busy === p.id ? "Testing…" : "Test connection"}</button>
            </div>
          </article>;
        })}
      </div>
    </section>
  );
}
