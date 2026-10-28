import express from 'express';
import { fileURLToPath } from 'node:url';
import { normalizeBrands, normalizeOffers } from './normalize.js';
import { ApiError, createService } from './service.js';

function parameter(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new ApiError(400, `Заполните поле «${label}».`);
  if (value.trim().length > 100) throw new ApiError(400, `Поле «${label}» не должно превышать 100 символов.`);
  return value.trim();
}
export function createApp(config, fetchImpl) {
  const app = express();
  const getGoods = createService(config, fetchImpl);
  app.disable('x-powered-by');
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.get('/api/status', (_req, res) => res.json({ mode: config.mode }));
  for (const kind of ['brands', 'offers']) {
    app.get(`/api/${kind}`, async (req, res, next) => {
      const controller = new AbortController();
      // Отмена в браузере по возможности отменяет и запрос к поставщику.
      res.on('close', () => { if (!res.writableEnded) controller.abort(); });
      try {
        const number = parameter(req.query.number, 'Артикул');
        const brand = kind === 'offers' ? parameter(req.query.brand, 'Производитель') : undefined;
        const goods = await getGoods({ number, brand, signal: controller.signal });
        if (controller.signal.aborted) return;
        res.json(kind === 'brands' ? { brands: normalizeBrands(goods) } : { offers: normalizeOffers(goods, { number, brand }) });
      } catch (error) {
        if (!controller.signal.aborted) next(error);
      }
    });
  }
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Маршрут API не найден.' }));
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  app.use(express.static(dist));
  app.get('*', (_req, res, next) => res.sendFile(`${dist}index.html`, error => { if (error) next(error); }));
  app.use((error, _req, res, _next) => {
    // Не логируем URL запроса к поставщику: там находится ключ покупателя.
    res.status(error instanceof ApiError ? error.status : 500).json({
      error: error instanceof ApiError ? error.message : 'Внутренняя ошибка сервера. Попробуйте позже.'
    });
  });
  return app;
}
