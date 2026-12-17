// События лендинга — в поток города (POST /api/track), только имена из словаря SPEC-ANALYTICS города:
// landing_viewed и landing_cta (US-LOOK9, MET-LOOK8). Отправка маяком с телом text/plain — простой запрос без
// предварительной проверки CORS, поэтому работает и с отдельного домена; сервер города читает тело как JSON.
// Телеметрия никогда не мешает человеку: ошибки глотаются, переход по ссылке не ждёт отправки.

export const EVENTS = ['landing_viewed', 'landing_cta'];

let endpoint = '/api/track';
let visit = 'nostore';
let queue = [];
let planned = false;

try {
  visit = sessionStorage.getItem('ant_landing_visit');
  if (!visit) { visit = Math.random().toString(36).slice(2); sessionStorage.setItem('ant_landing_visit', visit); }
} catch { visit = 'nostore'; }

export function setEndpoint(base) { endpoint = base + '/api/track'; }

export function payload(events, visitId = visit) {
  return JSON.stringify({ visit_id: visitId, events });
}

function send() {
  planned = false;
  if (!queue.length) return;
  const body = payload(queue.splice(0, 50));
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain;charset=UTF-8' }))) return;
    fetch(endpoint, { method: 'POST', mode: 'no-cors', keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body }).catch(() => {});
  } catch { /* телеметрия не мешает человеку */ }
}

export function track(name, props = {}) {
  if (!EVENTS.includes(name)) return;
  queue.push({ name, props, screen: 'landing' });
  if (!planned) { planned = true; queueMicrotask(send); }
}
