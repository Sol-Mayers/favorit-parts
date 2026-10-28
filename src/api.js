export async function requestJson(path, params = {}, signal) {
  try {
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
