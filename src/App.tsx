import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, Bot, BrainCircuit, Check, CircleHelp, Command, FileJson, MessageSquare,
  MoreHorizontal, Plug, Plus, Search, Send, Settings2, ShieldCheck, Sparkles,
  Trash2, Upload, Users, X, AlertTriangle
} from "lucide-react";
import type { Agent, ChatMessage, InstalledPlugin } from "./types";
import ConnectionsView, { emptyConnections, type Connection, type Connections } from "./components/Connections";
import { call, chat, type Backend, type ProviderId } from "./lib/api";
import { buildContext } from "./lib/context";
import { validatePlugin } from "./lib/plugins";
import { route } from "./lib/routing";
import Teams from "./components/Teams";
import { nextProvider, thread } from "./lib/failover";
import Hub from "./components/Hub";
import Account from "./components/Account";
import Monitor from "./components/Monitor";
import Knowledge from "./components/Knowledge";
import { find, loadKBs, ragBlock, sourceList, type Hit } from "./lib/knowledge";
import Integrations from "./components/Integrations";
import { addLog, findTool, loadTools, parseUse, toolBlock } from "./lib/tools";
import Automations from "./components/Automations";
import MemoryView from "./components/Memory";
import { addMemory, loadMemories, loadProject, saveMemories, withMemory } from "./lib/memory";

const initialAgents: Agent[] = [
  { id: "gemini", name: "Gemini", provider: "Google", role: "Research & exploration", status: "online", color: "#78a6ff", isBuiltIn: true },
  { id: "chatgpt", name: "ChatGPT", provider: "OpenAI", role: "Planning & reasoning", status: "online", color: "#58c9a5", isBuiltIn: true },
  { id: "claude", name: "Claude", provider: "Anthropic", role: "Writing & analysis", status: "online", color: "#e6a06d", isBuiltIn: true }
];

const initialMessages: ChatMessage[] = [
  { id: "m1", author: "system", text: "Welcome to AI Nexus. Your workspace is ready. Add agents and address one with @AgentName.", time: "Now" },
  { id: "m2", author: "you", text: "I want to research an idea with my AI team.", time: "Now" },
  { id: "m3", author: "system", text: "Connections tab me providers connect karo. Sirf @mention kiya hua agent jawab dega. /private se shuru karo to message sirf usi agent ko dikhega.", time: "Now" }
];

function load<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) as T : fallback; }
  catch { return fallback; }
}
function save(key: string, value: unknown) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full */ } }
const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function makeId() { return Math.random().toString(36).slice(2, 10); }

