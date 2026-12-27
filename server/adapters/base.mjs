export class ProviderError extends Error {
  constructor(code, status = 502, message = "") { super(message || code); this.code = code; this.status = status; this.detail = message; }
}

export const MODEL_RE = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,99}$/;

/** Maps provider HTTP failures to safe codes. Raw provider text is never forwarded (it can echo key fragments). */
export function mapError(status, body) {
  const text = JSON.stringify(body ?? {}).toLowerCase();
  if (status === 401 || text.includes("api_key_invalid") || text.includes("api key not valid")) return new ProviderError("invalid_key", 401);
  if (status === 403) return new ProviderError("auth_failed", 403);
  if (status === 429) return new ProviderError("rate_limit", 429);
  if (status === 404 || text.includes("model_not_found")) return new ProviderError("unsupported_model", 400);
  if (status >= 500) return new ProviderError("unavailable", 502);
  return new ProviderError("bad_request", 400);
}

export function createAdapter(spec, { apiKey, model, fetchImpl = fetch, timeoutMs = 90000 } = {}) {
  async function request(url, body) {
    if (!apiKey) throw new ProviderError("config_required", 503);
    let res;
    try {
      res = await fetchImpl(url, {
        method: body ? "POST" : "GET",
        headers: { ...spec.headers(apiKey), ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(timeoutMs)
      });
    } catch (e) {
      throw e.name === "TimeoutError" || e.name === "AbortError"
        ? new ProviderError("timeout", 504) : new ProviderError("unavailable", 502);
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) throw mapError(res.status, data);
    if (!data) throw new ProviderError("unavailable", 502);
    return data;
  }
  const pick = m => {
    const chosen = m || model;
    if (!MODEL_RE.test(chosen)) throw new ProviderError("unsupported_model", 400);
    return chosen;
  };
  return {
    configured: Boolean(apiKey),
    model,
    /** Real check: key + selected model must both be accepted by the provider. No tokens used. */
    async test(requested) {
      const chosen = pick(requested);
      await request(spec.modelUrl(chosen));
      const list = await request(spec.listUrl).catch(() => null);
      return { model: chosen, models: list ? spec.parseModels(list) : [] };
    },
    async chat(messages, requested, system) {
      const chosen = pick(requested);
      const data = await request(spec.chatUrl(chosen), spec.body(chosen, messages, system));
      const text = spec.parse(data);
      if (!text) throw new ProviderError("empty_response", 502);
      const u = spec.usage?.(data);
      return { text, model: chosen, usage: Number.isFinite(u?.input) && Number.isFinite(u?.output) ? u : undefined };
    }
  };
}
