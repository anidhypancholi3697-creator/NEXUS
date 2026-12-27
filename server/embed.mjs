const fail = (message, http = 400) => Object.assign(new Error(message), { http });

/** Real embeddings only: Gemini if its key exists, else OpenAI. No fake vectors. */
export async function embed(body, env, fetchImpl = fetch) {
  const texts = body?.texts;
  if (!Array.isArray(texts) || !texts.length || texts.length > 20 || !texts.every(t => typeof t === "string" && t && t.length <= 2000)) throw fail("Invalid texts.");
  const gemini = Boolean(env.GEMINI_API_KEY);
  if (!gemini && !env.OPENAI_API_KEY) throw fail("Embedding ke liye Gemini ya OpenAI key chahiye.", 503);
  const model = gemini ? env.GEMINI_EMBED_MODEL || "gemini-embedding-2" : env.OPENAI_EMBED_MODEL || "text-embedding-3-small";
  const url = gemini ? `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents` : "https://api.openai.com/v1/embeddings";
  const payload = gemini
    ? { requests: texts.map(text => ({ model: `models/${model}`, content: { parts: [{ text }] }, outputDimensionality: 768 })) }
    : { model, input: texts, dimensions: 768 };
  let res;
  try {
    res = await fetchImpl(url, {
      method: "POST", body: JSON.stringify(payload), signal: AbortSignal.timeout(60000),
      headers: { "content-type": "application/json", ...(gemini ? { "x-goog-api-key": env.GEMINI_API_KEY } : { authorization: `Bearer ${env.OPENAI_API_KEY}` }) }
    });
  } catch { throw fail("Embedding provider tak nahi pahunche.", 502); }
  if (!res.ok) throw fail(`Embedding error ${res.status}.`, res.status === 429 ? 429 : 502);
  const data = await res.json();
  const vectors = gemini ? data.embeddings?.map(e => e.values) : data.data?.map(d => d.embedding);
  if (vectors?.length !== texts.length) throw fail("Embedding response adhura hai.", 502);
  return { model, vectors };
}
