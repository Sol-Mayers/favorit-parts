import { setTimeout as delay } from 'node:timers/promises';
import { demoGoods } from './demo.js';

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const knownErrors = [
  ['Empty key!', 'Не указан ключ API. Проверьте FAVORIT_API_KEY на сервере.'],
  ['Invalid key client!', 'Сервис отклонил ключ API. Проверьте ключ покупателя.'],
  ['Empty number goods!', 'Не указан артикул детали.'],
  ['Request quota exceeded!', 'Превышен лимит запросов сервиса. Повторите попытку позже.']
];
export function readableError(error) {
  const description = String(error);
  const messages = knownErrors.filter(([code]) => description.includes(code)).map(([, message]) => message);
  return messages.join(' ') || 'Внешний сервис вернул ошибку. Повторите запрос позже.';
}
export function createService(config, fetchImpl = fetch) {
  return async function getGoods({ number, brand, signal }) {
    if (config.mode === 'demo') {
      await delay(config.demoDelayMs ?? 350, undefined, { signal });
      if (number.toUpperCase() === 'ERROR') throw new ApiError(502, 'Демонстрация ошибки сервиса. Попробуйте артикул 0189.');
      return demoGoods(number, brand);
    }
    if (!config.key) throw new ApiError(503, 'Для реальных запросов задайте FAVORIT_API_KEY в серверном файле .env.');
    const url = new URL(config.apiUrl);
    url.search = '';
    // URLSearchParams корректно кодирует &, #, / и другие спецсимволы.
    url.searchParams.set('key', config.key);
    url.searchParams.set('number', number);
    if (brand) {
      url.searchParams.set('brand', brand);
      url.searchParams.set('analogues', 'on');
    }
    const timeout = AbortSignal.timeout(config.timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      const response = await fetchImpl(url, { signal: combined, headers: { Accept: 'application/json' }, redirect: 'error' });
      if (!response.ok) throw new ApiError(response.status === 429 ? 429 : 502,
        response.status === 429 ? 'Превышен лимит запросов сервиса.' : `Сервис поиска недоступен (HTTP ${response.status}).`);
      let payload;
      try { payload = await response.json(); }
      catch (error) {
        if (combined.aborted) throw error;
        throw new ApiError(502, 'Сервис вернул некорректный JSON.');
      }
      if (payload?.error) throw new ApiError(String(payload.error).includes('quota') ? 429 : 502, readableError(payload.error));
      if (!payload || !Array.isArray(payload.goods)) throw new ApiError(502, 'Сервис вернул неожиданный формат данных.');
      return payload.goods;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (signal?.aborted) throw error;
      if (timeout.aborted) throw new ApiError(504, 'Сервис не ответил вовремя. Повторите запрос.');
      throw new ApiError(502, 'Не удалось связаться с сервисом поиска. Повторите запрос.');
    }
  };
}
