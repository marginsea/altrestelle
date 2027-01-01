// 读完一本，在扉页签个名。头一回自己写；以后按住墨点往右一拉，名字跟着写出来，日期落在旁边
import { artOf } from './arts.js';
import { settled, move } from './motion.js';
import { Lamp } from './lamp.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const PAD = [1000, 330]; // 签名都记在这么大的格子里，画的时候再缩放
const D = '〇一二三四五六七八九', num = (n) => n < 10 ? D[n] : n < 20 ? '十' + (n % 10 ? D[n % 10] : '') : D[Math.floor(n / 10)] + '十' + (n % 10 ? D[n % 10] : '');
export const dateOf = (t) => { const d = new Date(t); return `${[...String(d.getFullYear())].map((c) => D[c]).join('')}年${num(d.getMonth() + 1)}月${num(d.getDate())}日`; };
// 存进来的笔画先验一遍：都是数、不出格、不太长
export const cleanInk = (s) => { if (!Array.isArray(s)) return null; let n = 0; const out = []; for (const l of s.slice(0, 60)) { const pts = (Array.isArray(l) ? l : []).filter((p) => Array.isArray(p) && p.length >= 3 && p.every(Number.isFinite)).slice(0, 1500).map((p) => [clamp(Math.round(p[0]), 0, PAD[0]), clamp(Math.round(p[1]), 0, PAD[1]), Math.round(p[2] * 10) / 10]); n += pts.length; if (n > 6000) break; if (pts.length) out.push(pts); } return out.length ? out : null; };
const lengths = (s) => s.map((l) => l.reduce((a, p, i) => a + (i ? Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 6), 0));
// 画到第几成：慢处浓、快处细
export function drawInk(c, strokes, upto = 1, color = '#1f1c1c') {
  const g = c.getContext('2d'), k = c.width / PAD[0]; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); if (!strokes?.length) return; g.setTransform(k, 0, 0, k, 0, 0); g.strokeStyle = g.fillStyle = color; g.lineCap = g.lineJoin = 'round';
  const len = lengths(strokes); let left = len.reduce((a, b) => a + b, 0) * upto;
  for (const l of strokes) {
    if (left <= 0) break; if (l.length === 1) { g.beginPath(); g.arc(l[0][0], l[0][1], 4.6, 0, 7); g.fill(); left -= 6; continue; } left -= 6;
    let from = l[0], w = l[0][2]; for (let i = 1; i < l.length && left > 0; i++) { const a = l[i - 1], b = l[i], seg = Math.hypot(b[0] - a[0], b[1] - a[1]), f = Math.min(1, left / (seg || 1)), to = i === l.length - 1 || f < 1 ? [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; w += (b[2] - w) * .5; const end = l.length - i, tip = end < 5 ? .45 + .11 * end : 1; g.lineWidth = Math.max(1.6, w * tip); g.beginPath(); g.moveTo(from[0], from[1]); g.quadraticCurveTo(a[0], a[1], to[0], to[1]); g.stroke(); from = to; left -= seg; }
  }
}
// 裁掉四周的空白，好摆在别处
export function inkBox(strokes) { const xs = strokes.flat().map((p) => p[0]), ys = strokes.flat().map((p) => p[1]); return [Math.min(...xs) - 10, Math.min(...ys) - 10, Math.max(...xs) + 10, Math.max(...ys) + 10]; }
export function inkPic(strokes, high, color) {
  const [x0, y0, x1, y1] = inkBox(strokes), k = high / Math.max(90, y1 - y0) * 2, all = document.createElement('canvas'), c = make('canvas', { className: 'inkpic' }); all.width = PAD[0] * k; all.height = PAD[1] * k; drawInk(all, strokes, 1, color);
  c.width = (x1 - x0) * k; c.height = (y1 - y0) * k; c.style.width = c.width / 2 + 'px'; c.style.height = c.height / 2 + 'px'; c.getContext('2d').drawImage(all, -x0 * k, -y0 * k); return c;
}

