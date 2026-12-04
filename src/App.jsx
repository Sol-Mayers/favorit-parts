import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { brandSelected, numberChanged, fetchBrands, fetchOffers, fetchStatus } from './store/searchSlice.js';

const money = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function Loader({ children }) {
  return <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" aria-hidden="true" /><span>{children}</span></div>;
}
function ErrorState({ message, onRetry }) {
  return <div className="alert alert-danger d-flex flex-wrap align-items-center gap-3 mb-0" role="alert"><span className="flex-grow-1">{message}</span><button type="button" className="btn btn-outline-danger btn-sm" onClick={onRetry}>Повторить</button></div>;
}
function EmptyState({ title, children }) {
  return <div className="empty-state"><div className="empty-mark" aria-hidden="true">⌕</div><strong>{title}</strong><p>{children}</p></div>;
}
function OffersTable({ offers }) {
  return <div className="table-responsive"><table className="table offers-table align-middle mb-0"><caption className="visually-hidden">Предложения по выбранному производителю и аналоги. Одна строка на склад.</caption><thead><tr><th scope="col">Деталь / производитель</th><th scope="col">Артикул</th><th scope="col">Склад</th><th scope="col" className="text-end">Цена</th><th scope="col" className="text-end">Остаток, шт.</th></tr></thead><tbody>{offers.map(offer => <tr key={offer.id}>
    <td><div className="product-title">{offer.name}</div><div className="d-flex align-items-center flex-wrap gap-2 mt-2"><span className="brand-name">{offer.brand}</span><span className={`type-badge ${offer.kind === 'original' ? 'original' : ''}`}>{offer.kind === 'original' ? 'Искомая деталь' : 'Аналог'}</span></div></td>
    <td className="article-cell">{offer.number || '—'}</td><td className="warehouse-cell">{offer.warehouse || 'Нет предложений'}</td>
    <td className="text-end price-cell">{offer.price === null ? '—' : money.format(offer.price)}</td>
    <td className="text-end"><span className={offer.stock > 0 ? 'stock-positive' : 'stock-empty'}>{offer.stock === null ? '—' : offer.stock}</span></td>
  </tr>)}</tbody></table></div>;
}

