// [FE][unit] Лендинг Antropolis: цифры города, сервисы хаба, адрес города, события (US-LOOK9). Запуск: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, readdirSync } from 'node:fs';
import {
  NO_DATA, CTA_KINDS, CTA_PLACES, SOURCE_NOTE, ctaProps, viewedProps, cityStats, statsHtml, statsErrorHtml,
  STATUS, statusOf, serviceHref, servicesHtml, servicesErrorHtml,
} from '../js/view.js';
import { cityBase, cityUrl } from '../js/city.js';
import { EVENTS, payload } from '../js/telemetry.js';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const size = (f) => statSync(new URL('../' + f, import.meta.url)).size;
const sp = (s) => String(s).replace(/[\u00a0\u202f]/g, ' ');
const item = (s, key) => s.items.find((i) => i.key === key);
const SNAP = (real, demo) => ({ totals: { real: real || { companies: 0, products: 0, users_sum: null, revenue_30d: null }, demo: demo || { companies: 0, products: 0, users_sum: null, revenue_30d: null } } });

test('test_landing_city_stats', () => {
  // FR-LOOK30, FR-RULE2b, FR-RULE11: настоящие острова, если они есть; демо — с пометкой и не складывается с настоящими;
  // нет источника — «нет данных», а не ноль; подтверждённый ноль — «0 $»; валюты раздельно; пустой город — честно пустой
  const real = { companies: 2, products: 3, users_sum: 1200, revenue_30d: [{ currency: 'USD', minor: 120000 }, { currency: 'EUR', minor: 30000 }] };
  const demo = { companies: 8, products: 13, users_sum: 78710, revenue_30d: [{ currency: 'USD', minor: 7013400 }] };
  const r = cityStats(SNAP(real, demo));
  assert.equal(r.mode, 'real');
  assert.equal(r.caption, 'Сейчас в городе');
  assert.equal(item(r, 'islands').value, '2');
  assert.equal(item(r, 'islands').label, 'острова');
  assert.equal(sp(item(r, 'users').value), '1 200', 'демо-пользователи не прибавлены к настоящим');
  assert.equal(sp(item(r, 'revenue').value), '1 200 $ · 300 €', 'валюты не складываются');
  assert.match(sp(r.note), /Ещё 8 демо-островов — отдельно/);

  const d = cityStats(SNAP(null, demo));
  assert.equal(d.mode, 'demo');
  assert.equal(d.caption, 'Демо-город');
  assert.equal(sp(item(d, 'users').value), '78 710');
  assert.equal(sp(item(d, 'revenue').value), '70 134 $');
  const dh = statsHtml(d);
  assert.ok(dh.includes('<span class="badge-demo">Демо</span>'), 'демо помечено');

  const noSource = cityStats(SNAP({ companies: 1, products: 1, users_sum: null, revenue_30d: null }));
  assert.equal(item(noSource, 'users').value, NO_DATA);
  assert.equal(item(noSource, 'revenue').value, NO_DATA);
  assert.ok(statsHtml(noSource).includes('<div class="stat nodata" data-stat="users">'));
  assert.equal(item(noSource, 'islands').label, 'остров');

  const zero = cityStats(SNAP({ companies: 5, products: 11, users_sum: 0, revenue_30d: [] }));
  assert.equal(item(zero, 'users').value, '0', 'подтверждённый ноль — ноль');
  assert.equal(sp(item(zero, 'revenue').value), '0 $');
  assert.equal(item(zero, 'islands').label, 'островов');
  assert.equal(cityStats(SNAP({ companies: 21, products: 22, users_sum: 1, revenue_30d: [] })).items[0].label, 'остров');
  assert.equal(cityStats(SNAP({ companies: 11, products: 12, users_sum: 1, revenue_30d: [] })).items[0].label, 'островов');

  for (const snap of [SNAP(), {}, null, { totals: {} }]) {
    const e = cityStats(snap);
    assert.equal(e.mode, 'empty');
    assert.equal(e.caption, 'Город ждёт первые острова');
    assert.equal(item(e, 'users').value, NO_DATA);
  }
  assert.ok(!statsHtml(cityStats(SNAP({ companies: 1, products: 1, users_sum: 1, revenue_30d: [{ currency: '<b>', minor: 1 }] }))).includes('<b>'), 'экранировано');
});

