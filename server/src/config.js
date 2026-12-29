import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
const provider = env.AI_PROVIDER === 'openai' ? 'openai' : 'anthropic';

export const config = {
  port: Number(env.PORT) || 8787,
  dbPath: env.DB_PATH || path.join(root, 'data', 'nova.db'),
  webDist: path.resolve(root, '..', 'web', 'dist'),
  production: env.NODE_ENV === 'production',
  trustProxy: env.TRUST_PROXY === '1',
  ai: {
    provider,
    key: env.AI_API_KEY || '',
    model: env.AI_MODEL || (provider === 'anthropic' ? 'claude-sonnet-5-6' : ''),
    baseUrl: (env.AI_BASE_URL || (provider === 'anthropic' ? 'https://api.anthropic.com/v1' : 'https://api.openai.com/v1')).replace(/\/$/, ''),
  },
};
