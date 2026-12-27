import { useEffect, useState } from "react";
import { call, type Backend } from "../lib/api";
import { extractText } from "../lib/extract";
import { addDoc, find, loadKBs, saveKBs, type Hit, type KB } from "../lib/knowledge";
import { loadProject } from "../lib/memory";
import { PROVIDERS } from "./Connections";

export default function Knowledge({ backend }: { backend: Backend }) {
  const [kbs, setKbs] = useState<KB[]>([]);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const project = loadProject();
  useEffect(() => { loadKBs().then(setKbs, () => setMsg("Storage load fail.")); }, []);

  async function commit(next: KB[]) { await saveKBs(next); setKbs(next); setHits([]); }
  const patch = (id: string, p: Partial<KB>) => commit(kbs.map(k => k.id === id ? { ...k, ...p } : k));

  async function upload(kb: KB, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const next = addDoc(kb, file.name, await extractText(file.name, await file.arrayBuffer()));
      await commit(kbs.map(k => k.id === kb.id ? next : k));
      setMsg("Document save ho gaya (keyword search ready).");
    } catch (err) { setMsg((err as Error).message); }
    setBusy(false);
  }
  async function index(kb: KB) {
    setBusy(true);
    const next: KB = structuredClone(kb);
    const pending = next.docs.flatMap(d => d.chunks).filter(c => !c.vec);
    try {
      for (let i = 0; i < pending.length; i += 20) {
        setMsg(`Indexing ${i}/${pending.length}…`);
        const batch = pending.slice(i, i + 20);
        const r = await call<{ model: string; vectors: number[][] }>(backend, "/api/embed", { texts: batch.map(c => c.text) });
        batch.forEach((c, n) => { c.model = r.model; c.vec = r.vectors[n].map(x => Math.round(x * 10000) / 10000); });
      }
      setMsg("Semantic index ready.");
    } catch (err) { setMsg((err as Error).message); }
    await commit(kbs.map(k => k.id === kb.id ? next : k)); // keep whatever got indexed
    setBusy(false);
  }

  return (
    <>
      <div className="conn-card">
        <b>Knowledge Bases · {project}</b>
        <span className="muted">Chat me: @Gemini /docs aapka sawal</span>
        <label>Naya Knowledge Base<input value={name} onChange={e => setName(e.target.value)} /></label>
        <button className="primary-btn" disabled={busy || !name.trim()} onClick={() => { void commit([...kbs, { id: Math.random().toString(36).slice(2, 10), name: name.trim(), project, agents: [], docs: [] }]); setName(""); }}>Create</button>
        {msg && <div className="muted">{msg}</div>}
      </div>
      {kbs.filter(k => k.project === project).map(k => <div className="conn-card" key={k.id}>
        <b>{k.name}</b>
        <div className="conn-actions">{PROVIDERS.map(p => <span key={p.id}><input type="checkbox" disabled={busy} checked={k.agents.includes(p.id)} onChange={e => patch(k.id, { agents: e.target.checked ? [...k.agents, p.id] : k.agents.filter(a => a !== p.id) })} /> {p.name}</span>)}</div>
        <label>Upload (DOCX, TXT, MD, CSV, JSON, HTML)<input type="file" disabled={busy} accept=".docx,.txt,.md,.csv,.json,.html,.htm" onChange={e => upload(k, e)} /></label>
        {k.docs.map(d => <details key={d.id}>
          <summary>{d.name} · v{d.version} · {d.chunks.filter(c => c.vec).length}/{d.chunks.length} indexed</summary>
          {d.chunks.slice(0, 5).map(c => <div className="bubble muted" key={c.section}>[{c.section}] {c.text.slice(0, 300)}</div>)}
          <button className="secondary-btn" disabled={busy} onClick={() => { if (window.confirm("Document delete karein?")) void patch(k.id, { docs: k.docs.filter(x => x.id !== d.id) }); }}>Delete document</button>
        </details>)}
        <div className="conn-actions">
          <button className="secondary-btn" disabled={busy || !k.docs.length} onClick={() => index(k)}>Semantic index (API use)</button>
          <button className="secondary-btn" disabled={busy} onClick={() => { if (window.confirm("Poora Knowledge Base delete karein?")) void commit(kbs.filter(x => x.id !== k.id)); }}>Delete KB</button>
        </div>
      </div>)}
      <div className="conn-card">
        <label>Keyword search<input value={query} onChange={e => { setQuery(e.target.value); setHits(find(kbs, "user", project, e.target.value)); }} /></label>
        {hits.map((h, i) => <div className="bubble" key={i}><b>{h.doc.name} · section {h.chunk.section}</b>{"\n"}{h.chunk.text}</div>)}
      </div>
    </>
  );
}
