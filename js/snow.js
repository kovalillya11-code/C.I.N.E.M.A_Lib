(() => {
  'use strict';

  const CFG = Object.assign({
    flakes: 130,
    targets: '.snow-target, .toolbar, .book-card, .game-card, .table-wrap, .kpi, .stat-card, .chart-box, .add-form',
    // щілини між елементами можуть затісними
    obstacles: 'button, input, select, textarea, .btn-link, .btn-danger, nav a, .game-card',
    maxBalls: 3,
    maxR: 50,
    depth: 20,
    pushMs: 600
  }, window.SNOW_CONFIG || {});

  const COL = 5;
  const G = 0.43;
  const PILE_MAX = 55;

  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let cv, g, W = 0, H = 0, t = 0, last = 0, wind = 0, windTo = 0, scanAt = 0;
  const surfaces = new Map();
  let flakes = [], puffs = [], balls = [], men = [];
  let held = null;
  const mouse = { x: -999, y: -999, vx: 0, vy: 0 };
  let eatClick = false;

  /* поверхні зі снігом */

  function makeField(n, base) {
    const h = new Float32Array(n);
    const p1 = rnd(0, 7), p2 = rnd(0, 7);
    for (let i = 0; i < n; i++) {
      // нерівний стартовий шар хвилі + дрібні грудки
      h[i] = Math.max(0, base + Math.sin(i * 0.11 + p1) * 2.5 + Math.sin(i * 0.37 + p2) * 1.3 + rnd(-0.8, 0.8));
    }
    return h;
  }

  function setSurface(key, x1, x2, y, floor) {
    const n = Math.max(2, Math.ceil((x2 - x1) / COL));
    let s = surfaces.get(key);
    if (!s) {
      s = { key, x1, x2, y, floor, h: makeField(n, floor ? 8 : 6) };
      surfaces.set(key, s);
      return;
    }
    if (s.h.length !== n) { 
      const h = new Float32Array(n);
      for (let i = 0; i < n; i++) h[i] = s.h[Math.floor(i * s.h.length / n)];
      s.h = h;
    }
    // разом з поверхнею їдуть кулі та сніговики (прокрутка, перебудова сторінки)
    const dx = x1 - s.x1, dy = y - s.y;
    if (dx || dy) {
      for (const o of [...balls, ...men]) {
        if (o.sk === key && !o.air && !(held && held.o === o)) { o.x += dx; o.y += dy; }
      }
    }
    s.x1 = x1; s.x2 = x2; s.y = y;
  }

  let watched = [];
  function scan() {
    const count = new Map();
    watched = [...document.querySelectorAll(CFG.targets)].map(el => {
      const name = el.classList[0] || el.tagName;
      const i = count.get(name) || 0;
      count.set(name, i + 1);
      return { el, key: name + '#' + i + '@' + location.pathname + location.hash };
    });
  }

  function updateSurfaces() {
    const header = document.querySelector('header');
    const top = header ? header.getBoundingClientRect().bottom : 0;
    const live = new Set(['floor']);
    setSurface('floor', 0, W, H - 6, true);
    for (const w of watched) {
      if (!w.el.isConnected) continue;
      const r = w.el.getBoundingClientRect();
      if (r.width < 24 || r.top < top + 4 || r.top > H - 4) continue;
      live.add(w.key);
      setSurface(w.key, r.left, r.right, r.top, false);
    }
    for (const [key, s] of surfaces) s.on = live.has(key);
  }

  const colAt = (s, x) => clamp(Math.floor((x - s.x1) / COL), 0, s.h.length - 1);
  const topAt = (s, x) => s.y - s.h[colAt(s, x)];

  // найвища поверхня під точкою (y = низ предмета)
  function surfaceBelow(x, y) {
    let best = surfaces.get('floor');
    for (const s of surfaces.values()) {
      if (!s.on || x < s.x1 || x > s.x2) continue;
      const top = topAt(s, x);
      if (top >= y - 14 && top < topAt(best, x)) best = s;
    }
    return best;
  }

  function addSnow(s, x, area, spread) {
    const c = (x - s.x1) / COL, w = Math.max(1, spread / COL);
    const from = Math.max(0, Math.floor(c - w)), to = Math.min(s.h.length - 1, Math.ceil(c + w));
    let sum = 0;
    for (let i = from; i <= to; i++) sum += Math.max(0, 1 - Math.abs(i - c) / w);
    if (!sum) return;
    for (let i = from; i <= to; i++) {
      s.h[i] = Math.min(PILE_MAX, s.h[i] + (area / COL) * Math.max(0, 1 - Math.abs(i - c) / w) / sum);
    }
  }

  // загрібає сніг навколо x
  function takeSnow(s, x, reach, amount) {
    let got = 0;
    for (let i = colAt(s, x - reach); i <= colAt(s, x + reach); i++) {
      const d = Math.min(s.h[i] - 1, amount);
      if (d > 0) { s.h[i] -= d; got += d * COL; }
    }
    return got;
  }

  // фізика снігу
  function relax(s) {
    const h = s.h, n = h.length, slope = 2.6;
    const dir = Math.random() < 0.5 ? 1 : -1;
    for (let k = 0; k < n - 1; k++) {
      const i = dir > 0 ? k : n - 2 - k;
      const d = h[i] - h[i + 1];
      if (d > slope) { const m = (d - slope) * 0.25; h[i] -= m; h[i + 1] += m; }
      else if (d < -slope) { const m = (-d - slope) * 0.25; h[i] += m; h[i + 1] -= m; }
    }
    for (let i = 0; i < n; i++) {
      if (!s.floor) {
        const edge = Math.min(i, n - 1 - i) * 3 + 3;
        if (h[i] > edge) h[i] = edge;
      }
      if (h[i] > CFG.depth) h[i] -= 0.004;
    }
  }

  /* сніжинки та бризки */

  function newFlake(anyY) {
    const z = Math.random();
    const star = Math.random() < 0.07;
    return {
      x: rnd(0, W), y: anyY ? rnd(0, H) : -10, z, star,
      r: star ? rnd(3.5, 6) : 0.7 + z * z * 2.8,
      vy: 0.25 + z * 1.2, ph: rnd(0, 6.3), sw: rnd(0.1, 0.8),
      a: 0.3 + z * 0.65, rot: rnd(0, 6.3), spin: rnd(-0.02, 0.02)
    };
  }

  function burst(x, y, n, power) {
    for (let i = 0; i < n; i++) {
      const life = rnd(30, 70);
      puffs.push({ x, y, vx: rnd(-power, power), vy: rnd(-power * 1.2, power * 0.3), r: rnd(1, 3.6), life, max: life });
    }
  }

  function updateFlakes(dt) {
    if (Math.random() < 0.005) windTo = rnd(-1.1, 1.1);
    wind += (windTo - wind) * 0.008;
    for (const f of flakes) {
      const py = f.y;
      f.y += f.vy * dt;
      f.x += (wind * (0.3 + f.z) + Math.sin(t * 1.3 + f.ph) * f.sw) * dt;
      f.rot += f.spin * dt;
      if (f.x < -10) f.x = W + 10;
      if (f.x > W + 10) f.x = -10;
      let landed = f.y > H + 6;
      if (f.z > 0.45) {
        for (const s of surfaces.values()) {
          if (!s.on || f.x < s.x1 || f.x > s.x2) continue;
          const top = topAt(s, f.x);
          if (py < top && f.y >= top) {
            if (s.h[colAt(s, f.x)] < CFG.depth) addSnow(s, f.x, f.r * f.r * 1.6, rnd(5, 16));
            landed = true;
            break;
          }
        }
      }
      if (landed) Object.assign(f, newFlake(false));
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.vy += 0.16 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.life <= 0) puffs.splice(i, 1);
    }
  }

  /* кулі */

  const newSpecks = () => Array.from({ length: 9 }, () => ({ a: rnd(0, 6.3), d: Math.sqrt(Math.random()) * 0.8, r: rnd(0.06, 0.17) }));
  const newBall = (x, y, r) => ({ x, y, r, vx: 0, vy: 0, rot: rnd(0, 6.3), specks: newSpecks(), sk: 'floor', air: true });

  function shatter(b) {
    burst(b.x, b.y, Math.round(b.r * 2), 3.5);
    addSnow(surfaceBelow(b.x, b.y), b.x, b.r * b.r * 2.2, b.r * 2);
    balls = balls.filter(o => o !== b);
  }

  /* сніговик */

  const newLook = () => ({
    hat: pick(['top', 'beanie', 'bucket', 'santa']),
    scarf: pick(['#7e1717', '#b60c2b', '#0c6eaa', '#0b374b', '#65bef1', '#52a37b']),
    nose: pick(['carrot', 'carrot', 'long', 'button']),
    mouth: pick(['smile', 'coal', 'o'])
  });

  // центри куль відносно землі (знизу вгору)
  function parts(m) {
    let y = 0;
    return m.balls.map((b, i) => {
      y -= i === 0 ? b.r * 0.86 : (m.balls[i - 1].r + b.r) * 0.8;
      return { b, x: m.x, y: m.y + y, r: b.r };
    });
  }

  function makeMan(base, top) {
    const man = {
      x: base.x, y: base.y + base.r * 0.86, sk: base.sk, air: false, vy: 0, vx: 0,
      balls: [base], look: newLook(), born: t, squash: 0, sv: 0, jump: 0, jv: 0,
      wave: 0, shiver: 0, blink: rnd(1, 4)
    };
    balls = balls.filter(o => o !== base && o !== top);
    men.push(man);
    stackOn(man, top);
  }

  function stackOn(m, b) {
    balls = balls.filter(o => o !== b);
    b.r = Math.min(b.r, m.balls[m.balls.length - 1].r * 0.82);
    m.balls.push(b);
    m.sv += 0.09;
    m.wave = 2.4;
    const p = parts(m).pop();
    burst(p.x, p.y + p.r, 10, 1.5);
    if (m.balls.length > CFG.maxBalls) collapse(m);
  }

  function collapse(m) {
    const s = surfaceBelow(m.x, m.y - 4);
    let area = 0;
    for (const p of parts(m)) {
      area += p.r * p.r;
      burst(p.x, p.y, Math.round(p.r * 2.5), 4);
    }
    addSnow(s, m.x, area * 2.4, m.balls[0].r * 2.6);
    men = men.filter(o => o !== m);
    if (held && held.o === m) held = null;
  }

  /* фізика  */

  function updateBalls(dt) {
    for (const b of [...balls]) {
      if (held && held.o === b) continue;
      const prevBottom = b.y + b.r;
      b.vy += G * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.5; }
      if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * 0.5; }

      const s = surfaceBelow(b.x, prevBottom);
      const top = topAt(s, b.x);
      b.air = true;
      if (b.y + b.r >= top) {
        if (b.vy > 15) { shatter(b); continue; }
        if (b.vy > 3) burst(b.x, top, Math.round(b.vy), 1.6);
        b.y = top - b.r;
        b.vy = b.vy > 3 ? -b.vy * 0.18 : 0;
        b.air = false;
        b.sk = s.key;
        const slope = (topAt(s, b.x + 6) - topAt(s, b.x - 6)) / 12;
        b.vx = (b.vx + slope * 0.22 * dt) * Math.pow(0.965, dt);
        if (Math.abs(b.vx) > 0.6 && b.r < CFG.maxR) {
          const got = takeSnow(s, b.x, b.r * 0.4, 0.18);
          b.r = Math.min(CFG.maxR, Math.sqrt(b.r * b.r + got / 3.14));
        }
      }
      b.rot += (b.vx / b.r) * dt;
    }

    // куля на сніговика
    for (const b of [...balls]) {
      if (held && held.o === b) continue;
      for (const m of men) {
        if (held && held.o === m) continue;
        const head = parts(m).pop();
        const dx = b.x - head.x, dy = b.y - head.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d >= b.r + head.r) continue;
        const speed = Math.hypot(b.vx, b.vy);
        if (speed > 9) { shatter(b); m.shiver = 1; m.sv += 0.05; }
        else if (dy < 0 && Math.abs(dx) < head.r * 0.9) stackOn(m, b);
        else {
          b.x = head.x + dx / d * (b.r + head.r);
          b.y = head.y + dy / d * (b.r + head.r);
          b.vx = dx / d * 2; b.vy = Math.min(b.vy, 1);
          m.shiver = 0.5;
        }
        break;
      }
    }

    // куля на кулю
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], b = balls[j];
        if (!a || !b || (held && (held.o === a || held.o === b))) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        if (d >= a.r + b.r) continue;
        const [up, low] = a.y < b.y ? [a, b] : [b, a];
        if (Math.abs(dx) < low.r * 0.9 && !low.air && up.y < low.y - low.r * 0.6) {
          makeMan(low, up);
          continue;
        }
        const push = (a.r + b.r - d) / 2, nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += rel * nx * 0.6; a.vy += rel * ny * 0.6;
          b.vx -= rel * nx * 0.6; b.vy -= rel * ny * 0.6;
        }
      }
    }
    while (balls.length > 14) shatter(balls[0]);
  }

  function updateMen(dt) {
    for (const m of [...men]) {
      m.sv += (-m.squash * 0.09 - m.sv * 0.11) * dt;
      m.squash += m.sv * dt;
      if (m.jump < 0 || m.jv < 0) {
        m.jv += 0.45 * dt;
        m.jump += m.jv * dt;
        if (m.jump >= 0) { m.jump = 0; m.jv = 0; m.sv += 0.07; burst(m.x, m.y, 8, 1.8); }
      }
      m.wave = Math.max(0, m.wave - dt / 60);
      m.shiver = Math.max(0, m.shiver - dt / 50);
      m.blink -= dt / 60;
      if (m.blink < -0.14) m.blink = rnd(1.5, 5);
      if (Math.random() < 0.002) m.wave = 2;
      if (held && held.o === m) continue;

      const s = surfaceBelow(m.x, m.y);
      const top = topAt(s, m.x);
      if (m.y < top - 2) {
        m.air = true;
        m.vy += G * dt;
        m.y += m.vy * dt;
      } else {
        if (m.air && m.vy > 13) { collapse(m); continue; }
        if (m.air) { m.sv += m.vy * 0.012; burst(m.x, top, 10, 2); }
        m.air = false; m.vy = 0; m.sk = s.key;
        m.y += (top - m.y) * Math.min(1, 0.3 * dt);
      }
    }
  }

  /* щілини між елементами */

  function tooTight(circles) {
    const rects = [...document.querySelectorAll(CFG.obstacles)]
      .map(e => e.getBoundingClientRect())
      .filter(r => r.width && r.height);
    return circles.some(c => {
      const near = rects.filter(r => {
        const nx = clamp(c.x, r.left, r.right), ny = clamp(c.y, r.top, r.bottom);
        return Math.hypot(c.x - nx, c.y - ny) < c.r;
      });
      return near.some(a => near.some(b => {
        const side = a.right <= b.left && b.left - a.right < c.r * 2 &&
          c.y > Math.max(a.top, b.top) && c.y < Math.min(a.bottom, b.bottom);
        const stack = a.bottom <= b.top && b.top - a.bottom < c.r * 2 &&
          c.x > Math.max(a.left, b.left) && c.x < Math.min(a.right, b.right);
        return side || stack;
      }));
    });
  }

  const circlesOf = o => o.balls ? parts(o) : [{ x: o.x, y: o.y, r: o.r }];

  function updateHeld(dt, now) {
    if (!held) return;
    const o = held.o;
    const tx = mouse.x + held.ox, ty = mouse.y + held.oy;

    // ліплення кулею по снігу
    if (held.kind === 'ball' && o.r < CFG.maxR) {
      const moved = Math.hypot(mouse.vx, mouse.vy);
      for (const s of surfaces.values()) {
        if (!s.on || mouse.x < s.x1 || mouse.x > s.x2) continue;
        if (mouse.y < s.y - s.h[colAt(s, mouse.x)] - o.r || mouse.y > s.y + 10) continue;
        const got = takeSnow(s, mouse.x, 8 + o.r * 0.3, 0.12 + Math.min(moved, 14) * 0.07);
        if (got > 0) {
          o.r = Math.min(CFG.maxR, Math.sqrt(o.r * o.r + got / 2.6));
          if (Math.random() < 0.3) burst(mouse.x, mouse.y, 1, 1.4);
        }
        break;
      }
    }

    const steps = Math.max(1, Math.ceil(Math.hypot(tx - o.x, ty - o.y) / 4));
    const sx = (tx - o.x) / steps, sy = (ty - o.y) / steps;
    let blocked = false;
    for (let i = 0; i < steps; i++) {
      const wasTight = tooTight(circlesOf(o));
      o.x += sx; o.y += sy;
      if (!wasTight && tooTight(circlesOf(o))) { o.x -= sx; o.y -= sy; blocked = true; break; }
    }
    o.rot !== undefined && (o.rot += sx * steps / 40);
    if (blocked) {
      held.stuck = held.stuck || now;
      o.x += rnd(-1.2, 1.2);
      if (Math.random() < 0.4) burst(o.x, o.y, 1, 1.5);
      if (now - held.stuck > CFG.pushMs) {
        if (held.kind === 'man') collapse(o); else shatter(o);
        held = null;
      }
    } else held.stuck = 0;
  }

  /* керування  */

  // сніг і кулі намальовані поверх сторінки, тому блокують лише шапка
  const overUI = e => e.target.closest && e.target.closest('header, .book-popup');

  function grab(x, y) {
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      if (Math.hypot(x - b.x, y - b.y) < b.r + 5) return { kind: 'ball', o: b };
    }
    for (const m of men) {
      const ps = parts(m);
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        if (Math.hypot(x - p.x, y - p.y - m.jump) >= p.r) continue;
        if (i === ps.length - 1) return { kind: 'head', m, o: p.b, px: p.x, py: p.y };
        return { kind: 'man', o: m };
      }
    }
    for (const s of surfaces.values()) {
      if (!s.on || x < s.x1 || x > s.x2) continue;
      const h = s.h[colAt(s, x)];
      if (h > 1.5 && y > s.y - h - 6 && y < s.y + (s.floor ? 8 : 3)) {
        const b = newBall(x, y, 5);
        balls.push(b);
        return { kind: 'ball', o: b };
      }
    }
    return null;
  }

  function down(e) {
    if (e.button > 0 || held || overUI(e)) return;
    mouse.x = e.clientX; mouse.y = e.clientY;
    const hit = grab(e.clientX, e.clientY);
    if (!hit) return;
    held = { ...hit, ox: 0, oy: 0, sx: e.clientX, sy: e.clientY, moved: 0, stuck: 0 };
    if (hit.kind === 'man') { held.ox = hit.o.x - e.clientX; held.oy = hit.o.y - e.clientY; }
    if (hit.kind === 'head') { held.ox = hit.px - e.clientX; held.oy = hit.py - e.clientY; }
    eatClick = true;
    e.preventDefault();
  }

  function move(e) {
    mouse.vx = e.clientX - mouse.x; mouse.vy = e.clientY - mouse.y;
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (!held) return;
    held.moved = Math.max(held.moved, Math.hypot(e.clientX - held.sx, e.clientY - held.sy));
    if (held.kind === 'head' && held.moved > 8) {
      const m = held.m, b = held.o;
      const p = parts(m).pop();
      m.balls.pop();
      Object.assign(b, { x: p.x, y: p.y, vx: 0, vy: 0, air: true });
      balls.push(b);
      if (m.balls.length === 1) {
        const low = m.balls[0];
        Object.assign(low, { x: m.x, y: m.y - low.r * 0.86, vx: 0, vy: 0, sk: m.sk, air: false });
        balls.push(low);
        men = men.filter(o => o !== m);
      }
      held.kind = 'ball';
    }
  }

  function up() {
    if (!held) return;
    const { kind, o, moved } = held;
    if (kind === 'head' || (kind === 'man' && moved < 6)) {
      const m = kind === 'head' ? held.m : o;
      if (m.jump === 0) m.jv = -5.5;
      m.wave = 2.4;
    } else if (kind === 'ball') {
      o.vx = clamp(mouse.vx * 0.7, -14, 14);
      o.vy = clamp(mouse.vy * 0.7, -14, 14);
      if (o.r < 7) shatter(o);
    } else {
      o.vy = 0;
    }
    held = null;
    setTimeout(() => { eatClick = false; }, 0);
  }

  /* малювання  */

  function circle(x, y, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, 6.3);
    g.fill();
  }

  function line(pts, color, w) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.stroke();
  }

  function drawSnowball(x, y, r, rot, specks) {
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.05);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(0.65, '#e3f1fd');
    gr.addColorStop(1, '#a9c9e6');
    circle(x, y, r, gr);
    for (const s of specks) {
      circle(x + Math.cos(s.a + rot) * s.d * r, y + Math.sin(s.a + rot) * s.d * r, s.r * r, 'rgba(150,188,220,0.22)');
    }
  }

  function drawSurface(s) {
    const h = s.h, n = h.length;
    g.beginPath();
    const bottom = s.y + (s.floor ? 8 : 2);
    g.moveTo(s.x1, bottom);
    for (let i = 0; i < n; i++) {
      const x = Math.min(s.x2, s.x1 + i * COL + COL / 2);
      g.lineTo(x, s.y - h[i]);
    }
    g.lineTo(s.x2, bottom);
    g.closePath();
    const gr = g.createLinearGradient(0, s.y - 24, 0, s.y + 3);
    gr.addColorStop(0, '#ffffff');
    gr.addColorStop(1, '#bdd8ef');
    g.fillStyle = gr;
    g.fill();
  }

  function drawHat(kind, x, y, r, color) {
    if (kind === 'top') {
      g.fillStyle = '#15171c';
      g.fillRect(x - r * 0.62, y - r * 1.7, r * 1.24, r * 0.95);
      g.fillRect(x - r * 0.95, y - r * 0.85, r * 1.9, r * 0.2);
      g.fillStyle = color;
      g.fillRect(x - r * 0.62, y - r * 1.02, r * 1.24, r * 0.18);
    } else if (kind === 'bucket') {
      g.fillStyle = '#8b929b';
      g.beginPath();
      g.moveTo(x - r * 0.85, y - r * 0.65);
      g.lineTo(x - r * 0.55, y - r * 1.6);
      g.lineTo(x + r * 0.55, y - r * 1.6);
      g.lineTo(x + r * 0.85, y - r * 0.65);
      g.fill();
      line([[x - r * 0.92, y - r * 0.65], [x + r * 0.92, y - r * 0.65]], '#646b74', r * 0.16);
    } else {
      const santa = kind === 'santa';
      const tipX = santa ? x + r * 1.05 + Math.sin(t * 3) * r * 0.12 : x;
      const tipY = santa ? y - r * 1.05 : y - r * 1.55;
      g.fillStyle = santa ? '#c92f3a' : color;
      g.beginPath();
      g.moveTo(x - r * 0.9, y - r * 0.55);
      g.quadraticCurveTo(x - r * 0.2, y - r * 1.9, tipX, tipY);
      g.quadraticCurveTo(x + r * 0.75, y - r * 1.15, x + r * 0.9, y - r * 0.55);
      g.fill();
      line([[x - r * 0.88, y - r * 0.6], [x + r * 0.88, y - r * 0.6]], '#f4f8fc', r * 0.26);
      circle(tipX, tipY, r * 0.24, '#ffffff');
    }
  }

  function drawMan(m) {
    const ps = parts(m), base = ps[0], head = ps[ps.length - 1], mid = ps.length > 2 ? ps[1] : base;
    const sway = calm ? 0 : Math.sin(t * 1.6 + m.born * 7) * 0.018;
    const shake = m.shiver ? Math.sin(t * 55) * m.shiver * 3 : 0;
    const sq = clamp(m.squash, -0.25, 0.25);
    g.save();
    g.translate(m.x + shake, m.y + m.jump);
    g.rotate(sway);
    g.scale(1 + sq * 0.7, 1 - sq);
    g.translate(-m.x, -m.y);

    // руки: права махає
    const near = Math.hypot(mouse.x - head.x, mouse.y - head.y) < 90 && !held;
    const waving = m.wave > 0 || near;
    const ang = waving ? -1.15 + Math.sin(t * 11) * 0.45 : -0.35 + Math.sin(t * 1.6) * 0.06;
    const ay = mid.y - mid.r * 0.15, len = mid.r * 1.15;
    const arm = (side, a) => {
      const x0 = m.x + side * mid.r * 0.8;
      const x1 = x0 + side * Math.cos(a) * len, y1 = ay + Math.sin(a) * len;
      line([[x0, ay], [x1, y1]], '#6a4527', 2.6);
      for (const d of [-0.6, 0, 0.6]) {
        line([[x1, y1], [x1 + side * Math.cos(a + d) * 6, y1 + Math.sin(a + d) * 6]], '#6a4527', 1.6);
      }
    };
    arm(-1, -0.35 + Math.sin(t * 1.6 + 2) * 0.06);

    ps.forEach(p => drawSnowball(p.x, p.y, p.r, p.b.rot, p.b.specks));
    arm(1, ang);

    const r = head.r, x = head.x, y = head.y;
    // гудзики
    if (ps.length > 1) for (const k of [-0.3, 0.1, 0.5]) circle(mid === head ? base.x : mid.x, base.y + (mid.y - base.y) + mid.r * k, Math.max(1.4, mid.r * 0.08), '#22262c');

    // шарф кінець колишеться від вітру
    const ny = y + r * 0.82, flap = Math.sin(t * 3 + m.born) * 3 + wind * 5;
    line([[x - r * 0.72, ny - 1], [x, ny + 3], [x + r * 0.72, ny - 1]], m.look.scarf, r * 0.34);
    line([[x + r * 0.35, ny + 2], [x + r * 0.5 + flap * 0.5, ny + r * 0.55], [x + r * 0.55 + flap, ny + r]], m.look.scarf, r * 0.28);

    // очі стежать за курсором і кліпають
    const lx = clamp((mouse.x - x) / 90, -1, 1) * r * 0.08;
    const ly = clamp((mouse.y - y) / 90, -1, 1) * r * 0.06;
    for (const side of [-1, 1]) {
      const ex = x + side * r * 0.34 + lx, ey = y - r * 0.18 + ly;
      if (m.blink < 0 || m.shiver > 0.3) line([[ex - r * 0.11, ey], [ex + r * 0.11, ey]], '#171a20', 1.6);
      else circle(ex, ey, Math.max(1.6, r * 0.11), '#171a20');
      circle(x + side * r * 0.52, y + r * 0.18, r * 0.14, 'rgba(240,120,120,0.35)');
    }

    // рот
    const my = y + r * 0.42;
    if (m.wave > 0 && m.jump < 0) circle(x, my, r * 0.15, '#171a20');
    else if (m.look.mouth === 'smile') line([[x - r * 0.3, my - 2], [x, my + r * 0.14], [x + r * 0.3, my - 2]], '#171a20', 1.6);
    else if (m.look.mouth === 'o') circle(x, my + 1, r * 0.09, '#171a20');
    else for (let k = -2; k <= 2; k++) circle(x + k * r * 0.13, my + (4 - k * k) * r * 0.025, 1.3, '#171a20');

    // ніс
    if (m.look.nose === 'button') circle(x + lx, y + r * 0.1, r * 0.11, '#2b2f36');
    else {
      const L = r * (m.look.nose === 'long' ? 1.15 : 0.7);
      g.fillStyle = '#ff7a1a';
      g.beginPath();
      g.moveTo(x + lx, y - r * 0.02);
      g.lineTo(x + lx + L, y + r * 0.14);
      g.lineTo(x + lx, y + r * 0.22);
      g.fill();
    }

    if (ps.length >= CFG.maxBalls) drawHat(m.look.hat, x, y, r, m.look.scarf);
    g.restore();
  }

  function draw() {
    g.clearRect(0, 0, W, H);
    for (const s of surfaces.values()) if (s.on) drawSurface(s);
    for (const m of men) drawMan(m);
    for (const b of balls) drawSnowball(b.x, b.y, b.r, b.rot, b.specks);

    g.strokeStyle = '#ffffff';
    for (const f of flakes) {
      g.globalAlpha = f.a;
      if (!f.star) { circle(f.x, f.y, f.r, '#ffffff'); continue; }
      g.lineWidth = 1;
      g.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = f.rot + k * Math.PI / 3, cx = Math.cos(a) * f.r, cy = Math.sin(a) * f.r;
        g.moveTo(f.x - cx, f.y - cy);
        g.lineTo(f.x + cx, f.y + cy);
      }
      g.stroke();
    }
    for (const p of puffs) {
      g.globalAlpha = clamp(p.life / p.max, 0, 1);
      circle(p.x, p.y, p.r, '#ffffff');
    }
    g.globalAlpha = 1;
  }

  /* цикл і запуск */

  function frame(now) {
    const dt = Math.min(2.5, (now - last) / 16.7 || 1);
    last = now;
    t += dt / 60;
    if (now > scanAt) { scan(); scanAt = now + 400; }
    updateSurfaces();
    updateHeld(dt, now);
    updateFlakes(dt);
    for (const s of surfaces.values()) if (s.on) relax(s);
    updateBalls(dt);
    updateMen(dt);
    draw();
    mouse.vx *= 0.8; mouse.vy *= 0.8;
    requestAnimationFrame(frame);
  }

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    W = document.documentElement.clientWidth;
    H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function init() {
    cv = document.createElement('canvas');
    cv.id = 'snow-canvas';
    cv.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:90';
    document.body.append(cv);
    g = cv.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    flakes = Array.from({ length: calm ? 40 : CFG.flakes }, () => newFlake(true));

    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    window.addEventListener('click', e => {
      if (eatClick) { e.stopPropagation(); e.preventDefault(); eatClick = false; }
    }, true);
    window.addEventListener('touchstart', e => { if (held) e.preventDefault(); }, { passive: false });
    window.addEventListener('touchmove', e => { if (held) e.preventDefault(); }, { passive: false });
    window.addEventListener('dragstart', e => { if (held) e.preventDefault(); });

    requestAnimationFrame(frame);
  }

  window.Snow = {
    state: () => ({ balls: balls.map(b => ({ x: b.x, y: b.y, r: b.r })), men: men.map(m => ({ x: m.x, y: m.y, n: m.balls.length })) })
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();