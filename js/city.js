// Адрес города: одна точка настройки — <meta name="antropolis-city" content="https://домен-города"> в index.html.
// Пусто — лендинг открыт на том же домене, что и город: ссылки и запросы идут по путям этого домена.
// Принимается только https://хост[:порт] (и http://localhost для разработки) — без пути, параметров и «javascript:».

export function cityBase(value) {
  const v = String(value || '').trim().replace(/\/+$/, '');
  if (!v) return '';
  if (/^https:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(v)) return v;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/i.test(v)) return v;
  return '';
}

export function readCityBase(doc) {
  const m = doc.querySelector('meta[name="antropolis-city"]');
  return cityBase(m && m.getAttribute('content'));
}

// Путь города («/», «/create», «/svc/genesys/») → полный адрес; чужие и опасные пути — корень города
export function cityUrl(base, path) {
  const p = /^\/[\w/.-]*$/.test(String(path || '')) && !String(path).startsWith('//') ? path : '/';
  return base + p;
}

// Все ссылки с data-city-path получают адрес города (без скрипта работают их пути по умолчанию)
export function wireCityLinks(doc, base) {
  for (const a of doc.querySelectorAll('a[data-city-path]')) a.setAttribute('href', cityUrl(base, a.dataset.cityPath));
}
