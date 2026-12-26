import { useEffect, useRef, useState } from "react";
import { chat, type Backend, type ProviderId } from "../lib/api";
import { MAX_STEPS, runTask, validateSteps, type Step, type Task } from "../lib/orchestrator";
import { loadMemories, loadProject, withMemory } from "../lib/memory";
import { PROVIDERS, type Connections } from "./Connections";

type Team = { id: string; name: string; steps: Step[]; created: string };
const ROLES = ["Researcher", "Analyst", "Developer", "Reviewer", "Planner", "Writer", "Coordinator"];
const uid = () => Math.random().toString(36).slice(2, 10);
const step = (agentId: string, role: string, instruction: string, after: string[] = []): Step => ({ id: uid(), agentId, role, instruction, after, status: "pending" });
function starter(): Team {
  const a = step("gemini", "Researcher", "Collect the key facts.");
  const b = step("chatgpt", "Analyst", "Analyse the task.");
  return { id: uid(), name: "Research Team", created: new Date().toISOString(), steps: [a, b, step("claude", "Writer", "Combine everything into one final answer.", [a.id, b.id])] };
}
function load<T>(key: string, fallback: T): T { try { return JSON.parse(localStorage.getItem(key) ?? "") as T; } catch { return fallback; } }
function save(key: string, v: unknown) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* full */ } }

