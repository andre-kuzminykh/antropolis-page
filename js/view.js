// Лендинг Antropolis (US-LOOK9): чистые функции без DOM — цифры города из публичного снимка, сервисы хаба со статусом,
// свойства событий. Нет данных ≠ ноль (FR-RULE11); демо помечено и не складывается с настоящими (FR-RULE2b); статус сервиса —
// текстом и значком разной формы, не только цветом (FR-RULE13, NFR-FE9). Клиент цифры не считает — только показывает (FR-LOOK30).
import { num, money, esc } from './format.js';
import { cityUrl } from './city.js';

const plural = (n, one, few, many) => { const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many; };

export const NO_DATA = 'нет данных';

// Куда ведут кнопки и где они стоят — закрытые списки словаря SPEC-ANALYTICS: в событие не попадает ничего, кроме них
// genesys — внутренний ключ Студии новых бизнесов (игрок слова Genesys не видит, US-GEN19), good — «Добрые дела» (/good/)
export const CTA_KINDS = ['city', 'create', 'genesys', 'good', 'leaderboard', 'feed', 'service'];
export const CTA_PLACES = ['header', 'menu', 'hero', 'how', 'roles', 'services', 'final', 'footer'];

export function ctaProps(cta, place) {
  return { cta: CTA_KINDS.includes(cta) ? cta : 'other', place: CTA_PLACES.includes(place) ? place : 'other' };
}

export function viewedProps(mode) {
  return { city: ['real', 'demo', 'empty', 'error'].includes(mode) ? mode : 'error' };
}

// Деньги разных валют не складываются: «1 200 $ · 300 €»; подтверждённый ноль — «0 $», не подключено — «нет данных»
function moneyText(list) {
  if (!Array.isArray(list)) return null;
  if (!list.length) return money(0, 'USD');
  return list.map((r) => money(r.minor ?? 0, r.currency)).join(' · ');
}

// Откуда выручка — честно под цифрами: в сумме и Stripe, и деньги, переданные продуктом по ключу (аудит 2026-12-16, Н-лендинг)
export const SOURCE_NOTE = 'Выручка — из Stripe компаний и по ключам продуктов.';

// Строка цифр под заголовком: настоящие острова — если они есть; иначе демо-город с пометкой; пустой город — честно пустой
export function cityStats(snapshot) {
  const real = snapshot?.totals?.real || {}, demo = snapshot?.totals?.demo || {};
  const mode = real.companies ? 'real' : demo.companies ? 'demo' : 'empty';
  const g = mode === 'demo' ? demo : real;
  const islands = g.companies || 0, buildings = g.products || 0;
  const users = mode === 'empty' ? null : g.users_sum ?? null;
  const revenue = mode === 'empty' ? null : moneyText(g.revenue_30d);
  const items = [
    { key: 'islands', value: num(islands), label: plural(islands, 'остров', 'острова', 'островов') },
    { key: 'buildings', value: num(buildings), label: plural(buildings, 'здание продукта', 'здания продуктов', 'зданий продуктов') },
    { key: 'users', value: users == null ? NO_DATA : num(users), label: 'пользователей продуктов', nodata: users == null },
    { key: 'revenue', value: revenue == null ? NO_DATA : revenue, label: 'выручка за 30 дней', nodata: revenue == null },
  ];
  const caption = mode === 'real' ? 'Сейчас в городе' : mode === 'demo' ? 'Демо-город' : 'Город ждёт первые острова';
  const d = demo.companies || 0;
  const lead = mode === 'real' && d ? `Ещё ${num(d)} ${plural(d, 'демо-остров', 'демо-острова', 'демо-островов')} — отдельно: их цифры не складываются с настоящими.`
    : mode === 'demo' ? 'Острова демо-города помечены «Демо» и не смешиваются с настоящими.'
      : mode === 'empty' ? 'Первый остров появится вместе с первой компанией.' : '';
  const note = mode === 'empty' ? lead : [lead, revenue == null ? '' : SOURCE_NOTE].filter(Boolean).join(' ')
    || 'Цифры приходят только из подключённых источников компаний.';
  return { mode, caption, demo: mode === 'demo', items, note };
}

export function statsHtml(s) {
  const badge = s.demo ? ' <span class="badge-demo">Демо</span>' : '';
  const items = s.items.map((i) => `<div class="stat${i.nodata ? ' nodata' : ''}" data-stat="${i.key}"><dt>${esc(i.label)}</dt><dd>${esc(i.value)}</dd></div>`).join('');
  return `<p class="stats-cap">${esc(s.caption)}${badge}</p><dl class="stats-list">${items}</dl><p class="stats-note">${esc(s.note)}</p>`;
}

// Снимок не загрузился (нет сети, город недоступен или не разрешает запросы с домена лендинга) — не нули, а путь в город
export function statsErrorHtml(base = '') {
  return `<p class="stats-cap">Живые цифры — в самом городе</p><p class="stats-note">Сюда они сейчас не загрузились. Город при этом открыт.</p>
<div class="stats-actions"><a class="btn primary" href="${esc(cityUrl(base, '/'))}" data-cta="city" data-place="hero">Открыть город</a><button type="button" class="btn" id="statsRetry">Повторить</button></div>`;
}

// Статус сервиса: текст + значок своей формы (круг с галочкой, пустой круг, часы) — смысл не только цветом
export const STATUS = {
  live: { text: 'Работает', icon: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M4.8 8.2l2.1 2.1 4.3-4.4" class="tick" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
  not_connected: { text: 'Не подключён', icon: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' },
  coming_soon: { text: 'Скоро', icon: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 4.6V8l2.3 1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' },
};

export function statusOf(s) {
  return STATUS[s?.status] ? s.status : 'not_connected';
}

// Ссылка только у работающего сервиса и только на путь города или https — иначе название без ссылки (FR-RULE13).
// Путь города получает адрес города: лендинг может жить на другом домене.
export function serviceHref(s, base = '') {
  if (statusOf(s) !== 'live') return '';
  const u = String(s.url || '');
  if (/^\/[\w/-]*$/.test(u) && !u.startsWith('//')) return cityUrl(base, u);
  return /^https:\/\/[^\s"'<>]+$/.test(u) ? u : '';
}

export function servicesHtml(list, base = '') {
  if (!Array.isArray(list) || !list.length) return '<li class="svc-empty">Сервисы хаба появятся здесь, как только будут описаны.</li>';
  return list.map((s) => {
    const st = statusOf(s), href = serviceHref(s, base);
    const external = href.startsWith('https://') && !(base && href.startsWith(base + '/'));
    const name = href ? `<a class="svc-name" href="${esc(href)}"${external ? ' rel="noopener" target="_blank"' : ''} data-cta="${s.key === 'genesys' ? 'genesys' : 'service'}" data-place="services">${esc(s.name)}</a>`
      : `<span class="svc-name">${esc(s.name)}</span>`;
    return `<li class="svc" data-svc="${esc(s.key)}"><div class="svc-main">${name}<span class="svc-short">${esc(s.short || '')}</span></div>`
      + `<span class="status status-${st}">${STATUS[st].icon}${STATUS[st].text}</span></li>`;
  }).join('');
}

export function servicesErrorHtml() {
  return '<li class="svc-empty">Статусы сервисов сейчас не загрузились — они видны в самом городе. <button type="button" class="btn" id="servicesRetry">Повторить</button></li>';
}
