const text = value => typeof value === 'string' ? value.trim() : '';
export const canonical = value => text(value).toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
const numeric = value => {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
};
const isProduct = item => item && text(item.brand) && (text(item.number) || text(item.name));

// Сервис возвращает пустую структуру вместо []: не считаем её товаром.
export function normalizeBrands(goods) {
  const brands = new Map();
  for (const item of goods) {
    if (!isProduct(item)) continue;
    const name = text(item.brand);
    if (!brands.has(name.toUpperCase())) brands.set(name.toUpperCase(), name);
  }
  return [...brands.values()].sort((a, b) => a.localeCompare(b, 'ru'));
}

export function normalizeOffers(goods, query) {
  const result = new Map();
  const queue = [...goods];
  // Обрабатываем и исходные детали, и аналоги, вложенные в каждую деталь.
  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    if (!item || typeof item !== 'object') continue;
    if (Array.isArray(item.analogues)) queue.push(...item.analogues);
    if (!isProduct(item)) continue;
    const goodsId = text(item.goodsID);
    const productKey = goodsId && goodsId !== '00000000-0000-0000-0000-000000000000'
      ? goodsId : JSON.stringify([text(item.brand), text(item.number), text(item.name)]);
    const warehouses = Array.isArray(item.warehouses)
      ? item.warehouses.filter(w => w && typeof w === 'object' && !Array.isArray(w)) : [];
    const isOriginal = text(item.brand).toUpperCase() === text(query.brand).toUpperCase()
      && canonical(item.number) === canonical(query.number);
    // Одна строка на склад: цена и остаток должны относиться к одному предложению.
    for (const [index, warehouse] of (warehouses.length ? warehouses : [null]).entries()) {
      const price = warehouse ? numeric(warehouse.price) : null;
      const stock = warehouse ? numeric(warehouse.stock) : numeric(item.count);
      const warehouseKey = warehouse ? (text(warehouse.id) || text(warehouse.code) || String(index)) : 'none';
      const id = JSON.stringify([productKey, warehouseKey, price, warehouse?.shipmentDate || '']);
      if (result.has(id)) continue;
      result.set(id, {
        id, name: text(item.name) || 'Название не указано', brand: text(item.brand),
        number: text(item.number), kind: isOriginal ? 'original' : 'analogue',
        // goods.price устарел по документации. Даже в качестве fallback его не используем.
        price, stock, warehouse: warehouse ? (text(warehouse.code) || text(warehouse.id) || 'Без названия') : null
      });
    }
  }
  return [...result.values()];
}
