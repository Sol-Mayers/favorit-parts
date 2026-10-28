export function loadConfig(env = process.env) {
  const key = (env.FAVORIT_API_KEY || '').trim();
  const mode = env.API_MODE || (key ? 'live' : 'demo');
  if (!['demo', 'live'].includes(mode)) throw new Error('API_MODE: используйте demo или live.');
  const port = Number(env.PORT || 3001);
  const timeoutMs = Number(env.API_TIMEOUT_MS || 15000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Некорректный PORT.');
  if (!Number.isFinite(timeoutMs) || timeoutMs < 1) throw new Error('Некорректный API_TIMEOUT_MS.');
  const apiUrl = env.FAVORIT_API_URL || 'http://api.favorit-parts.ru/hs/hsprice/';
  if (!['http:', 'https:'].includes(new URL(apiUrl).protocol)) throw new Error('Некорректный FAVORIT_API_URL.');
  return { key, mode, port, timeoutMs, apiUrl, demoDelayMs: 350 };
}
