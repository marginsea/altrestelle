// 在页上画：大家画的叠在同一页上。书在每个人那里字号、宽窄都不一样，所以一笔不记在屏幕的哪一点，
// 而是钉在旁边的那个字上，尺寸按字的大小算；PDF 版面固定，直接记页上的位置；白纸按纸宽算
import { flow, shape, gesture, HAIR } from './quill.js';
const near = [[0, 0], [0, 14], [0, -14], [24, 0], [-24, 0], [0, 34], [0, -34], [60, 0], [-60, 0], [90, 40], [-90, 40], [0, 70], [0, -70]];
const inside = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
const round = (n) => Math.round(n * 1000) / 1000;
export const HUES = ['', '#26222a', '#b8433a', '#c98a1b', '#4f7d4a', '#3b6ea5', '#7a5aa0'], TWO = ['line', 'arrow', 'box', 'oval'], FACE = 'Zhuoshu, Longcang, "LXGW WenKai", "Kaiti SC", serif', ROW = 1.32;
const THICK = [.55, 1, 2.1], BIG = [1.15, 1.5, 2.3];

const charRect = (doc, n, i) => { const r = doc.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); return [r, r.getBoundingClientRect()]; };
// 这个字所在的那一段，在这一栏里的左右边。画在页边的，就从这条边量起，栏宽不一样也不会跑进字里
const BLOCK = 'p, li, dd, dt, td, blockquote, h1, h2, h3, h4, h5, h6, pre, figcaption, div, body';
function edges(n, b) { const e = (n.nodeType === 1 ? n : n.parentElement).closest(BLOCK); return e && [...e.getClientRects()].find((r) => r.width && b.left >= r.left - 3 && b.left <= r.right + 3 && b.top >= r.top - 30 && b.top <= r.bottom + 3); }
// 起笔：钉在哪，那一点在屏幕哪里，一个单位多大，一个字多大
function pinAt(reader, x, y, page) {
  if (reader.pdf) {
    const boxes = reader.pages.map((q) => [q, q.el.getBoundingClientRect()]), far = ([, r]) => Math.max(r.left - x, 0, x - r.right) + Math.max(r.top - y, 0, y - r.bottom), hit = boxes.sort((a, b) => far(a) - far(b))[0]; if (!hit) return null; const [p, r] = hit;
    return { pin: { page: p.n, x: round((x - r.left) / p.scale + (p.crop?.x ?? 0)), y: round((y - r.top) / p.scale + (p.crop?.y ?? 0)) }, x, y, unit: p.scale, em: 14 * p.scale };
  }
  const c = reader.view?.renderer.getContents()[0], doc = c?.doc, f = doc?.defaultView?.frameElement?.getBoundingClientRect(); if (!f) return null;
  const made = (n, r, b) => { const em = parseFloat(doc.defaultView.getComputedStyle(n.parentElement).fontSize), q = edges(n, b), e = !q ? 0 : x < q.left + f.x - 3 ? -1 : x > q.right + f.x + 3 ? 1 : 0; return { pin: { cfi: reader.view.getCFI(c.index, r), ...(e ? { e } : {}) }, x: (e ? e < 0 ? q.left : q.right : b.left) + f.x, y: b.top + f.y, unit: em, em }; };
  for (const [dx, dy] of near) {
    const p = doc.caretPositionFromPoint(x + dx - f.x, y + dy - f.y), n = p?.offsetNode; if (n?.nodeType !== 3 || !n.data.trim()) continue;
    const [r, b] = charRect(doc, n, Math.min(p.offset, n.data.length - 1)); if (!b.height || Math.hypot(b.left + f.x - x, b.top + f.y - y) > 200 || !inside(page, b.left + f.x, b.top + f.y)) continue; return made(n, r, b);
  }
  // 页边、空白处：找这一页上离得最近的一段字，钉在它最近的一行开头
  let best = null; const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let n, seen = 0; (n = w.nextNode()) && seen < 4000; seen++) {
    if (!n.data.trim()) continue; const r = doc.createRange(); r.selectNodeContents(n);
    for (const b of r.getClientRects()) { const l = b.left + f.x, t = b.top + f.y; if (!b.width || l < page.left - 4 || l > page.right || t < page.top - 4 || t > page.bottom) continue; const d = Math.hypot(Math.max(l - x, 0, x - l - b.width), t + b.height / 2 - y); if (!best || d < best.d) best = { d, n, x: b.left + 2, y: b.top + b.height / 2 }; }
  }
  if (!best) return null; const p = doc.caretPositionFromPoint(best.x, best.y), n = p?.offsetNode?.nodeType === 3 ? p.offsetNode : best.n, [r, b] = charRect(doc, n, Math.min(n === best.n || p?.offsetNode === n ? p?.offset ?? 0 : 0, n.data.length - 1)); return b.height ? made(n, r, b) : null;
}
// 找回来：这一笔钉的字现在在哪。不在眼前这一章就是 null
function spotOf(reader, s) {
  if (!reader) return null;
  if (reader.pdf) {
    if (s.pin.page == null) return null;
    for (const p of reader.pages) { if (p.n !== s.pin.page) continue; const c = p.crop; if (c && (s.pin.x < c.x || s.pin.x > c.x + c.w || s.pin.y < c.y - 6 || s.pin.y > c.y + c.h + 6)) continue; const r = p.el.getBoundingClientRect(); return { x: r.left + (s.pin.x - (c?.x ?? 0)) * p.scale, y: r.top + (s.pin.y - (c?.y ?? 0)) * p.scale, unit: p.scale, em: 14 * p.scale }; }
    return null;
  }
  const c = reader.view?.renderer.getContents()[0], doc = c?.doc, f = doc?.defaultView?.frameElement?.getBoundingClientRect(); if (!f || !s.pin.cfi) return null;
  if (s.doc !== doc) { s.doc = doc; s.range = null; try { const r = reader.view.resolveCFI(s.pin.cfi); if (r.index === c.index) s.range = r.anchor(doc); } catch { /* 这本书里没有这一处 */ } }
  if (!s.range) return null; const b = s.range.getBoundingClientRect(), n = s.range.startContainer; if (!b.height) return null; const em = parseFloat(doc.defaultView.getComputedStyle(n.nodeType === 1 ? n : n.parentElement).fontSize);
  const q = s.pin.e && edges(n, b); return { x: (q ? s.pin.e < 0 ? q.left : q.right : b.left) + f.x, y: b.top + f.y, unit: em, em };
}
const toLine = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(ax + dx * t - px, ay + dy * t - py); };

