#!/usr/bin/env node
// Локальный сервер лендинга без зависимостей.
//   node tools/serve.mjs                         — только статика на http://localhost:8080
//   node tools/serve.mjs --mock                  — плюс демо-ответы города: /api/city/snapshot, /api/services, /api/track
//   node tools/serve.mjs --mock=fail             — город «упал»: API отвечает 503 (проверка запасных текстов)
//   node tools/serve.mjs --city http://localhost:8303 — подставить адрес города в <meta name="antropolis-city">
//   --port 8081                                  — другой порт
// Принятые события /api/track пишутся в консоль строкой «track …» и отдаются по GET /__tracked (для e2e).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.findIndex((a) => a === '--' + name || a.startsWith('--' + name + '='));
  if (i < 0) return undefined;
  const a = args[i];
  return a.includes('=') ? a.split('=').slice(1).join('=') : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true);
};
const PORT = Number(opt('port') || 8080);
const MOCK = opt('mock');
const CITY = typeof opt('city') === 'string' ? opt('city') : '';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8' };
const tracked = [];

const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(body);
};

async function api(req, res, path) {
  if (path === '/__tracked') return send(res, 200, JSON.stringify(tracked));
  if (MOCK === 'fail') return send(res, 503, JSON.stringify({ error: 'unavailable' }));
  if (path === '/api/city/snapshot') return send(res, 200, await readFile(join(ROOT, 'tests/fixtures/snapshot-demo.json')));
  if (path === '/api/services') return send(res, 200, await readFile(join(ROOT, 'tests/fixtures/services.json')));
  if (path === '/api/track' && req.method === 'POST') {
    let body = '';
    for await (const chunk of req) body += chunk;
    try {
      const data = JSON.parse(body);
      for (const e of data.events || []) { tracked.push(e); console.log('track', JSON.stringify(e)); }
      return send(res, 200, JSON.stringify({ accepted: (data.events || []).length }));
    } catch { return send(res, 200, JSON.stringify({ accepted: 0 })); }
  }
  return send(res, 404, JSON.stringify({ error: 'not_found' }));
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let path = decodeURIComponent(url.pathname);
    if (MOCK && (path.startsWith('/api/') || path === '/__tracked')) return await api(req, res, path);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT + '/') || /\/(\.git|node_modules)\//.test(file)) return send(res, 404, 'Не найдено', TYPES['.txt']);
    let data = await readFile(file);
    if (file === join(ROOT, 'index.html') && CITY) {
      data = Buffer.from(String(data).replace('<meta name="antropolis-city" content="">', `<meta name="antropolis-city" content="${CITY.replace(/"/g, '')}">`));
    }
    send(res, 200, data, TYPES[extname(file)] || 'application/octet-stream');
  } catch {
    send(res, 404, 'Не найдено', TYPES['.txt']);
  }
}).listen(PORT, () => console.log(`Лендинг: http://localhost:${PORT}/${MOCK ? ' · демо-город' + (MOCK === 'fail' ? ' недоступен' : '') : ''}${CITY ? ' · город ' + CITY : ''}`));
