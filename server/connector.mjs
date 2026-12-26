const fail = (message, http = 400) => Object.assign(new Error(message), { http });
const MAX_BYTES = 200000;

/**
 * Declarative GET connector. SSRF defence: https only, exact host allow-list, no redirects.
 * A secret is sent only to the host the server owner bound it to, never one chosen by a manifest.
 */
export async function runConnector(body, env, fetchImpl = fetch) {
  const { url, secretName, query } = body ?? {};
  if (typeof url !== "string" || typeof query !== "string" || !query.trim() || query.length > 300) throw fail("Invalid request.");
  if (url.split("{query}").length !== 2) throw fail("URL me ek {query} hona chahiye.");
  let base, target;
  try {
    base = new URL(url.replace("{query}", "x"));
    target = new URL(url.replace("{query}", encodeURIComponent(query)));
  } catch { throw fail("URL galat hai."); }
  const allowed = (env.ALLOWED_PLUGIN_HOSTS || "en.wikipedia.org").split(",").map(s => s.trim());
  if (target.protocol !== "https:" || target.port || target.username || target.password || base.host !== target.host || !allowed.includes(target.hostname)) {
    throw fail(`Host allowed nahi hai. Backend me ALLOWED_PLUGIN_HOSTS set karo.`, 403);
  }
  const headers = { "user-agent": "AI-Nexus/0.8", accept: "application/json" };
  if (secretName) {
    if (!/^[A-Z0-9_]{1,40}$/.test(secretName)) throw fail("Invalid secret name.");
    const key = env[`PLUGIN_${secretName}_KEY`];
    if (!key || env[`PLUGIN_${secretName}_HOST`] !== target.hostname) throw fail("Is host ke liye secret backend me set nahi hai.", 403);
    headers.authorization = `Bearer ${key}`;
  }
  let res;
  try { res = await fetchImpl(target.href, { headers, redirect: "error", signal: AbortSignal.timeout(15000) }); }
  catch { throw fail("External API tak nahi pahunche.", 502); }
  if (!res.ok) throw fail(`External API error ${res.status}.`, 502);
  let text = "", size = 0;
  const decoder = new TextDecoder();
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw fail("Response bahut bada hai.", 502);
    text += decoder.decode(chunk, { stream: true });
  }
  return { text: text.slice(0, 6000), source: target.href, status: res.status };
}
