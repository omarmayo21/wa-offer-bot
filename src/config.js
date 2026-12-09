import fs from 'node:fs';
import path from 'node:path';

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

// Providers, in priority order. Each one is just a base URL, a key and a model list:
// adding a new OpenAI-compatible service is one env var, not new code.
const GROQ_MODELS = 'qwen/qwen3.8-27b,openai/gpt-oss-120b';
const GEMINI_MODELS = 'gemini-3-flash-preview,gemini-3.6-flash,gemini-3.5-flash,gemini-3.1-flash-lite,gemini-3.5-flash-lite';
function buildLLM(env, num) {
  const list = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
  const providers = [];
  if (env.GROQ_API_KEY) providers.push({ name: 'groq', baseUrl: 'https://api.groq.com/openai/v1', apiKey: env.GROQ_API_KEY, models: list(env.GROQ_MODELS).length ? list(env.GROQ_MODELS) : list(GROQ_MODELS) });
  if (env.GEMINI_API_KEY) providers.push({ name: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', apiKey: env.GEMINI_API_KEY, models: list(env.CHAT_MODELS).length ? list(env.CHAT_MODELS) : list(GEMINI_MODELS) });
  if (env.LLM_API_KEY) providers.push({ name: 'openai-compatible', baseUrl: (env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''), apiKey: env.LLM_API_KEY, models: [env.LLM_MODEL || 'gpt-5-mini'] });
  const first = providers[0];
  return { providers, provider: first ? first.name : 'none', model: first ? first.models[0] : '', timeoutMs: num('LLM_TIMEOUT_S', 20) * 1000, totalMs: num('LLM_TOTAL_S', 45) * 1000 };
}

export function loadConfig(env = process.env) {
  const num = (k, d) => (env[k] !== undefined && env[k] !== '' && !Number.isNaN(Number(env[k])) ? Number(env[k]) : d);
  const labels = (env.ACCOUNTS || 'main').split(',').map((s) => s.trim()).filter(Boolean);
  const digits = (s) => s.replace(/\D/g, '');
  const pairing = {};
  for (const pair of (env.PAIRING_NUMBERS || '').split(',').filter(Boolean)) {
    const [l, n] = pair.split(':');
    if (l && n) pairing[l.trim()] = digits(n);
  }
  const defaultCap = num('DAILY_CAP', 10);
  return {
    dataDir: path.resolve(env.DATA_DIR || './data'),
    accounts: labels,
    capFor: (label) => num('DAILY_CAP_' + label.toUpperCase().replace(/\W/g, '_'), defaultCap),
    delayMin: num('DELAY_MIN_S', 45),
    delayMax: num('DELAY_MAX_S', 120),
    firstDelayMin: num('FIRST_DELAY_MIN_S', 8),
    firstDelayMax: num('FIRST_DELAY_MAX_S', 20),
    dryDelayMs: [1000, 3000],
    maxPerRequest: num('MAX_PER_REQUEST', 200),
    timezone: env.TIMEZONE || 'Africa/Cairo',
    fixedLang: env.UI_LANG === 'auto' ? '' : 'ar',
    dryRunDefault: (env.DRY_RUN_DEFAULT ?? 'true').toLowerCase() !== 'false',
    qrHost: env.QR_HOST || '127.0.0.1',
    qrPort: num('PORT', num('QR_PORT', 3000)),
    qrToken: env.QR_TOKEN || '',
    dashboardPassword: env.DASHBOARD_PASSWORD || '',
    sync: env.SYNC_GITHUB_TOKEN && env.SYNC_GITHUB_REPO && env.DATA_ENCRYPTION_KEY
      ? { token: env.SYNC_GITHUB_TOKEN, repo: env.SYNC_GITHUB_REPO, path: env.SYNC_PATH || 'backup.bin', key: env.DATA_ENCRYPTION_KEY, intervalMs: num('SYNC_INTERVAL_MIN', 5) * 60000 }
      : null,
    inDocker: env.IN_DOCKER === '1',
    pairing,
    logLevel: env.LOG_LEVEL || 'warn',
    llm: buildLLM(env, num),
  };
}
export const loadEnvFile = () => loadDotEnv(path.resolve('.env'));
