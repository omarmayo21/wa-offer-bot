// Minimal OpenAI-compatible chat client (works with OpenAI, Gemini's OpenAI endpoint, Groq, OpenRouter...).
export function createLLM(cfg, fetchImpl = globalThis.fetch, now = () => Date.now(), pause = (ms) => new Promise((r) => setTimeout(r, ms))) {
  if (!cfg.apiKey) return null;
  // Circuit breaker: after a failure (rate limit, outage) skip the AI for a minute so sends never wait on it.
  let downUntil = 0;
  async function chat(system, user, temperature = 0.3) {
    if (now() < downUntil) throw new Error('AI temporarily skipped after an earlier failure');
    try { return await chatOnce(system, user, temperature); } catch (e) { downUntil = now() + 60_000; throw e; }
  }
  async function chatOnce(system, user, temperature) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), cfg.timeoutMs);
      try {
        const res = await fetchImpl(`${cfg.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
          body: JSON.stringify({ model: cfg.model, temperature, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
          signal: ctl.signal,
        });
        if ((res.status === 429 || res.status >= 500) && attempt === 0) { await pause(1500); continue; }
        if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
        const data = await res.json();
        const out = data?.choices?.[0]?.message?.content;
        if (!out) throw new Error('LLM empty reply');
        return String(out).trim();
      } finally { clearTimeout(timer); }
    }
    throw new Error('LLM unavailable');
  }
  return {
    text: chat,
    async json(system, user) {
      const out = await chat(system, user, 0);
      const m = out.match(/\{[\s\S]*\}/);
      if (!m) throw new Error('LLM returned no JSON');
      return JSON.parse(m[0]);
    },
  };
}
