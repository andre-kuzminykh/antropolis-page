#!/usr/bin/env node
// Посмотреть концепт глазами и измерить плавность. Нужен playwright с chromium; сервер поднимает сам.
//   node tools/look.mjs shots 390x664 0,0.48,0.9,full      — кадры в папку shots: доли полёта (0.48 — у здания, 0.9 — у портала),
//                                                            full — вся страница, #faq — от якоря. Размер с плотностью: 1440x900@2
//   node tools/look.mjs shots 390x664 0,full reduced       — «меньше движения»; nojs — без JavaScript
//   node tools/look.mjs smooth                             — кадров за 5 секунд полёта при замедленном процессоре, сдвиги вёрстки
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const [out = 'shots', size = '1440x900', marks = '0,0.48,0.9,full', mode = ''] = process.argv.slice(2), PORT = 8100 + process.pid % 800, URL_ = `http://localhost:${PORT}/concept/`;
const server = spawn(process.execPath, ['tools/serve.mjs', '--mock', '--port', String(PORT)], { cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ok) => server.stdout.once('data', ok));
const browser = await chromium.launch(), phone = (w) => (w < 700 ? { isMobile: true, hasTouch: true } : {});
const fly = (p, k) => p.evaluate((k) => { const c = document.querySelector('.city'), s = document.querySelector('.stage'); scrollTo({ top: k * (c.offsetHeight - 2 * s.offsetHeight), behavior: 'instant' }); }, k);

// Картинки ниже первого экрана грузятся, когда до них долистали: без прогулки их нет на снимке всей страницы.
const wander = async (p) => { const [h, step] = await p.evaluate(() => [document.documentElement.scrollHeight, innerHeight]);
  for (let y = 0; y <= h; y += step) { await p.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y); await p.waitForTimeout(80); }
  await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); };

async function shoot() {
  mkdirSync(out, { recursive: true });
  const [wh, dpr = 1] = size.split('@'), [width, height] = wh.split('x').map(Number);
  const c = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: +dpr, ...phone(width), ...(mode === 'reduced' ? { reducedMotion: 'reduce' } : {}), ...(mode === 'nojs' ? { javaScriptEnabled: false } : {}) }), p = await c.newPage();
  p.on('pageerror', (e) => console.log('ОШИБКА', e.message));
  await p.goto(URL_, { waitUntil: 'networkidle' });
  for (const m of marks.split(',')) {
    if (m[0] === '#') await p.evaluate((s) => document.querySelector(s).scrollIntoView({ behavior: 'instant' }), m); else if (m !== 'full') await fly(p, +m);
    else await wander(p);
    await p.waitForTimeout(1200);
    const path = `${out}/${wh}${mode && '-' + mode}-${m.replace('#', '')}.png`; await p.screenshot({ path, fullPage: m === 'full' }); console.log(path);
  }
  console.log('шире экрана на', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'px');
}

async function smooth(name, ctx, rate) {
  const p = await (await browser.newContext(ctx)).newPage(), cdp = await p.context().newCDPSession(p);
  await p.addInitScript(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); });
  await p.goto(URL_, { waitUntil: 'networkidle' }); await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const frames = await p.evaluate(() => new Promise((done) => { const c = document.querySelector('.city'), s = document.querySelector('.stage'), max = c.offsetHeight - 2 * s.offsetHeight, t0 = performance.now(); let n = 0;
    (function go(t) { n++; const k = Math.min(1, Math.max(0, (t - t0) / 5000)); scrollTo({ top: max * k, behavior: 'instant' }); k < 1 ? requestAnimationFrame(go) : done(n); })(t0); }));
  console.log(`${name}: ${frames} кадров за 5 с (300 — предел), процессор медленнее в ${rate}; сдвиги вёрстки ${(await p.evaluate(() => window.__cls)).toFixed(4)}`);
}

if (out === 'smooth') { await smooth('телефон', { viewport: { width: 390, height: 664 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, 6); await smooth('компьютер', { viewport: { width: 1440, height: 900 } }, 4); }
else await shoot();
await browser.close(); server.kill();
