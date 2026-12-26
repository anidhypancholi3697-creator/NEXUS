import type { ChatMessage } from "../types";

export type Turn = { role: "user" | "assistant"; content: string };
export const LIMITS = { maxMessages: 20, maxChars: 12000, digestChars: 1500 };

/** System notices are never sent. Direct messages are visible only to their own agent. */
export function visibleTo(agentId: string, messages: ChatMessage[]): ChatMessage[] {
  const seen = new Set<string>();
  return messages.filter(m => {
    if (seen.has(m.id) || m.author === "system") return false;
    seen.add(m.id);
    return m.visibility !== "direct" || (m.recipients ?? []).includes(agentId);
  });
}

export function buildContext(agentId: string, messages: ChatMessage[], limits = LIMITS): Turn[] {
  const all = visibleTo(agentId, messages);
  const recent: ChatMessage[] = [];
  let used = 0;
  for (let i = all.length - 1; i >= 0 && recent.length < limits.maxMessages; i--) {
    const size = all[i].text.length;
    if (recent.length && used + size > limits.maxChars) break;
    recent.unshift(all[i]);
    used += size;
  }
  const turns: Turn[] = recent.map(m => {
    const body = m.text.slice(0, limits.maxChars);
    if (m.author === agentId) return { role: "assistant", content: body };
    return { role: "user", content: `[${m.author === "you" ? "User" : m.author}]: ${body}` };
  });

  // Older messages become a short extractive digest (trimmed lines, not an AI summary).
  const older = all.slice(0, all.length - recent.length);
  if (older.length) {
    const digest = older.map(m => `${m.author === "you" ? "User" : m.author}: ${m.text.replace(/\s+/g, " ").slice(0, 100)}`)
      .join("\n").slice(-limits.digestChars);
    turns.unshift({ role: "user", content: `Earlier conversation (trimmed):\n${digest}` });
  }

  // Providers expect alternating roles starting with "user".
  const merged: Turn[] = [];
  for (const t of turns) {
    const last = merged[merged.length - 1];
    if (last && last.role === t.role) last.content += `\n\n${t.content}`;
    else merged.push({ ...t });
  }
  if (merged[0]?.role === "assistant") merged.unshift({ role: "user", content: "(conversation continues)" });
  return merged;
}
