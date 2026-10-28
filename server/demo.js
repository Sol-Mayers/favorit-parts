import { canonical } from './normalize.js';
const warehouse = (price, stock, code = 'МС2') => ({ id: code, code, price, stock });
const zen = { goodsID: 'demo-zen', brand: 'ZEN', number: '0189', name: 'Бендикс', count: 6, price: 999999, warehouses: [warehouse(367.92, 6)] };
const caffaro = { goodsID: 'demo-caffaro', brand: 'CAFFARO', number: '01-89', name: 'Ролик поликлинового ремня', count: 4, warehouses: [warehouse(429.96, 4)] };
const ngk = { goodsID: 'demo-ngk', brand: 'NGK/NTK', number: '0189', name: 'Лямбда-зонд', count: 0, warehouses: [] };
const meyle = { goodsID: 'demo-meyle', brand: 'MEYLE', number: '7160500039S', name: 'Рычаги задней подвески, комплект на 2 стороны', count: 20, warehouses: [warehouse(12533.62, 20)] };
const mapco = { goodsID: 'demo-mapco', brand: 'Mapco', number: '53612/1', name: 'Комплект рычагов задней подвески с болтами', count: 10, warehouses: [warehouse(8680.2, 10, 'ПТ4')] };
const meyleEmpty = { goodsID: 'demo-meyle-empty', brand: 'MEYLE', number: '7160500039/SK', name: 'Рычаги задней подвески, комплект на 1 сторону', count: 0, warehouses: [] };

// Демо-данные иллюстрируют формат, а не актуальный каталог или совместимость.
export function demoGoods(number, brand) {
  const article = canonical(number);
  const pool = article === '0189' ? [zen, caffaro, ngk]
    : article === '7160500039S' ? [meyle, mapco, meyleEmpty] : [];
  if (!brand) return pool.filter(item => canonical(item.number) === article);
  const original = pool.find(item => item.brand.toUpperCase() === brand.toUpperCase() && canonical(item.number) === article);
  return original ? [{ ...original, analogues: pool.filter(item => item !== original) }] : [];
}
