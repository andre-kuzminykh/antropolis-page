// [FE][e2e] Лендинг в настоящем Chromium (US-LOOK9). Запуск: node tests/e2e.mjs (нужен playwright с chromium).
// Сам поднимает серверы tools/serve.mjs: демо-город, упавший город и город на другом домене (адрес из <meta>).
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DESK = { width: 1440, height: 900 };

// контраст каждого видимого текста к его настоящему фону (первый непрозрачный фон вверх по дереву) — не ниже 4.5:1
const CONTRAST = () => {
  const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length === 3 || (c.length === 4 && c[3] > 0.5)) return c.slice(0, 3); } return [255, 255, 255]; };
  const bad = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg, script, style, noscript')) continue;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const st = getComputedStyle(el), r = el.getBoundingClientRect();
    if (st.visibility === 'hidden' || st.display === 'none' || !r.width || !r.height || Number(st.opacity) < 1 || el.matches('.skip')) continue;
    const a = lum(rgb(st.color).slice(0, 3)), b = lum(bgOf(el));
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 4.5) bad.push(`${el.tagName}.${el.className}: ${el.textContent.trim().slice(0, 30)} ${ratio.toFixed(2)}`);
  }
  return bad;
};

const servers = [];
function serve(port, ...args) {
  return new Promise((ok, fail) => {
    const p = spawn(process.execPath, ['tools/serve.mjs', '--port', String(port), ...args], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] });
    servers.push(p);
    p.stdout.once('data', () => ok(`http://localhost:${port}`));
    p.once('exit', (c) => fail(new Error('serve exit ' + c)));
  });
}

async function page(browser, url, ctxOpts = {}) {
  const ctx = await browser.newContext({ viewport: DESK, ...ctxOpts });
  const pg = await ctx.newPage();
  pg.errors = [];
  pg.on('pageerror', (e) => pg.errors.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|CORS|Access-Control/i.test(m.text())) pg.errors.push(m.text()); });
  await pg.goto(url, { waitUntil: 'networkidle' });
  return { ctx, pg };
}

async function tracked(base, name, n = 1) {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(base + '/__tracked')).json();
    const hit = list.filter((e) => e.name === name);
    if (hit.length >= n) return hit;
    await new Promise((r) => setTimeout(r, 150));
  }
  return [];
}

const noHScroll = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const results = [];
async function check(name, fn) {
  try { await fn(); results.push(['ok', name]); console.log('ok   ', name); } catch (e) { results.push(['FAIL', name]); console.log('FAIL ', name, '\n     ', e.message.split('\n').slice(0, 6).join('\n      ')); }
}