export default function Teams({ backend, connections }: { backend: Backend; connections: Connections }) {
  const [teams, setTeams] = useState<Team[]>(() => load("ainexus.teams.v1", [starter()]));
  const [teamId, setTeamId] = useState(() => teams[0]?.id ?? "");
  // A task left "Running" by an app restart is shown as cancelled and can be resumed.
  const [tasks, setTasks] = useState<Task[]>(() => load<Task[]>("ainexus.tasks.v1", []).map(t => t.status === "Running" ? { ...t, status: "Cancelled" } : t));
  const [request, setRequest] = useState("");
  const [maxCalls, setMaxCalls] = useState(10);
  const [concurrency, setConcurrency] = useState(2);
  const [error, setError] = useState("");
  const [running, setRunning] = useState("");
  const stop = useRef(false);
  useEffect(() => save("ainexus.teams.v1", teams), [teams]);
  useEffect(() => save("ainexus.tasks.v1", tasks.slice(0, 20)), [tasks]);

  const team = teams.find(t => t.id === teamId);
  const editTeam = (patch: Partial<Team>) => setTeams(all => all.map(t => t.id === teamId ? { ...t, ...patch } : t));
  const editStep = (id: string, patch: Partial<Step>) => editTeam({ steps: team!.steps.map(s => s.id === id ? { ...s, ...patch } : s) });
  const removeStep = (id: string) => editTeam({ steps: team!.steps.filter(s => s.id !== id).map(s => ({ ...s, after: s.after.filter(a => a !== id) })) });
  const moveUp = (i: number) => {
    const steps = [...team!.steps];
    [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]];
    editTeam({ steps: steps.map((s, n) => ({ ...s, after: s.after.filter(a => steps.slice(0, n).some(x => x.id === a)) })) });
  };
  function addTeam(copy?: Team) {
    const t: Team = copy ? { ...structuredClone(copy), id: uid(), name: `${copy.name} copy` } : { id: uid(), name: "New Team", created: new Date().toISOString(), steps: [step("gemini", "Researcher", "")] };
    setTeams(all => [...all, t]); setTeamId(t.id);
  }

  async function execute(task: Task) {
    if (running) return;
    const missing = [...new Set(task.steps.filter(s => s.status !== "done").map(s => s.agentId))].filter(id => connections[id as ProviderId]?.status !== "connected");
    if (missing.length) { setError(`Pehle connect karo: ${missing.join(", ")}`); return; }
    const left = task.steps.filter(s => s.status !== "done").length;
    setError(""); stop.current = false; setRunning(task.id);
    const update = (next: Task) => setTasks(all => [next, ...all.filter(t => t.id !== next.id)]);
    if (left) await runTask(task, async (agentId, prompt, requestId) =>
      (await chat(backend, agentId as ProviderId, connections[agentId as ProviderId].model, withMemory([{ role: "user", content: prompt }], loadMemories(), agentId, loadProject(), task.request), requestId)).text,
      { maxCalls, concurrency, retries: 1 }, update, () => stop.current);
    setRunning("");
  }
  function start() {
    if (!team || !request.trim()) { setError("Team aur task dono chahiye."); return; }
    const problem = validateSteps(team.steps);
    if (problem) { setError(problem); return; }
    const task: Task = { id: uid(), teamName: team.name, request: request.trim(), status: "Draft", calls: 0, log: [], created: new Date().toISOString(), steps: structuredClone(team.steps) };
    setTasks(all => [task, ...all]); setRequest(""); setError("");
  }

  return (
    <section className="agents-view">
      <div className="chat-heading"><div><h1>AI Teams</h1><p>Team banao, steps set karo, approve karke chalao.</p></div></div>
      <div className="conn-card">
        <label>Team<select value={teamId} onChange={e => setTeamId(e.target.value)}>{teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <div className="conn-actions">
          <button className="secondary-btn" onClick={() => addTeam()}>New</button>
          {team && <button className="secondary-btn" onClick={() => addTeam(team)}>Duplicate</button>}
          {team && <button className="secondary-btn" onClick={() => { const rest = teams.filter(t => t.id !== teamId); setTeams(rest); setTeamId(rest[0]?.id ?? ""); }}>Delete</button>}
        </div>
        {team && <label>Name<input value={team.name} onChange={e => editTeam({ name: e.target.value })} /></label>}
      </div>
      {team?.steps.map((s, i) => <div className="conn-card" key={s.id}>
        <b>Step {i + 1}</b>
        <label>Agent<select value={s.agentId} onChange={e => editStep(s.id, { agentId: e.target.value })}>{PROVIDERS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>Role (custom bhi likh sakte ho)<input list="roles" value={s.role} onChange={e => editStep(s.id, { role: e.target.value })} /></label>
        <label>Instructions<input value={s.instruction} onChange={e => editStep(s.id, { instruction: e.target.value })} /></label>
        <div className="conn-actions">
          {team.steps.slice(0, i).map((d, n) => <span key={d.id}><input type="checkbox" checked={s.after.includes(d.id)} onChange={e => editStep(s.id, { after: e.target.checked ? [...s.after, d.id] : s.after.filter(a => a !== d.id) })} /> after step {n + 1}</span>)}
          <span><input type="checkbox" checked={!!s.needsApproval} onChange={e => editStep(s.id, { needsApproval: e.target.checked })} /> approval</span>
          <span><input type="checkbox" checked={!!s.gate} onChange={e => editStep(s.id, { gate: e.target.checked })} /> review gate</span>
        </div>
        <div className="conn-actions">
          {i > 0 && <button className="secondary-btn" onClick={() => moveUp(i)}>Move up</button>}
          <button className="secondary-btn" onClick={() => removeStep(s.id)}>Remove</button>
        </div>
      </div>)}
      <datalist id="roles">{ROLES.map(r => <option key={r} value={r} />)}</datalist>
      {team && team.steps.length < MAX_STEPS && <button className="secondary-btn" onClick={() => editTeam({ steps: [...team.steps, step("claude", "Reviewer", "", team.steps.slice(-1).map(x => x.id))] })}>+ Add step</button>}

      <div className="conn-card">
        <label>Task<input value={request} onChange={e => setRequest(e.target.value)} placeholder="e.g. Electric scooters par report" /></label>
        <label>Max API calls<input type="number" min={1} max={30} value={maxCalls} onChange={e => setMaxCalls(Number(e.target.value))} /></label>
        <label>Ek saath agents<input type="number" min={1} max={3} value={concurrency} onChange={e => setConcurrency(Number(e.target.value))} /></label>
        <button className="primary-btn" onClick={start}>Create task</button>
        {error && <div className="plugin-error">{error}</div>}
      </div>

      {tasks.map(t => {
        const done = t.steps.filter(s => s.status === "done").length;
        return <div className="conn-card" key={t.id}>
          <b>{t.request}</b>
          <span className="muted">{t.teamName} · {t.status} · {done}/{t.steps.length} steps · {t.calls} API calls · tokens/cost: unavailable</span>
          <span className="muted">Start: {new Date(t.created).toLocaleString()}{t.finished ? ` · End: ${new Date(t.finished).toLocaleString()}` : ""}</span>
          {t.steps.map((s, i) => <details key={s.id}>
            <summary>{i + 1}. {s.agentId} · {s.role} · {s.status}{s.ms ? ` · ${(s.ms / 1000).toFixed(1)}s` : ""}</summary>
            {s.error && <div className="plugin-error">{s.error}</div>}
            <div className="bubble">{s.output ?? "Abhi output nahi."}</div>
          </details>)}
          <div className="conn-actions">
            {t.status === "Draft" && <button className="primary-btn" disabled={!!running} onClick={() => execute(t)}>Approve & run ({t.steps.length} paid calls)</button>}
            {t.status === "Waiting for Approval" && <button className="primary-btn" disabled={!!running} onClick={() => execute({ ...t, steps: t.steps.map(s => s.status === "waiting" ? { ...s, approved: true } : s) })}>Approve next step</button>}
            {(t.status === "Failed" || t.status === "Cancelled") && <button className="secondary-btn" disabled={!!running} onClick={() => execute(t)}>Resume</button>}
            {running === t.id
              ? <button className="secondary-btn" onClick={() => { stop.current = true; }}>Cancel</button>
              : <button className="secondary-btn" onClick={() => setTasks(all => all.filter(x => x.id !== t.id))}>Delete</button>}
          </div>
        </div>;
      })}
    </section>
  );
}