export class Sign {
  // hooks：mine() 记着的签名；keep(笔画) 记住；done(b, signed) 签好了；fact(b) → 底下那行小字
  constructor(el, hooks) { this.el = el; this.h = hooks; el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') this.close(); }); el.addEventListener('click', (e) => { if (e.target === el) this.close(); }); this.lamp = new Lamp(el, () => this.aim(), () => { const r = this.leaf.getBoundingClientRect(); return [Math.min(innerWidth - 46, r.right - 24), Math.max(44, r.top * .5)]; }); }
  // 灯照哪儿：拉的时候跟着墨点，写的时候跟着笔，签好了照住名字和日期
  aim() {
    if (!this.line?.isConnected) return null; const r = this.line.getBoundingClientRect(), w = r.width, k = this.line.className.slice(6); if (!w) return null;
    if (k === 'done') return { x: r.left + w * .5, y: r.bottom - r.height * .1, rx: w * .62, ry: r.height * .82 };
    if (k === 'slide') return { x: r.left + 11 + (this.at ?? 0) * (w - 22), y: r.bottom - r.height * .3, rx: w * .34, ry: r.height * .6 };
    return { x: this.pen ? this.pen[0] : r.left + w / 2, y: this.pen ? this.pen[1] : r.bottom - r.height * .36, rx: w * (this.pen ? .36 : .5), ry: r.height * .66 };
  }
  get on() { return !this.el.hidden; }
  open(b) {
    this.b = b; const a = artOf(b), done = b.signed; this.el.style.setProperty('--art', `url(${a.url})`);
    this.pad = make('canvas', { width: PAD[0] * 2, height: PAD[1] * 2, ariaLabel: '签名的地方' }); this.hint = make('span', { className: 'shint' }); this.dot = make('button', { className: 'nib', ariaLabel: '签上' }); this.date = make('p', { className: 'sdate' }); this.fact = make('small'); this.acts = make('div', { className: 'sacts' });
    this.line = make('div', { className: 'sline' }, this.pad, this.hint, this.dot);
    this.leaf = make('div', { className: 'flyleaf' }, make('div', { className: 'endpaper' }), make('div', { className: 'fly' }, make('div', { className: 'stitle' }, make('h2', { textContent: b.title, className: b.title.length > 12 ? 'long' : '' }), make('p', { textContent: b.author || '' })), this.line, make('div', { className: 'slow' }, this.fact, this.date)));
    this.el.replaceChildren(this.leaf, this.acts); this.el.hidden = false; move(this.el, [{ opacity: 0 }, { opacity: 1 }], 260); move(this.leaf, [{ transform: 'translateY(26px)' }, { transform: 'none' }], 460);
    if (done) this.show(done); else if (this.h.mine()) this.slide(); else this.write();
  }
  async close() { if (this.el.hidden || this.going) return; this.going = true; this.lamp.off(); await settled(move(this.el, [{ opacity: 1 }, { opacity: 0 }], 200, { fill: 'forwards' }), 200); this.el.getAnimations().forEach((a) => a.cancel()); this.going = false; this.lamp.drop(); this.el.hidden = true; this.el.replaceChildren(); this.b = null; }
  buttons(...l) { this.acts.replaceChildren(...l.map(([t, f, solid]) => make('button', { textContent: t, className: solid ? 'solid' : '', onclick: f }))); }
  mode(k) { this.line.className = 'sline ' + k; this.dot.hidden = k !== 'slide'; this.date.textContent = this.fact.textContent = ''; }
  // 签好了的样子
  show(s, fresh) {
    this.mode('done'); fresh ? this.lamp.bow() : this.lamp.off(); this.hint.textContent = ''; drawInk(this.pad, s.ink); this.date.textContent = dateOf(s.at); this.fact.textContent = s.fact || ''; if (fresh) { move(this.date, [{ opacity: 0, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }], 700); move(this.fact, [{ opacity: 0 }, { opacity: .8 }], 700, { delay: 260, fill: 'backwards' }); }
    this.buttons(['合上', () => this.close(), true], ['重签', () => this.h.mine() ? this.slide() : this.write()], ...(this.h.poem?.(this.b) ? [[this.b.poem ? '看那首诗' : '拼一首诗', () => { const b = this.b; this.close().then(() => this.h.verse(b)); }]] : []));
  }
  finish(ink) { const s = { at: this.b.signed?.at ?? Date.now(), ink, fact: this.h.fact(this.b) }; this.h.done(this.b, s); this.b = { ...this.b, signed: s }; this.show(s, true); }
  // 往右一拉
  slide() {
    const ink = this.h.mine(); this.mode('slide'); this.at = 0; this.lamp.on(); this.hint.textContent = '按住墨点，往右拉'; drawInk(this.pad, null); const w = () => this.line.clientWidth - 22; let at = 0, over = false;
    const put = (v) => { at = this.at = clamp(v, 0, 1); this.dot.style.transform = `translateX(${at * w()}px)`; this.hint.style.opacity = Math.max(0, 1 - at * 5); drawInk(this.pad, ink, at); };
    const run = (to, ms, then) => { const a = at, t0 = performance.now(), go = () => { if (!this.on || this.line.className !== 'sline slide') return; const t = Math.min(1, (performance.now() - t0) / ms); put(a + (to - a) * (t * t * (3 - 2 * t))); t < 1 ? requestAnimationFrame(go) : then?.(); }; go(); }, end = () => { if (over) return; over = true; run(1, Math.max(120, (1 - at) * 1500), () => this.finish(ink)); };
    put(0); this.dot.onclick = (e) => { if (!e.detail) end(); };
    this.dot.onpointerdown = (e) => {
      if (e.button || over) return; e.preventDefault(); this.dot.setPointerCapture(e.pointerId); const x0 = e.clientX - at * w(); this.dot.classList.add('on');
      this.dot.onpointermove = (m) => { put((m.clientX - x0) / w()); if (at >= .985) up(); }; const up = () => { this.dot.onpointermove = this.dot.onpointerup = this.dot.onpointercancel = null; this.dot.classList.remove('on'); at > .55 ? end() : run(0, 320); }; this.dot.onpointerup = this.dot.onpointercancel = up;
    };
    this.buttons([this.b.signed ? '不改了' : '不签了', () => this.b.signed ? this.show(this.b.signed) : this.close()], ['换个签名', () => this.write()]); this.dot.focus({ preventScroll: true });
  }
  // 自己写
  write() {
    this.mode('write'); this.pen = null; this.lamp.on(); this.hint.textContent = '按住鼠标或触控板，在这里签名'; this.hint.style.opacity = 1; const s = []; drawInk(this.pad, null); const c = this.pad;
    const tell = () => { this.hint.style.opacity = s.length ? 0 : 1; this.buttons(['就用这个', () => { const ink = cleanInk(s); if (!ink) return; this.h.keep(ink); this.finish(ink); }, true], ['重写', () => { s.length = 0; drawInk(c, null); this.pen = null; tell(); }], ['不签了', () => this.b.signed ? this.show(this.b.signed) : this.close()]); this.acts.firstChild.disabled = !s.length; };
    const at = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * PAD[0], (e.clientY - r.top) / r.height * PAD[1]]; };
    c.onpointerdown = (e) => {
      if (e.button || this.line.className !== 'sline write') return; e.preventDefault(); c.setPointerCapture(e.pointerId); this.pen = [e.clientX, e.clientY]; const l = [[...at(e), 7]]; s.push(l); let t = e.timeStamp, w = 7; drawInk(c, s);
      c.onpointermove = (m) => { this.pen = [m.clientX, m.clientY]; for (const q of m.getCoalescedEvents?.().length ? m.getCoalescedEvents() : [m]) { const [x, y] = at(q), a = l.at(-1), d = Math.hypot(x - a[0], y - a[1]); if (d < 2.4) continue; const v = d / Math.max(1, q.timeStamp - t); t = q.timeStamp; w += (clamp(9.6 - v * 2.3, 2.6, 9.6) - w) * .32; l.push([x, y, w]); } drawInk(c, s); };
      c.onpointerup = c.onpointercancel = () => { c.onpointermove = c.onpointerup = c.onpointercancel = null; tell(); };
    };
    tell();
  }
}
