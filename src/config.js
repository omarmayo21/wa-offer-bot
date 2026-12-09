import fs from 'node:fs';
import path from 'node:path';

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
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
    adminNumbers: (env.ADMIN_NUMBERS || '').split(',').map(digits).filter(Boolean),
    capFor: (label) => num('DAILY_CAP_' + label.toUpperCase().replace(/\W/g, '_'), defaultCap),
    delayMin: num('DELAY_MIN_S', 45),
    delayMax: num('DELAY_MAX_S', 120),
    firstDelayMin: num('FIRST_DELAY_MIN_S', 8),
    firstDelayMax: num('FIRST_DELAY_MAX_S', 20),
    dryDelayMs: [1000, 3000],
    maxPerRequest: num('MAX_PER_REQUEST', 5),
    timezone: env.TIMEZONE || 'Africa/Cairo',
    dryRunDefault: (env.DRY_RUN_DEFAULT ?? 'true').toLowerCase() !== 'false',
    qrHost: env.QR_HOST || '127.0.0.1',
    qrPort: num('PORT', num('QR_PORT', 3000)),
    qrToken: env.QR_TOKEN || '',
    sync: env.SYNC_GITHUB_TOKEN && env.SYNC_GITHUB_REPO && env.DATA_ENCRYPTION_KEY
      ? { token: env.SYNC_GITHUB_TOKEN, repo: env.SYNC_GITHUB_REPO, path: env.SYNC_PATH || 'backup.bin', key: env.DATA_ENCRYPTION_KEY, intervalMs: num('SYNC_INTERVAL_MIN', 5) * 60000 }
      : null,
    inDocker: env.IN_DOCKER === '1',
    pairing,
    logLevel: env.LOG_LEVEL || 'warn',
    llm: env.GEMINI_API_KEY
      ? {
          provider: 'gemini',
          apiKey: env.GEMINI_API_KEY,
          baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
          model: env.GEMINI_MODEL || 'gemini-3.8-flash',
          timeoutMs: num('LLM_TIMEOUT_S', 15) * 1000,
        }
      : {
          provider: 'openai-compatible',
          apiKey: env.LLM_API_KEY || '',
          baseUrl: (env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
          model: env.LLM_MODEL || 'gpt-5-mini',
          timeoutMs: num('LLM_TIMEOUT_S', 15) * 1000,
        },
  };
}
export const loadEnvFile = () => loadDotEnv(path.resolve('.env'));
