import { useEffect, useState } from "react";
import type { Backend } from "../lib/api";
import { alerts, loadCalls, loadSettings, saveSettings, summarize, toCsv, type Price, type Settings } from "../lib/metrics";
import { PROVIDERS } from "./Connections";

export default function Monitor({ backend }: { backend: Backend }) {
  const [calls, setCalls] = useState(loadCalls);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [days, setDays] = useState(30);
  const [project, setProject] = useState("");
  const [health, setHealth] = useState("Check ho raha hai…");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    async function refresh() {
      setCalls(loadCalls());
      if (!backend.url) { setHealth("Backend configured nahi"); return; }
      const start = Date.now();
      try {
        const res = await fetch(backend.url.replace(/\/+$/, "") + "/health", { signal: AbortSignal.timeout(10000) });
        setHealth(res.ok ? `● Online (${Date.now() - start} ms)` : `Error ${res.status}`);
      } catch { setHealth("✕ Backend tak nahi pahunche"); }
    }
    void refresh();
    const timer = setInterval(() => { void refresh(); }, 15000);
    return () => clearInterval(timer);
  }, [backend]);

  const update = (next: Settings) => { saveSettings(next); setSettings(next); };
  const setPrice = (id: string, key: keyof Price, value: string) => {
    const price = { input: 0, output: 0, ...settings.prices[id], [key]: Number(value) };
    update({ ...settings, prices: { ...settings.prices, [id]: price } });
  };
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const shown = calls.filter(c => c.time >= since && (!project || c.project === project));
  const projects = [...new Set(calls.map(c => c.project))];
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => setMsg("Copy ho gaya."), () => setMsg("Copy fail."));
  const ms = (n: number | null) => n === null ? "unavailable" : `${(n / 1000).toFixed(1)}s`;

  return (
    <section className="agents-view">
      <div className="chat-heading"><div><h1>Monitoring</h1><p>Is device se hui Chat aur Teams ki calls.</p></div></div>
      <div className="conn-card">
        <b>Backend: {health}</b>
        {alerts(calls, settings).map(a => <div className="plugin-error" key={a}>{a}</div>)}
        <label>Range<select value={days} onChange={e => setDays(Number(e.target.value))}><option value={1}>24 ghante</option><option value={7}>7 din</option><option value={30}>30 din</option></select></label>
        <label>Project<select value={project} onChange={e => setProject(e.target.value)}><option value="">Sab</option>{projects.map(p => <option key={p}>{p}</option>)}</select></label>
      </div>
      {PROVIDERS.map(p => {
        const s = summarize(shown.filter(c => c.provider === p.id), settings.prices);
        return <div className="conn-card" key={p.id}>
          <b>{p.name}</b>
          <span className="muted">{s.total} calls · {s.ok} OK · {s.failed} fail · error {(s.errorRate * 100).toFixed(0)}%</span>
          <span className="muted">Avg {ms(s.avgMs)} · median {ms(s.medianMs)}</span>
          <span className="muted">Tokens: {s.input} in / {s.output} out{s.noUsage ? ` (${s.noUsage} calls ka data nahi)` : ""}</span>
          <span className="muted">Estimated cost: {s.ok && s.unpriced < s.ok ? `$${s.cost.toFixed(4)}` : "unavailable"}{s.unpriced && s.unpriced < s.ok ? ` (${s.unpriced} calls shamil nahi)` : ""}</span>
          {Object.entries(s.errors).map(([code, n]) => <span className="muted" key={code}>✕ {code}: {n}</span>)}
          <label>Input price ($ per 1M tokens)<input type="number" min={0} step="any" value={settings.prices[p.id]?.input ?? ""} onChange={e => setPrice(p.id, "input", e.target.value)} /></label>
          <label>Output price ($ per 1M tokens)<input type="number" min={0} step="any" value={settings.prices[p.id]?.output ?? ""} onChange={e => setPrice(p.id, "output", e.target.value)} /></label>
        </div>;
      })}
      <div className="conn-card">
        <label>Monthly budget ($, 0 = off)<input type="number" min={0} step="any" value={settings.budget} onChange={e => update({ ...settings, budget: Number(e.target.value) })} /></label>
        <div className="conn-actions">
          <button className="secondary-btn" onClick={() => copy(toCsv(shown))}>Copy CSV</button>
          <button className="secondary-btn" onClick={() => copy(JSON.stringify(shown, null, 2))}>Copy JSON</button>
          <button className="secondary-btn" onClick={() => { if (window.confirm("Saara history delete karein?")) { localStorage.removeItem("ainexus.calls.v1"); setCalls([]); } }}>Clear history</button>
        </div>
        {msg && <span className="muted">{msg}</span>}
      </div>
      <details className="conn-card"><summary>Recent activity</summary>
        {shown.slice(0, 30).map((c, i) => <div className="muted" key={i}>{new Date(c.time).toLocaleString()} · {c.provider} · {c.ok ? "OK" : c.code} · {ms(c.ms)}</div>)}
      </details>
    </section>
  );
}