export default function App() {
  const [agents, setAgents] = useState<Agent[]>(initialAgents);
  const [messages, setMessages] = useState<ChatMessage[]>(() => load("ainexus.chat.v1", initialMessages));
  const [backend, setBackend] = useState<Backend>(() => load("ainexus.backend.v1", { url: "", token: "" }));
  // Connected status is never persisted: it must be re-verified against the backend.
  const [connections, setConnections] = useState<Connections>(() => {
    const c = emptyConnections();
    const models = load<Record<string, string>>("ainexus.models.v1", {});
    (Object.keys(c) as ProviderId[]).forEach(id => { c[id].model = models[id] ?? ""; });
    return c;
  });
  const [sending, setSending] = useState(false);
  const [view, setView] = useState("all");
  const [autoSwitch, setAutoSwitch] = useState(() => load("ainexus.autoswitch", false));
  useEffect(() => { save("ainexus.autoswitch", autoSwitch); }, [autoSwitch]);
  const busyRef = useRef(false);
  const [draft, setDraft] = useState("");
  const [activeTab, setActiveTab] = useState<"chat" | "agents" | "plugins" | "connections" | "teams" | "memory" | "automation">("chat");
  const [plugins, setPlugins] = useState<InstalledPlugin[]>(() => {
    try { return JSON.parse(localStorage.getItem("ainexus.plugins.v1") || "[]") as InstalledPlugin[]; }
    catch { return []; }
  });
  const [pluginError, setPluginError] = useState("");
  const [pluginNotice, setPluginNotice] = useState("Only signed-off manifest metadata is imported. Executable plugin code is not run.");
  const pluginFileRef = useRef<HTMLInputElement>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [agentName, setAgentName] = useState("");
  const [provider, setProvider] = useState("");
  const [role, setRole] = useState("");
  const [search, setSearch] = useState("");
  const [selectedAgent, setSelectedAgent] = useState("all");
  const [notice, setNotice] = useState("Connect providers in the Connections tab");

  const onlineCount = agents.filter(a => a.status === "online").length;
  useEffect(() => { localStorage.setItem("ainexus.plugins.v1", JSON.stringify(plugins)); }, [plugins]);
  useEffect(() => { save("ainexus.chat.v1", messages.slice(-200)); }, [messages]);
  useEffect(() => { save("ainexus.backend.v1", backend); }, [backend]);
  useEffect(() => { save("ainexus.models.v1", Object.fromEntries(Object.entries(connections).map(([k, v]) => [k, v.model]))); }, [connections]);
  const updateConnection = (id: ProviderId, patch: Partial<Connection>) => setConnections(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  const linked = Object.values(connections).filter(c => c.status === "connected").length;
  const filteredAgents = useMemo(() => agents.filter(a =>
    `${a.name} ${a.provider} ${a.role}`.toLowerCase().includes(search.toLowerCase())
  ), [agents, search]);

  function addAgent(e: React.FormEvent) {
    e.preventDefault();
    if (!agentName.trim()) return;
    const a: Agent = {
      id: makeId(), name: agentName.trim(), provider: provider.trim() || "Custom",
      role: role.trim() || "General assistant", status: "paused",
      color: ["#b79aff", "#f1c36b", "#73c7df", "#e88bb2"][agents.length % 4]
    };
    setAgents(prev => [...prev, a]);
    setAgentName(""); setProvider(""); setRole(""); setShowAdd(false);
    setActiveTab("agents");
    setNotice(`${a.name} profile added. Connect a provider in the upcoming connector phase.`);
  }

  function toggleAgent(id: string) {
    setAgents(prev => prev.map(a => a.id === id ? { ...a, status: a.status === "online" ? "paused" : "online" } : a));
  }

  function removeAgent(id: string) {
    const a = agents.find(x => x.id === id);
    if (a?.isBuiltIn) { setNotice("Built-in sample profiles cannot be removed."); return; }
    setAgents(prev => prev.filter(x => x.id !== id));
    setNotice(`${a?.name ?? "Agent"} removed from this local team.`);
  }


  async function importPluginFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPluginError("");
    if (file.size > 64 * 1024) { setPluginError("Plugin manifest is too large. Maximum size is 64 KB."); return; }
    if (!file.name.endsWith(".ainexus.json") && !file.name.endsWith(".json")) { setPluginError("Choose an AI Nexus .ainexus.json manifest file."); return; }
    try {
      const manifest = validatePlugin(JSON.parse(await file.text()));
      if (plugins.some(p => p.id === manifest.id)) throw new Error("A plugin with this ID is already installed.");
      setPlugins(prev => [...prev, { ...manifest, enabled: false, installedAt: new Date().toISOString() }]);
      setPluginNotice(`${manifest.name} manifest imported. It cannot run code or call providers.`);
    } catch (err) { setPluginError(err instanceof Error ? err.message : "Could not read this plugin file."); }
  }

  function togglePlugin(id: string) {
    setPlugins(prev => prev.map(p => p.id === id ? { ...p, enabled: !p.enabled } : p));
  }

  function uninstallPlugin(id: string) {
    const plugin = plugins.find(p => p.id === id);
    setPlugins(prev => prev.filter(p => p.id !== id));
    setPluginNotice(`${plugin?.name ?? "Plugin"} manifest removed from this device.`);
  }

  const note = (text: string) => setMessages(prev => [...prev, { id: makeId(), author: "system", text, time: now() }]);

  function remember(m: ChatMessage) {
    try {
      // A private chat message stays limited to the agent it was shared with.
      const access = m.visibility === "direct" ? (m.recipients?.[0] ?? "private") as "private" : "all";
      saveMemories(addMemory(loadMemories(), { text: m.text, category: "Note", project: loadProject(), access, source: `Chat: ${m.author}` }));
      setNotice("Memory me save ho gaya.");
    } catch (e) { setNotice((e as Error).message); }
  }

  async function sendMessage(e?: { preventDefault: () => void }) {
    e?.preventDefault();
    if (!draft.trim() || busyRef.current) return; // blocks double submit
    const r = route(draft.trim(), agents);
    if (!r.text) return;
    if (r.private && !r.targets.length) { note("/private ke saath @agent bhi likho."); return; }
    busyRef.current = true; setSending(true);
    const visibility = r.private ? "direct" as const : "shared" as const;
    const mine: ChatMessage = { id: makeId(), author: "you", text: r.text, time: now(), visibility, recipients: r.targets };
    let history = [...messages, mine];
    setMessages(prev => [...prev, mine]);
    setDraft("");
    r.unknown.forEach(n => note(`"${n}" naam ka agent nahi mila.`));
    if (!r.targets.length && !r.unknown.length) note("Shared chat me save ho gaya. Jawab ke liye @Gemini, @ChatGPT ya @Claude likho.");

    try {
      const queue = [...r.targets]; // a switch appends to this queue
      for (const id of queue) {
        const agent = agents.find(a => a.id === id)!;
        const conn = connections[id as ProviderId];
        if (agent.status !== "online") { note(`${agent.name} paused hai.`); continue; }
        if (!agent.isBuiltIn || !conn) { note(`${agent.name} ke liye koi provider adapter nahi hai.`); continue; }
        if (conn.status !== "connected") { note(`${agent.name} connected nahi hai. Connections tab me Connect karo.`); continue; }
        try {
          const turns = withMemory(buildContext(id, history), loadMemories(), id, loadProject(), r.text);
          const use = parseUse(r.text);
          if (use) {
            const tool = findTool(loadTools(), use.id, id); // permission check before every call
            const started = Date.now();
            const log = { tool: tool.id, agent: id, time: new Date().toISOString() };
            try {
              const result = await call<{ text: string; source: string }>(backend, "/api/plugin", { url: tool.url, secretName: tool.secretName, query: use.query });
              addLog({ ...log, ok: true, ms: Date.now() - started });
              const last = turns[turns.length - 1];
              turns[turns.length - 1] = { ...last, content: last.content + toolBlock(tool, result) };
            } catch (toolError) {
              addLog({ ...log, ok: false, ms: Date.now() - started, error: (toolError as Error).message });
              note(`Tool fail: ${(toolError as Error).message}`);
              continue;
            }
          }
          const question = r.text.match(/\/docs\s+([\s\S]+)/)?.[1];
          let hits: Hit[] = [];
          if (question) {
            const kbs = await loadKBs();
            // Semantic vector is optional: keyword search still works if embedding fails.
            const vector = await call<{ model: string; vectors: number[][] }>(backend, "/api/embed", { texts: [question.slice(0, 2000)] })
              .then(v => ({ model: v.model, vec: v.vectors[0] }), () => undefined);
            hits = find(kbs, id, loadProject(), question, vector);
            if (!hits.length) { note(`${agent.name}: permitted documents me iski jankari nahi mili.`); continue; }
            const last = turns[turns.length - 1];
            turns[turns.length - 1] = { ...last, content: last.content + ragBlock(hits) };
          }
          const res = await chat(backend, id as ProviderId, conn.model, turns, `${mine.id}-${id}`);
          const reply: ChatMessage = { id: makeId(), author: id, text: res.text + (hits.length ? sourceList(hits) : ""), time: now(), visibility, recipients: r.private ? [id] : [] };
          history = [...history, reply];
          setMessages(prev => [...prev, reply]);
        } catch (err) {
          const message = (err as Error).message;
          const broken = ["invalid_key", "auth_failed", "unsupported_model", "config_required", "unauthorized"].includes((err as { code?: string }).code ?? "");
          updateConnection(id as ProviderId, broken ? { status: "error", error: message } : { error: message });
          note(`${agent.name}: ${message}`);
          const connected = Object.entries(connections).filter(([k, c]) => c.status === "connected" && agents.find(a => a.id === k)?.status === "online").map(([k]) => k);
          const next = nextProvider((err as { code?: string }).code ?? "", queue, connected, r.private);
          const nextName = agents.find(a => a.id === next)?.name;
          if (next && (autoSwitch || window.confirm(`${agent.name} jawab nahi de paya. Ye chat context ${nextName} ko bhej kar poochhein?`))) {
            queue.push(next);
            note(`Switch: ab ${nextName} jawab dega (${agent.name} ki jagah).`);
          }
        }
      }
    } finally { busyRef.current = false; setSending(false); }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><BrainCircuit size={22}/></div>
          <div><div className="brand-name">AI NEXUS</div><div className="brand-sub">MULTI-AGENT WORKSPACE</div></div>
        </div>
        <button className={`nav-item ${activeTab === "chat" ? "active" : ""}`} onClick={() => setActiveTab("chat")}><MessageSquare size={18}/> Shared Chat</button>
        <button className={`nav-item ${activeTab === "agents" ? "active" : ""}`} onClick={() => setActiveTab("agents")}><Users size={18}/> Agent Management <span className="nav-count">{agents.length}</span></button>
        <button className={`nav-item ${activeTab === "plugins" ? "active" : ""}`} onClick={() => setActiveTab("plugins")}><Plug size={18}/> Plugin Library <span className="nav-count">{plugins.length}</span></button>
        <button className={`nav-item ${activeTab === "connections" ? "active" : ""}`} onClick={() => setActiveTab("connections")}><Activity size={18}/> Connections <span className="nav-count">{linked}</span></button>
        <button className={`nav-item ${activeTab === "teams" ? "active" : ""}`} onClick={() => setActiveTab("teams")}><Sparkles size={18}/> AI Teams</button>
        <button className={`nav-item ${activeTab === "memory" ? "active" : ""}`} onClick={() => setActiveTab("memory")}><FileJson size={18}/> Memory</button>
        <button className={`nav-item ${activeTab === "automation" ? "active" : ""}`} onClick={() => setActiveTab("automation")}><Command size={18}/> Automations</button>
        <div className="side-label">YOUR TEAM <button className="icon-btn small" onClick={() => setShowAdd(true)} aria-label="Add agent"><Plus size={15}/></button></div>
        <div className="side-agents">
          {agents.map(a => <button key={a.id} className="side-agent" onClick={() => { setSelectedAgent(a.id); setActiveTab("agents"); }}>
            <span className="agent-dot" style={{ background: a.color }}></span><span>{a.name}</span><span className={`tiny-status ${a.status}`}></span>
          </button>)}
        </div>
        <div className="sidebar-bottom">
          <div className="secure-note"><ShieldCheck size={16}/><span>Secure workspace<br/><b>Provider keys stay on backend</b></span></div>
          <div className="profile"><div className="avatar">U</div><div><b>Your Workspace</b><small>Personal team</small></div><MoreHorizontal size={18}/></div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="mobile-brand"><div className="brand-mark"><BrainCircuit size={19}/></div><b>AI NEXUS</b></div>
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-sep">/</span><b>{activeTab === "chat" ? "Shared Chat" : activeTab === "agents" ? "Agent Management" : activeTab === "plugins" ? "Plugin Library" : activeTab === "teams" ? "AI Teams" : activeTab === "memory" ? "Memory" : activeTab === "automation" ? "Automations" : "Connections"}</b></div>
          <div className="top-actions"><div className="connection-pill"><span className="pulse"></span>{onlineCount} / {agents.length} enabled</div><button className="icon-btn" onClick={() => setActiveTab("connections")} aria-label="Connections"><Settings2 size={18}/></button></div>
        </header>

        {/* Always mounted so a running task survives tab changes. */}
        <div hidden={activeTab !== "teams"}><Teams backend={backend} connections={connections}/></div>
        {activeTab === "teams" ? null : activeTab === "memory" ? <><section className="agents-view"><Knowledge backend={backend}/></section><MemoryView/></> : activeTab === "automation" ? <Automations backend={backend}/> : activeTab === "chat" ? (
          <section className="chat-view">
            <div className="chat-heading">
              <div><div className="eyebrow"><Sparkles size={13}/> YOUR AI TEAM</div><h1>Shared workspace</h1><p>One conversation. Multiple minds. You choose who speaks.</p></div>
              <button className="secondary-btn" onClick={() => setActiveTab("agents")}><Users size={16}/> Manage team</button>
            </div>
            <div className="team-strip">
              <div className="team-strip-title"><span className="live-dot"></span> TEAM <span className="muted">· {onlineCount} enabled profiles</span></div>
              <div className="team-avatars">{agents.slice(0, 8).map(a => <div key={a.id} className="mini-avatar" title={a.name} style={{ borderColor: a.color, color: a.color }}>{a.name.slice(0,1).toUpperCase()}</div>)}<button className="add-avatar" onClick={() => setShowAdd(true)}><Plus size={15}/></button></div>
              <div className="listening-caption">Agents ko shared context tabhi bheja jata hai jab aap unhe @mention karte ho.</div>
            </div>
            <div className="conn-actions">
              <select aria-label="Conversation" value={view} onChange={e => setView(e.target.value)}>
                <option value="all">Sab AI</option><option value="gemini">Gemini chat</option><option value="chatgpt">ChatGPT chat</option><option value="claude">Claude chat</option>
              </select>
              <span><input type="checkbox" checked={autoSwitch} onChange={e => setAutoSwitch(e.target.checked)} /> Auto switch</span>
            </div>
            <div className="messages">
              {thread(messages, view).map(m => <div className={`message-row ${m.author === "you" ? "mine" : ""}`} key={m.id}>
                {m.author !== "you" && <div className="message-avatar">{m.author === "system" ? <Command size={16}/> : <Bot size={16}/>}</div>}
                <div className="message-content">
                  <div className="message-meta"><b>{m.author === "you" ? "You" : m.author === "system" ? "AI Nexus" : agents.find(a => a.id === m.author)?.name ?? m.author}{m.visibility === "direct" ? " · private" : ""}</b><span>{m.time}</span></div>
                  <div className={`bubble ${m.author === "you" ? "mine-bubble" : ""}`}>{m.text}</div>
                  {m.author !== "system" && <button className="remember-btn" onClick={() => remember(m)}>Remember</button>}
                </div>
                {m.author === "you" && <div className="message-avatar user-avatar">U</div>}
              </div>)}
            </div>
            <div className="composer-wrap">
              <div className="mention-hint"><span>@</span> {sending ? "Jawab aa raha hai…" : "Mention an agent to address it · everyone else stays silent"}</div>
              <form className="composer" onSubmit={sendMessage}>
                <textarea value={draft} onChange={e => setDraft(e.target.value)} placeholder="Message your team… Try: @Gemini research this topic" rows={2} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(e); } }}/>
                <button className="send-btn" type="submit" disabled={!draft.trim() || sending}><Send size={17}/></button>
              </form>
              <div className="composer-footer"><span><ShieldCheck size={13}/> You control who can respond</span><span>Enter to send · Shift + Enter for new line</span></div>
            </div>
          </section>
        ) : activeTab === "agents" ? (
          <section className="agents-view">
            <div className="chat-heading">
              <div><div className="eyebrow"><Users size={13}/> TEAM CONFIGURATION</div><h1>Agent management</h1><p>Add and organize the AI profiles in your workspace.</p></div>
              <button className="primary-btn" onClick={() => setShowAdd(true)}><Plus size={17}/> Add agent</button>
            </div>
            <div className="stats-grid">
              <div className="stat-card"><span>Total agents</span><b>{agents.length}</b><small>Profiles in this workspace</small></div>
              <div className="stat-card"><span>Enabled</span><b>{onlineCount}</b><small>Can be mentioned</small></div>
              <div className="stat-card"><span>Provider links</span><b>{linked}</b><small>Verified connections</small></div>
            </div>
            <div className="agent-toolbar"><div className="search-box"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search agents…"/></div><span className="muted">{filteredAgents.length} agents</span></div>
            <div className="agent-grid">
              {filteredAgents.map(a => <article className="agent-card" key={a.id}>
                <div className="agent-card-top"><div className="large-agent-avatar" style={{ background: `${a.color}1c`, color: a.color }}><Bot size={23}/></div><button className="icon-btn" onClick={() => removeAgent(a.id)} title={a.isBuiltIn ? "Built-in sample" : "Remove agent"}><MoreHorizontal size={18}/></button></div>
                <h3>{a.name}</h3><div className="provider-name">{a.provider}</div><p>{a.role}</p>
                <div className="agent-card-bottom"><span className={`status-label ${a.status}`}>{a.status === "online" ? "● Enabled" : "○ Paused"}</span><button className={`toggle ${a.status === "online" ? "on" : ""}`} onClick={() => toggleAgent(a.id)} aria-label={`Toggle ${a.name}`}><span/></button></div>
                <div className="connector-state"><Activity size={13}/> {a.isBuiltIn ? (connections[a.id as ProviderId]?.status === "connected" ? "Connected" : "Not connected") : "No provider adapter"}</div>
              </article>)}
              <button className="add-agent-card" onClick={() => setShowAdd(true)}><div className="add-big"><Plus size={23}/></div><b>Add another agent</b><span>Expand your AI team</span></button>
            </div>
          </section>
        ) : activeTab === "connections" ? (
          <><Hub/><Account backend={backend} onBackend={setBackend}/><ConnectionsView key={backend.token} backend={backend} onBackend={setBackend} connections={connections} onChange={updateConnection}/><Monitor backend={backend}/></>
        ) : (
          <section className="agents-view plugins-view">
            <Integrations backend={backend}/>
            <div className="chat-heading">
              <div><div className="eyebrow"><Plug size={13}/> UNIVERSAL CONNECTOR SYSTEM</div><h1>Plugin library</h1><p>Import and manage AI connector manifests for your workspace.</p></div>
              <button className="primary-btn" onClick={() => pluginFileRef.current?.click()}><Upload size={16}/> Import plugin</button>
              <input ref={pluginFileRef} type="file" accept=".json,.ainexus.json,application/json" hidden onChange={importPluginFile}/>
            </div>
            <div className="plugin-safety"><ShieldCheck size={18}/><div><b>Safe manifest-only installer</b><span>Plugin files are data only. No code is executed and they get no access to API keys. Live adapters ship with the backend.</span></div></div>
            <div className="plugin-toolbar"><div><b>Installed plugins</b><span>{plugins.length} manifest{plugins.length === 1 ? "" : "s"}</span></div><button className="secondary-btn" onClick={() => pluginFileRef.current?.click()}><Plus size={15}/> Add plugin file</button></div>
            {pluginError && <div className="plugin-error"><AlertTriangle size={16}/>{pluginError}</div>}
            {plugins.length === 0 ? (
              <div className="plugin-empty"><div className="empty-icon"><FileJson size={28}/></div><h3>No plugins installed</h3><p>Import an AI Nexus manifest file to register a connector in this workspace.</p><button className="secondary-btn" onClick={() => pluginFileRef.current?.click()}><Upload size={15}/> Choose plugin manifest</button><small>Supported file: .ainexus.json · Maximum 64 KB</small></div>
            ) : (
              <div className="plugin-grid">{plugins.map(plugin => <article className="plugin-card" key={plugin.id}>
                <div className="plugin-card-head"><div className="plugin-file-icon"><FileJson size={22}/></div><span className={`plugin-state ${plugin.enabled ? "enabled" : "disabled"}`}>{plugin.enabled ? "Enabled" : "Disabled"}</span></div>
                <h3>{plugin.name}</h3><div className="plugin-provider">{plugin.provider} · v{plugin.version}</div><p>{plugin.description}</p>
                <div className="plugin-capabilities">{plugin.capabilities.map(cap => <span key={cap}>{cap}</span>)}</div>
                <div className="plugin-id">ID: {plugin.id} · Permissions: {plugin.permissions?.join(", ") || "none"}</div>
                <div className="plugin-card-actions"><button className={`toggle ${plugin.enabled ? "on" : ""}`} onClick={() => togglePlugin(plugin.id)} aria-label={`Toggle ${plugin.name}`}><span/></button><span className="plugin-action-label">{plugin.enabled ? "Enabled locally" : "Disabled locally"}</span><button className="icon-btn danger-btn" onClick={() => uninstallPlugin(plugin.id)} title="Uninstall manifest"><Trash2 size={15}/></button></div>
                <div className="connector-state"><AlertTriangle size={13}/> Manifest only · Not connected to provider</div>
              </article>)}</div>
            )}
            <div className="plugin-notice"><Check size={14}/>{pluginNotice}</div>
            <div className="plugin-format"><b>Plugin package format</b><p>Each package is a JSON manifest with schemaVersion, id, name, version, provider, description and capabilities. Connector code will be supplied by trusted app releases or server-side adapters—not arbitrary scripts inside downloaded files.</p></div>
          </section>
        )}
        <footer className="statusbar"><span><span className="status-dot"></span> {notice}</span><span>AI NEXUS <b>v1.1.0</b></span></footer>
      </main>
      <nav className="mobile-nav">
        {(["chat", "agents", "plugins", "teams", "memory", "automation", "connections"] as const).map(t => <button key={t} className={activeTab === t ? "active" : ""} onClick={() => setActiveTab(t)}>{t === "automation" ? "Auto" : t === "connections" ? "Connect" : t[0].toUpperCase() + t.slice(1)}</button>)}
      </nav>

      {showAdd && <div className="modal-backdrop" onClick={() => setShowAdd(false)}>
        <form className="modal" onSubmit={addAgent} onClick={e => e.stopPropagation()}>
          <div className="modal-head"><div><div className="eyebrow"><Plus size={13}/> NEW TEAM MEMBER</div><h2>Add an agent</h2></div><button type="button" className="icon-btn" onClick={() => setShowAdd(false)}><X size={19}/></button></div>
          <label>Agent name<input autoFocus value={agentName} onChange={e => setAgentName(e.target.value)} placeholder="e.g. DeepSeek" required/></label>
          <label>Provider<input value={provider} onChange={e => setProvider(e.target.value)} placeholder="e.g. DeepSeek"/></label>
          <label>Role / responsibility<input value={role} onChange={e => setRole(e.target.value)} placeholder="e.g. Coding and debugging"/></label>
          <div className="modal-note"><CircleHelp size={15}/> This creates a local agent profile. Only Gemini, ChatGPT and Claude have live adapters.</div>
          <div className="modal-actions"><button type="button" className="secondary-btn" onClick={() => setShowAdd(false)}>Cancel</button><button className="primary-btn" type="submit"><Plus size={16}/> Add to team</button></div>
        </form>
      </div>}
    </div>
  );
}