// 一笔怎么落。o 是钉的那一点在哪、一个单位多大；画在书页、白纸、存下的图片上都是它
const thick = (s, o) => Math.max(s.kind === 'mark' ? 8 : 1.5, o.em * (s.kind === 'mark' ? .9 : .11) * THICK[s.w ?? 1]);
// 一笔排好就记着：尺寸按“一页宽是 1”存，放大缩小不用重排。还在画的那一笔收不了尖，每次重来
const kept = new WeakMap(), WIDE = 34;
// 写的字快出页边了，就往里让
const into = (x, w, edge) => Math.min(x, Math.max(x - w, edge - w - 10));
function shaped(s, o, live) {
  const k = o.em * WIDE / o.unit, had = kept.get(s); if (!live && had && had.pts === s.pts && had.n === s.pts.length && had.w === s.w && had.k === k) return had; const { pts } = s, weight = .8 * THICK[s.w ?? 1], body = new Path2D(), pool = new Path2D(), hair = new Path2D();
  if (TWO.includes(s.kind)) { if (pts.length >= 4) for (const l of gesture(s.kind, pts.map((v) => v / k), s.id)) shape(flow(l, { weight }), body, pool, hair); }
  else { const l = []; for (let i = 0; i < pts.length; i += 2) l.push([pts[i] / k, pts[i + 1] / k]); shape(flow(l, { weight, live }), body, pool, hair); }
  const made = { body, pool, hair, pts, n: pts.length, w: s.w, k }; if (!live) kept.set(s, made); return made;
}
function strokeOn(g, s, o, box, color, live) {
  const { pts } = s, x = o.x - box.x + (s.dx ?? 0), y = o.y - box.y + (s.dy ?? 0); g.save(); g.strokeStyle = g.fillStyle = color;
  if (s.kind === 'text') { const z = o.em * BIG[s.w ?? 1]; g.font = `400 ${z}px ${FACE}`; g.textBaseline = 'top'; g.lineWidth = z * .016; const l = s.text.split('\n'), left = s.pin.sheet ? x + pts[0] * o.unit : into(x + pts[0] * o.unit, Math.max(...l.map((t) => g.measureText(t).width)), box.width); l.forEach((t, i) => { const q = [t, left, y + pts[1] * o.unit + i * z * ROW + z * .12]; g.fillText(...q); g.strokeText(...q); }); return g.restore(); }
  // 荧光笔：扁头，薄薄一层，来回涂也不结成块
  if (s.kind === 'mark') { const p = []; for (let i = 0; i < pts.length; i += 2) p.push([x + pts[i] * o.unit, y + pts[i + 1] * o.unit]); g.globalAlpha = .26; g.lineCap = 'butt'; g.lineWidth = thick(s, o); g.beginPath(); g.moveTo(...p[0]); for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(...p[i], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); g.lineTo(...p.at(-1)); g.stroke(); return g.restore(); }
  const { body, pool, hair } = shaped(s, o, live), side = o.em * WIDE; g.translate(x, y); g.scale(side, side); g.globalAlpha = .64; g.fill(body); g.globalAlpha = .2; g.fill(pool); g.globalAlpha = .66; g.lineWidth = HAIR; g.lineCap = g.lineJoin = 'round'; g.stroke(hair); g.restore();
}
// 一张白纸画成图
export function drawSheet(all, n, color, W = 2000) { const c = document.createElement('canvas'), H = W * .75, g = c.getContext('2d'); c.width = W; c.height = H; g.fillStyle = '#fdfcf9'; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round'; for (const s of all) if (s.pin.sheet === n && s.pts.length) strokeOn(g, s, { x: s.pin.x * W / 1000, y: s.pin.y * W / 1000, unit: W / 1000, em: 24 * W / 1000 }, { x: 0, y: 0 }, s.c || color(s.by)); return c; }

export class Ink {
  // hooks: reader()，color(谁)，name(谁)，send(话)，stuck() 这里钉不住，me()，changed()
  constructor(canvas, page, hooks) {
    for (const f of ['Zhuoshu', 'Longcang']) document.fonts.load(`20px ${f}`, '字').then(() => this.draw()).catch(() => {});
    this.page = page; this.h = hooks; this.all = new Map(); this.dots = new Map(); this.tool = null; this.hue = ''; this.w = 1; this.cur = null; this.sheet = 1;
    this.book = { c: canvas }; this.paper = null; this.#wire(this.book);
    // 画着的时候也能滚着翻
    canvas.addEventListener('wheel', (e) => { const r = this.h.reader(); if (!r) return; e.preventDefault(); if (r.flip) r.wheel(e); else if (r.box) r.box.scrollTop += e.deltaY; else if (r.settings?.flow === 'scroll') r.view.renderer.scrollBy?.(0, e.deltaY); else r.wheel(e); }, { passive: false });
    new ResizeObserver(() => this.draw()).observe(page);
  }
  get c() { return this.book.c; }
  #wire(at) { const { c } = at; c.addEventListener('pointerdown', (e) => this.#down(e, at)); c.addEventListener('pointermove', (e) => this.#move(e, at)); c.addEventListener('pointerup', () => this.#up()); c.addEventListener('pointercancel', () => this.#up()); }
  // 白纸：另一块画布，同一套笔
  lay(canvas) { this.paper = canvas ? { c: canvas, paper: true } : null; if (canvas) this.#wire(this.paper); this.dress(); this.draw(); }
  get sheets() { let n = 1; for (const s of this.all.values()) if (s.pin.sheet > n) n = s.pin.sheet; return n; }
  use(tool) { this.typed?.(); this.tool = tool; if (!tool) this.#up(); this.dress(); this.draw(); }
  dress() { for (const a of [this.book, this.paper]) if (a) { a.c.classList.toggle('on', !!this.tool); a.c.dataset.tool = this.tool ?? ''; } }
  // 换了一本或重新打开：钉子要重新找
  hook(reader) { this.r = reader; for (const s of this.all.values()) s.doc = null; const f = () => this.draw(); reader.view?.renderer.addEventListener('scroll', f); reader.box?.addEventListener('scroll', f); this.draw(); }

  #pin(at, x, y) { if (at.paper) { const r = at.c.getBoundingClientRect(), u = r.width / 1000; return { pin: { sheet: this.sheet, x: round((x - r.left) / u), y: round((y - r.top) / u) }, x, y, unit: u, em: 24 * u }; } const r = this.h.reader(); return r ? pinAt(r, x, y, this.page.getBoundingClientRect()) : null; }
  #spot(s) { if (s.pin.sheet) { if (!this.paper || s.pin.sheet !== this.sheet) return null; const r = this.paper.c.getBoundingClientRect(), u = r.width / 1000; return { x: r.left + s.pin.x * u, y: r.top + s.pin.y * u, unit: u, em: 24 * u }; } return spotOf(this.h.reader(), s); }
  #begin(p, kind) { const s = { id: crypto.randomUUID(), by: this.h.me(), pin: p.pin, pts: [], kind, c: this.hue, w: this.w, sent: 0, at: Date.now() }; this.all.set(s.id, s); return s; }
  #down(e, at) {
    if (!this.tool || e.button) return; e.preventDefault(); e.stopPropagation(); if (this.typed) return this.typed(); at.c.setPointerCapture(e.pointerId); this.at = at; const x = e.clientX, y = e.clientY;
    if (this.tool === 'rub') { this.rubbing = true; return this.#rub(x, y); }
    if (this.tool === 'hand') return;
    if (this.tool === 'move') { const s = this.#hit(x, y, at, 10); this.held = s && { s, x, y }; return; }
    if (this.tool === 'text') { const s = this.#hit(x, y, at, 4, 'text'); return this.#type(x, y, at, s); }
    const p = this.#beside(at, x, y, 1) ?? this.#pin(at, x, y); if (!p) return this.h.stuck(); this.cur = this.#begin(p, this.tool); this.cur.at = p; this.#add(e); this.draw();
  }
  #add(e) {
    const { at, pts, kind } = this.cur, of = (q) => [round((q.clientX - at.x) / at.unit), round((q.clientY - at.y) / at.unit)];
    if (TWO.includes(kind)) { let [x, y] = of(e); if (pts.length > 1 && e.shiftKey) { const dx = x - pts[0], dy = y - pts[1]; if (kind === 'line' || kind === 'arrow') { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4, l = Math.hypot(dx, dy); x = pts[0] + Math.cos(a) * l; y = pts[1] + Math.sin(a) * l; } else { const l = Math.max(Math.abs(dx), Math.abs(dy)); x = pts[0] + Math.sign(dx) * l; y = pts[1] + Math.sign(dy) * l; } } pts.length ? pts.splice(2, 2, round(x), round(y)) : pts.push(x, y); return; }
    for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const [x, y] = of(q), n = pts.length; if (n < 2 || Math.hypot(x - pts[n - 2], y - pts[n - 1]) * at.unit > 1.6) pts.push(x, y); }
  }
  #move(e, at) {
    if (this.tool === 'hand') { const now = performance.now(); if (now - (this.waved ?? 0) < 90) return; this.waved = now; const p = this.#pin(at, e.clientX, e.clientY); if (p) this.h.send({ k: 'dot', pin: p.pin, x: round((e.clientX - p.x) / p.unit), y: round((e.clientY - p.y) / p.unit) }); return; }
    if (this.rubbing) return this.#rub(e.clientX, e.clientY);
    if (this.held) { const { s, x, y } = this.held; s.dx = e.clientX - x; s.dy = e.clientY - y; return this.draw(); }
    if (!this.cur) return; this.#add(e); this.draw(); if (this.cur.pts.length > 6000) return this.#up(); if (!TWO.includes(this.cur.kind)) this.later ??= setTimeout(() => this.#send(), 110);
  }
  // 挨着自己刚画的接着画（圈上拉条线、线头写句话），就钉在同一个字上，换了排版也不散
  #beside(at, x, y, far) {
    if (at.paper) return null; const me = this.h.me(); for (const s of [...this.all.values()].filter((q) => q.by === me && q.pin.cfi && q.kind !== 'mark').slice(-4).reverse()) {
      const o = this.#spot(s); if (!o) continue; if (s.kind === 'text') { const [w, h] = this.#size(s, o), l = o.x + s.pts[0] * o.unit, t = o.y + s.pts[1] * o.unit; if (Math.hypot(Math.max(l - x, 0, x - l - w), Math.max(t - y, 0, y - t - h)) < o.em * far) return { ...o, pin: s.pin }; continue; }
      const two = TWO.includes(s.kind) && s.pts.length >= 4, [a, b, c, d] = s.pts, l = !two ? s.pts : s.kind === 'box' || s.kind === 'oval' ? Array.from({ length: 24 }, (_, i) => { const w = i / 12 * Math.PI; return [(a + c) / 2 + Math.cos(w) * (c - a) / 2, (b + d) / 2 + Math.sin(w) * (d - b) / 2]; }).flat() : s.pts;
      for (let i = 0; i < l.length; i += 2) if (Math.hypot(o.x + l[i] * o.unit - x, o.y + l[i + 1] * o.unit - y) < o.em * far) return { ...o, pin: s.pin };
    }
    return null;
  }
  // 画完了再认一次字：圈和框认里面的字，横着的线认它上面的字。只认起笔那一点的话，换一种排版就圈到隔壁行去了
  #settle(s) {
    const o = s.pin.cfi && s.kind !== 'mark' && this.#spot(s); if (!o) return; const xs = [], ys = []; for (let i = 0; i < s.pts.length; i += 2) { xs.push(o.x + s.pts[i] * o.unit); ys.push(o.y + s.pts[i + 1] * o.unit); }
    const [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], w = r - l, h = b - t, shut = s.kind === 'box' || s.kind === 'oval' || s.kind === 'pen' && h > o.em * .8 && Math.hypot(xs[0] - xs.at(-1), ys[0] - ys.at(-1)) < Math.hypot(w, h) * .35, flat = h < o.em * .7 && w > o.em; if (!shut && !flat) return;
    const [x, y] = shut ? [l + w / 2, t + h / 2] : [l + Math.min(w / 2, o.em * .6), t + h / 2 - o.em * .45], p = this.#pin(this.book, x, y); if (!p || p.pin.cfi === s.pin.cfi || Math.hypot(p.x - x, p.y - y) > o.em * 3) return;
    s.pts = s.pts.map((_, i) => round(i % 2 ? (ys[i >> 1] - p.y) / p.unit : (xs[i >> 1] - p.x) / p.unit)); s.pin = p.pin; s.doc = null; this.#ship(s);
  }
  #wrap(s, pts, n) { return { k: 'ink', id: s.id, pin: s.pin, pts, n, kind: s.kind, c: s.c, w: s.w, ...(s.text ? { text: s.text } : {}) }; }
  #send() { clearTimeout(this.later); this.later = null; const s = this.cur; if (!s || s.pts.length <= s.sent) return; this.#ship(s, s.sent); }
  #ship(s, from = 0) { for (let i = from; i < s.pts.length; i += 1200) this.h.send(this.#wrap(s, s.pts.slice(i, i + 1200), i)); s.sent = s.pts.length; }
  #up() {
    this.rubbing = false;
    // 挪完了：换个地方重新钉，再整笔发一遍
    if (this.held) { const { s } = this.held, o = this.#spot(s), at = s.pin.sheet ? this.paper : this.book; this.held = null; if (s.dx || s.dy) { const p = o && this.#pin(at, o.x + s.dx + s.pts[0] * o.unit, o.y + s.dy + s.pts[1] * o.unit); if (p) { s.pts = s.pts.map((v, i) => round((i % 2 ? o.y + s.dy + v * o.unit - p.y : o.x + s.dx + v * o.unit - p.x) / p.unit)); s.pin = p.pin; s.doc = null; this.#ship(s); } } s.dx = s.dy = 0; this.draw(); return; }
    if (!this.cur) return; const s = this.cur; if (s.pts.length === 2) { if (TWO.includes(s.kind)) { this.all.delete(s.id); this.cur = null; return this.draw(); } s.pts.push(s.pts[0] + .02, s.pts[1] + .02); } this.#send(); this.cur = null; this.#settle(s); this.draw(); this.h.changed?.();
  }
  // 写字：点哪写哪，再点自己写过的就接着改。回车收，⇧回车换行
  #type(x, y, at, old) {
    const o = old && this.#spot(old), p = old ? null : this.#beside(at, x, y, 1.8) ?? this.#pin(at, x, y); if (!old && !p) return this.h.stuck(); const doc = at.c.ownerDocument, em = (o ?? p).em * BIG[old?.w ?? this.w], left = o ? o.x + old.pts[0] * o.unit : x, top = o ? o.y + old.pts[1] * o.unit : y - em * .7;
    const t = doc.createElement('textarea'); t.className = 'clubword'; t.rows = 1; t.maxLength = 300; t.value = old?.text ?? ''; t.setAttribute('aria-label', '写在这里'); t.style.cssText = `left:${left}px;top:${top}px;font-size:${em}px;color:${this.ink(old ?? { by: this.h.me(), c: this.hue })}`; doc.body.append(t); if (old) { old.off = true; this.draw(); }
    const done = (keep) => {
      if (!this.typed) return; this.typed = null; const text = t.value.trim().slice(0, 300); t.remove(); if (old) old.off = false;
      if (old) { if (keep && !text) this.drop([old.id]); else if (keep && text !== old.text) { old.text = text; this.#ship(old); } }
      else if (keep && text) { const s = this.#begin(p, 'text'); s.text = text; s.pts = [round((left - p.x) / p.unit), round((top - p.y) / p.unit)]; this.#ship(s); }
      this.draw(); this.h.changed?.();
    };
    this.typed = () => done(true); t.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); done(false); } else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); done(true); } }; t.onblur = () => done(true); setTimeout(() => t.focus());
  }
  // 点到了谁：只管自己画的，上面的先中
  #hit(x, y, at, r, kind) {
    const me = this.h.me(); for (const s of [...this.all.values()].reverse()) {
      if (s.by !== me || !!s.pin.sheet !== !!at.paper || kind && s.kind !== kind) continue; const o = this.#spot(s); if (!o) continue; const p = []; for (let i = 0; i < s.pts.length; i += 2) p.push([o.x + s.pts[i] * o.unit, o.y + s.pts[i + 1] * o.unit]);
      if (s.kind === 'text') { const [w, h] = this.#size(s, o); if (!at.paper) p[0][0] = into(p[0][0], w, this.page.getBoundingClientRect().right); if (x > p[0][0] - r && x < p[0][0] + w + r && y > p[0][1] - r && y < p[0][1] + h + r) return s; continue; }
      let l = p; if (s.kind === 'box' && p[1]) l = [p[0], [p[1][0], p[0][1]], p[1], [p[0][0], p[1][1]], p[0]]; else if (s.kind === 'oval' && p[1]) l = Array.from({ length: 25 }, (_, i) => [(p[0][0] + p[1][0]) / 2 + Math.cos(i * Math.PI / 12) * (p[1][0] - p[0][0]) / 2, (p[0][1] + p[1][1]) / 2 + Math.sin(i * Math.PI / 12) * (p[1][1] - p[0][1]) / 2]);
      const fat = r + thick(s, o) / 2; for (let i = 1; i < l.length; i++) if (toLine(x, y, ...l[i - 1], ...l[i]) < fat) return s;
    }
    return null;
  }
  #size(s, o) { const g = this.c.getContext('2d'), z = o.em * BIG[s.w ?? 1], l = s.text.split('\n'); g.save(); g.font = `400 ${z}px ${FACE}`; const w = Math.max(...l.map((t) => g.measureText(t).width)); g.restore(); return [w, l.length * z * ROW]; }
  #rub(x, y) { const s = this.#hit(x, y, this.at, 9); if (s) this.drop([s.id]); }
  drop(ids) { for (const i of ids) this.all.delete(i); this.h.send({ k: 'wipe', ids }); this.draw(); this.h.changed?.(); }
  mine() { return [...this.all.values()].filter((s) => s.by === this.h.me()).map((s) => s.id); }
  back() { const l = this.mine(); if (l.length) this.drop([l.at(-1)]); }
  // 别人画的，一截一截地到；从头再来一遍，就是人家挪过、改过
  heard(from, m) {
    let s = this.all.get(m.id); if (s && s.by !== from) return; const { pin, kind, c, w, text } = m;
    if (!s) { if (m.n || this.all.size >= 600) return; this.all.set(m.id, s = { id: m.id, by: from, pts: [], at: Date.now() }); this.h.came?.(from, pin); } if (!m.n) Object.assign(s, { pin, kind, c, w, text, pts: [], doc: null });
    if (s.pts.length !== m.n || m.n > 8000) return; s.pts.push(...m.pts); this.draw();
  }
  wiped(from, ids) { for (const i of ids) if (this.all.get(i)?.by === from) this.all.delete(i); this.draw(); }
  pointed(from, m) { this.dots.set(from, { ...m, by: from, at: performance.now(), doc: null }); this.draw(); }
  // 给后来的人补看：从新到旧，装满为止
  past() { const out = []; let room = 9000; for (const s of [...this.all.values()].reverse()) if (s !== this.cur && s.pts.length <= Math.min(room, 2000)) { room -= s.pts.length + (s.text?.length ?? 0) / 4; const { k: _k, n: _n, ...x } = this.#wrap(s, s.pts, 0); out.unshift({ ...x, by: s.by }); } return out; }
  clear() { this.all.clear(); this.dots.clear(); this.sheet = 1; this.use(null); this.draw(); }

  ink(s) { return s.c === '#26222a' ? s.pin?.sheet ? s.c : getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || s.c : s.c || this.h.color(s.by); }
  draw() { this.raf ??= requestAnimationFrame(() => { this.raf = null; this.#book(); this.#paper(); if (this.dots.size) this.draw(); }); }
  #fit(c, w, h) { const d = Math.min(devicePixelRatio || 1, 2), W = Math.round(w * d), H = Math.round(h * d); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round'; return g; }
  #book() {
    const r = this.h.reader(), box = this.page.getBoundingClientRect(), { c } = this.book, show = !!r && box.width > 0 && (this.all.size > 0 || !!this.tool || this.dots.size > 0); c.hidden = !show; if (!show) return;
    Object.assign(c.style, { left: box.x + 'px', top: box.y + 'px', width: box.width + 'px', height: box.height + 'px' }); this.#paint(this.#fit(c, box.width, box.height), box, false, r);
  }
  #paper() { if (!this.paper) return; const box = this.paper.c.getBoundingClientRect(); if (box.width) this.#paint(this.#fit(this.paper.c, box.width, box.height), box, true); }
  #paint(g, box, paper, r) {
    for (const s of this.all.values()) {
      if (!!s.pin.sheet !== paper || s.off || !s.pts.length) continue; const o = this.#spot(s); if (!o || !paper && (o.x < box.left - 900 || o.x > box.right + 900 || o.y < box.top - 900 || o.y > box.bottom + 900)) continue;
      if (!paper && !r.pdf && (o.x < box.left - 4 || o.x > box.right + 4)) continue; // 钉的字翻到别页去了
      this.stroke(g, s, o, box);
    }
    const now = performance.now(); for (const [id, d] of this.dots) {
      const old = now - d.at; if (old > 1800) { this.dots.delete(id); continue; } if (!!d.pin.sheet !== paper) continue; const o = this.#spot(d); if (!o) continue; const x = o.x - box.x + d.x * o.unit, y = o.y - box.y + d.y * o.unit; if (d.px == null) { const p = this.trail?.get(id); d.px = p ? p[0] : x; d.py = p ? p[1] : y; }
      d.px += (x - d.px) * .3; d.py += (y - d.py) * .3; (this.trail ??= new Map()).set(id, [d.px, d.py]); g.save(); g.globalAlpha = Math.min(1, (1800 - old) / 500); g.fillStyle = this.h.color(id); g.beginPath(); g.arc(d.px, d.py, 7, 0, 7); g.fill(); g.globalAlpha *= .22; g.beginPath(); g.arc(d.px, d.py, 15, 0, 7); g.fill(); g.globalAlpha /= .22; g.font = '900 13px "Noto Serif SC", serif'; g.fillText(this.h.name(id), d.px + 14, d.py - 9); g.restore();
    }
  }
  stroke(g, s, o, box) { strokeOn(g, s, o, box, this.ink(s), s === this.cur); }
  // 这一张白纸存成图片
  picture() { return this.paper ? drawSheet(this.all.values(), this.sheet, (id) => this.h.color(id)).toDataURL('image/png') : null; }
  // 这一笔现在看得见吗；看不见就翻过去
  sees(s) { const o = this.#spot(s), b = this.page.getBoundingClientRect(); return !!o && inside(b, o.x, o.y); }
  async goto(s) { const r = this.h.reader(); if (!r) return; await r.go(s.pin.cfi ? { cfi: s.pin.cfi } : { page: s.pin.page }); if (r.box) { const o = this.#spot(s), b = r.box.getBoundingClientRect(); if (o) r.box.scrollTop += o.y - b.top - b.height * .3; } this.draw(); }
}
