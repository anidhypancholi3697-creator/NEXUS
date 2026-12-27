import { createAdapter } from "./base.mjs";
const API = "https://generativelanguage.googleapis.com/v1beta";

export const GeminiAdapter = opts => createAdapter({
  headers: key => ({ "x-goog-api-key": key }),
  modelUrl: m => `${API}/models/${m}`,
  listUrl: `${API}/models?pageSize=200`,
  parseModels: d => (d.models ?? []).filter(m => m.supportedGenerationMethods?.includes("generateContent")).map(m => m.name.replace("models/", "")),
  chatUrl: m => `${API}/models/${m}:generateContent`,
  body: (_m, messages, system) => ({
    systemInstruction: { parts: [{ text: system }] },
    contents: messages.map(x => ({ role: x.role === "assistant" ? "model" : "user", parts: [{ text: x.content }] })),
    generationConfig: { maxOutputTokens: 4096 }
  }),
  usage: d => ({ input: d.usageMetadata?.promptTokenCount, output: d.usageMetadata?.candidatesTokenCount + (d.usageMetadata?.thoughtsTokenCount ?? 0) }),
  parse: d => (d.candidates?.[0]?.content?.parts ?? []).filter(p => !p.thought).map(p => p.text ?? "").join("")
}, { model: "gemini-3.5-flash-lite", ...opts });
