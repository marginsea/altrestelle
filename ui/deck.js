// 随便翻翻：一摞卡片拿在手里拨。滚轮、拖、方向键都行，松手顺着惯性再滑一点，停在一张上
// 三种摆法共用一个位置 p（第几张在最上面，可以是小数），每种只管一张卡片离 p 有 d 张远时该在哪
const still = matchMedia('(prefers-reduced-motion: reduce)');
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
const rand = (id, k) => { let h = 2166136261 ^ k; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); return ((h ^ h >>> 15) >>> 0) / 4294967296; };
export const WAYS = { pile: '一摞', turn: '转着', strew: '散开' };
const SPAN = { pile: [1.6, 8], turn: [4.4, 5.4], strew: [15, 15] };

export class Deck {
  // hooks：face(x) → 卡片；open(id, 卡片) 展开；way(k) 记住摆法；close() 摊回墙上；tip(x) → 底下那行字
  constructor(el, hooks) {
    this.el = el; this.h = hooks; this.on = false; this.list = []; this.p = 0; this.v = 0; this.els = new Map(); this.way = 'pile'; this.was = null;
    this.table = make('div', { className: 'table' }); this.tip = make('p', { className: 'dtip' }); this.rule = make('div', { className: 'ticks', ariaHidden: 'true' }); this.ways = make('div', { className: 'dways' });
    el.append(this.table, this.rule, make('div', { className: 'dfoot' }, this.tip, this.ways));
    this.sized = new ResizeObserver((l) => { for (const e of l) { const o = this.els.get(e.target.parentElement?.dataset.id); if (o) o.h = e.target.offsetHeight; } this.wake(); });
    el.addEventListener('wheel', (e) => {
      if (e.ctrlKey) return; e.preventDefault(); const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX; if (!d) return;
      this.goal = null; this.dir = Math.sign(d); this.p = this.soft(this.p + clamp(d, -160, 160) / 190); this.v = 0; this.rolled = performance.now(); this.wake();
    }, { passive: false });
    this.table.addEventListener('pointerdown', (e) => {
      if (e.button) return; const y0 = e.clientY, hit = e.target.closest('.slip'); let y = y0, t = performance.now(), moved = false; this.v = 0;
      const go = (m) => {
        if (!moved && Math.abs(m.clientY - y0) < 6) return; if (!moved) { moved = true; this.held = true; this.goal = null; this.table.setPointerCapture(e.pointerId); el.classList.add('held'); }
        const now = performance.now(), d = (m.clientY - y) / 210; this.v = mix(this.v, d / Math.max(.004, (now - t) / 1000), .5); this.p = this.soft(this.p + d); this.dir = Math.sign(d) || this.dir; y = m.clientY; t = now; this.wake();
      };
      const up = (m) => {
        this.table.removeEventListener('pointermove', go); this.table.removeEventListener('pointerup', up); this.table.removeEventListener('pointercancel', up); this.held = false; el.classList.remove('held');
        if (moved) { if (performance.now() - t > 90) this.v = 0; return this.wake(); }
        if (m.type === 'pointerup' && hit) { const i = this.list.findIndex((x) => x.id === hit.dataset.id); if (i === Math.round(this.p)) this.h.open(this.list[i].id, hit.firstElementChild); else this.to(i); }
      };
      this.table.addEventListener('pointermove', go); this.table.addEventListener('pointerup', up); this.table.addEventListener('pointercancel', up);
    });
    // 右边一排刻度：一格是一张，按着能一路翻过去
    const seek = (e) => { const r = this.rule.getBoundingClientRect(); this.to(Math.round(clamp((e.clientY - r.top) / r.height, 0, 1) * (this.list.length - 1))); };
    this.rule.addEventListener('pointerdown', (e) => { this.rule.setPointerCapture(e.pointerId); seek(e); this.rule.onpointermove = seek; }); for (const k of ['pointerup', 'pointercancel']) this.rule.addEventListener(k, () => { this.rule.onpointermove = null; });
    new ResizeObserver(() => this.on && this.wake()).observe(el);
  }
  get now() { return this.list[clamp(Math.round(this.p), 0, this.list.length - 1)]; }
  soft(p) { const top = this.list.length - 1; return p < 0 ? Math.max(-.45, p * .5) : p > top ? Math.min(top + .45, top + (p - top) * .5) : p; }
  open(list, way) {
    this.list = list; this.p = 0; this.v = 0; this.goal = null; this.rolled = 0; this.way = way in WAYS ? way : 'pile'; this.was = null; for (const o of this.els.values()) o.el.remove(); this.els.clear(); this.last = null;
    this.on = true; this.el.hidden = false; this.born = performance.now(); this.draw(); this.wake();
  }
  close() { if (!this.on) return; this.on = false; this.el.hidden = true; cancelAnimationFrame(this.raf); this.raf = 0; for (const o of this.els.values()) o.el.remove(); this.els.clear(); }
  // 墙上的卡片变了：撕掉的、改过的，跟着换
  sync(list, id) {
    if (!this.on) return; if (!list.length) return this.h.close(); const at = this.now?.id, i = list.findIndex((x) => x.id === at); this.list = list; if (i >= 0) this.p += i - Math.round(this.p); this.p = clamp(this.p, 0, list.length - 1); this.goal = null;
    for (const [k, o] of this.els) if (k === id || !list.some((x) => x.id === k && x === o.x)) { o.el.remove(); this.els.delete(k); } this.last = null; this.draw(); this.wake();
  }
  setWay(k) { if (k === this.way) return; this.was = { way: this.way, at: performance.now() }; this.way = k; this.h.way(k); this.draw(); this.wake(); }
  step(d) { this.to((this.goal ?? Math.round(this.p)) + d); }
  to(i) { this.goal = clamp(i, 0, this.list.length - 1); this.v = 0; this.wake(); }
  jump(id) { const i = this.list.findIndex((x) => x.id === id); if (i < 0) return; this.p = i; this.v = 0; this.goal = null; this.rolled = 0; this.lay(performance.now()); }
  cardOf(id) { return this.els.get(id)?.el.firstElementChild ?? null; }
  draw() {
    this.ways.replaceChildren(...Object.entries(WAYS).map(([k, t]) => { const b = make('button', { textContent: t, onclick: () => this.setWay(k) }); b.setAttribute('aria-pressed', k === this.way); return b; }), make('button', { className: 'away', textContent: '摊开看', onclick: () => this.h.close() }));
    const n = this.list.length, m = Math.min(n, 72); this.rule.hidden = n < 3; this.rule.replaceChildren(...Array.from({ length: m }, () => make('i')));
  }
  wake() { if (!this.on || this.raf) return; this.then = performance.now(); this.raf = requestAnimationFrame((t) => this.tick(t)); }
  tick() {
    this.raf = 0; if (!this.on) return; const now = performance.now(), dt = Math.min(.04, Math.max(.001, (now - this.then) / 1000)); this.then = now; const top = this.list.length - 1; let live = this.held;
    if (!this.held) {
      const rolling = now - this.rolled < 110;
      if (rolling) live = true;
      else {
        if (this.goal == null && Math.abs(this.v) > 2.4 && this.p > 0 && this.p < top) { this.v *= Math.exp(-2.6 * dt); this.p = this.soft(this.p + this.v * dt); live = true; }
        else {
          this.goal ??= clamp(Math.round(this.p + (this.dir ?? 0) * .28), 0, top); const gap = this.goal - this.p;
          if (still.matches || Math.abs(gap) < .0015 && Math.abs(this.v) < .02) { this.p = this.goal; this.v = 0; this.goal = null; this.dir = 0; }
          else { const k = Math.abs(gap) > 3 ? 34 : 120; for (let i = 0; i < 4; i++) { this.v += ((this.goal - this.p) * k - this.v * (2 * Math.sqrt(k) * .78)) * dt / 4; this.p += this.v * dt / 4; } live = true; }
        }
      }
    }
    if (now - this.born < 1100 || this.was && now - this.was.at < 620) live = true; else this.was = null;
    this.lay(now); if (live) this.raf = requestAnimationFrame((t) => this.tick(t));
  }
  pose(way, x, d, o, H, front) {
    const j = (k) => rand(x.id, k) * 2 - 1, s0 = Math.min(1, H / o.h), h = o.h * s0, far = Math.abs(d), near = 1 - Math.min(1, far);
    if (way === 'pile') {
      const top = -front / 2 + Math.min(82, Math.max(0, (this.H - 74 - front) / 2 - 26)); if (d >= 0) { const s = Math.max(.7, 1 - .042 * d), t = Math.min(1, d), up = 34 * d ** .86; return { cut: Math.max(0, h * s - up - front + 5 * t) / (s0 * s), x: j(1) * 13 * t, y: top - up + h * s / 2, z: 0, rx: 0, ry: 0, rz: j(2) * 2.4 * t, s: s0 * s, o: clamp(7.6 - d, 0, 1) }; }
      const t = -d; return { x: j(1) * 60 * t, y: top + h / 2 + (this.H * .5 + front * .62) * t ** 1.25, z: 0, rx: 0, ry: 0, rz: (j(3) * 7 + 3) * t, s: s0 * (1 + .05 * Math.min(1, t)), o: clamp(1.7 - t * 1.75, 0, 1) };
    }
    if (way === 'turn') { const s = .8, a = d * 40, R = this.w * 1.12; return { x: Math.sin(a * Math.PI / 180) * R, y: -d * 62 - 6, z: Math.cos(a * Math.PI / 180) * R - R, rx: 0, ry: a, rz: d * 1.6, s: s0 * mix(s, .94, near), o: clamp(4.6 - far, 0, 1) }; }
    // 散一桌：每张有自己的地方，轮到了才飞到中间来
    const t = ease(far), W = this.W * .5 - this.w * .3, a = j(4) * Math.PI, r = .42 + .58 * Math.sqrt(rand(x.id, 5)); return { x: Math.cos(a) * W * r * t * .88, y: Math.sin(a) * this.H * .29 * r * t, z: 0, rx: 0, ry: 0, rz: j(6) * 24 * t, s: s0 * mix(1, .5, t), o: clamp(15 - far, 0, 1) };
  }
  lay(now) {
    this.W = this.el.clientWidth; this.H = this.el.clientHeight; if (!this.W || !this.list.length) return; const n = this.list.length, H = Math.min(540, this.H - 270), way = this.way, was = this.was, k = was ? ease((now - was.at) / 600) : 1, sp = (w) => SPAN[w], a = Math.max(sp(way)[0], was ? sp(was.way)[0] : 0), b = Math.max(sp(way)[1], was ? sp(was.way)[1] : 0), from = Math.max(0, Math.ceil(this.p - a)), to = Math.min(n - 1, Math.floor(this.p + b)), keep = new Set();
    for (let i = from; i <= to; i++) {
      const x = this.list[i]; keep.add(x.id); if (this.els.has(x.id)) continue; const s = make('article', { className: 'slip' }, this.h.face(x)); s.dataset.id = x.id; this.table.append(s); this.els.set(x.id, { el: s, x, h: s.firstElementChild.offsetHeight || 400 }); this.sized.observe(s.firstElementChild);
    }
    for (const [id, o] of this.els) if (!keep.has(id)) { this.sized.unobserve(o.el.firstElementChild); o.el.remove(); this.els.delete(id); }
    this.w = this.els.get(this.list[from].id)?.el.offsetWidth || 340; const tall = (i) => { const o = this.els.get(this.list[clamp(i, 0, n - 1)]?.id); return o ? Math.min(o.h, H) : 420; }, f = Math.floor(this.p), front = mix(tall(f), tall(f + 1), clamp(this.p - f, 0, 1)), deep = way === 'turn' || was?.way === 'turn'; this.table.classList.toggle('deep', deep);
    for (let i = from; i <= to; i++) {
      const x = this.list[i], o = this.els.get(x.id), d = i - this.p; let q = this.pose(way, x, d, o, H, front); if (was && k < 1) { const g = this.pose(was.way, x, d, o, H, front); for (const z of ['x', 'y', 'z', 'rx', 'ry', 'rz', 's', 'o', 'cut']) q[z] = mix(g[z] ?? 0, q[z] ?? 0, k); }
      const come = still.matches ? 1 : ease((now - this.born - Math.min(i, 9) * 46) / 640); if (come < 1) { q.y += (1 - come) * this.H * .8; q.rz += (1 - come) * (rand(x.id, 9) * 26 - 13); }
      const s = o.el.style; s.transform = `translate(-50%, -50%) translate3d(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px, ${q.z.toFixed(1)}px) rotateX(${q.rx.toFixed(2)}deg) rotateY(${q.ry.toFixed(2)}deg) rotate(${q.rz.toFixed(2)}deg) scale(${q.s.toFixed(4)})`; s.opacity = q.o.toFixed(3); s.zIndex = way === 'strew' ? 500 - Math.round(Math.abs(d) * 10) : way === 'turn' ? 500 + Math.round(q.z / 3) - (Math.abs(d) < .5 ? 0 : 1) : 500 - i + from; s.clipPath = q.cut > 1 ? `inset(-60px -60px ${q.cut.toFixed(1)}px)` : ''; // 上面那张矮，后面高的就别从底下露出来
      o.el.classList.toggle('front', Math.abs(d) < .5); o.el.classList.toggle('back', Math.cos(q.ry * Math.PI / 180) < 0); o.el.style.visibility = q.o <= 0 ? 'hidden' : '';
    }
    const at = this.now; if (at !== this.last) { this.last = at; const i = this.list.indexOf(at); this.tip.replaceChildren(make('span', { textContent: this.h.tip(at) }), make('b', { textContent: i + 1 }), make('i', { textContent: `of ${n}` })); const m = this.rule.children.length, c = Math.round(i / Math.max(1, n - 1) * (m - 1)); [...this.rule.children].forEach((e, z) => { e.className = z === c ? 'on' : Math.abs(z - c) === 1 ? 'by' : ''; }); }
  }
}
