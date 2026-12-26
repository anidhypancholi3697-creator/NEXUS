import { useState } from "react";
import { CATEGORIES, addMemory, editMemory, importDocument, loadMemories, loadProject, saveMemories, search, type Access, type Memory } from "../lib/memory";

export default function MemoryView() {
  const [list, setList] = useState<Memory[]>(loadMemories);
  const [project, setProject] = useState(loadProject);
  const [text, setText] = useState("");
  const [category, setCategory] = useState("Note");
  const [access, setAccess] = useState<Access>("all");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [msg, setMsg] = useState("");

  function commit(change: () => Memory[]) {
    try { const next = change(); saveMemories(next); setList(next); setMsg(""); return true; }
    catch (e) { setMsg((e as Error).message); return false; }
  }
  const shown = search(list, query).filter(m => (m.project === project || m.project === "") && (!filter || m.category === filter || m.access === filter));

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 300_000) { setMsg("File bahut badi hai."); return; }
    const raw = await file.text();
    commit(() => importDocument(list, file.name, raw, project));
  }
  function exportAll() {
    navigator.clipboard.writeText(JSON.stringify(list, null, 2)).then(() => setMsg("JSON copy ho gaya."), () => setMsg("Copy nahi ho paya."));
  }

  return (
    <section className="agents-view">
      <div className="chat-heading"><div><h1>Memory</h1><p>Sirf wahi save hota hai jo aap save karte ho.</p></div></div>
      <div className="conn-card">
        <label>Active project<input value={project} onChange={e => { setProject(e.target.value); localStorage.setItem("ainexus.project", e.target.value); }} /></label>
        <label>Nayi memory<input value={text} onChange={e => setText(e.target.value)} /></label>
        <label>Category<select value={category} onChange={e => setCategory(e.target.value)}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
        <label>Kaun dekh sakta hai<select value={access} onChange={e => setAccess(e.target.value as Access)}>
          <option value="all">Saare agents (shared)</option><option value="private">Private (AI ko nahi bhejni)</option>
          <option value="gemini">Sirf Gemini</option><option value="chatgpt">Sirf ChatGPT</option><option value="claude">Sirf Claude</option>
        </select></label>
        <button className="primary-btn" onClick={() => { if (commit(() => addMemory(list, { text, category, project, access, source: "User" }))) setText(""); }}>Save</button>
        <label>Document import (TXT, MD, CSV)<input type="file" accept=".txt,.md,.csv" onChange={upload} /></label>
        {msg && <div className="muted">{msg}</div>}
      </div>
      <div className="conn-card">
        <label>Search<input value={query} onChange={e => setQuery(e.target.value)} /></label>
        <label>Filter<select value={filter} onChange={e => setFilter(e.target.value)}><option value="">Sab</option>{[...CATEGORIES, "private", "gemini", "chatgpt", "claude"].map(c => <option key={c}>{c}</option>)}</select></label>
        <div className="conn-actions">
          <button className="secondary-btn" onClick={exportAll}>Export (copy JSON)</button>
          <button className="secondary-btn" onClick={() => { if (window.confirm(`"${project}" ki saari memory delete karein?`)) commit(() => list.filter(m => m.project !== project)); }}>Delete project memory</button>
        </div>
      </div>
      {shown.slice(0, 50).map(m => <div className="conn-card" key={m.id}>
        <div className="bubble">{m.text}</div>
        <span className="muted">{m.category} · {m.access} · {m.source} · created {m.created.slice(0, 10)} · updated {m.updated.slice(0, 10)}</span>
        {m.history.length > 0 && <details><summary>History</summary>{m.history.map(h => <div className="bubble" key={h.at}>{h.at.slice(0, 10)}: {h.text}</div>)}</details>}
        <div className="conn-actions">
          <button className="secondary-btn" onClick={() => { const next = window.prompt("Edit memory", m.text); if (next !== null) commit(() => editMemory(list, m.id, next)); }}>Edit</button>
          <button className="secondary-btn" onClick={() => { if (window.confirm("Delete karein?")) commit(() => list.filter(x => x.id !== m.id)); }}>Delete</button>
        </div>
      </div>)}
      {!shown.length && <p className="muted">Koi memory nahi mili.</p>}
    </section>
  );
}
