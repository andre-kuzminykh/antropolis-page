// Концепт лендинга (concept/): те же правила, что у главной, — вес, события, токены, никаких внешних адресов.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { CTA_KINDS, CTA_PLACES } from '../js/view.js';

const url = (p) => new URL('../' + p, import.meta.url);
const read = (p) => readFileSync(url(p), 'utf8'), size = (p) => statSync(url(p)).size;
const html = read('concept/index.html'), css = read('concept/concept.css').replace(/\/\*[\s\S]*?\*\//g, '');

test('test_concept_budget', () => {
  // NFR-LOOK7: код ≤ 64 КБ без сжатия, картинки ≤ 900 КБ. Считаем всё, что грузит страница, с общими модулями
  const code = ['concept/index.html', 'concept/concept.css', 'concept/concept.js', 'concept/flight.js', 'css/tokens.css', 'js/city.js', 'js/telemetry.js', 'js/view.js', 'js/format.js'];
  const total = code.reduce((n, f) => n + size(f), 0);
  assert.ok(total <= 64 * 1024, `код ${total} байт`);
  const files = readdirSync(url('concept/img/')), imgs = files.reduce((n, f) => n + size('concept/img/' + f), 0);
  assert.ok(imgs <= 900 * 1024, `картинки ${imgs} байт`);
  for (const f of files) assert.ok(html.includes('img/' + f) || css.includes('img/' + f), `${f} не используется`);
  for (const f of code) assert.ok(!/(src|href)="(https?:)?\/\//.test(read(f)), f + ': внешних адресов нет');
});

test('test_concept_markup_rules', () => {
  assert.match(html, /<meta name="robots" content="noindex">/, 'концепт не попадает в поиск');
  for (const [tag] of html.matchAll(/<img [^>]*>/g)) assert.match(tag, /width="\d+" height="\d+"/, tag);
  const ctas = [...html.matchAll(/data-cta="(\w+)" data-place="(\w+)"/g)];
  assert.ok(ctas.length >= 12);
  for (const [, cta, place] of ctas) assert.ok(CTA_KINDS.includes(cta) && CTA_PLACES.includes(place), cta + '/' + place);
  const text = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ');
  assert.ok(!/genesys/i.test(text), 'слова Genesys игрок не видит (US-GEN19)');
  assert.equal((html.match(/<p class="plate"/g) || []).length, (html.match(/<p class="plate"[^>]*><b>[^<]+<\/b><span class="demo">Демо<\/span>/g) || []).length, 'демо-цифры помечены (FR-RULE2b)');
  assert.ok(!/<script(?![^>]*src=)|\sstyle="|\son\w+="/.test(html), 'без встроенных скриптов и стилей (CSP города)');
});

test('test_concept_tokens', () => {
  const root = css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root')));
  assert.ok(!/#[0-9a-f]{3,8}\b|rgba?\(/i.test(css.replace(root, '')), 'цвета — только переменными');
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.ok(!/box-shadow|backdrop-filter/.test(css), 'без теней и стекла');
});
