'use strict';

/* Lobby effect: every player who joins appears as a pomegranate or a watermelon with
   their name on it. The fruits drift slowly around the screen, turn gently and bounce
   off the edges and off each other. */

const FRUIT_SPEED = 22;      // px per second — deliberately slow
const FRUIT_SPIN = 14;       // max degrees per second

class FruitField {
  constructor(el) {
    this.el = el;
    this.bodies = new Map();   // id -> body
    this.running = false;
    this.last = 0;
    this.kind = 0;
    this.reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.frame = this.frame.bind(this);
  }

  /* players: array of {id, name} — adds new fruits, removes gone ones */
  sync(players) {
    const ids = new Set(players.map(p => p.id));
    for (const [id, b] of this.bodies) if (!ids.has(id)) this.remove(id);
    const size = this.size(players.length);
    for (const p of players) {
      const b = this.bodies.get(p.id);
      if (b) {
        b.label.textContent = p.name;
        this.resize(b, size);
      } else {
        this.add(p, size);
      }
    }
    this.start();
  }

  /* fruits shrink as the room fills up so everyone still fits */
  size(n) {
    const w = this.el.clientWidth || 800, h = this.el.clientHeight || 400;
    const fit = Math.sqrt((w * h * 0.32) / Math.max(1, n));
    return Math.max(88, Math.min(160, fit));
  }

  add(p, size) {
    const kind = this.kind++ % 2 === 0 ? 'pom' : 'melon';
    const node = document.createElement('div');
    node.className = `fruit ${kind}`;
    node.dataset.id = p.id;
    node.title = 'برای حذف کلیک کنید';
    node.innerHTML = '<div class="fruit-img"></div><span class="fruit-name" dir="auto"></span>';
    const label = node.querySelector('.fruit-name');
    label.textContent = p.name;
    this.el.appendChild(node);

    const W = this.el.clientWidth, H = this.el.clientHeight;
    const r = size / 2;
    /* find a free spot */
    let x = W / 2, y = H / 2;
    for (let t = 0; t < 40; t++) {
      const cx = r + Math.random() * Math.max(1, W - 2 * r);
      const cy = r + Math.random() * Math.max(1, H - 2 * r);
      x = cx; y = cy;
      let clear = true;
      for (const o of this.bodies.values()) {
        if (Math.hypot(o.x - cx, o.y - cy) < o.r + r + 6) { clear = false; break; }
      }
      if (clear) break;
    }
    const dir = Math.random() * Math.PI * 2;
    const b = {
      id: p.id, node, label, r, x, y,
      vx: Math.cos(dir) * FRUIT_SPEED, vy: Math.sin(dir) * FRUIT_SPEED,
      angle: Math.random() * 30 - 15,
      spin: (Math.random() * 2 - 1) * FRUIT_SPIN,
    };
    this.resize(b, size);
    this.bodies.set(p.id, b);
    this.place(b);
  }

  resize(b, size) {
    b.r = size / 2;
    b.node.style.width = b.node.style.height = size + 'px';
    b.node.style.fontSize = Math.max(13, size * 0.16) + 'px';
  }

  remove(id) {
    const b = this.bodies.get(id);
    if (!b) return;
    this.bodies.delete(id);
    b.node.classList.add('leaving');
    setTimeout(() => b.node.remove(), 350);
  }

  clear() {
    for (const id of [...this.bodies.keys()]) this.remove(id);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  stop() { this.running = false; }

  place(b) {
    b.node.style.transform = `translate(${b.x - b.r}px, ${b.y - b.r}px)`;
    b.node.firstChild.style.transform = `rotate(${b.angle}deg)`;
  }

  frame(now) {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.el.offsetParent !== null && !this.reduced) this.step(dt);
    requestAnimationFrame(this.frame);
  }

  step(dt) {
    const W = this.el.clientWidth, H = this.el.clientHeight;
    const list = [...this.bodies.values()];

    for (const b of list) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.spin * dt;
      /* walls */
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); b.spin = -b.spin; }
      if (b.x > W - b.r) { b.x = Math.max(b.r, W - b.r); b.vx = -Math.abs(b.vx); b.spin = -b.spin; }
      if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); b.spin = -b.spin; }
      if (b.y > H - b.r) { b.y = Math.max(b.r, H - b.r); b.vy = -Math.abs(b.vy); b.spin = -b.spin; }
    }

    /* fruit-to-fruit bumps (equal mass, elastic) */
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], c = list[j];
        let dx = c.x - a.x, dy = c.y - a.y;
        let d = Math.hypot(dx, dy);
        const min = a.r + c.r;
        if (d >= min) continue;
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const nx = dx / d, ny = dy / d;
        /* push apart */
        const push = (min - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        c.x += nx * push; c.y += ny * push;
        /* exchange the velocity along the line between them */
        const rel = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
        if (rel > 0) {
          a.vx -= rel * nx; a.vy -= rel * ny;
          c.vx += rel * nx; c.vy += rel * ny;
          /* a bump sets them turning */
          a.spin = (Math.random() * 2 - 1) * FRUIT_SPIN;
          c.spin = (Math.random() * 2 - 1) * FRUIT_SPIN;
          a.node.classList.remove('bump'); c.node.classList.remove('bump');
          void a.node.offsetWidth;
          a.node.classList.add('bump'); c.node.classList.add('bump');
        }
      }
    }

    /* keep every fruit drifting at the same gentle speed */
    for (const b of list) {
      let s = Math.hypot(b.vx, b.vy);
      if (s < 1) { const d = Math.random() * Math.PI * 2; b.vx = Math.cos(d); b.vy = Math.sin(d); s = 1; }
      const k = 1 + (FRUIT_SPEED / s - 1) * Math.min(1, dt * 2);
      b.vx *= k; b.vy *= k;
      this.place(b);
    }
  }
}
