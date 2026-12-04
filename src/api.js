import { demoGoods } from '../server/demo.js';
import { normalizeBrands, normalizeOffers } from '../server/normalize.js';

// GitHub Pages отдаёт только статику: Express-прокси рядом нет, поэтому демо-ответы формируются в браузере.
// Ключ покупателя в такую сборку попасть не может — настоящие запросы поставщику остаются на сервере.
const staticDemo = import.meta.env?.VITE_STATIC_DEMO === '1';
const demoDelayMs = 180;

function required(value, label) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) throw new Error(`Заполните поле «${label}».`);
  if (trimmed.length > 100) throw new Error(`Поле «${label}» не должно превышать 100 символов.`);
  return trimmed;
}

// Повторяет ответы Express-маршрутов, чтобы интерфейс работал без сервера.
export function staticPayload(path, params = {}) {
  if (path === '/api/status') return { mode: 'demo' };
  const number = required(params.number, 'Артикул');
  if (path === '/api/brands') return { brands: normalizeBrands(demoGoods(number)) };
  const brand = required(params.brand, 'Производитель');
  return { offers: normalizeOffers(demoGoods(number, brand), { number, brand }) };
}

// Задержка сохраняет привычные состояния загрузки и проверяет отмену устаревших запросов.
function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
    function onAbort() { clearTimeout(timer); reject(Object.assign(new Error('Запрос отменён.'), { name: 'AbortError' })); }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function requestJson(path, params = {}, signal) {
  try {
    if (staticDemo) { await wait(demoDelayMs, signal); return staticPayload(path, params); }
    const query = new URLSearchParams(params);
    const response = await fetch(`${path}${query.size ? `?${query}` : ''}`, { signal, headers: { Accept: 'application/json' } });
    let data;
    try { data = await response.json(); }
    catch { throw new Error('Сервер вернул некорректный ответ. Проверьте запуск API-сервера.'); }
    if (!response.ok || data?.error) throw new Error(data?.error || `Ошибка запроса (HTTP ${response.status}).`);
    return data;
  } catch (error) {
    if (signal?.aborted || error.name === 'AbortError') throw error;
    if (error instanceof TypeError) throw new Error('Нет соединения с сервером. Проверьте сеть и повторите запрос.');
    throw error;
  }
}