const browser = await chromium.launch();
try {
  const demo = await serve(8091, '--mock');
  const down = await serve(8092, '--mock=fail');
  const city = await serve(8093, '--mock');                       // «город» на другом домене (другой порт = другой origin)
  const apart = await serve(8094, '--city', 'http://localhost:8093');

  await check('test_e2e_desktop_demo_city', async () => {
    const { ctx, pg } = await page(browser, demo + '/');
    assert.equal(await pg.locator('#cityStats').getAttribute('data-mode'), 'demo');
    assert.match(await pg.locator('#cityStats').innerText(), /Демо-город[\s\S]*Демо[\s\S]*78\s710[\s\S]*70\s134\s\$/);
    assert.equal(await pg.locator('#svcList .svc').count(), 8);
    assert.equal(await pg.locator('#svcList a.svc-name').count(), 1, 'ссылка только у работающего сервиса');
    assert.ok(await noHScroll(pg));
    for (let y = 0; y < 12000; y += 600) { await pg.evaluate((v) => scrollTo(0, v), y); await pg.waitForTimeout(40); }
    await pg.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 5000 });
    await pg.evaluate(() => scrollTo(0, 0));
    assert.deepEqual(await pg.evaluate(CONTRAST), []);
    assert.equal(await pg.locator('.head-cta').isVisible(), true);
    assert.equal(await pg.locator('#navToggle').isVisible(), false, 'на широком экране меню — строкой');
    assert.deepEqual((await tracked(demo, 'landing_viewed')).map((e) => e.props), [{ city: 'demo' }]);
    await pg.locator('#top .hero-actions a[data-cta="create"]').click({ noWaitAfter: true });
    const cta = await tracked(demo, 'landing_cta');
    assert.deepEqual(cta[0].props, { cta: 'create', place: 'hero' });
    assert.equal(cta[0].screen, 'landing');
    assert.deepEqual(pg.errors, []);
    await ctx.close();
  });

  await check('test_e2e_phone_menu_single_cta', async () => {
    const { ctx, pg } = await page(browser, demo + '/', { ...devices['iPhone 13'], deviceScaleFactor: 1 });
    assert.ok(await noHScroll(pg));
    await pg.locator('#navToggle').click();
    await pg.waitForTimeout(300);
    assert.equal(await pg.locator('#navToggle').getAttribute('aria-expanded'), 'true');
    const open = await pg.evaluate(() => [...document.querySelectorAll('a')].filter((a) => {
      if (a.textContent.trim() !== 'Открыть город') return false;
      const r = a.getBoundingClientRect();
      if (!r.width || r.bottom < 0 || r.top > innerHeight) return false;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return hit && (hit === a || a.contains(hit));
    }).length);
    assert.equal(open, 1, 'в открытом меню одна кнопка «Открыть город»');
    assert.ok(await pg.locator('#siteNav a', { hasText: 'Добрые дела' }).isVisible());
    const t = await pg.locator('#navToggle').boundingBox();
    assert.ok(t.x > 300, 'кнопка закрытия меню — у правого края');
    await pg.keyboard.press('Escape');
    assert.equal(await pg.locator('#navToggle').getAttribute('aria-expanded'), 'false');
    await pg.locator('#navToggle').click();
    await pg.locator('#siteNav a[href="#faq"]').click();
    await pg.waitForTimeout(300);
    assert.equal(await pg.locator('#navToggle').getAttribute('aria-expanded'), 'false', 'выбор пункта закрывает меню');
    assert.deepEqual(pg.errors, []);
    await ctx.close();
    const narrow = await page(browser, demo + '/', { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true });
    assert.ok(await noHScroll(narrow.pg), '320 px без горизонтальной прокрутки');
    await narrow.ctx.close();
  });

  await check('test_e2e_city_down_fallback', async () => {
    const { ctx, pg } = await page(browser, down + '/');
    assert.equal(await pg.locator('#cityStats').getAttribute('data-mode'), 'error');
    const t = await pg.locator('#cityStats').innerText();
    assert.match(t, /Живые цифры — в самом городе/);
    assert.ok(!/\b0\b/.test(t), 'сбой — не ноль');
    assert.equal(await pg.locator('#cityStats a[data-cta="city"]').getAttribute('href'), '/');
    assert.match(await pg.locator('#svcList').innerText(), /видны в самом городе/);
    await pg.locator('#statsRetry').click();
    await pg.waitForTimeout(400);
    assert.equal(await pg.locator('#cityStats').getAttribute('data-mode'), 'error');
    assert.deepEqual(pg.errors, []);
    await ctx.close();
  });

  await check('test_e2e_city_on_other_domain', async () => {
    // Лендинг на одном домене, город — на другом и без CORS: ссылки ведут в город, цифры — честный запасной блок,
    // события доходят маяком text/plain (без предварительной проверки CORS)
    const { ctx, pg } = await page(browser, apart + '/');
    assert.equal(await pg.locator('#top .hero-actions a[data-cta="city"]').getAttribute('href'), 'http://localhost:8093/');
    assert.equal(await pg.locator('#top .hero-actions a[data-cta="create"]').getAttribute('href'), 'http://localhost:8093/create');
    assert.equal(await pg.locator('#siteNav a[data-cta="good"]').getAttribute('href'), 'http://localhost:8093/good/');
    assert.equal(await pg.locator('.foot-links a[data-cta="genesys"]').getAttribute('href'), 'http://localhost:8093/svc/genesys/');
    await pg.waitForFunction(() => document.querySelector('#cityStats').dataset.mode !== 'loading');
    assert.equal(await pg.locator('#cityStats').getAttribute('data-mode'), 'error', 'без CORS снимок не читается');
    assert.deepEqual((await tracked(city, 'landing_viewed')).map((e) => e.props), [{ city: 'error' }], 'событие дошло до города');
    assert.deepEqual(pg.errors, []);
    await ctx.close();
  });

  await check('test_e2e_no_javascript', async () => {
    const { ctx, pg } = await page(browser, demo + '/', { javaScriptEnabled: false });
    assert.equal(await pg.locator('#cityStats').isVisible(), false, 'живые блоки скрыты');
    assert.equal(await pg.locator('#navToggle').isVisible(), false);
    assert.equal((await pg.locator('h1').innerText()).replace(/\s+/g, ' '), 'Компании и их реальные результаты — в одном живом городе');
    assert.equal(await pg.locator('#top .hero-actions a[data-cta="city"]').getAttribute('href'), '/');
    assert.ok(await pg.locator('#faq summary', { hasText: 'Город берёт деньги?' }).isVisible());
    await ctx.close();
  });
} finally {
  await browser.close();
  for (const s of servers) s.kill();
}

const failed = results.filter(([r]) => r !== 'ok').length;
console.log(`\n${results.length - failed} из ${results.length} зелёные`);
process.exit(failed ? 1 : 0);
