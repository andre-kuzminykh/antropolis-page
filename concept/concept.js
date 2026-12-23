// Концепт лендинга: адрес города в ссылках, события кнопок, строка живых цифр и полёт (flight.js).
// Страница полностью читается и без скрипта. Адрес города, события и правила цифр — те же, что у js/landing.js.
import { readCityBase, wireCityLinks } from '../js/city.js';
import { track, setEndpoint } from '../js/telemetry.js';
import { cityStats, ctaProps, viewedProps } from '../js/view.js';
import { createFlight } from './flight.js';

const base = readCityBase(document);
setEndpoint(base);
wireCityLinks(document, base);
for (const a of document.querySelectorAll('a[data-city-query]')) a.href += '?' + a.dataset.cityQuery;

document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('[data-cta]');
  if (a) track('landing_cta', ctaProps(a.dataset.cta, a.dataset.place));
});

// Одна строка из публичного снимка. Не загрузился — строки просто нет: город важнее своих цифр
async function cityNow() {
  let mode = 'error';
  try {
    const res = await fetch(base + '/api/city/snapshot', { credentials: base ? 'omit' : 'same-origin', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error('http_' + res.status);
    const s = cityStats(await res.json()), box = document.querySelector('#cityNow');
    mode = s.mode;
    if (mode !== 'empty') {
      box.append(mode === 'demo' ? 'Сейчас в демо-городе: ' : 'Сейчас в городе: ');
      s.items.forEach((i, n) => { const b = document.createElement('b'); b.textContent = i.value; box.append(n ? ', ' : '', b, ' ' + (i.key === 'revenue' ? 'за 30\u00a0дней' : i.key === 'users' ? 'пользователей' : i.label)); });
      box.append('.'); box.hidden = false;
    }
  } catch { /* нет связи с городом */ }
  track('landing_viewed', viewedProps(mode));
}
cityNow();

if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  createFlight(document);
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();   // полёт сменил высоту страницы
}