test('test_landing_revenue_source_is_named', () => {
  // Аудит 2026-12-16: под заголовком «только подтверждённое» показывалась выручка, переданная продуктами по ключу. Теперь
  // под цифрами названо, откуда выручка; в правилах — что город отмечает «✓» только Stripe
  const demo = { companies: 8, products: 13, users_sum: 78710, revenue_30d: [{ currency: 'USD', minor: 7013400 }] };
  assert.ok(cityStats(SNAP(null, demo)).note.includes(SOURCE_NOTE));
  assert.ok(cityStats(SNAP({ companies: 1, products: 1, users_sum: 5, revenue_30d: [] })).note.includes(SOURCE_NOTE));
  assert.ok(!cityStats(SNAP({ companies: 1, products: 1, users_sum: 5, revenue_30d: null })).note.includes(SOURCE_NOTE), 'без выручки — без пояснения');
  const html = read('index.html');
  assert.ok(!html.includes('показывает только то, что подтверждено'), 'старый заголовок обещал больше, чем есть');
  assert.match(html, /Выручку из Stripe город отмечает «✓», по ключу — «по данным продукта»/);
});

test('test_landing_services_status', () => {
  // FR-RULE13, NFR-FE9: статус текстом и значком своей формы; ссылка — только у работающего и только на путь города или https;
  // путь города получает адрес города (лендинг на другом домене)
  assert.deepEqual(Object.values(STATUS).map((s) => s.text), ['Работает', 'Не подключён', 'Скоро']);
  assert.equal(new Set(Object.values(STATUS).map((s) => s.icon)).size, 3, 'значки разной формы');
  assert.equal(statusOf({ status: 'weird' }), 'not_connected');
  assert.equal(serviceHref({ status: 'live', url: '/svc/genesys/' }), '/svc/genesys/');
  assert.equal(serviceHref({ status: 'live', url: '/svc/genesys/' }, 'https://city.example'), 'https://city.example/svc/genesys/');
  assert.equal(serviceHref({ status: 'live', url: 'https://example.org/x' }, 'https://city.example'), 'https://example.org/x');
  assert.equal(serviceHref({ status: 'not_connected', url: '/svc/genesys/' }), '', 'неработающий — без ссылки');
  for (const bad of ['javascript:alert(1)', 'http://plain.example', '//evil.example', '/a"onmouseover="x', 'data:text/html,1', ''])
    assert.equal(serviceHref({ status: 'live', url: bad }, 'https://city.example'), '', bad);

  const list = JSON.parse(read('tests/fixtures/services.json')).services;
  const html = servicesHtml(list, 'https://city.example');
  assert.match(html, /<a class="svc-name" href="https:\/\/city.example\/svc\/genesys\/" data-cta="genesys" data-place="services">Студия новых бизнесов<\/a>/);
  assert.ok(!html.includes('target="_blank"'), 'путь города — в той же вкладке');
  assert.ok(!/Genesys/.test(html), 'слова Genesys игрок не видит (US-GEN19)');
  assert.equal((html.match(/class="status status-not_connected"/g) || []).length, 6);
  assert.equal((html.match(/class="status status-coming_soon"/g) || []).length, 1);
  const ext = servicesHtml([{ key: 'x', name: 'X <b>', short: '<img src=x>', status: 'live', url: 'https://example.org/' }]);
  assert.match(ext, /rel="noopener" target="_blank"/);
  assert.ok(ext.includes('X &lt;b&gt;') && !ext.includes('<img'), 'экранировано');
  for (const empty of [[], null, undefined, {}]) assert.match(servicesHtml(empty), /Сервисы хаба появятся здесь/);
});

test('test_landing_fallbacks', () => {
  // NFR-FE5, FR-RULE11: снимок или сервисы не загрузились (в том числе город не разрешает запросы с домена лендинга) —
  // не нули, а честная фраза, путь в город и «Повторить»
  const e = statsErrorHtml('https://city.example');
  assert.ok(e.includes('Живые цифры — в самом городе') && e.includes('Город при этом открыт'));
  assert.match(e, /<a class="btn primary" href="https:\/\/city.example\/" data-cta="city" data-place="hero">Открыть город<\/a>/);
  assert.match(e, /<button type="button" class="btn" id="statsRetry">Повторить<\/button>/);
  assert.ok(!/>\s*0\s*</.test(e), 'ошибка — не ноль');
  assert.match(statsErrorHtml(), /href="\/"/, 'тот же домен — корень города');
  const s = servicesErrorHtml();
  assert.ok(s.includes('видны в самом городе') && s.includes('id="servicesRetry"'));
  const js = read('js/landing.js');
  assert.match(js, /retry\.onclick = \(\) => busy\(retry, loadStats\)/);
  assert.match(js, /retry\.onclick = \(\) => busy\(retry, loadServices\)/);
});