export default function App() {
  const dispatch = useDispatch();
  const search = useSelector(state => state.search);
  const { number: input, selectedBrand, brands, offers, brandsStatus, brandsError, offersStatus, offersError, mode } = search;
  const number = input.trim();
  const [brandsAttempt, retryBrands] = useState(0);
  const [offersAttempt, retryOffers] = useState(0);
  const [inStockOnly, setInStockOnly] = useState(false);
  const visibleOffers = useMemo(() => inStockOnly ? offers.filter(item => item.stock > 0) : offers, [offers, inStockOnly]);

  useEffect(() => {
    const task = dispatch(fetchStatus());
    return () => task.abort();
  }, [dispatch]);

  useEffect(() => {
    if (!number) return;
    let task;
    // Не расходуем лимит API на каждое нажатие: ждём паузу в наборе.
    const timer = setTimeout(() => { task = dispatch(fetchBrands(number)); }, 450);
    // При изменении артикула отменяем таймер и незавершённый запрос.
    return () => { clearTimeout(timer); task?.abort(); };
  }, [dispatch, number, brandsAttempt]);

  useEffect(() => {
    if (!number || !selectedBrand) return;
    const task = dispatch(fetchOffers({ number, brand: selectedBrand }));
    return () => task.abort();
  }, [dispatch, number, selectedBrand, offersAttempt]);

  useEffect(() => { setInStockOnly(false); }, [number, selectedBrand]);

  return <div className="app-shell">
    <header className="topbar"><div className="container page-width d-flex align-items-center justify-content-between gap-3"><a className="wordmark" href={import.meta.env.BASE_URL} aria-label="Главная"><span className="logo-mark" aria-hidden="true">F</span><span>PARTS<span className="wordmark-light"> / поиск</span></span></a><span className="header-label">Подбор автозапчастей</span></div></header>
    <main className="container page-width py-4 py-md-5">
      <div className="eyebrow">КАТАЛОГ И ПРЕДЛОЖЕНИЯ</div><h1>Найдите нужную деталь.<br /><span>Сравните предложения.</span></h1><p className="intro">Введите артикул, выберите производителя — получите доступные позиции и аналоги.</p>
      {mode === 'demo' && <div className="demo-notice"><span className="demo-dot" /> <strong>Демо-режим</strong><span>Учебные данные, не актуальные предложения. Попробуйте <button type="button" onClick={() => dispatch(numberChanged('0189'))}>0189</button> или <button type="button" onClick={() => dispatch(numberChanged('7160500039S'))}>7160500039S</button>.</span></div>}
      {mode === 'unknown' && <div className="alert alert-warning">Не удалось определить режим сервера. При поиске будет показана подробная ошибка соединения.</div>}
      <div className="steps" aria-label="Этапы подбора"><div className="step active"><span>1</span>Артикул и производитель</div><div className="step-line" /><div className={`step ${selectedBrand ? 'active' : ''}`}><span>2</span>Аналоги и предложения</div></div>
      <section className="panel mb-4" aria-labelledby="search-heading"><div className="panel-body">
        <div className="section-kicker">ШАГ 01</div><h2 id="search-heading">Поиск производителей</h2><p className="section-hint">Производители будут найдены автоматически после ввода артикула.</p>
        <form onSubmit={event => { event.preventDefault(); if (number && brandsStatus !== 'loading') retryBrands(value => value + 1); }}>
          <label htmlFor="article" className="form-label">Артикул детали</label><div className="search-field"><span aria-hidden="true">⌕</span><input id="article" className="form-control" value={input} maxLength={100} autoComplete="off" spellCheck={false} placeholder="Например, 0189" aria-describedby="article-hint" onChange={event => dispatch(numberChanged(event.target.value))} />{input && <button type="button" className="clear-button" onClick={() => dispatch(numberChanged(''))} aria-label="Очистить артикул">×</button>}</div>
          <div id="article-hint" className="form-text">Номер без названия бренда. Пробелы по краям удаляются автоматически.</div>
        </form>
        <div className="brands-region mt-4" aria-live="polite" aria-busy={brandsStatus === 'loading'}>
          {number && brandsStatus === 'idle' && <p className="text-secondary mb-0">Ожидаем окончания ввода…</p>}
          {brandsStatus === 'loading' && <Loader>Ищем производителей…</Loader>}
          {brandsStatus === 'failed' && <ErrorState message={brandsError} onRetry={() => retryBrands(value => value + 1)} />}
          {brandsStatus === 'succeeded' && (brands.length ? <><div className="results-label">Выберите производителя <span>{brands.length}</span></div><div className="brand-grid">{brands.map(brand => <button type="button" key={brand} className={`brand-button ${selectedBrand === brand ? 'selected' : ''}`} aria-pressed={selectedBrand === brand} onClick={() => dispatch(brandSelected(brand))}><span>{brand}</span><span className="brand-check" aria-hidden="true">{selectedBrand === brand ? '✓' : '→'}</span></button>)}</div></> : <EmptyState title="Производители не найдены">Проверьте артикул или попробуйте другой номер.</EmptyState>)}
        </div>
      </div></section>
      <section className="panel" aria-labelledby="offers-heading"><div className="panel-body pb-3"><div className="section-kicker">ШАГ 02</div><div className="d-flex align-items-start flex-wrap justify-content-between gap-3"><div><h2 id="offers-heading">Аналоги и предложения</h2><p className="section-hint mb-0">{selectedBrand ? <><strong>{selectedBrand}</strong> · {number}</> : 'Выберите производителя на первом шаге.'}</p></div>{offersStatus === 'succeeded' && <label className="form-check form-switch stock-filter"><input className="form-check-input" type="checkbox" checked={inStockOnly} onChange={event => setInStockOnly(event.target.checked)} /><span className="form-check-label">Только в наличии</span></label>}</div></div>
        <div aria-live="polite" aria-busy={offersStatus === 'loading'}>
          {!selectedBrand && <EmptyState title="Здесь появятся предложения">Сначала введите артикул и выберите бренд.</EmptyState>}
          {selectedBrand && offersStatus === 'idle' && <Loader>Готовим запрос…</Loader>}
          {offersStatus === 'loading' && <Loader>Получаем предложения и аналоги…</Loader>}
          {offersStatus === 'failed' && <div className="panel-body pt-0"><ErrorState message={offersError} onRetry={() => retryOffers(value => value + 1)} /></div>}
          {offersStatus === 'succeeded' && (visibleOffers.length ? <><div className="offers-summary">Предложений: <strong>{visibleOffers.length}</strong><span>Одна строка — один склад</span></div><OffersTable offers={visibleOffers} /></> : <EmptyState title={offers.length ? 'Нет позиций в наличии' : 'Предложения не найдены'}>{offers.length ? 'Отключите фильтр, чтобы увидеть позиции без остатка.' : 'Для выбранного производителя сервис не вернул товары и аналоги.'}</EmptyState>)}
        </div>
        {offersStatus === 'succeeded' && offers.length > 0 && <p className="table-note">Цена и остаток указаны для конкретного склада. «—» означает отсутствие данных о цене или остатке. Нулевая цена из API отображается как 0,00.</p>}
      </section>
      <footer className="page-footer"><span>Интеграция с Favorit Parts</span><span>React · Redux · Bootstrap</span></footer>
    </main>
  </div>;
}
