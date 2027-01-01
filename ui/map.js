// 导图：书 → 章 → 卡片，跟着摘录自己长，自动排。画布（board.js）用同一套拖、看、撤销、存，改掉节点和线。
// 节点三种：摘录（真卡片）、自己的想法（手写体）、书和章（宋体粗字）
import { face } from './cards.js';
import { oreKey } from './ores.js';
import { ARTS } from './arts.js';
import { tree, under, place, grow, outline, titleOf } from './flow.js';
export const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export const uid = () => crypto.randomUUID().slice(0, 13), GAP = 72;
export const WORDS = ['所以', '因为', '但是', '反驳', '例如'], TONES = { '': '纸', rose: '藕', mist: '青灰', ivory: '牙', dark: '墨' };
const snapshot = (m) => JSON.stringify({ kind: m.kind, dir: m.dir, slim: m.slim, nodes: m.nodes, links: m.links, seen: m.seen, groups: m.groups ?? [] });

export class MapCanvas {
  get label() { return '导图'; }
  title(m) { return titleOf(m); }
  // hooks: ex(id) 摘录；all(书) 排好序的摘录；book(id)；save、drop、keepNote；jump(节点)；lit(节点,开)；menu(按钮,事)；shot、text；full(开)；maps()；say(话,撤销)
  constructor(el, hooks) {
    this.el = el; this.h = hooks; this.m = null; this.sel = new Set(); this.line = null; this.at = new Map(); this.size = new Map(); this.els = new Map(); this.wires = new Map(); this.past = []; this.next = [];
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.world = make('div', { className: 'world' }); this.world.append(this.svg); this.stage = make('div', { className: 'mboard', tabIndex: 0, ariaLabel: this.label }, this.world);
    if (hooks.flat) { el.append(this.stage); return; }
    this.bar = make('div', { className: 'mbar' }); this.strip = make('div', { className: 'mstrip' }); this.list = make('div', { className: 'mlist', hidden: true }); this.none = make('div', { className: 'mnone', hidden: true }); el.append(this.stage, this.bar, this.strip, this.list, this.none);
    const s = this.stage; s.onpointerdown = (e) => this._down(e); s.onkeydown = (e) => this._key(e); s.addEventListener('wheel', (e) => this._wheel(e), { passive: false });
    s.onpointerover = (e) => { const n = this._node(e.target.closest('.mn')?.dataset.id); if (n !== this.over) { if (this.over) hooks.lit?.(this.over, false); this.over = n; if (n) hooks.lit?.(n, true); } }; s.onpointerleave = () => { if (this.over) hooks.lit?.(this.over, false); this.over = null; };
    s.addEventListener('paste', (e) => { if (this.editing) return; const t = e.clipboardData?.getData('text/plain')?.trim(); if (t && this.m) { e.preventDefault(); this.add({ t: t.slice(0, 4000) }); } });
    el.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('text/reader-ex')) { e.preventDefault(); e.stopPropagation(); } });
    el.addEventListener('drop', (e) => { const id = e.dataTransfer?.getData('text/reader-ex'); if (!id) return; e.preventDefault(); e.stopPropagation(); document.body.classList.remove('over'); const p = this._pt(e), to = this._hit(p); if (!this.m) this.create(); this.addEx(id, to ? null : p, to?.id); });
    document.addEventListener('pointerdown', (e) => { if (!this.list.hidden && !e.target.closest('.mlist, .mname')) this.list.hidden = true; }, true);
    new ResizeObserver(() => { if (this.m && !this.shown && this.stage.clientWidth) this.open(this.m); }).observe(this.stage);
  }

  // ---- 哪一张 ----
  // 翻开一本书：有就接着上次那张；没有但有摘录，直接长一张出来
  begin(bookId) {
    this.close(); this.bookId = bookId; const mine = this.h.maps().filter((m) => m.bookId === bookId).sort((a, b) => b.updated - a.updated);
    if (mine[0]) return this.open(mine[0]); if (this.h.all(bookId).length) return this.create();
    this.empty();
  }
  empty() { this.close(); this.none.hidden = false; this.none.replaceChildren(make('div', {}, make('button', { className: 'solid', textContent: '自己起头', onclick: () => { this.create(); this.fresh(); } }))); this.drawBar(); }
  create(auto = true) { this.open({ id: uid(), what: 'map', bookId: this.bookId, name: '', kind: 'flow', dir: 'r', auto, slim: auto && this.h.all(this.bookId).length > 14, nodes: [], links: [], seen: [] }); this.save(); }
  open(m) {
    if (this.m && this.m !== m) this.close(); this.none.hidden = true; this.list.hidden = true; this.m = m; m.seen ??= []; this.shown = !!this.stage.clientWidth; this.past = []; this.next = []; this.sel.clear(); this.line = null;
    if (m.auto) grow(m, this.h.all(m.bookId), this.h.book(m.bookId)?.title ?? '', (i) => !!this.h.ex(i), uid);
    this.last = snapshot(m); this.draw(); if (this.shown) m.view ? this._look(m.view) : this.fit(); this.drawBar(); this.drawStrip();
  }
  close() { this.finish(); this.flush(); this.m = null; this.shown = false; this.svg.replaceChildren(); this.world.replaceChildren(this.svg); this.els.clear(); this.wires.clear(); this.sel.clear(); this.line = null; if (this.strip) this.strip.replaceChildren(); }
  // 摘录有了变化：新的长进来，改过的重画
  sync() {
    if (this.wait) return; this.wait = requestAnimationFrame(() => { this.wait = 0; const n = !this.m && !this.none?.hidden && this.stage.clientWidth && this.bookId && this.h.all(this.bookId).length; if (n) return this.create(); if (!this.m) return;
      if (this.m.auto && grow(this.m, this.h.all(this.m.bookId), this.h.book(this.m.bookId)?.title ?? '', (i) => !!this.h.ex(i), uid)) { this.last = snapshot(this.m); this.save(); } this.draw(); this.drawStrip(); });
  }
  save() { clearTimeout(this.t); this.t = setTimeout(() => this.flush(), 400); }
  flush() { if (!this.t || !this.m) return; clearTimeout(this.t); this.t = 0; for (const n of this.m.nodes) { const x = n.ex && this.h.ex(n.ex); if (x) Object.assign(n, { q: x.quote, note: x.note || '', b: x.bookId, title: x.title, author: x.author, ch: x.chapter, loc: x.loc, art: x.art, plate: x.plate }); } this.h.save(this.m); }
  // 一件事做完：和上一步不同才记进撤销
  commit() { const s = snapshot(this.m); if (s !== this.last) { this.past.push(this.last); if (this.past.length > 80) this.past.shift(); this.next = []; this.last = s; } this.draw(); this.drawStrip(); this.drawBar(); this.save(); }
  undo(back = true) { const from = back ? this.past : this.next, to = back ? this.next : this.past; this.finish(); const s = from.pop(); if (!s) return; to.push(this.last); this.last = s; Object.assign(this.m, JSON.parse(s)); this.sel.clear(); this.line = null; this.draw(); this.drawStrip(); this.drawBar(); this.save(); this.sync(); }

  // ---- 画 ----
  _node(id) { return id && this.m?.nodes.find((n) => n.id === id); }
  xOf(n) { return this.h.ex(n.ex) ?? { id: n.ex, quote: n.q ?? '', note: n.note, title: n.title ?? '', author: n.author, chapter: n.ch, art: n.art, plate: n.plate, bookId: n.b, created: this.m.created }; }
  slimOf(n) { return n.slim ?? this.m.slim ?? false; }
  _shell(n) { let e = this.els.get(n.id); if (!e) { e = make('div', { className: 'mn' }); e.dataset.id = n.id; this.els.set(n.id, e); this.world.append(e); e.append(make('div', { className: 'in' }), make('button', { className: 'knob', tabIndex: -1, title: '拉出一条线' }), make('button', { className: 'fold', tabIndex: -1 })); } return e; }
  _fill(n) {
    let e; const x = n.ex && this.xOf(n), key = JSON.stringify([n.ex, n.tone, n.g, this.slimOf(n), x && [oreKey(x), x.quote, x.art, x.plate, x.title, x.author, x.chapter]]);
    e = this._shell(n);
    if (e._k !== key) {
      e._k = key; e.classList.remove('ex', 'slim', 'g', 'root', 'mine', ...Object.keys(TONES).filter(Boolean)); e.classList.add(n.ex ? 'ex' : n.g ? 'g' : 'mine'); if (n.g === 'book') e.classList.add('root'); if (n.tone) e.classList.add(n.tone);
      const words = make('div', { className: 'words' }), box = e.firstChild; e._w = words;
      if (!n.ex) box.replaceChildren(words);
      else if (this.slimOf(n)) { e.classList.add('slim'); const a = Object.assign(make('div', { className: 'bit' })), art = face({ ...x, note: '', theirs: '' }, 'pic'); a.style.cssText = art.style.cssText; a.append(make('p', { textContent: x.quote })); a.title = x.quote; box.replaceChildren(a, words); }
      else box.replaceChildren(face({ ...x, note: '', theirs: '' }), words);
    }
    const t = n.ex ? [x.theirs, x.note].filter(Boolean).join('\n') : n.t ?? ''; if (this.editing !== n && e._w.textContent !== t) e._w.textContent = t;
    return e;
  }
  get shape() { return this._t ?? tree(this.m.nodes, this.m.links); }
  hidden() { const h = new Set(), { kids } = this.shape; for (const n of this.m.nodes) if (n.fold) for (const i of under(n.id, kids).slice(1)) h.add(i); return h; }
  draw(quick) {
    const m = this.m; if (!m) return; this._t = null; this._t = tree(m.nodes, m.links); const hide = this.hidden(), live = new Set(m.nodes.map((n) => n.id));
    for (const [id, e] of this.els) if (!live.has(id)) { e.remove(); this.els.delete(id); this.size.delete(id); this.at.delete(id); }
    for (const n of m.nodes) { const e = this._fill(n), k = this._t.kids.get(n.id).length, f = e.lastChild; e.hidden = hide.has(n.id); e.classList.toggle('on', this.sel.has(n.id)); f.hidden = !k; f.textContent = n.fold ? under(n.id, this._t.kids).length - 1 : ''; f.title = n.fold ? '展开' : '收起来'; f.classList.toggle('shut', !!n.fold); }
    this.see = m.nodes.filter((n) => !hide.has(n.id)); this.ties = m.links.filter((l) => !hide.has(l.a) && !hide.has(l.b));
    for (const n of this.see) { const e = this.els.get(n.id); this.size.set(n.id, { w: e.offsetWidth, h: e.offsetHeight }); }
    const auto = m.kind === 'flow' || m.nodes.some((n) => n.x == null) ? place(this.see, this.ties, this.size, m.dir, this.ties.some((l) => l.t) ? GAP + 34 : GAP) : null;
    if (m.kind === 'flow') this.at = auto;
    else { // 还没有位置的：照自动排的样子挂在上级旁边，压着别人就往下让
      const by = new Map(m.nodes.map((n) => [n.id, n])), blank = !m.nodes.some((n) => n.x != null);
      for (const i of [...this._t.order]) { const n = by.get(i); if (n.x != null || !auto.has(i)) continue; const p = auto.get(i), up = by.get(this._t.parent.get(i)?.a), q = up && auto.get(up.id); n.x = up?.x != null && q ? up.x + p.x - q.x : p.x; n.y = up?.y != null && q ? up.y + p.y - q.y : p.y; if (!blank) this._clear(n); }
      this.at = new Map(m.nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
    }
    this.stage.classList.toggle('free', m.kind === 'free'); this.stage.classList.toggle('down', m.dir === 'c' && m.kind === 'flow'); this._put(quick);
  }
  _clear(n) { const s = this.size.get(n.id) ?? { w: 220, h: 60 }; for (let k = 0; k < 400; k++) { const o = this.m.nodes.find((o) => { const z = this.size.get(o.id); return o !== n && o.x != null && z && !this.els.get(o.id)?.hidden && n.x < o.x + z.w + 14 && o.x < n.x + s.w + 14 && n.y < o.y + z.h + 14 && o.y < n.y + s.h + 14; }); if (!o) return; n.y = o.y + this.size.get(o.id).h + 16; } }
  _put(quick) {
    this.world.classList.toggle('quick', !!quick); for (const n of this.see) { const p = this.at.get(n.id); this.els.get(n.id).style.transform = `translate(${p.x}px, ${p.y}px)`; }
    const live = new Set(this.ties.map((l) => l.id)); for (const [id, w] of this.wires) if (!live.has(id)) { w.g.remove(); w.tag.remove(); this.wires.delete(id); }
    for (const l of this.ties) {
      let w = this.wires.get(l.id); if (!w) { const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'), p = () => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); g.append(e); return e; }; w = { g, fat: p(), thin: p(), tip: p(), tag: make('span', { className: 'tag' }) }; w.fat.classList.add('fat'); w.tip.classList.add('tip'); g.dataset.line = w.tag.dataset.line = l.id; this.svg.append(g); this.world.append(w.tag); this.wires.set(l.id, w); }
      const r = this._route(l.a, l.b, null, l); w.fat.setAttribute('d', r.d); w.thin.style.d = `path("${r.d}")`; w.tip.style.d = `path("${r.tip}")`; w.tag.textContent = l.t ?? ''; w.tag.hidden = !l.t; w.tag.style.transform = `translate(${r.x}px, ${r.y}px) translate(-50%, -50%)`;
      for (const e of [w.g, w.tag]) { e.classList.toggle('on', this.line === l.id); e.classList.toggle('no', l.t === '反驳'); }
    }
  }
  _box(id) { const p = this.at.get(id), s = this.size.get(id) ?? { w: 0, h: 0 }; return { ...p, ...s, cx: p.x + s.w / 2, cy: p.y + s.h / 2 }; }
  _route(a, b, end) {
    const A = this._box(a), B = end ? { x: end.x, y: end.y, w: 0, h: 0, cx: end.x, cy: end.y } : this._box(b), row = this.m.dir !== 'c', tip = (x, y, dx, dy) => `M${x} ${y} L${x - dx * 8 - dy * 4} ${y - dy * 8 - dx * 4} L${x - dx * 8 + dy * 4} ${y - dy * 8 + dx * 4} Z`;
    if (this.m.kind === 'flow' && !end && (row ? B.x >= A.x + A.w : B.y >= A.y + A.h)) { // 直角折线，拐在下一级跟前
      const gap = this.ties.some((l) => l.t) ? GAP + 34 : GAP;
      if (row) { const m = B.x - gap + 20; return { d: `M${A.x + A.w} ${A.cy} L${m} ${A.cy} L${m} ${B.cy} L${B.x - 2} ${B.cy}`, tip: tip(B.x - 2, B.cy, 1, 0), x: (m + B.x) / 2, y: B.cy }; }
      const m = B.y - gap + 20; return { d: `M${A.cx} ${A.y + A.h} L${A.cx} ${m} L${B.cx} ${m} L${B.cx} ${B.y - 2}`, tip: tip(B.cx, B.y - 2, 0, 1), x: B.cx, y: (m + B.y) / 2 };
    }
    const dx = B.cx - A.cx, dy = B.cy - A.cy, gx = Math.abs(dx) - (A.w + B.w) / 2, gy = Math.abs(dy) - (A.h + B.h) / 2, side = gx > 24 || gx > gy, s = Math.sign(side ? dx : dy) || 1;
    const p = side ? [A.cx + s * A.w / 2, A.cy] : [A.cx, A.cy + s * A.h / 2], q = side ? [B.cx - s * (B.w / 2 + 2), B.cy] : [B.cx, B.cy - s * (B.h / 2 + 2)], k = Math.max(24, Math.abs(side ? q[0] - p[0] : q[1] - p[1]) / 2), c = side ? [p[0] + s * k, p[1], q[0] - s * k, q[1]] : [p[0], p[1] + s * k, q[0], q[1] - s * k];
    return { d: `M${p[0]} ${p[1]} C${c[0]} ${c[1]} ${c[2]} ${c[3]} ${q[0]} ${q[1]}`, tip: side ? tip(q[0], q[1], s, 0) : tip(q[0], q[1], 0, s), x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2 };
  }

  // ---- 看 ----
  _look(v) { this.view = v; this.world.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.z})`; if (this.m) { this.m.view = v; if (!this.h.flat) { clearTimeout(this.vt); this.vt = setTimeout(() => this.save(), 600); } } }
  bounds(list = this.see) { const b = list.map((n) => this._box(n.id)); if (!b.length) return null; const x = Math.min(...b.map((r) => r.x)), y = Math.min(...b.map((r) => r.y)); return { x, y, w: Math.max(...b.map((r) => r.x + r.w)) - x, h: Math.max(...b.map((r) => r.y + r.h)) - y }; }
  _glide() { this.world.classList.add('glide'); clearTimeout(this.gt); this.gt = setTimeout(() => this.world.classList.remove('glide'), 420); }
  // 看全：太长的图不硬缩成芝麻，从开头看起
  fit(all) { const b = this.bounds(), W = this.stage.clientWidth, H = this.stage.clientHeight; if (!b || !W) return this._look({ x: W / 2 || 0, y: H / 2 || 0, z: 1 }); const w = W - 70, h = H - 130, z = Math.min(1, Math.max(all ? .08 : .5, Math.min(w / b.w, h / b.h))); this._glide(); this._look({ z, x: b.w * z <= w + 1 ? (W - b.w * z) / 2 - b.x * z : 35 - b.x * z, y: b.h * z <= h + 1 ? 58 + (h - b.h * z) / 2 - b.y * z : this.m.kind === 'flow' && this.m.dir === 'r' && this.see[0] ? H / 2 - this._box(this.see[0].id).cy * z : 62 - b.y * z }); }
  show(id) { const b = this._box(id), { x, y, z } = this.view, W = this.stage.clientWidth, H = this.stage.clientHeight, l = b.x * z + x, t = b.y * z + y, r = l + b.w * z, d = t + b.h * z; const dx = l < 20 ? 20 - l : r > W - 20 ? Math.max(20 - l, W - 20 - r) : 0, dy = t < 54 ? 54 - t : d > H - 66 ? Math.max(54 - t, H - 66 - d) : 0; if (dx || dy) { this._glide(); this._look({ x: x + dx, y: y + dy, z }); } }
  zoom(k, cx = this.stage.clientWidth / 2, cy = this.stage.clientHeight / 2) { const v = this.view, z = Math.min(2.4, Math.max(.08, v.z * k)); this._look({ z, x: cx - (cx - v.x) * z / v.z, y: cy - (cy - v.y) * z / v.z }); }
  _wheel(e) { if (!this.m) return; e.preventDefault(); const r = this.stage.getBoundingClientRect(); if (e.ctrlKey || e.metaKey) this.zoom(Math.exp(-e.deltaY * .01), e.clientX - r.x, e.clientY - r.y); else this._look({ ...this.view, x: this.view.x - e.deltaX, y: this.view.y - e.deltaY }); }
  _pt(e) { const r = this.stage.getBoundingClientRect(), v = this.view ?? { x: 0, y: 0, z: 1 }; return { x: (e.clientX - r.x - v.x) / v.z, y: (e.clientY - r.y - v.y) / v.z }; }
  _hit(p, skip) { return this.m && [...this.see].reverse().find((n) => { const b = this._box(n.id); return !skip?.has(n.id) && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h; }); }

  // ---- 改 ----
  pick(ids, line = null) { this.sel = new Set(ids); this.line = line; for (const [id, e] of this.els) e.classList.toggle('on', this.sel.has(id)); for (const [id, w] of this.wires) for (const e of [w.g, w.tag]) e.classList.toggle('on', id === line); this.drawStrip(); }
  get one() { return this.sel.size === 1 ? this._node([...this.sel][0]) : null; }
  link(a, b, t) { if (a === b || this.m.links.some((l) => l.a === a && l.b === b)) return null; const l = { id: uid(), a, b, ...(t ? { t } : {}) }; this.m.links.push(l); return l; }
  // at 给了就放那儿；没给，自由画布找眼前的空处
  add(n, at, up) {
    n = { id: uid(), ...n }; this.m.nodes.push(n); if (up) this.link(up, n.id);
    if (this.m.kind === 'free') { if (at) { n.x = Math.round(at.x); n.y = Math.round(at.y); } else if (!up) { const v = this.view, W = this.stage.clientWidth, H = this.stage.clientHeight; n.x = Math.round((W / 2 - v.x) / v.z - 110); n.y = Math.round((H / 3 - v.y) / v.z); this._fill(n); this.size.set(n.id, { w: this.els.get(n.id).offsetWidth, h: this.els.get(n.id).offsetHeight }); this._clear(n); } }
    this.commit(); return n;
  }
  addEx(id, at, up) {
    const had = this.m.nodes.find((n) => n.ex === id); if (had && !up) { if (at && this.m.kind === 'free') { had.x = Math.round(at.x); had.y = Math.round(at.y); this.commit(); } for (let p = this.shape.parent.get(had.id); p; p = this.shape.parent.get(p.a)) delete this._node(p.a).fold; this.draw(); this.pick([had.id]); this.show(had.id); return had; }
    if (had) { this.move(had.id, up); this.commit(); return had; } if (!this.m.seen.includes(id)) this.m.seen.push(id); const n = this.add({ ex: id }, at, up); this.show(n.id); return n;
  }
  fresh() { const n = this.add({ t: '' }); if (this.m.nodes.length === 1) this.fit(); this.pick([n.id]); this.edit(n); }
  child(up, at) { const n = this.add({ t: '' }, at, up?.id); if (up) delete up.fold; this.draw(); this.pick([n.id]); this.show(n.id); this.edit(n); }
  sibling(n) { const l = this.shape.parent.get(n.id); if (!l) return this.child(null, this.m.kind === 'free' ? { x: n.x, y: n.y + this.size.get(n.id).h + 20 } : null); const e = { id: uid(), t: '' }, i = this.m.links.indexOf(l); this.m.nodes.push(e); this.m.links.splice(i + 1, 0, { id: uid(), a: l.a, b: e.id }); if (this.m.kind === 'free') { e.x = n.x; e.y = n.y + this.size.get(n.id).h + 16; this.draw(true); this._clear(e); } this.commit(); this.pick([e.id]); this.show(e.id); this.edit(e); }
  // 整支挪到另一个节点底下；不许挂到自己的后代上
  move(id, up) { if (id === up || under(id, this.shape.kids).includes(up)) return false; const l = this.shape.parent.get(id); if (l) this.m.links.splice(this.m.links.indexOf(l), 1); this.link(up, id, l?.t); this._t = tree(this.m.nodes, this.m.links); return true; }
  // 去掉一个节点，底下的接到它的上级，不跟着没
  remove() {
    if (this.line) { this.m.links = this.m.links.filter((l) => l.id !== this.line); this.line = null; return this.commit(); } if (!this.sel.size) return; let to = null;
    for (const id of this.sel) { const { parent, kids } = tree(this.m.nodes, this.m.links), up = parent.get(id)?.a; to = up; const i = this.m.links.indexOf(parent.get(id)), k = up ? kids.get(id).filter((c) => !this.m.links.some((l) => l.a === up && l.b === c)).map((c) => ({ id: uid(), a: up, b: c })) : []; if (i >= 0) this.m.links.splice(i, 1, ...k); this.m.nodes = this.m.nodes.filter((n) => n.id !== id); this.m.links = this.m.links.filter((l) => l.a !== id && l.b !== id); }
    this.sel = new Set(to && this._node(to) ? [to] : []); this.commit(); this.stage.focus({ preventScroll: true });
  }
  edit(n) {
    this.finish(); const e = this.els.get(n.id); if (!e) return; if (n.ex && !this.h.ex(n.ex)) return; const w = e._w; this.editing = n; e.classList.add('edit'); if (n.ex) w.textContent = this.h.ex(n.ex).note || ''; w.contentEditable = 'plaintext-only'; w.focus({ preventScroll: true }); const r = document.createRange(); r.selectNodeContents(w); const s = getSelection(); s.removeAllRanges(); s.addRange(r); if (w.textContent) s.collapseToEnd();
    w.oninput = () => { if (!n.ex) n.t = w.innerText.replace(/\n$/, ''); this.draw(true); if (!n.ex) this.save(); }; w.onblur = () => { if (this.editing === n) this.finish(); }; this.draw(true); this.drawStrip();
  }
  // 写完。一个字没写的新节点就不留
  finish() {
    const n = this.editing; if (!n) return; const e = this.els.get(n.id), w = e._w, t = w.innerText.replace(/\s+$/, ''); this.editing = null; w.oninput = w.onblur = null; w.contentEditable = 'false'; e.classList.remove('edit'); getSelection().removeAllRanges();
    if (n.ex) { if (t !== (this.h.ex(n.ex)?.note || '')) this.h.keepNote(n.ex, t); } else { n.t = t; if (!t && this._blank(n)) { const up = this.shape.parent.get(n.id)?.a; this.m.nodes = this.m.nodes.filter((o) => o !== n); this.m.links = this.m.links.filter((l) => l.b !== n.id); this.sel = new Set(up ? [up] : []); if (this.past.at(-1) === snapshot(this.m)) this.last = this.past.pop(); } }
    this.commit(); if (this._node(n.id) && this.shown) this.show(n.id);
  }
  _blank(n) { return !n.g && !this.m.links.some((l) => l.a === n.id); }
  name(l) { const w = this.wires.get(l.id), i = make('input', { className: 'tagin', value: l.t ?? '', placeholder: '写关系', ariaLabel: '写关系' }), r = this._route(l.a, l.b, null, l); i.style.transform = `translate(${r.x}px, ${r.y}px) translate(-50%, -50%)`; w.tag.hidden = true; this.world.append(i); i.focus({ preventScroll: true }); i.select(); let done; const end = (ok) => { if (done) return; done = 1; i.remove(); if (ok) { l.t = i.value.trim() || undefined; } this.commit(); this.stage.focus({ preventScroll: true }); }; i.onblur = () => end(true); i.onkeydown = (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); }; i.onpointerdown = (e) => e.stopPropagation(); }

  // ---- 手 ----
  _down(e) {
    if (!this.m || e.button || e.target.closest('.tagin, .mn .in :is(button, select)')) return; const t = e.target, n = this._grab(t); if (this.editing && this.editing === n && t.closest('.words, .th')) return;
    e.preventDefault(); this.finish(); this.list.hidden = true; this.stage.focus({ preventScroll: true }); if (n && !this._node(n.id)) return;
    if (t.closest('.fold')) { n.fold = !n.fold || undefined; return this.commit(); }
    const line = t.closest('[data-line]')?.dataset.line, start = this._pt(e), v0 = this.view, sx = e.clientX, sy = e.clientY; let moved = false, mode = t.closest('.knob') ? 'wire' : n ? 'node' : e.shiftKey ? 'box' : 'pan', to = null, ghost, was;
    if (mode === 'node' && !this.sel.has(n.id) && !e.shiftKey) this.pick([n.id]);
    const set = mode === 'node' ? new Set((this.sel.has(n.id) ? [...this.sel] : [n.id]).flatMap((i) => this._with(i))) : null; this.stage.setPointerCapture(e.pointerId);
    this.stage.onpointermove = (q) => {
      if (!moved) { if (Math.hypot(q.clientX - sx, q.clientY - sy) < 4) return; moved = true; this.held = set; was = new Map([...this.at].map(([k, p]) => [k, { ...p }])); if (set) for (const i of set) this.els.get(i)?.classList.add('lift'); }
      const p = this._pt(q), dx = p.x - start.x, dy = p.y - start.y;
      if (mode === 'pan') return this._look({ ...v0, x: v0.x + q.clientX - sx, y: v0.y + q.clientY - sy });
      if (mode === 'box') { ghost ??= this.world.appendChild(make('div', { className: 'lasso' })); const b = { x: Math.min(p.x, start.x), y: Math.min(p.y, start.y), w: Math.abs(dx), h: Math.abs(dy) }; ghost.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`; return this.pick(this.see.filter((o) => { const r = this._box(o.id); return r.x < b.x + b.w && b.x < r.x + r.w && r.y < b.y + b.h && b.y < r.y + r.h; }).map((o) => o.id)); }
      const hot = mode === 'wire' ? this._hit(p, new Set([n.id])) : this._onto(p, set); if (hot !== to) { this.els.get(to?.id)?.classList.remove('hot'); this.els.get(hot?.id)?.classList.add('hot'); to = hot; }
      if (mode === 'wire') { if (!ghost) { ghost = document.createElementNS('http://www.w3.org/2000/svg', 'path'); ghost.classList.add('new'); this.svg.append(ghost); } return ghost.setAttribute('d', this._route(n.id, null, p).d); }
      for (const i of set) { const o = was.get(i); if (o) this.at.set(i, { x: Math.round(o.x + dx), y: Math.round(o.y + dy) }); } this._put(true);
    };
    this.stage.onpointerup = this.stage.onpointercancel = (u) => {
      this.stage.onpointermove = this.stage.onpointerup = this.stage.onpointercancel = null; this.held = null; ghost?.remove(); this.els.get(to?.id)?.classList.remove('hot'); if (set) for (const i of set) this.els.get(i)?.classList.remove('lift');
      if (u.type === 'pointercancel') return this.draw();
      if (!moved) return this._click(e, n, line, start); if (mode === 'pan' || mode === 'box') return;
      if (mode === 'wire') return this._wired(n, to, this._pt(u), u);
      if (to) return this._into(to);
      if (this.m.kind === 'free') { for (const i of set) { const o = this._node(i), p = this.at.get(i); if (o && p) { o.x = p.x; o.y = p.y; } } this._dropped(set); return this.commit(); }
      this._reorder(n); this.commit();
    };
  }
  _reorder(n) {
    // 在同级里换先后：按松手的位置重排
    const k = this.m.dir === 'c' ? 'x' : 'y', key = (id) => { const s = this.size.get(id); return this.at.get(id)[k] + (k === 'y' ? s.h : s.w) / 2; }, up = this.shape.parent.get(n.id)?.a, L = this.m.links;
    if (up) { const at = L.map((l, i) => l.a === up && this.shape.parent.get(l.b) === l && this.at.has(l.b) ? i : -1).filter((i) => i >= 0), sorted = at.map((i) => L[i]).sort((a, b) => key(a.b) - key(b.b)); at.forEach((i, j) => { L[i] = sorted[j]; }); }
    else { const N = this.m.nodes, at = N.map((o, i) => this.shape.roots.includes(o.id) && this.at.has(o.id) ? i : -1).filter((i) => i >= 0), sorted = at.map((i) => N[i]).sort((a, b) => key(a.id) - key(b.id)); at.forEach((i, j) => { N[i] = sorted[j]; }); }
  }
  _grab(t) { return this._node(t.closest('.mn')?.dataset.id); }
  _dropped() { /* 画布里进出一组 */ }
  _flip(l) { [l.a, l.b] = [l.b, l.a]; }
  // 拖一个，谁跟着；拖到谁身上算数；松手以后
  _with(i) { return under(i, this.shape.kids); }
  _onto(p, set) { return this._hit(p, set); }
  _into(to) { for (const i of this.sel) this.move(i, to.id); delete to.fold; this.commit(); }
  _wired(n, to) { if (!to) return this.child(n); const l = this.link(n.id, to.id); this.commit(); if (l) this.pick([], l.id); }
  _click(e, n, line, p) {
    const twice = performance.now() - (this.tick?.t ?? -1e4) < 380 && this.tick.on === (n?.id ?? line ?? ''); this.tick = { t: performance.now(), on: n?.id ?? line ?? '' };
    if (n) { if (e.shiftKey) { const s = new Set(this.sel); s.has(n.id) ? s.delete(n.id) : s.add(n.id); return this.pick(s); } this.pick([n.id]); if (twice) this.edit(n); return; }
    if (line) { this.pick([], line); if (twice) this.name(this.m.links.find((l) => l.id === line)); return; }
    this.pick([]); if (twice) this.child(null, { x: p.x - 20, y: p.y - 18 });
  }
  _key(e) {
    e.stopPropagation(); if (!this.m || e.isComposing || e.keyCode === 229) return; const k = e.key, n = this.one, stop = () => e.preventDefault();
    if (this.editing) { const c = this.editing; if (k === 'Escape' || k === 'Enter' && !e.shiftKey) { stop(); this.finish(); this.stage.focus({ preventScroll: true }); } else if (k === 'Tab') { stop(); this.finish(); if (this._node(c.id)) this.child(c); } return; }
    if ((e.metaKey || e.ctrlKey) && k.toLowerCase() === 'z') { stop(); return this.undo(!e.shiftKey); } if ((e.metaKey || e.ctrlKey) && k === 'a') { stop(); return this.pick(this.see.map((o) => o.id)); }
    if (e.metaKey || e.ctrlKey) return;
    if (k === 'Tab' && n) { stop(); this.child(n); } else if (k === 'Enter' && n) { stop(); this.sibling(n); } else if (k === 'Enter' && this.line) { stop(); this.name(this.m.links.find((l) => l.id === this.line)); }
    else if ((k === ' ' || k === 'F2') && n) { stop(); this.edit(n); } else if (k === 'Delete' || k === 'Backspace') { stop(); this.remove(); } else if (k === 'Escape') { stop(); this.sel.size || this.line ? this.pick([]) : this.h.escape?.(); }
    else if (k.startsWith('Arrow') && this.see.length) { stop(); if (!n) return this.pick([this.see[0].id]); const b = this._box(n.id), row = k === 'ArrowLeft' || k === 'ArrowRight', s = k === 'ArrowRight' || k === 'ArrowDown' ? 1 : -1, best = this.see.filter((o) => o !== n).map((o) => { const c = this._box(o.id), a = (row ? c.cx - b.cx : c.cy - b.cy) * s, d = Math.abs(row ? c.cy - b.cy : c.cx - b.cx); return [a > 4 ? a + d * 2.2 : Infinity, o]; }).sort((x, y) => x[0] - y[0])[0]; if (best?.[0] < Infinity) { this.pick([best[1].id]); this.show(best[1].id); } }
  }

  // ---- 按钮 ----
  drawBar() {
    if (!this.bar) return; const m = this.m, b = (t, f, on, title = '') => { const e = make('button', { textContent: t, title, onclick: () => f(e) }); if (on != null) e.setAttribute('aria-pressed', on); return e; }, name = make('button', { className: 'mname', textContent: m ? this.title(m) : this.label, onclick: () => { this.list.hidden = !this.list.hidden; if (!this.list.hidden) this.drawList(); } }), full = this.h.isFull?.() == null ? [] : [b(this.h.isFull() ? '放回书旁' : '占满', () => this.h.full(!this.h.isFull()))];
    if (!m) return this.bar.replaceChildren(...(this.h.maps().length ? [name] : []), make('span', { className: 'gap' }), ...full);
    const { ways, acts } = this._acts(b);
    this.bar.replaceChildren(name, make('span', { className: 'gap' }), ...ways, b('看全', () => this.fit(true)), ...full, b('更多', (e) => this.h.menu(e, [['撤销', () => this.undo()], null, ...acts, null, ['改名', () => this.rename()], ['存图', () => { this.t = 1; this.flush(); return this.h.shot(m); }], ['导出文字', () => this.h.text(m, this.words())], null, ['删掉', () => this.h.drop(m)]])));
  }
  words() { return outline(this.m, this.h.ex); }
  _acts(b) {
    const m = this.m;
    const cards = m.nodes.some((n) => n.ex) ? [[m.slim ? '全用卡片' : '全用短条', () => { m.slim = !m.slim; for (const n of m.nodes) delete n.slim; this.commit(); this.fit(); }]] : [];
    return { ways: [], acts: [[m.dir === 'c' ? '改横排' : '改竖排', () => { m.dir = m.dir === 'c' ? 'r' : 'c'; this.commit(); this.fit(); }], ...cards, [m.auto ? '不再自动收摘录' : '自动收摘录', () => { m.auto = !m.auto; this.save(); this.sync(); this.h.say(m.auto ? '这本书的摘录会自己长进来' : '以后要自己把卡片拖进来'); }], ...(m.nodes.length ? [['照这张开一张画布', () => this.h.spread(m, this.at)]] : [])] };
  }
  rename() { const m = this.m, i = make('input', { className: 'mname', value: this.title(m), ariaLabel: this.label + '的名字' }); this.bar.firstChild.replaceWith(i); i.focus(); i.select(); let no; i.onkeydown = (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Escape') no = 1; if (e.key === 'Escape' || e.key === 'Enter') i.blur(); }; i.onblur = () => { if (!no) { m.name = i.value.trim(); this.save(); } this.drawBar(); }; }
  drawList() {
    const all = this.h.maps().sort((a, b) => b.updated - a.updated), row = (m) => { const b = make('button', { textContent: titleOf(m), onclick: () => this.open(m) }, make('small', { textContent: (m.bookId !== this.bookId ? `《${this.h.book(m.bookId)?.title ?? '拿走的书'}》 ` : '')  })); b.firstChild.textContent = titleOf(m) + ' '; if (m.id === this.m?.id) b.className = 'now'; return b; }, mine = all.filter((m) => m.bookId === this.bookId), rest = all.filter((m) => m.bookId !== this.bookId);
    this.list.replaceChildren(...mine.map(row), ...rest.map(row), make('div', {}, make('button', { textContent: '新的空白导图', onclick: () => { this.create(false); this.fresh(); } })));
  }
  drawStrip() {
    if (!this.strip) return; const m = this.m, n = this.one, l = m && this.line && m.links.find((k) => k.id === this.line), b = (t, f, on) => { const e = make('button', { textContent: t, onclick: () => { f(); if (!this.editing && !this.world.querySelector('.tagin')) this.stage.focus({ preventScroll: true }); } }); e.onpointerdown = (d) => d.preventDefault(); if (on != null) e.setAttribute('aria-pressed', on); return e; };
    if (!m) return this.strip.replaceChildren();
    if (l) return this.strip.replaceChildren(...WORDS.map((w) => b(w, () => { l.t = l.t === w ? undefined : w; this.commit(); }, l.t === w)), b('自己写', () => this.name(l)), b('掉头', () => { this._flip(l); this.commit(); }), b('去掉', () => this.remove()));
    if (this.editing) return this.strip.replaceChildren();
    if (!this.sel.size) return this.strip.replaceChildren(make('span', { textContent: m.nodes.length ? '' : '双击空处写想法' }));
    const list = [...this.sel].map((i) => this._node(i)).filter(Boolean), tones = Object.entries(TONES).map(([k, t]) => { const e = b('', () => { for (const o of list) if (!o.ex) o.tone = k || undefined; this.commit(); }, list.every((o) => (o.tone ?? '') === k)); e.className = 'dot ' + k; e.title = e.ariaLabel = t; return e; }), ex = list.filter((o) => o.ex);
    this.strip.replaceChildren(...(n ? [b('加下级', () => this.child(n)), b('加同级', () => this.sibling(n)), b(n.ex ? '写批注' : '改字', () => this.edit(n))] : [make('span', { textContent: `选了 ${list.length} 个` })]), ...(n?.ex ? [b('回到书里', () => this.h.jump(n))] : []), ...(ex.length ? [b(this.slimOf(ex[0]) ? '变成卡片' : '收成短条', () => { const v = !this.slimOf(ex[0]); for (const o of ex) o.slim = v; this.commit(); })] : tones), b('去掉', () => this.remove()));
  }
  // 存图用：不要按钮，整张摊开，返回大小
  still(m, k, most) { this.m = m; this.stage.classList.add('flat'); this.draw(true); const b = this.bounds() ?? { x: 0, y: 0, w: 300, h: 200 }, z = Math.min(k, most / (b.w + 96), most / (b.h + 96)); this._look({ z, x: (48 - b.x) * z, y: (48 - b.y) * z }); const s = { w: Math.ceil((b.w + 96) * z), h: Math.ceil((b.h + 96) * z) }; this.el.style.cssText = `width:${s.w}px;height:${s.h}px`; return s; }
}
