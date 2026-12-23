// Полёт над городом: камера с перспективой над плоскими островами. Их места — --x --y --z --w в concept.css, кадр 0 повторяет CSS.
// Камеру ведёт обычная прокрутка. Меняются только transform и opacity. Дорожки людей — из графа дорожек движка города.
const F = 10;                                   // глубина хаба: на ней 1 «гекс» = --u
const STOP1 = 0.4, HOLD1 = 0.57, STOP2 = 0.78;  // доли пути: у здания, отлёт, у портала
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ramp = (v, a, b) => clamp((v - a) / (b - a));
const smooth = (k) => k * k * k * (k * (k * 6 - 15) + 10);

// Дорожки: доли ширины и высоты вырезки острова
const TOWER = [[0.7798, 0.664], [0.7, 0.664], [0.615, 0.655], [0.535, 0.612], [0.43, 0.6], [0.312, 0.549], [0.325, 0.512], [0.337, 0.49]];
const OFFICE = [[0.7798, 0.664], [0.7, 0.664], [0.615, 0.655], [0.565, 0.628], [0.64, 0.602], [0.665, 0.562]];
const PLAZA = [[[0.425, 0.552], [0.5, 0.574], [0.575, 0.548]], [[0.37, 0.622], [0.43, 0.652], [0.478, 0.7]], [[0.59, 0.51], [0.552, 0.49]], [[0.68, 0.7], [0.62, 0.735]]];
const HUB = [
  [[0.721, 0.735], [0.741, 0.677], [0.761, 0.625], [0.707, 0.586], [0.652, 0.548], [0.579, 0.561], [0.506, 0.575], [0.487, 0.627]],
  [[0.672, 0.496], [0.598, 0.51], [0.525, 0.523], [0.452, 0.537], [0.379, 0.55], [0.307, 0.565], [0.234, 0.579]],
  [[0.292, 0.423], [0.345, 0.461], [0.399, 0.499], [0.452, 0.537], [0.506, 0.575], [0.579, 0.561]],
];

