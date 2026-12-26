import { useEffect, useState } from "react";
import { call, type Backend } from "../lib/api";

type Step = { provider: string; instruction: string };
type Auto = { id: string; name: string; active: boolean; next: number | null; hookSecret: string; trigger: { type: string } };
type Run = { id: string; name: string; status: string; source: string; created: number; error?: string; outputs: { provider: string; text: string }[] };
type State = { automations: Auto[]; runs: Run[] };

const TEMPLATES: Record<string, Step[]> = {
  "Daily Task Summary": [{ provider: "gemini", instruction: "Give me a short daily planning checklist." }],
  "Research and Review": [{ provider: "gemini", instruction: "Research this topic: " }, { provider: "claude", instruction: "Review for unsupported claims and give a final version." }],
  "Code Review": [{ provider: "chatgpt", instruction: "Review this code: " }, { provider: "claude", instruction: "Check the review and list final fixes." }]
};

export default function Automations({ backend }: { backend: Backend }) {
  const [state, setState] = useState<State>({ automations: [], runs: [] });
  const [name, setName] = useState("");
  const [steps, setSteps] = useState<Step[]>([{ provider: "gemini", instruction: "" }]);
  const [type, setType] = useState("manual");
  const [value, setValue] = useState("");
  const [approval, setApproval] = useState(true);
  const [msg, setMsg] = useState("");

  async function send(body?: unknown) {
    try { setState(await call<State>(backend, "/api/automations", body)); setMsg(""); return true; }
    catch (e) { setMsg((e as Error).message); return false; }
  }
  useEffect(() => {
    void send();
    const timer = setInterval(() => { void send(); }, 10000);
    return () => clearInterval(timer);
  }, [backend]);

  async function create() {
    const trigger = type === "daily" ? { type, time: value, tzOffset: -new Date().getTimezoneOffset() }
      : type === "interval" ? { type, minutes: Number(value) }
      : type === "once" ? { type, at: new Date(value).getTime() } : { type };
    if (await send({ action: "create", automation: { name, steps, trigger, approval } })) setName("");
  }
  const edit = (i: number, patch: Partial<Step>) => setSteps(steps.map((s, n) => n === i ? { ...s, ...patch } : s));

  return (
    <section className="agents-view">
      <div className="chat-heading"><div><h1>Automations</h1><p>Schedule backend par chalta hai.</p></div></div>
      {msg && <div className="plugin-error">{msg}</div>}
      <div className="conn-card">
        <label>Template<select value="" onChange={e => { setName(e.target.value); setSteps(TEMPLATES[e.target.value].map(s => ({ ...s }))); }}>
          <option value="" disabled>Chuno (optional)</option>{Object.keys(TEMPLATES).map(t => <option key={t}>{t}</option>)}
        </select></label>
        <label>Naam<input value={name} onChange={e => setName(e.target.value)} /></label>
        {steps.map((s, i) => <div className="conn-card" key={i}>
          <label>Step {i + 1} agent<select value={s.provider} onChange={e => edit(i, { provider: e.target.value })}><option value="gemini">Gemini</option><option value="chatgpt">ChatGPT</option><option value="claude">Claude</option></select></label>
          <label>Instruction<input value={s.instruction} onChange={e => edit(i, { instruction: e.target.value })} /></label>
          {steps.length > 1 && <button className="secondary-btn" onClick={() => setSteps(steps.filter((_, n) => n !== i))}>Remove</button>}
        </div>)}
        {steps.length < 5 && <button className="secondary-btn" onClick={() => setSteps([...steps, { provider: "claude", instruction: "" }])}>+ Step</button>}
        <label>Trigger<select value={type} onChange={e => { setType(e.target.value); setValue(""); }}><option value="manual">Manual / Webhook</option><option value="once">Ek baar</option><option value="daily">Roz</option><option value="interval">Har X minute</option></select></label>
        {type !== "manual" && <label>{type === "interval" ? "Minutes (15+)" : "Time"}<input type={type === "daily" ? "time" : type === "once" ? "datetime-local" : "number"} value={value} onChange={e => setValue(e.target.value)} /></label>}
        <div className="conn-actions"><span><input type="checkbox" checked={approval} onChange={e => setApproval(e.target.checked)} /> Schedule/webhook run se pehle approval</span></div>
        <button className="primary-btn" onClick={create}>Create</button>
      </div>
      {state.automations.map(a => <div className="conn-card" key={a.id}>
        <b>{a.name}</b>
        <span className="muted">{a.active ? "Active" : "Paused"} · {a.trigger.type}{a.next ? ` · next ${new Date(a.next).toLocaleString()}` : ""}</span>
        <details><summary>Webhook</summary><div className="bubble">POST {backend.url.replace(/\/+$/, "")}/hook/{a.id}{"\n"}Header x-webhook-secret: {a.hookSecret}</div></details>
        <div className="conn-actions">
          <button className="primary-btn" onClick={() => { if (window.confirm("Run karne par API calls lagengi. Chalayein?")) void send({ action: "run", id: a.id }); }}>Run now</button>
          <button className="secondary-btn" onClick={() => send({ action: "toggle", id: a.id })}>{a.active ? "Pause" : "Resume"}</button>
          <button className="secondary-btn" onClick={() => { if (window.confirm("Delete karein?")) void send({ action: "delete", id: a.id }); }}>Delete</button>
        </div>
      </div>)}
      <h3>History</h3>
      {state.runs.map(r => <div className="conn-card" key={r.id}>
        <b>{r.name}</b>
        <span className="muted">{r.status} · {r.source} · {new Date(r.created).toLocaleString()}</span>
        {r.error && <div className="plugin-error">{r.error}</div>}
        {r.outputs.map((o, i) => <details key={i}><summary>Step {i + 1}: {o.provider}</summary><div className="bubble">{o.text}</div></details>)}
        {r.status === "approval" && <div className="conn-actions">
          <button className="primary-btn" onClick={() => send({ action: "approve", id: r.id })}>Approve</button>
          <button className="secondary-btn" onClick={() => send({ action: "reject", id: r.id })}>Reject</button>
        </div>}
      </div>)}
    </section>
  );
}
