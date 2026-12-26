import type { Turn } from "./context";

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

export const chat = (b: Backend, provider: ProviderId, model: string, messages: Turn[], requestId: string) =>
  call<{ text: string; model: string }>(b, "/api/chat", { provider, model, messages, requestId });
