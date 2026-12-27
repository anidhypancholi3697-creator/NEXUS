const SWITCHABLE = ["rate_limit", "unavailable", "timeout", "invalid_key", "auth_failed", "unsupported_model"];
export const PROVIDER_IDS = ["gemini", "chatgpt", "claude"];

/** Next connected provider not yet tried. Private messages never move to another provider. */
export function nextProvider(code: string, tried: string[], connected: string[], isPrivate: boolean): string | null {
  if (isPrivate || !SWITCHABLE.includes(code)) return null;
  return PROVIDER_IDS.find(id => connected.includes(id) && !tried.includes(id)) ?? null;
}

/** Each provider's own history: its replies plus the user messages sent to it. */
export const thread = <T extends { author: string; recipients?: string[] }>(messages: T[], id: string): T[] =>
  id === "all" ? messages : messages.filter(m => m.author === id || (m.author === "you" && m.recipients?.includes(id)));
