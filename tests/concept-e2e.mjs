// [FE][e2e] Концепт лендинга (concept/) в настоящем Chromium. Запуск: npm run e2e:concept — около 15 секунд.
// Сам поднимает tools/serve.mjs с демо-городом. Полёт идёт один (без видеокарты соседние страницы его тормозят), остальное — одновременно.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('..', import.meta.url)), PORT = 8095, BASE = `http://localhost:${PORT}`, URL_ = BASE + '/concept/';
const server = spawn(process.execPath, ['tools/serve.mjs', '--port', String(PORT), '--mock'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ok, fail) => { server.stdout.once('data', ok); server.once('exit', (c) => fail(new Error('serve exit ' + c))); });
const browser = await chromium.launch();

// Страница с журналом ошибок и запросов; before — подмена ответов до загрузки
async function open({ hash = '', before, ...ctx } = {}) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...ctx }), pg = await c.newPage();
  pg.errors = []; pg.sent = [];
  pg.on('pageerror', (e) => pg.errors.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|CORS/i.test(m.text())) pg.errors.push(m.text()); });
  pg.on('request', (r) => pg.sent.push({ url: r.url(), body: r.postData() || '' }));
  if (before) await before(pg);
  await pg.goto(URL_ + hash, { waitUntil: 'networkidle' });
  // На занятом процессоре «сеть затихла» наступает раньше, чем проснутся скрипты: ждём первое событие страницы
  for (let i = 0; ctx.javaScriptEnabled !== false && i < 100 && !pg.sent.some((r) => r.url.endsWith('/api/track')); i++) await pg.waitForTimeout(100);
  return pg;
}
const PHONE = { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true };
const top = (pg, sel) => pg.evaluate((s) => Math.round(document.querySelector(s).getBoundingClientRect().top), sel);
// Доля полёта 0…1: 0.48 — у здания, 0.9 — у портала
const fly = (pg, k) => pg.evaluate((k) => { const c = document.querySelector('.city'), s = document.querySelector('.stage'); scrollTo({ top: k * (c.offsetHeight - 2 * s.offsetHeight), behavior: 'instant' }); }, k);
const shown = (pg, sel) => pg.waitForFunction((s) => Number(getComputedStyle(document.querySelector(s)).opacity) > 0.98, sel, { timeout: 8000 });
const wide = (pg) => pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const checks = {
  async test_concept_flight() {
    const pg = await open();
    await pg.click('.dive'); await shown(pg, '.c1');
    assert.ok(await pg.evaluate(() => scrollY > 500), '«Подлететь ближе» довезла до здания');
    await pg.mouse.wheel(0, 1);   // автополёт ещё идёт — жест его отпускает
    await fly(pg, 0.9); await shown(pg, '.c2');
    assert.ok(await pg.evaluate(() => { const r = document.querySelector('.s-orbit .portal').getBoundingClientRect(); return r.left > 0 && r.right < innerWidth && r.top > 0 && r.bottom < innerHeight; }), 'портал целиком в кадре');
    await fly(pg, 0); await shown(pg, '.hero'); await pg.click('.dive'); await pg.waitForFunction(() => scrollY > 40);
    await pg.mouse.wheel(0, 5); await pg.waitForTimeout(250); const a = await pg.evaluate(() => scrollY); await pg.waitForTimeout(500);
    assert.ok(Math.abs(await pg.evaluate(() => scrollY) - a) < 3, 'любой жест возвращает управление');
    assert.deepEqual(pg.errors, []);
  },
  async test_concept_keyboard_and_anchors() {
    const pg = await open(), seq = [];
    for (let i = 0; i < 12; i++) { await pg.keyboard.press('Tab'); seq.push(await pg.evaluate(() => document.activeElement.textContent.trim())); }
    assert.equal(seq[0], 'К содержанию'); assert.ok(seq.includes('Подлететь ближе'), seq.join(' → '));
    await fly(pg, 0.6); await pg.waitForFunction(() => Number(document.querySelector('.hero').style.opacity) < 0.05);
    await pg.evaluate(() => document.querySelector('.hero .btn').focus({ preventScroll: true })); await pg.waitForFunction(() => scrollY < 5, null, { timeout: 5000 });
    const q = await open({ hash: '#faq' }); assert.ok(await top(q, '#faq') >= 0 && await top(q, '#faq') < 120, 'ссылка сразу на вопросы');
    await pg.click('.head nav a[href="#faq"]'); await pg.waitForFunction(() => { const y = document.querySelector('#faq').getBoundingClientRect().top; return y >= 0 && y < 120; }, null, { timeout: 5000 });
    await pg.click('#faq summary'); assert.ok(await pg.evaluate(() => document.querySelector('#faq details').open));
    assert.deepEqual([...pg.errors, ...q.errors], []);
  },
  async test_concept_events_and_links() {
    const pg = await open({ before: (p) => p.route('**/create', (r) => r.fulfill({ contentType: 'text/html', body: 'ok' })) });
    await pg.click('.hero a[data-cta="create"]'); await pg.waitForURL('**/create');
    const seen = pg.sent.filter((r) => r.url.endsWith('/api/track')).map((r) => r.body).join('\n');
    assert.match(seen, /landing_viewed[\s\S]*"city":"demo"/); assert.match(seen, /landing_cta[\s\S]*"cta":"create"[\s\S]*"place":"hero"/);
    assert.ok(pg.sent.every((r) => r.url.startsWith(BASE)), 'чужих адресов нет');
    const far = await open({ before: async (p) => { await p.route('https://city.example/**', (r) => r.abort()); await p.route(URL_, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('name="antropolis-city" content=""', 'name="antropolis-city" content="https://city.example"') }); }); } });
    const hrefs = await far.evaluate(() => [...document.querySelectorAll('a[data-cta]')].map((a) => a.href));
    assert.ok(hrefs.every((h) => h.startsWith('https://city.example/')), hrefs.join(' ')); assert.ok(hrefs.includes('https://city.example/?new=1'), 'дверь «Построить свой мир»');
  },
  async test_concept_city_down() {
    const pg = await open({ before: (p) => p.route('**/api/city/snapshot', (r) => r.fulfill({ status: 503, body: '' })) });
    assert.equal(await pg.locator('#cityNow').isVisible(), false, 'без города строки цифр нет'); assert.ok(await pg.locator('.s-hub').isVisible()); assert.deepEqual(pg.errors, []);
  },
  async test_concept_phone() {
    for (const width of [320, 390]) {
      const pg = await open({ ...PHONE, viewport: { width, height: 664 } });
      assert.equal(await wide(pg), 0, width + ': без прокрутки вбок');
      const small = await pg.evaluate(() => [...document.querySelectorAll('a, summary')].filter((e) => !e.classList.contains('skip') && e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim()));
      assert.deepEqual(small, [], 'кнопки не ниже 44 px');
      if (width < 390) continue;
      await pg.setViewportSize({ width: 844, height: 390 }); await pg.waitForFunction(() => innerWidth === 844); assert.equal(await wide(pg), 0);
      await pg.setViewportSize({ width: 390, height: 664 });
      await pg.waitForFunction(() => { const r = document.querySelector('.s-hub').getBoundingClientRect(); return innerWidth === 390 && Math.abs(r.left + r.width / 2 - 195) < 4; }, null, { timeout: 5000 });
      assert.deepEqual(pg.errors, []);
    }
  },
  async test_concept_nothing_covers_text() {   // шар, дирижабль, таблички и облака не заходят на тексты и кнопки ни на одном размере
    const sizes = [[320, 664], [390, 664], [667, 375], [720, 900], [768, 1024], [1366, 650], [1440, 900], [2560, 1080]], bad = [];
    const lane = async () => { for (let s; (s = sizes.shift());) {
      const [width, height] = s, pg = await open({ viewport: { width, height } });
      for (const k of [0, 0.48, 0.85]) {
        await fly(pg, k); await pg.waitForTimeout(900);
        for (const x of await pg.evaluate(() => {
          const seen = (e) => { let o = 1; for (; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden') return false; o *= +c.opacity; } return o > 0.12; };
          const all = (q) => [...document.querySelectorAll(q)].filter(seen), box = (e) => [e, e.getBoundingClientRect()];
          const lines = (e) => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].map((r) => [e, r]); };
          const things = all('.s-ball, .s-ship, .plate').map(box), words = [...all('.logo, .head nav a, .cap h1, .cap h2, .cap p').flatMap(lines), ...all('.go, .hero .btn, .dive, .plate').map(box)];
          const hits = things.flatMap(([a, A]) => words.filter(([b, B]) => a !== b && Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1).map(([b]) => `${a.className} на «${b.textContent.trim()}»`));
          const sky = document.querySelector('.bank').getBoundingClientRect().top + innerWidth * 0.13;   // верхние 13vw блока облаков пусты
          return [...hits, ...all('.cap p').filter((p) => p.getBoundingClientRect().bottom > sky).map((p) => `облака на «${p.textContent.trim()}»`)];
        })) bad.push(`${width}×${height}, ${k}: ${x}`);
      }
      await pg.context().close();
    } };
    await Promise.all([lane(), lane(), lane()]); assert.deepEqual(bad, []);
  },
  async test_concept_still() {   // «меньше движения» и страница без JavaScript: то же содержание друг под другом
    for (const o of [{ reducedMotion: 'reduce' }, { javaScriptEnabled: false }]) {
      const pg = await open({ ...PHONE, ...o });
      for (const s of ['h1', '#h-building', '#h-portal', '#h-sources', '#h-night']) assert.ok(await pg.locator(s).isVisible(), s);
      assert.equal(await pg.locator('.hero a[data-cta="city"]').getAttribute('href'), '/'); assert.equal(await pg.locator('.bank').isVisible(), false, 'облака полёта не закрывают текст');
      assert.equal(await pg.locator('.c1 .still').isVisible(), true, 'остров показан картинкой');
    }
  },
};

const run = ([name, fn]) => fn().then(() => { console.log('ok    ' + name); return true; }, (e) => { console.log(`FAIL  ${name}\n${e.stack}`); return false; });
const [flight, ...rest] = Object.entries(checks), results = [await run(flight), ...await Promise.all(rest.map(run))];
await browser.close(); server.kill();
console.log(`\n${results.filter(Boolean).length} из ${results.length} зелёные`);
process.exit(results.every(Boolean) ? 0 : 1);
