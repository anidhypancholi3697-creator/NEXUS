import { createAdapter } from "./base.mjs";
const API = "https://api.openai.com/v1";

export const OpenAIAdapter = opts => createAdapter({
  headers: key => ({ authorization: `Bearer ${key}` }),
  modelUrl: m => `${API}/models/${m}`,
  listUrl: `${API}/models`,
  parseModels: d => (d.data ?? []).map(m => m.id).filter(id => id.startsWith("gpt-")).sort(),
  chatUrl: () => `${API}/responses`,
  body: (model, messages, system) => ({ model, instructions: system, input: messages, max_output_tokens: 4096, store: false }),
  usage: d => ({ input: d.usage?.input_tokens, output: d.usage?.output_tokens }),
  parse: d => (d.output ?? []).filter(o => o.type === "message").flatMap(o => o.content ?? [])
    .filter(c => c.type === "output_text").map(c => c.text).join("")
}, { model: "gpt-6-luna", ...opts });
