import { useState } from "react";
import { call, type Backend } from "../lib/api";
import { SAMPLE, loadLogs, loadTools, parseTool, saveTools, type Tool } from "../lib/tools";
import { PROVIDERS } from "./Connections";

export default function Integrations({ backend }: { backend: Backend }) {
  const [tools, setTools] = useState<Tool[]>(loadTools);
  const [status, setStatus] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const commit = (next: Tool[]) => { saveTools(next); setTools(next); };
  const patch = (id: string, p: Partial<Tool>) => commit(tools.map(t => t.id === id ? { ...t, ...p } : t));

  function install(value: unknown) {
    try {
      const tool = parseTool(value);
      const old = tools.find(t => t.id === tool.id);
      if (old && !window.confirm(`Update ${old.version} → ${tool.version}\nURL: ${tool.url}\nAgent permissions dobara deni hongi.`)) return;
      commit([tool, ...tools.filter(t => t.id !== tool.id)]); setMsg(`${tool.name} installed.`);
    } catch (e) { setMsg((e as Error).message); }
  }
  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || file.size > 20000) { if (file) setMsg("Manifest bahut bada hai."); return; }
    try { install(JSON.parse(await file.text())); } catch { setMsg("Invalid JSON."); }
  }
  async function test(t: Tool) {
    setStatus(s => ({ ...s, [t.id]: "Testing…" }));
    let result: string;
    try { await call(backend, "/api/plugin", { url: t.url, secretName: t.secretName, query: "test" }); result = "● Connected"; }
    catch (e) { result = (e as Error).message; }
    setStatus(s => ({ ...s, [t.id]: result }));
  }

  return (
    <>
      <div className="conn-card">
        <b>API Integrations</b>
        <span className="muted">Chat me: @Gemini /use wiki-search black holes</span>
        <div className="conn-actions"><button className="primary-btn" onClick={() => install(SAMPLE)}>Install Wikipedia sample</button></div>
        <label>Apna connector manifest (JSON)<input type="file" accept=".json" onChange={upload} /></label>
        {msg && <div className="muted">{msg}</div>}
      </div>
      {tools.map(t => <div className="conn-card" key={t.id}>
        <b>{t.name} <small>v{t.version} · {t.id === SAMPLE.id ? "sample" : "user imported, unverified"}</small></b>
        <span className="muted">{t.url}</span>
        <span className="muted">Auth: {t.secretName ? `Backend secret ${t.secretName}` : "none"} · {status[t.id] ?? "Not tested"}</span>
        <div className="conn-actions">{PROVIDERS.map(p => <span key={p.id}><input type="checkbox" checked={t.agents.includes(p.id)} onChange={e => patch(t.id, { agents: e.target.checked ? [...t.agents, p.id] : t.agents.filter(a => a !== p.id) })} /> {p.name}</span>)}</div>
        <div className="conn-actions">
          <button className="secondary-btn" onClick={() => test(t)}>Test</button>
          <button className="secondary-btn" onClick={() => patch(t.id, { enabled: !t.enabled })}>{t.enabled ? "Disable" : "Enable"}</button>
          <button className="secondary-btn" onClick={() => commit(tools.filter(x => x.id !== t.id))}>Uninstall</button>
        </div>
      </div>)}
      <details className="conn-card"><summary>Activity log</summary>
        {loadLogs().map((l, i) => <div className="muted" key={i}>{l.time.slice(0, 16).replace("T", " ")} UTC · {l.tool} · {l.agent} · {l.ok ? "OK" : l.error} · {l.ms}ms</div>)}
      </details>
    </>
  );
}
