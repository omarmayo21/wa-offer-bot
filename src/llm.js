// Provider-agnostic OpenAI-compatible chat client.
// A provider is just { name, baseUrl, apiKey, models[] }. The first provider that answers wins;
// Groq goes first (free, fast), then the Gemini chain, then any custom OpenAI-compatible endpoint.
// Anything that actually sends a WhatsApp message stays deterministic - this file only produces text.
const DEFAULT_MODELS = {
  groq: ['qwen/qwen3.8-27b', 'openai/gpt-oss-120b'],
  gemini: ['gemini-3-flash-preview', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'],
};

// reasoning_effort is not universal: send it only to models known to accept it, never to the rest.
function reasoningFor(provider, model) {
  if (/gpt-oss/.test(model)) return 'low';
  if (provider === 'gemini' && /gemini-3\.5-flash$/.test(model)) return 'minimal';
  return null;
}

export function createLLM(cfg, fetchImpl = globalThis.fetch, now = () => Date.now(), pause = (ms) => new Promise((r) => setTimeout(r, ms))) {
  const providers = (cfg.providers || []).filter((p) => p && p.apiKey && p.baseUrl && (p.models || []).length);
  if (!providers.length) return null;
  const timeoutMs = cfg.timeoutMs || 20000;
  const totalCap = cfg.totalMs || 45000;
  // Circuit breaker: after a hard failure (everything down) skip the AI for a minute so sends never wait on it.
  let downUntil = 0;

  async function once(p, model, body, ms) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try {
      const res = await fetchImpl(`${p.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${p.apiKey}` },
        body: JSON.stringify({ model, ...body }),
        signal: ctl.signal,
      });
      if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.status = res.status; throw e; }
      const data = await res.json();
      const out = data?.choices?.[0]?.message?.content;
      if (!out) throw new Error('empty reply');
      return String(out).trim();
    } finally { clearTimeout(timer); }
  }

  // Try every provider and model once, in order. 429/5xx/timeout moves on to the next model.
  async function ask({ system, user, temperature = 0.7, effort = 'low', timeoutMs: perCall, maxTokens = 4000 } = {}) {
    if (now() < downUntil) throw new Error('AI temporarily skipped after an earlier failure');
    const errs = []; const t00 = now(); const ms = perCall || timeoutMs;
    for (const p of providers) {
      for (const model of p.models) {
        if (errs.length && now() - t00 > totalCap) { errs.push('total time limit'); break; }
        const body = { temperature, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] };
        const re = reasoningFor(p.name, model);
        if (re) body.reasoning_effort = re === 'minimal' ? 'minimal' : effort;
        // A 429 on a free tier is usually the per-minute token window: wait it out once before moving on.
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            return { text: await once(p, model, body, ms), model, provider: p.name };
          } catch (e) {
            const wait = e.status === 429 ? [2500, 7000, 0][attempt] : 0;
            if (wait && now() - t00 + wait < totalCap) { await pause(wait); continue; }
            errs.push(`${p.name}/${model}: ${e.name === 'AbortError' ? 'timeout' : e.message}`);
            break;
          }
        }
      }
    }
    downUntil = now() + 60_000;
    throw new Error('AI unavailable (' + errs.join('; ') + ')');
  }

  return {
    ask,
    providers,
    // Small helpers kept for the older call sites (interpret.js, writer.js).
    async text(system, user, temperature = 0.3) { return (await ask({ system, user, temperature, maxTokens: 800 })).text; },
    async json(system, user) {
      const out = (await ask({ system, user, temperature: 0, maxTokens: 800 })).text;
      const m = out.match(/\{[\s\S]*\}/);
      if (!m) throw new Error('LLM returned no JSON');
      return JSON.parse(m[0]);
    },
  };
}
