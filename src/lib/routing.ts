export type Route = { targets: string[]; unknown: string[]; private: boolean; text: string };
type Named = { id: string; name: string };

const ALIASES: Record<string, string> = { openai: "chatgpt", gpt: "chatgpt", anthropic: "claude", google: "gemini" };

/** Only explicitly @mentioned agents are targets. No mention = nobody is called. */
export function route(input: string, agents: Named[]): Route {
  const isPrivate = /^\/private\s+/i.test(input);
  const text = input.replace(/^\/private\s+/i, "").trim();
  const targets: string[] = [];
  const unknown: string[] = [];
  // "@" must start the text or follow a space/bracket, so emails are ignored.
  for (const m of text.matchAll(/(?<=^|[\s(,])@([a-zA-Z0-9_-]+)/g)) {
    const wanted = m[1].toLowerCase();
    const id = ALIASES[wanted] ?? wanted;
    const agent = agents.find(a => a.id.toLowerCase() === id || a.name.toLowerCase() === wanted);
    if (!agent) unknown.push(m[1]);
    else if (!targets.includes(agent.id)) targets.push(agent.id);
  }
  return { targets, unknown, private: isPrivate, text };
}
