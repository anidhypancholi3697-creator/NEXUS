import type { Turn } from "./context";
import { loadProject } from "./memory";
import { record } from "./metrics";

export type Backend = { url: string; token: string };
export type ProviderId = "gemini" | "chatgpt" | "claude";

export const errorText: Record<string, string> = {
  config_required: "Backend configuration required.",
  unauthorized: "Backend access token galat hai.",
  invalid_key: "Provider API key invalid hai.",
  auth_failed: "Provider ne access deny kiya (permission / billing check karo).",
  rate_limit: "Provider rate limit ya quota khatam. Thodi der baad try karo.",
  unsupported_model: "Ye model supported nahi hai. Doosra model chuno.",
  unavailable: "Provider server unavailable hai.",
  timeout: "Request timeout ho gayi.",
  network: "Network error: backend tak nahi pahunch paaye.",
  bad_request: "Provider ne request reject kar di.",
  empty_response: "Provider se koi text nahi mila.",
  account: "",
  duplicate: "Ye request pehle se process ho chuki hai."
};

export class ApiError extends Error {
  code: string;
  constructor(code: string, detail = "") {
    super([errorText[code] ?? "Unknown error.", detail].filter(Boolean).join(" "));
    this.code = code;
  }
}

export async function call<T>(backend: Backend, path: string, body?: unknown): Promise<T> {
  if (!backend.url || !backend.token) throw new ApiError("config_required");
  let res: Response;
  try {
    res = await fetch(backend.url.replace(/\/+$/, "") + path, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${backend.token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(100_000)
    });
  } catch (e) {
    throw new ApiError((e as Error).name === "TimeoutError" ? "timeout" : "network");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiError(data?.error?.code ?? "unavailable", data?.error?.message);
  return data as T;
}

/** Every Chat and Teams call passes here, so metrics are measured, never invented. No message text is stored. */
export async function chat(b: Backend, provider: ProviderId, model: string, messages: Turn[], requestId: string) {
  const start = Date.now();
  const base = { time: new Date().toISOString(), provider, project: loadProject() };
  try {
    const r = await call<{ text: string; model: string; usage?: { input?: number; output?: number } }>(b, "/api/chat", { provider, model, messages, requestId });
    record({ ...base, model: r.model, ok: true, ms: Date.now() - start, input: r.usage?.input, output: r.usage?.output });
    return r;
  } catch (e) {
    record({ ...base, model, ok: false, ms: Date.now() - start, code: (e as ApiError).code });
    throw e;
  }
}
