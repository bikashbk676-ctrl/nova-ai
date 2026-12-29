/** The only place that talks to the AI provider. The API key never leaves the server. */
import { config } from './config.js';
import { HttpError } from './util.js';

const { ai } = config;
export const aiConfigured = () => Boolean(ai.key && ai.model);

const headers = () => ai.provider === 'anthropic'
  ? { 'content-type': 'application/json', 'x-api-key': ai.key, 'anthropic-version': '2023-06-01' }
  : { 'content-type': 'application/json', authorization: `Bearer ${ai.key}` };

export async function complete(system, messages, maxTokens = 1200) {
  if (!aiConfigured()) throw new HttpError(503, 'AI is not set up yet. Add AI_API_KEY to server/.env and restart the server.');
  const anthropic = ai.provider === 'anthropic';
  const body = anthropic
    ? { model: ai.model, max_tokens: maxTokens, system, messages }
    : { model: ai.model, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, ...messages] };
  let res;
  try {
    res = await fetch(ai.baseUrl + (anthropic ? '/messages' : '/chat/completions'), {
      method: 'POST', headers: headers(), body: JSON.stringify(body), signal: AbortSignal.timeout(60000),
    });
  } catch {
    throw new HttpError(502, 'Could not reach the AI service. Check the internet connection and try again.');
  }
  if (!res.ok) {
    console.error('AI provider error', res.status, (await res.text()).slice(0, 500));
    const why = { 401: 'The API key was rejected.', 404: 'The model or URL was not found.', 429: 'The AI rate limit or quota was reached.' }[res.status];
    throw new HttpError(502, why || `The AI service returned an error (${res.status}).`);
  }
  const data = await res.json();
  const out = anthropic
    ? data.content?.filter((c) => c.type === 'text').map((c) => c.text).join('')
    : data.choices?.[0]?.message?.content;
  if (!out) throw new HttpError(502, 'The AI service returned an empty answer. Please try again.');
  return out;
}

export async function completeJson(system, prompt, maxTokens = 2500) {
  const out = await complete(`${system}\nReply with JSON only, no markdown fences.`, [{ role: 'user', content: prompt }], maxTokens);
  try {
    return JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  } catch {
    throw new HttpError(502, 'The AI answer could not be read. Please try again.');
  }
}

let cache = { at: 0, state: 'offline' };
export async function aiStatus() {
  if (!aiConfigured()) return 'not_configured';
  if (Date.now() - cache.at < 60000) return cache.state;
  try {
    const res = await fetch(ai.baseUrl + '/models', { headers: headers(), signal: AbortSignal.timeout(5000) });
    cache = { at: Date.now(), state: res.ok ? 'online' : res.status === 401 || res.status === 403 ? 'bad_key' : 'offline' };
  } catch {
    cache = { at: Date.now(), state: 'offline' };
  }
  return cache.state;
}
