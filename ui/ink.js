// 想的时候是一条走着的墨点；想完缩成一小块；点开，墨点落下来竖成一条，旁边是它分几步想的、逻辑链、抓住的词、拿不准的地方
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const P = 4, D = 3, ROWS = 6, COLS = 19, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const colors = (el) => { const c = getComputedStyle(el); return [c.color, c.getPropertyValue('--line').trim() || '#b8792f']; };
const fit = (c, w, h) => { const k = devicePixelRatio || 1; if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); c.style.width = w + 'px'; c.style.height = h + 'px'; } const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); return g; };

// 正在想
export class Ink {
  constructor() { this.c = make('canvas'); this.t = make('span', { textContent: '正在看' }); this.el = make('div', { className: 'ink', ariaHidden: 'true' }, this.run = make('div', {}, this.c), this.t); this.born = performance.now(); this.what = '正在看'; this.n = 0; const go = (now) => { if (this.over) return; if (this.el.isConnected) this.draw(now); this.raf = requestAnimationFrame(go); }; this.raf = requestAnimationFrame(go); }
  say(t) { this.what = t; } steps(l) { this.n = l.reduce((a, s) => a + s[1], 0); } end() { this.over = true; cancelAnimationFrame(this.raf); }
  draw(now) {
    const s = (now - this.born) / 1000, label = `${this.what}　${Math.floor(s)} 秒`; if (this.t.textContent !== label) this.t.textContent = label;
    const w = Math.max(40, this.run.clientWidth), cols = Math.floor(w / P), g = fit(this.c, cols * P, ROWS * P), [ink, line] = colors(this.el), run = calm() ? 0 : Math.floor(s * 11), full = Math.min(1, s / 1.1), thick = .34 + Math.min(.22, this.n / 6000);
    for (let i = 0; i < cols * full; i++) { const x = i - run, edge = i > cols * full - 3; g.fillStyle = edge ? line : ink; for (let j = 0; j < ROWS; j++) { const d = thick + .3 * Math.sin(x * .13) * Math.sin(x * .047 + 2) + .12 * Math.sin(j * 1.1 + x * .09); if (rnd(x, j) < (edge ? .75 : d)) g.fillRect(i * P, j * P, D, D); } }
  }
}