test('test_landing_city_address', () => {
  // Адрес города — одна точка настройки; принимается только https://хост[:порт] или localhost для разработки
  assert.equal(cityBase(''), '');
  assert.equal(cityBase('https://city.example/'), 'https://city.example');
  assert.equal(cityBase('https://city.example:8443'), 'https://city.example:8443');
  assert.equal(cityBase('http://localhost:8303'), 'http://localhost:8303');
  for (const bad of ['http://city.example', 'javascript:alert(1)', 'https://city.example/path', '//city.example', 'https://a b', 'ftp://x'])
    assert.equal(cityBase(bad), '', bad);
  assert.equal(cityUrl('https://city.example', '/create'), 'https://city.example/create');
  assert.equal(cityUrl('', '/good/'), '/good/');
  for (const bad of ['//evil.example', 'javascript:x', 'https://evil.example', '', undefined]) assert.equal(cityUrl('https://c.example', bad), 'https://c.example/', String(bad));
  const html = read('index.html');
  assert.equal((html.match(/<meta name="antropolis-city" content="">/g) || []).length, 1, 'одна точка настройки');
  // каждая ссылка в город помечена data-city-path и совпадает с путём по умолчанию — без скрипта она тоже работает
  const links = [...html.matchAll(/<a [^>]*data-city-path="([^"]+)"[^>]*>/g)];
  assert.ok(links.length >= 12, 'ссылки в город размечены');
  for (const [tag, path] of links) assert.ok(tag.includes(`href="${path}"`), tag);
  for (const p of ['/', '/create', '/good/', '/svc/genesys/', '/leaderboard', '/feed']) assert.ok(links.some(([, x]) => x === p), p);
});

test('test_landing_events', () => {
  // SPEC-ANALYTICS города: только landing_viewed и landing_cta; свойства — закрытые списки, без адресов и текста
  assert.deepEqual(EVENTS, ['landing_viewed', 'landing_cta']);
  assert.deepEqual(ctaProps('city', 'hero'), { cta: 'city', place: 'hero' });
  assert.deepEqual(ctaProps('https://x', 'nowhere'), { cta: 'other', place: 'other' });
  assert.deepEqual(viewedProps('weird'), { city: 'error' });
  assert.deepEqual(JSON.parse(payload([{ name: 'landing_cta', props: {}, screen: 'landing' }], 'v1')), { visit_id: 'v1', events: [{ name: 'landing_cta', props: {}, screen: 'landing' }] });
  const html = read('index.html');
  for (const [, cta] of html.matchAll(/data-cta="([^"]+)"/g)) assert.ok(CTA_KINDS.includes(cta), cta);
  for (const [, place] of html.matchAll(/data-place="([^"]+)"/g)) assert.ok(CTA_PLACES.includes(place), place);
});

test('test_landing_audit_fixes', () => {
  // Аудит 2026-12-16 по лендингу PR #6: ответ про деньги вёл не туда, «Добрых дел» не было в верхнем меню,
  // в мобильном меню «Открыть город» стоял дважды, о «Новой игре» не было ни слова
  const html = read('index.html');
  assert.ok(!html.includes('в Студии новых бизнесов, а не в городе'), 'соцпроекты — не в Студии');
  assert.match(html, /Поддержать социальный проект можно отдельно — на странице «Добрые дела»/);
  const nav = html.slice(html.indexOf('<nav class="site-nav"'), html.indexOf('</nav>'));
  assert.match(nav, /data-city-path="\/good\/"[^>]*>Добрые дела</, '«Добрые дела» в верхнем меню');
  assert.match(read('css/landing.css'), /body\.nav-open \.head-cta \{ display: none; \}/, 'в открытом меню одна кнопка «Открыть город»');
  assert.match(html, /«Новая игра» в главном меню города/);
});

test('test_landing_budget_and_tokens', () => {
  // NFR-LOOK7: страница лёгкая и без внешних адресов; цвета — только токенами
  const text = ['index.html', 'css/landing.css', 'css/tokens.css', ...readdirSync(new URL('../js/', import.meta.url)).map((f) => 'js/' + f)];
  const total = text.reduce((n, f) => n + size(f), 0);
  assert.ok(total < 72 * 1024, `HTML+CSS+JS ${total} байт`);
  const imgs = readdirSync(new URL('../assets/img/', import.meta.url)).reduce((n, f) => n + size('assets/img/' + f), 0);
  assert.ok(imgs < 400 * 1024, `картинки ${imgs} байт`);
  for (const f of text) assert.ok(!/(src|href)="(https?:)?\/\//.test(read(f)), f + ': внешних адресов нет');
  const css = read('css/landing.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(css), 'цвета в landing.css — только var(--…)');
  for (const [, v] of css.matchAll(/var\((--[\w-]+)\)/g)) assert.ok(read('css/tokens.css').includes(v + ':'), v + ' есть в tokens.css');
});