export function createFlight(root) {
  const city = root.querySelector('.city'), stage = root.querySelector('.stage'), probe = root.querySelector('.probe');
  const hero = root.querySelector('.hero'), c1 = root.querySelector('.c1'), c2 = root.querySelector('.c2');
  const plates = [...root.querySelectorAll('.plate')];
  let sprites = [], L = null, target, hub, shown = 0, goal = 0, over = 0, px = 0, py = 0, mx = 0, my = 0, last = 0, running = false, raf = 0;

  // Размеры сцены. Высота — svh: адресная строка телефона не дёргает кадр
  function measure() {
    document.documentElement.classList.add('fly');
    stage.style.setProperty('--go', root.querySelector('.go').offsetWidth + 8 + 'px');   // меню прижато вправо, пока кнопки в шапке нет
    const p = probe.getBoundingClientRect(), box = stage.getBoundingClientRect();
    const W = stage.clientWidth, H = hero.offsetHeight ? Math.min(hero.offsetHeight, innerHeight * 1.2) : innerHeight;
    L = { W, H, ox: p.left - box.left, oy: p.top - box.top, U: p.width / 10, wide: W / H > 1.1 };
    sprites = [...root.querySelectorAll('.sp')].map((el, i) => {
      const css = getComputedStyle(el), v = (n) => parseFloat(css.getPropertyValue(n)), img = el.tagName === 'IMG' ? el : el.querySelector('img');
      const s = { el, i, x: v('--x'), y: v('--y'), z: v('--z'), w: v('--w'), a: img.getAttribute('height') / img.getAttribute('width'), op: sprites[i]?.op ?? +css.opacity,
        cloud: el.classList.contains('cloud'), isle: el.classList.contains('isle'), late: el.classList.contains('late'), soon: el.classList.contains('soon'), ph: i * 1.7 };
      s.w0 = s.w * F / s.z * L.U;
      return s;
    });
    target = sprites.find((s) => s.el.classList.contains('s-orbit')); hub = sprites.find((s) => s.el.classList.contains('s-hub'));
    for (const t of plates) t.size = [t.offsetWidth, t.offsetHeight];
    // Два кадра у острова: весь остров, затем портал крупно. Стоя — под текстом, с местом для таблички
    const a = target.a, tag = plates[1].size[1] + 26, under = (cap) => { const t = cap.querySelector('p'); return t.offsetTop + t.offsetHeight + tag; };
    const gut = parseFloat(getComputedStyle(hero).paddingLeft), top = under(c1), wide = L.wide, low = H < 540;
    const w1 = wide ? Math.min(W * 0.6, H * 0.9, (H * 1.12 - (low ? 88 : 220)) / a) : Math.min(W * 1.04, (H * 1.05 - top) / a), w2 = w1 * (wide ? 1.55 : 1.72);
    const at = wide ? [Math.min(W * 0.42, gut - 10 + 0.35 * w2), H * (low ? 0.7 : 0.62)] : [Math.min(W * 0.55, 0.35 * w2 + 4), Math.max(H * 0.66, under(c2) + 0.293 * w2 * a)];   // башня у портала уходит за край и не спорит с логотипом
    L.keys = [
      { x: L.ox + target.x * F / target.z * L.U, y: L.oy + target.y * F / target.z * L.U, s: target.w0 },
      { x: W * (wide ? low ? 0.65 : 0.675 : 0.5), y: wide ? H * 0.56 : top + Math.max(w1 * a, H - top) / 2, s: w1 },
      { x: at[0] + (0.5 - 0.7798) * w2, y: at[1] + (0.5 - 0.5827) * w2 * a, s: w2 },
    ];
    for (const s of sprites) { s.lw = s === target ? w2 : s.w0 * (s === hub ? 1.5 : s.z > 40 ? 1.1 : 1.7); s.el.style.width = s.lw + 'px'; }
    read(); shown = goal; crowd.layout();
  }

  // Прокрутка → доля пути (0…1) и подъём в облако (over)
  function read() {
    const top = city.getBoundingClientRect().top, travel = city.offsetHeight - 2 * stage.offsetHeight;
    goal = clamp(-top / travel); over = clamp((-top - travel) / stage.offsetHeight);
    start();
  }
  const travelTo = (p) => city.getBoundingClientRect().top + scrollY + p * (city.offsetHeight - 2 * stage.offsetHeight);

  // Камера задана тем, где на экране остров-цель и какой он ширины
  function camera(p) {
    const K = L.keys, e1 = smooth(ramp(p, 0, STOP1)), e2 = smooth(ramp(p, HOLD1, STOP2));
    const mix = (n) => lerp(lerp(K[0][n], K[1][n], e1), K[2][n], e2);
    const s = Math.exp(lerp(lerp(Math.log(K[0].s), Math.log(K[1].s), e1), Math.log(K[2].s), e2)), unit = s / target.w;
    return { z: target.z - F * L.U / unit, x: target.x - (mix('x') - L.ox) / unit, y: target.y - (mix('y') + over * L.H * 0.22 - L.oy) / unit };
  }

  function draw(now) {
    const c = camera(shown), near = 1 - ramp(shown, 0, STOP1);
    c.x += px * 0.5 * near; c.y += py * 0.3 * near;
    for (const s of sprites) {
      const d = s.z - c.z;
      let show = d > 0.8;
      if (show) {
        const k = F / d * L.U, w = s.w * k, h = w * s.a;
        const dx = s.cloud ? Math.sin(now / 9000 + s.ph) * 0.35 : 0, dy = s.isle && s !== target ? Math.sin(now / 1900 + s.ph) * 0.07 : s === target ? Math.sin(now / 1900 + s.ph) * 0.05 : 0;
        const x = L.ox + (s.x + dx - c.x) * k - w / 2, y = L.oy + (s.y + dy - c.y) * k - h / 2;
        show = x < L.W + 20 && x + w > -20 && y < L.H * 1.25 && y + h > -80;
        if (show) {
          s.el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${(w / s.lw).toFixed(5)})`;
          const o = (s.op * ramp(d, 0.8, s.cloud ? 3.2 : 2) * (s.late ? ramp(shown, 0.05, 0.16) : s.soon ? 1 - ramp(shown, 0.22, 0.32) : 1)).toFixed(3);
          if (s.o !== o) { s.el.style.opacity = o; s.o = o; }
        }
        if (s === target) for (const p of plates) {
          const cx = clamp(x + w * p.dataset.x, p.size[0] / 2 + 8, L.W - p.size[0] / 2 - 8), cy = y + h * p.dataset.y;
          p.style.transform = `translate3d(${(cx - p.size[0] / 2).toFixed(1)}px,${(cy - p.size[1]).toFixed(1)}px,0)`;
        }
      }
      if (s.on !== show) { s.el.style.visibility = show ? 'visible' : 'hidden'; s.on = show; }
    }
    text(hero, 1 - ramp(shown, 0.025, 0.12), -1);
    text(c1, shown < HOLD1 ? ramp(shown, STOP1 - 0.09, STOP1 - 0.02) : 1 - ramp(shown, HOLD1 + 0.01, HOLD1 + 0.07), shown < HOLD1 ? 1 : -1);
    text(c2, ramp(shown, STOP2 - 0.07, STOP2), 1);
    plates[0].style.opacity = ramp(shown, STOP1 - 0.06, STOP1) * (1 - ramp(shown, HOLD1, HOLD1 + 0.06));
    plates[1].style.opacity = ramp(shown, STOP1 - 0.06, STOP1);
    stage.classList.toggle('away', shown > 0.1);
  }
  function text(el, o, dir) {
    const v = o.toFixed(3);
    if (el.o === v) return;
    el.o = v; el.style.opacity = v; el.style.pointerEvents = o > 0.5 ? 'auto' : 'none';   // текст остаётся доступен чтению с экрана
    el.style.transform = o === 1 ? 'none' : `translate3d(0,${((1 - o) * 28 * dir).toFixed(1)}px,0)`;
  }

  // ---------- люди ----------
  const crowd = (() => {
    const hosts = {}; let people = [], next = 0, turn = 0, n = 0;
    const metric = (h, pts) => { const out = [0]; for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + Math.hypot((pts[i][0] - pts[i - 1][0]) * h.units, (pts[i][1] - pts[i - 1][1]) * h.units * h.a * 2)); return out; };
    function add(h, pts, o) {
      const el = document.createElement('div'); el.className = 'man'; el.style.setProperty('--r', n++ % 10); el.innerHTML = '<i></i>'; h.box.append(el);
      const m = metric(h, pts), man = { el, h, pts, m, d: 0, dir: 1, v: 0.62 + (n * 37 % 10) / 40, side: ((n * 53 % 10) - 5) / 320, wait: 0, ...o };
      people.push(man); return man;
    }
    function step(m, dt) {
      const end = m.m[m.m.length - 1];
      if (m.wait > 0) { m.wait -= dt; if (m.wait <= 0) m.el.classList.remove('idle'); }
      else {
        m.d += m.v * dt * m.dir;
        if (m.guest) { if (m.d >= end) return false; }
        else if (m.d <= 0 || m.d >= end) { m.d = clamp(m.d, 0, end); m.dir *= -1; m.wait = 1 + (m.v * 1000 % 3); m.el.classList.add('idle'); }
      }
      let i = 1; while (i < m.m.length - 1 && m.d > m.m[i]) i++;
      const k = (m.d - m.m[i - 1]) / (m.m[i] - m.m[i - 1] || 1), A = m.pts[i - 1], B = m.pts[i];
      const x = lerp(A[0], B[0], k), y = lerp(A[1], B[1], k) + (m.guest ? m.side * ramp(m.d, 0, 1) * ramp(end - m.d, 0, 1) : m.side), left = (B[0] - A[0]) * m.dir < 0;
      const born = m.guest ? ramp(m.d, 0, 0.5) : 1, gone = m.guest ? ramp(end - m.d, 0, 0.45) : 1, H = m.h;
      m.el.style.transform = `translate3d(${(x * H.lw - H.mw / 2).toFixed(1)}px,${(y * H.lh - H.mw * 2.25 * 0.94).toFixed(1)}px,0) scale(${((left ? -1 : 1) * lerp(0.35, 1, born)).toFixed(3)},${lerp(0.35, 1, born).toFixed(3)})`;
      if (m.guest) m.el.style.opacity = Math.min(born * 1.6, gone).toFixed(2);
      const zi = Math.round(y * 500); if (m.zi !== zi) { m.el.style.zIndex = zi; m.zi = zi; }
      return true;
    }
    return {
      layout() {
        for (const s of [target, hub]) {
          const box = s.el.querySelector('.folk'), h = hosts[s.i] ||= { box, s, units: s.w, a: s.a };
          h.lw = s.lw; h.lh = s.lw * s.a; h.mw = s.lw / s.w * 0.4; box.style.setProperty('--mw', h.mw.toFixed(1) + 'px');
          box.style.fontSize = clamp(L.keys[1].s / 30, 11, 17) * (s.lw / L.keys[1].s) + 'px';
        }
        if (people.length) return;
        HUB.forEach((pts, j) => { for (let q = 0; q < 4; q++) { const m = add(hosts[hub.i], pts, {}); m.d = m.m[m.m.length - 1] * ((q + 0.2 + j * 0.23) / 4); m.dir = q % 2 ? 1 : -1; } });
        PLAZA.forEach((pts, q) => { const m = add(hosts[target.i], pts, {}); m.d = m.m[m.m.length - 1] * (0.2 + 0.2 * q); });
        for (const d of [1.2, 2.7, 4.1]) { turn++; const m = add(hosts[target.i], turn % 2 ? TOWER : OFFICE, { guest: true, v: 1 }); m.d = d; }
        for (const m of people) step(m, 0);
      },
      tick(dt) {
        const close = shown > 0.2 && target.on;
        next -= dt;
        if (close && next <= 0) {   // новый пользователь: вспышка «+1» у портала и человек на дорожке
          next = 1.9; turn++;
          step(add(hosts[target.i], turn % 2 ? TOWER : OFFICE, { guest: true, v: 1 }), 0);
          const p = document.createElement('span'); p.className = 'plus'; p.textContent = '+1'; p.addEventListener('animationend', () => p.remove()); hosts[target.i].box.append(p);
        }
        people = people.filter((m) => {
          const live = m.h.s === target ? close : hub.on && shown < 0.3;
          if (!live || step(m, dt)) return true;
          m.el.remove(); return false;
        });
      },
    };
  })();

  // ---------- кадр ----------
  function frame(now) {
    raf = 0;
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    shown = Math.abs(goal - shown) < 0.0002 ? goal : lerp(shown, goal, 1 - Math.exp(-dt * 9));
    px = lerp(px, mx, 1 - Math.exp(-dt * 4)); py = lerp(py, my, 1 - Math.exp(-dt * 4));
    crowd.tick(dt); draw(now);
    raf = requestAnimationFrame(frame);
  }
  function start() { if (running && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  // «Подлететь ближе»: страница едет к острову сама, любой жест возвращает управление
  let glide = 0;
  function flyTo(p, ms = 3600) {
    const from = scrollY, to = travelTo(p), t0 = performance.now(), id = ++glide;
    const go = (now) => {
      if (id !== glide) return;
      const k = clamp((now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k);
      scrollTo({ top: lerp(from, to, e), behavior: 'instant' });
      if (k < 1) requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  }
  for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(ev, () => { glide++; }, { passive: true });

  measure(); draw(performance.now());
  addEventListener('scroll', read, { passive: true });
  let w = innerWidth, h = innerHeight, timer = 0;
  addEventListener('resize', () => {   // адресная строка телефона — не повод пересчитывать
    if (innerWidth === w && Math.abs(innerHeight - h) < 140) return;
    w = innerWidth; h = innerHeight; clearTimeout(timer); timer = setTimeout(measure, 80);
  });
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) stage.addEventListener('pointermove', (e) => { mx = e.clientX / L.W - 0.5; my = e.clientY / L.H - 0.5; });
  new IntersectionObserver(([e]) => { running = e.isIntersecting && !document.hidden; start(); }).observe(stage);
  document.addEventListener('visibilitychange', () => { running = !document.hidden && stage.getBoundingClientRect().bottom > 0; start(); });
  root.querySelector('.dive').addEventListener('click', (e) => { e.preventDefault(); setTimeout(() => flyTo((STOP1 + HOLD1) / 2 - 0.03)); });
  // фокус с клавиатуры внутри уехавшего текста возвращает к началу
  hero.addEventListener('focusin', () => { if (shown > 0.05) scrollTo({ top: 0, behavior: 'instant' }); });
}
