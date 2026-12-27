import { createAdapter } from "./base.mjs";
const API = "https://api.anthropic.com/v1";

export const ClaudeAdapter = opts => createAdapter({
  headers: key => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }),
  modelUrl: m => `${API}/models/${m}`,
  listUrl: `${API}/models?limit=100`,
  parseModels: d => (d.data ?? []).map(m => m.id),
  chatUrl: () => `${API}/messages`,
  body: (model, messages, system) => ({ model, max_tokens: 4096, system, messages }),
  usage: d => ({ input: d.usage?.input_tokens, output: d.usage?.output_tokens }),
  parse: d => (d.content ?? []).filter(c => c.type === "text").map(c => c.text).join("")
}, { model: "claude-haiku-5-5", ...opts });
