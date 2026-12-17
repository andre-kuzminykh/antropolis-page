// Лендинг Antropolis (US-LOOK9): цифры города и сервисы хаба из публичного API города, меню на телефоне, события кнопок.
// Страница читается и без скрипта: скрипт только ставит адрес города в ссылки и добавляет живые цифры и статусы
// (FR-LOOK29, FR-LOOK30, NFR-LOOK7). Адрес города — <meta name="antropolis-city"> в index.html (js/city.js).
import { readCityBase, wireCityLinks } from './city.js';
import { track, setEndpoint } from './telemetry.js';
import { cityStats, statsHtml, statsErrorHtml, servicesHtml, servicesErrorHtml, ctaProps, viewedProps } from './view.js';

const $ = (s) => document.querySelector(s);
const base = readCityBase(document);
let viewed = false;

// Публичное чтение города: без cookie, с таймаутом; любой сбой (сеть, CORS, не 2xx, не JSON) — исключение
async function getJson(path, timeout = 10000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(base + path, { signal: ctl.signal, credentials: base ? 'omit' : 'same-origin', headers: { Accept: 'application/json' } });
    if (!res.ok) { res.body?.cancel().catch(() => {}); throw new Error('http_' + res.status); }   // тело ошибки не держит соединение
    return await res.json();
  } finally { clearTimeout(timer); }
}

// Кнопка повтора не шлёт дубль (NFR-FE7)
async function busy(btn, fn) {
  if (btn.getAttribute('aria-busy') === 'true') return;
  btn.setAttribute('aria-busy', 'true');
  try { await fn(); } finally { btn.removeAttribute('aria-busy'); }
}

async function loadStats() {
  const box = $('#cityStats');
  box.setAttribute('aria-busy', 'true');
  let mode = 'error';
  try {
    const snap = await getJson('/api/city/snapshot');
    if (!snap || typeof snap !== 'object') throw new Error('empty');
    const s = cityStats(snap);
    mode = s.mode;
    box.innerHTML = statsHtml(s);
    box.dataset.mode = s.mode;
  } catch {
    box.innerHTML = statsErrorHtml(base);
    box.dataset.mode = 'error';
    const retry = $('#statsRetry');
    retry.onclick = () => busy(retry, loadStats);
  } finally {
    box.removeAttribute('aria-busy');
  }
  if (!viewed) { viewed = true; track('landing_viewed', viewedProps(mode)); }
}

async function loadServices() {
  const list = $('#svcList');
  list.setAttribute('aria-busy', 'true');
  try {
    const data = await getJson('/api/services');
    list.innerHTML = servicesHtml(data && data.services, base);
  } catch {
    list.innerHTML = servicesErrorHtml();
    const retry = $('#servicesRetry');
    retry.onclick = () => busy(retry, loadServices);
  } finally {
    list.removeAttribute('aria-busy');
  }
}

// Меню на телефоне: кнопка раскрывает список разделов, Esc и выбор пункта закрывают его
function wireMenu() {
  const btn = $('#navToggle'), nav = $('#siteNav');
  const set = (open) => {
    document.body.classList.toggle('nav-open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  };
  btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('nav-open')) { set(false); btn.focus(); }
  });
  // окно стало шире — меню-лист больше не нужно
  matchMedia('(min-width: 1025px)').addEventListener('change', (e) => { if (e.matches) set(false); });
}

// Любая кнопка или ссылка с data-cta — событие landing_cta: только куда и откуда, без адресов и текста
function wireCta() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('[data-cta]');
    if (a) track('landing_cta', ctaProps(a.dataset.cta, a.dataset.place));
  });
}

// Шапка получает тонкую линию, когда страница прокручена
function wireHeader() {
  const head = $('.site-header');
  const on = () => head.classList.toggle('scrolled', window.scrollY > 8);
  window.addEventListener('scroll', on, { passive: true });
  on();
}

setEndpoint(base);
wireCityLinks(document, base);
wireMenu();
wireCta();
wireHeader();
loadStats();
loadServices();