const SAID = { 问: '问', 因: '因为', 故: '所以', 转: '但是', 例: '比如' };
// 想完的那一小块，点开是全部
export function mindOf(m, { open, fresh, toggle, mark, ask }) {
  const steps = m.steps ?? [], chain = m.chain ?? [], words = m.words ?? [], doubts = m.doubts ?? []; if (!steps.length && !chain.length && !words.length && !doubts.length) return null;
  const secs = Math.max(1, Math.round((m.ms ?? 0) / 1000)), bars = steps.length ? steps.map((s) => s[2]) : chain.map((c) => c[1].length + 8), side = steps.length ? 'steps' : 'chain';
  const c = make('canvas'), head = make('button', { type: 'button', className: 'fold', title: '看看它是怎么想的' }, make('i'), make('span', { textContent: steps.length ? `想了 ${secs} 秒` : chain.length ? `理成 ${chain.length} 步` : '抓住的词' }), make('b', { textContent: '›' }));
  const more = (el, s) => { if (s[1]) { el.append(make('p', { textContent: s[1] })); el.tabIndex = 0; el.onclick = () => el.classList.toggle('all'); el.onkeydown = (e) => { if (e.key === 'Enter') el.classList.toggle('all'); }; } return el; };
  const lines = [];
  const inside = make('div', { className: 'inside' });
  if (steps.length) { const l = make('ol', { className: 'steps' }, ...steps.map((s) => more(make('li', {}, make('strong', { textContent: s[0] })), s))); inside.append(make('h4', { textContent: '分几步想的' }), l); lines.push(...l.children); }
  if (chain.length) {
    const l = make('ol', { className: 'chain' }, ...chain.map(([k, t]) => { const e = make('li', { className: 'k' + '问因故转例'.indexOf(k) }, make('em', { textContent: SAID[k] }), make('span', { textContent: t })); if (ask) { e.title = '点一下，接着问这一步'; e.tabIndex = 0; e.onclick = () => ask(t); e.onkeydown = (v) => { if (v.key === 'Enter') { v.preventDefault(); ask(t); } }; } return e; }));
    inside.append(make('h4', { textContent: '逻辑链' }), l); if (!steps.length) lines.push(...l.children);
  }
  if (words.length) inside.append(make('h4', { textContent: '抓住的词' }), make('div', { className: 'words' }, ...words.map(([w, t]) => { const e = make('p', { tabIndex: 0 }, make('b', { textContent: w }), t); e.onmouseenter = e.onfocus = () => mark(w); e.onmouseleave = e.onblur = () => mark(''); return e; })));
  if (doubts.length) inside.append(make('h4', { textContent: '拿不准的' }), ...doubts.map((t) => make('p', { className: 'doubt', textContent: t })));
  inside.append(make('p', { className: 'cost', textContent: [`用时 ${secs} 秒`, m.used && `用量 ${m.used.toLocaleString('en-US')} tokens`].filter(Boolean).join('　') }));
  const el = make('div', { className: 'mind by-' + side + (open ? ' open' : '') }, c, head, inside); head.setAttribute('aria-expanded', String(!!open));

  // 两种摆法，各是一串点
  const heights = () => { const top = Math.max(...bars), out = []; for (let i = 0; i < COLS; i++) { const u = (i + .5) / COLS * bars.length, k = Math.min(bars.length - 1, Math.floor(u)), f = u - k - .5, near = bars[Math.max(0, Math.min(bars.length - 1, k + Math.sign(f)))]; out.push(Math.max(1, Math.round((bars[k] * (1 - Math.abs(f) * .9) + near * Math.abs(f) * .9) / top * ROWS * (.82 + .18 * rnd(i, 7))))); } return out; };
  const folded = () => { const s = head.querySelector('i').getBoundingClientRect(), o = el.getBoundingClientRect(), l = []; heights().forEach((n, i) => { for (let j = 0; j < n; j++) l.push([s.x - o.x + i * P, s.bottom - o.y - (j + 1) * P, 0]); }); return l; };
  const stood = () => { const o = el.getBoundingClientRect(), top = Math.max(...bars), l = []; lines.forEach((e, k) => { const r = e.getBoundingClientRect(), a = r.y - o.y, h = r.height; for (let y = 0; y < h - 1; y += P) { const w = Math.max(1, Math.round((2 + 4 * bars[k] / top) * (.55 + .45 * Math.sin(Math.PI * (y + 2) / h)))); for (let i = 0; i < w; i++) l.push([i * P, a + y, k]); } }); return l; };
  let raf = 0, lit = -1;
  const paint = (from, to, u) => { const h = el.offsetHeight, g = fit(c, el.clientWidth, h), [ink, line] = colors(el), n = Math.max(from.length, to.length); for (let i = 0; i < n; i++) { const a = from[Math.floor(i * from.length / n)], b = to[Math.floor(i * to.length / n)], v = Math.max(0, Math.min(1, u * 1.5 - i / n * .5)), e = v * v * (3 - 2 * v), arc = Math.sin(Math.PI * e) * (18 + rnd(i, 3) * 26); g.fillStyle = b[2] === lit && u >= 1 ? line : ink; g.fillRect(a[0] + (b[0] - a[0]) * e + arc * .5, a[1] + (b[1] - a[1]) * e + arc * .5, D, D); } };
  const rest = () => { if (!el.isConnected) return; const l = el.classList.contains('open') && lines.length ? stood() : folded(); if (l.length) paint(l, l, 1); };
  const play = (from, ms) => { cancelAnimationFrame(raf); if (calm() || !from.length) return rest(); const t0 = performance.now(), go = (now) => { const u = Math.min(1, (now - t0) / ms), to = el.classList.contains('open') && lines.length ? stood() : folded(); paint(from, to, u); if (u < 1) raf = requestAnimationFrame(go); }; go(t0); };
  head.onclick = () => { const was = el.classList.contains('open') && lines.length ? stood() : folded(), on = el.classList.toggle('open'); head.setAttribute('aria-expanded', String(on)); toggle(on); lit = -1; play(was, 620); };
  lines.forEach((e, k) => { e.addEventListener('mouseenter', () => { lit = k; rest(); }); e.addEventListener('mouseleave', () => { lit = -1; rest(); }); });
  // 刚想完：从刚才那条墨里收拢过来
  requestAnimationFrame(() => { if (!el.isConnected) return; if (fresh) { const w = el.clientWidth, l = []; for (let i = 0; i < 90; i++) l.push([Math.floor(rnd(i, 1) * w / P) * P, 4 + Math.floor(rnd(i, 2) * ROWS) * P, 0]); play(l, 760); } else rest(); });
  new ResizeObserver(() => rest()).observe(el);
  return el;
}
