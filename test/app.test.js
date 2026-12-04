import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { normalizeBrands, normalizeOffers } from '../server/normalize.js';
import { createService, readableError } from '../server/service.js';
import { createApp } from '../server/app.js';
import { loadConfig } from '../server/config.js';
import reducer, { numberChanged, brandSelected, fetchBrands, fetchOffers } from '../src/store/searchSlice.js';
import { staticPayload } from '../src/api.js';

const config = { mode: 'live', key: 'private-test-key', apiUrl: 'http://example.invalid/hs/hsprice/', timeoutMs: 2000 };
const item = (extra = {}) => ({ goodsID: 'product-1', brand: 'MEYLE', number: 'A/B#&', name: 'Рычаг', count: 7, price: 99999, warehouses: [{ id: 'w1', code: 'МС2', price: 125.5, stock: 7 }], ...extra });
const query = { number: 'A/B#&', brand: 'MEYLE' };
const json = data => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
const run = (fetchImpl, args = query, options = {}) => createService({ ...config, ...options }, fetchImpl)(args);

test('Пустая структура API не становится производителем или предложением', () => {
 const empty = [{ brand: '', name: '', number: '', goodsID: '00000000-0000-0000-0000-000000000000', count: 0, price: 0, warehouses: [] }];
 assert.deepEqual(normalizeBrands(empty), []);
 assert.deepEqual(normalizeOffers(empty, query), []);
});
test('Производители уникальны без учёта регистра и отсортированы', () => {
 assert.deepEqual(normalizeBrands([item(), item({ brand: 'meyle' }), item({ brand: 'BOSCH' }), null]), ['BOSCH', 'MEYLE']);
});
test('Цена и остаток берутся с одного склада, goods.price игнорируется', () => {
 const offers = normalizeOffers([item({ warehouses: [{ id: 'w1', price: 12, stock: 2 }, { id: 'w2', price: 15, stock: 5 }] })], query);
 assert.deepEqual(offers.map(x => [x.price, x.stock]), [[12, 2], [15, 5]]);
 assert.notEqual(offers[0].id, offers[1].id);
 assert.equal(offers[0].kind, 'original');
});
test('Без складов нет выдуманной цены, остаток count сохранён', () => {
 const [offer] = normalizeOffers([item({ warehouses: [], count: 0 })], query);
 assert.equal(offer.price, null); assert.equal(offer.stock, 0); assert.equal(offer.warehouse, null);
});
test('Нулевая цена сохраняется, отсутствующая не превращается в ноль', () => {
 const rows = normalizeOffers([item({ warehouses: [{ id: 'a', price: 0, stock: 0 }, { id: 'b', stock: 2 }] })], query);
 assert.equal(rows[0].price, 0); assert.equal(rows[1].price, null);
});
test('Вложенные аналоги раскрываются, повторное предложение удаляется', () => {
 const analogue = item({ goodsID: 'product-2', brand: 'Mapco', number: 'B' });
 const rows = normalizeOffers([item({ analogues: [analogue] }), analogue], query);
 assert.equal(rows.length, 2); assert.equal(rows[1].kind, 'analogue');
});
test('Разные предложения одного склада не теряются', () => {
 const rows = normalizeOffers([item({ warehouses: [{ id: 'w', price: 5, stock: 1 }, { id: 'w', price: 6, stock: 1 }] })], query);
 assert.equal(rows.length, 2);
});
test('Первый запрос передаёт только key и number с правильным кодированием', async () => {
 await run(async url => {
  assert.equal(url.searchParams.get('key'), config.key);
  assert.equal(url.searchParams.get('number'), 'A/B#&');
  assert.equal(url.searchParams.has('brand'), false);
  assert.equal(url.searchParams.has('analogues'), false);
  assert.ok(url.href.includes('%23%26'));
  return json({ goods: [] });
 }, { number: 'A/B#&' });
});
test('Второй запрос передаёт бренд и analogues=on', async () => {
 await run(async url => {
  assert.equal(url.searchParams.get('brand'), 'NGK/NTK & Co');
  assert.equal(url.searchParams.get('analogues'), 'on');
  return json({ goods: [item()] });
 }, { number: 'A#&', brand: 'NGK/NTK & Co' });
});
test('HTTP 200 с error обрабатывается как ошибка', async () => {
 await assert.rejects(run(async () => json({ error: 'Invalid key client!' })), /ключ API/);
});
test('Несколько ошибок API переводятся в понятные сообщения', () => {
 const message = readableError('Empty key! Empty number goods!');
 assert.match(message, /ключ/); assert.match(message, /артикул/);
});
test('Квота получает HTTP 429', async () => {
 await assert.rejects(run(async () => json({ error: 'Request quota exceeded!' })), error => error.status === 429);
});
test('Ошибки HTTP, сети, JSON и схемы ответа обрабатываются', async () => {
 await assert.rejects(run(async () => new Response('', { status: 503 })), /503/);
 await assert.rejects(run(async () => { throw new TypeError('network'); }), /Не удалось связаться/);
 await assert.rejects(run(async () => new Response('<html>')), /JSON/);
 await assert.rejects(run(async () => json({ unexpected: [] })), /формат/);
});
test('Нет ключа: внешнего запроса не происходит', async () => {
 await assert.rejects(run(async () => { assert.fail('unexpected request'); }, query, { key: '' }), error => error.status === 503);
});
test('Тайм-аут переводится в понятную ошибку', async () => {
 // ref-таймер нужен, поскольку AbortSignal.timeout сам не удерживает event loop.
 const keepAlive = setTimeout(() => {}, 200);
 try {
  await assert.rejects(run((_url, { signal }) => new Promise((_resolve, reject) => {
   signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }), query, { timeoutMs: 10 }), error => error.status === 504);
 } finally { clearTimeout(keepAlive); }
});
test('Отмена запроса передаётся в fetch', async () => {
 const controller = new AbortController();
 const pending = run((_url, { signal }) => new Promise((_resolve, reject) => {
  signal.addEventListener('abort', () => reject(signal.reason), { once: true });
 }), { ...query, signal: controller.signal });
 controller.abort();
 await assert.rejects(pending, error => error.name === 'AbortError');
});
test('Некорректная конфигурация отклоняется', () => {
 assert.throws(() => loadConfig({ API_MODE: 'other' }));
 assert.throws(() => loadConfig({ PORT: 'oops' }));
 assert.equal(loadConfig({ FAVORIT_API_KEY: 'abc' }).mode, 'live');
});
test('Redux игнорирует запоздалый ответ после смены артикула', () => {
 let state = reducer(undefined, numberChanged('A'));
 state = reducer(state, fetchBrands.pending('old', 'A'));
 state = reducer(state, numberChanged('B'));
 state = reducer(state, fetchBrands.pending('new', 'B'));
 state = reducer(state, fetchBrands.fulfilled(['OLD'], 'old', 'A'));
 assert.deepEqual(state.brands, []);
 state = reducer(state, fetchBrands.fulfilled(['NEW'], 'new', 'B'));
 assert.deepEqual(state.brands, ['NEW']);
});
test('Redux сбрасывает второй этап и защищает от запоздалых предложений', () => {
 let state = reducer(undefined, numberChanged('A'));
 state = reducer(state, fetchBrands.pending('b', 'A'));
 state = reducer(state, fetchBrands.fulfilled(['MEYLE', 'BOSCH'], 'b', 'A'));
 state = reducer(state, brandSelected('MEYLE'));
 state = reducer(state, fetchOffers.pending('o1', { number: 'A', brand: 'MEYLE' }));
 state = reducer(state, brandSelected('BOSCH'));
 state = reducer(state, fetchOffers.fulfilled([{ id: 1 }], 'o1', { number: 'A', brand: 'MEYLE' }));
 assert.deepEqual(state.offers, []);
 assert.equal(state.offersStatus, 'idle');
 state = reducer(state, numberChanged('B'));
 assert.equal(state.selectedBrand, ''); assert.deepEqual(state.brands, []);
});
test('Redux: отменённый запрос не показывает ошибку', () => {
 let state = reducer(undefined, numberChanged('A'));
 state = reducer(state, fetchBrands.pending('r', 'A'));
 state = reducer(state, fetchBrands.rejected({ name: 'AbortError', message: 'Aborted' }, 'r', 'A'));
 assert.equal(state.brandsStatus, 'idle'); assert.equal(state.brandsError, '');
});
test('HTTP-интеграция: два этапа, пустой результат, ошибки, production index', async () => {
 const app = createApp({ ...config, mode: 'demo', demoDelayMs: 0 });
 const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
 const base = `http://127.0.0.1:${server.address().port}`;
 const request = async path => { const response = await fetch(base + path); return [response, await response.json()]; };
 try {
  let [response, data] = await request('/api/brands?number=0189');
  assert.equal(response.status, 200); assert.deepEqual(data.brands, ['CAFFARO', 'NGK/NTK', 'ZEN']);
  [response, data] = await request('/api/offers?number=0189&brand=ZEN');
  assert.equal(data.offers.length, 3); assert.equal(data.offers.find(x => x.brand === 'ZEN').price, 367.92);
  [, data] = await request('/api/brands?number=unknown'); assert.deepEqual(data.brands, []);
  [response] = await request('/api/brands?number=ERROR'); assert.equal(response.status, 502);
  [response] = await request('/api/brands?number='); assert.equal(response.status, 400);
  [response] = await request('/api/offers?number=0189'); assert.equal(response.status, 400);
  [response] = await request('/api/nope'); assert.equal(response.status, 404);
  [, data] = await request('/api/status'); assert.equal(data.mode, 'demo'); assert.equal(data.key, undefined);
  // dist не хранится в репозитории: раздачу сборки проверяем, только когда она собрана.
  if (existsSync(new URL('../dist/index.html', import.meta.url))) {
    const page = await fetch(base + '/'); assert.equal(page.status, 200); assert.match(await page.text(), /id="root"/);
  }
 } finally { await new Promise(resolve => server.close(resolve)); }
});
test('HTTP-прокси: реальные параметры кодируются, ключ не возвращается браузеру', async () => {
 const app = createApp(config, async url => {
  assert.equal(url.searchParams.get('number'), 'A/B#&'); assert.equal(url.searchParams.get('brand'), 'MEYLE');
  assert.equal(url.searchParams.get('analogues'), 'on'); assert.equal(url.searchParams.get('key'), config.key);
  return json({ goods: [item()] });
 });
 const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
 try {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/offers?` + new URLSearchParams(query));
  assert.equal(response.status, 200);
  const text = await response.text(); assert.equal(text.includes(config.key), false);
  assert.equal(JSON.parse(text).offers[0].price, 125.5);
 } finally { await new Promise(resolve => server.close(resolve)); }
});
test('Статический режим Pages: ответы повторяют маршруты Express', () => {
 assert.deepEqual(staticPayload('/api/status'), { mode: 'demo' });
 assert.deepEqual(staticPayload('/api/brands', { number: '0189' }), { brands: ['CAFFARO', 'NGK/NTK', 'ZEN'] });
 const { offers } = staticPayload('/api/offers', { number: '0189', brand: 'ZEN' });
 assert.equal(offers.length, 3); assert.equal(offers.find(x => x.brand === 'ZEN').price, 367.92);
 assert.throws(() => staticPayload('/api/brands', { number: '  ' }), /Артикул/);
 assert.throws(() => staticPayload('/api/offers', { number: '0189' }), /Производитель/);
});
