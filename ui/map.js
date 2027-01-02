// 导图：书 → 章 → 卡片，跟着摘录自己长，自动排。画布（board.js）用同一套拖、看、撤销、存，改掉节点和线。
// 节点三种：摘录（真卡片）、自己的想法（手写体）、书和章（宋体粗字）
import { face } from './cards.js';
import { oreKey } from './ores.js';
import { ARTS } from './arts.js';
import { tree, under, place, grow, outline, titleOf, lines } from './flow.js';
import { Rows } from './rows.js';
import { FORMS, LOOKS, PICS, HUES, weigh, sizeOf, lookFor, settle, pinAt, wire, deco, coverOf, picOf } from './forms.js';
export const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export const uid = () => crypto.randomUUID().slice(0, 13), GAP = 72;
export const WORDS = ['所以', '因为', '但是', '反驳', '例如'], TONES = { '': '纸', rose: '藕', mist: '青灰', ivory: '牙', dark: '墨' };
const snapshot = (m) => JSON.stringify({ form: m.form ?? '', kind: m.kind, dir: m.dir, slim: m.slim, nodes: m.nodes, links: m.links, seen: m.seen, groups: m.groups ?? [] });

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
    s.addEventListener('paste', (e) => { if (this.editing) return; const t = e.clipboardData?.getData('text/plain')?.trimEnd(); if (t?.trim() && this.m) { e.preventDefault(); this._paste(t); } });
    s.oncontextmenu = (e) => { e.preventDefault(); if (this.m) this._menu(e); }; this.rows = new Rows(this, el);
    el.addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('text/reader-ex')) { e.preventDefault(); e.stopPropagation(); } });
    el.addEventListener('drop', (e) => { const id = e.dataTransfer?.getData('text/reader-ex'); if (!id) return; e.preventDefault(); e.stopPropagation(); document.body.classList.remove('over'); const p = this._pt(e), to = this._hit(p); if (!this.m) this.create(); this.addEx(id, to ? null : p, to?.id); });
    document.addEventListener('pointerdown', (e) => { if (!this.list.hidden && !e.target.closest('.mlist, .mname, .mstrip, .mbar')) this.list.hidden = true; }, true);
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
  create(auto = true) { this.open({ id: uid(), what: 'map', bookId: this.bookId, name: '', kind: 'flow', dir: 'r', auto, slim: true, nodes: [], links: [], seen: [] }); this.save(); }
  open(m) {
    if (this.m && this.m !== m) this.close(); this.none.hidden = true; this.list.hidden = true; this.m = m; m.seen ??= []; this.shown = !!this.stage.clientWidth; this.past = []; this.next = []; this.sel.clear(); this.line = this.root = null; this.unveil();
    if (m.auto) grow(m, this.h.all(m.bookId), this.h.book(m.bookId)?.title ?? '', (i) => !!this.h.ex(i), uid);
    this.last = snapshot(m); this.draw(); if (this.shown) m.view ? this._look(m.view) : this.fit(); this.drawBar(); this.drawStrip(); this.context();
  }
  close() { this.finish(); this.rows?.shut(); this.flush(); this.m = this.root = null; this.unveil(); this.shown = false; this.svg.replaceChildren(); this.world.replaceChildren(this.svg); this.els.clear(); this.wires.clear(); this.decos?.clear(); this._lay = null; this.sel.clear(); this.line = null; if (this.strip) this.strip.replaceChildren(); }
  // 摘录有了变化：新的长进来，改过的重画
  sync() {
    if (this.wait) return; this.wait = requestAnimationFrame(() => { this.wait = 0; const n = !this.m && !this.none?.hidden && this.stage.clientWidth && this.bookId && this.h.all(this.bookId).length; if (n) return this.create(); if (!this.m) return;
      if (this.m.auto && grow(this.m, this.h.all(this.m.bookId), this.h.book(this.m.bookId)?.title ?? '', (i) => !!this.h.ex(i), uid)) { this.last = snapshot(this.m); this.save(); } this.draw(); this.drawStrip(); this.context(); });
  }
  save() { clearTimeout(this.t); this.t = setTimeout(() => this.flush(), 400); }
  flush() { if (!this.t || !this.m) return; clearTimeout(this.t); this.t = 0; for (const n of this.m.nodes) { const x = n.ex && this.h.ex(n.ex); if (x) Object.assign(n, { q: x.quote, note: x.note || '', b: x.bookId, title: x.title, author: x.author, ch: x.chapter, loc: x.loc, art: x.art, plate: x.plate }); } this.h.save(this.m); }
  // 一件事做完：和上一步不同才记进撤销
  commit() { const s = snapshot(this.m); if (s !== this.last) { this.past.push(this.last); if (this.past.length > 80) this.past.shift(); this.next = []; this.last = s; } this.draw(); this.drawStrip(); this.drawBar(); this.save(); }
  undo(back = true) { const from = back ? this.past : this.next, to = back ? this.next : this.past; this.finish(); const s = from.pop(); if (!s) return; to.push(this.last); this.last = s; Object.assign(this.m, JSON.parse(s)); this.sel.clear(); this.line = null; this.draw(); this.drawStrip(); this.drawBar(); this.save(); this.sync(); }

  // ---- 画 ----
  _node(id) { return id && this.m?.nodes.find((n) => n.id === id); }
  xOf(n) { return this.h.ex(n.ex) ?? { id: n.ex, quote: n.q ?? '', note: n.note, title: n.title ?? '', author: n.author, chapter: n.ch, art: n.art, plate: n.plate, bookId: n.b, created: this.m.created }; }
  slimOf(n) { const a = this.as?.get(n.id); return a === 'card' ? false : a === 'bit' ? true : n.slim ?? this.m.slim ?? false; }
  _shell(n) { let e = this.els.get(n.id); if (!e) { e = make('div', { className: 'mn' }); e.dataset.id = n.id; this.els.set(n.id, e); this.world.append(e); e.append(make('div', { className: 'in' }), make('button', { className: 'knob', tabIndex: -1, title: '拉出一条线' }), make('button', { className: 'fold', tabIndex: -1 })); } return e; }
  _fill(n) {
    if (this.as?.get(n.id) && !['card', 'bit'].includes(this.as.get(n.id))) return this._plain(n);
    let e; if (this.els.get(n.id)?.classList.contains('as')) { const o = this.els.get(n.id); o.className = 'mn' + (this.sel.has(n.id) ? ' on' : ''); o._k = ''; } const x = n.ex && this.xOf(n), key = JSON.stringify([n.ex, n.tone, n.g, this.slimOf(n), x && [oreKey(x), x.quote, x.art, x.plate, x.title, x.author, x.chapter]]);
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
  // ---- 形式和样子 ----
  get night() { return !!this.el.closest('.night'); }
  // 底下铺的东西，按名字留着用，这一轮没用到的收走
  _d(k, cls) { const s = this.decos ??= new Map(); let e = s.get(k); if (!e) { e = make('div', { className: 'deco ' + cls }); s.set(k, e); } if (!e.isConnected) this.world.insertBefore(e, this.svg); this.used?.add(k); return e; }
  _line(k, d, cls, b) { const s = this.decos ??= new Map(); let e = s.get(k); if (!e) { e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('class', 'dl ' + cls); s.set(k, e); } if (!e.isConnected) this.svg.prepend(e); e.setAttribute('d', d); if (b) e.style.setProperty('--b', b); this.used?.add(k); }
  _deco() { this.used = new Set(); this._ext = this.m.form ? deco(this) : []; for (const [k, e] of this.decos ?? []) if (!this.used.has(k)) { e.remove(); this.decos.delete(k); } this.used = null; }
  // 星星的圆心和大小
  _star(id) { const p = this.at.get(id), w = this.heavy.get(id), f = sizeOf(w); return [p.x + 10, p.y + f * .7, [3, 4, 5.5, 8, 12, 15][w]]; }
  // 每个节点多大、什么样、哪一枝的颜色
  _dress() {
    const m = this.m, t = this._t; this.heavy = new Map(); this.as = new Map(); this.hue = new Map(); if (!m.form && !m.nodes.some((n) => n.as || n.s || n.pl)) return; for (const n of m.nodes) { this.heavy.set(n.id, weigh(n, t, m.links)); this.as.set(n.id, lookFor(m.form, n, n.ex && this.xOf(n))); }
    if (m.form) for (const r of t.roots) t.kids.get(r).forEach((k, i) => { for (const q of under(k, t.kids)) this.hue.set(q, HUES[i % HUES.length]); });
  }
  _plain(n) {
    const as = this.as?.get(n.id), e = this._shell(n), x = n.ex && this.xOf(n), w = this.heavy.get(n.id), key = JSON.stringify([as, this.m.form, n.tone, n.g, n.pl, w, x && [x.quote, x.art]]), len = (x ? x.note ?? '' : n.t ?? '').trim().length;
    if (e._k !== key) {
      e._k = key; const held = ['on', 'lift', 'hot', 'edit', 'half', 'bared', 'quote'].filter((c) => e.classList.contains(c)); e.className = ['mn', 'as', 'as-' + as, 'w' + w, n.ex ? 'ex' : n.g ? 'g' : 'mine', n.g === 'book' ? 'root' : '', n.tone ?? '', ...held].filter(Boolean).join(' '); e.style.setProperty('--fs', sizeOf(w) + 'px');
      const words = e._w?.isConnected && this.editing === n ? e._w : make('div', { className: 'words' }), q = x && make('p', { className: 'q', textContent: x.quote, title: x.quote }); e._w = words; if (as === 'pic') e.firstChild.style.setProperty('--pic', picOf(n, x)); else if (n.g === 'book') e.firstChild.style.setProperty('--pic', coverOf(this)); e.firstChild.replaceChildren(...(as === 'pic' ? [make('div', { className: 'pa' }, ...(q ? [q] : []))] : q ? [q] : []), words);
    }
    e.style.setProperty('--b', this.hue.get(n.id) ?? 'var(--ink)'); e.style.setProperty('--r', this.m.form === 'paste' && !n.g ? ([...n.id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 997, 7) / 997 - .5) * 5 + 'deg' : '0deg'); e.classList.toggle('short', len > 0 && len <= 26); e.classList.toggle('blank', !len);
    const t = x ? [x.theirs, x.note].filter(Boolean).join('\n') : n.t ?? ''; if (this.editing !== n && e._w.textContent !== t) e._w.textContent = t; return e;
  }
  // 换形式：同一批东西换个摆法
  reform(f) { const m = this.m; if (!m || (m.form ?? '') === f) return; this.finish(); this.rows?.shut(); m.form = f || undefined; this._lay = null; this.commit(); this.fit(); this.context(); }
  // 旁注要整段原文，问书要；书没翻开就只有划的那几句
  async context() { const m = this.m; if (m?.form !== 'side' || !this.h.around) return; const ask = m.nodes.filter((n) => n.ex && !n.c && this.h.ex(n.ex)?.loc); if (!ask.length || this.asking) return; this.asking = true; try { const got = await this.h.around(ask.map((n) => this.h.ex(n.ex))); if (!got || this.m !== m) return; let hit = 0; for (const n of ask) { const t = got.get(n.ex); if (t) { n.c = t; hit++; } } if (hit) { this.last = snapshot(m); this.draw(); this.fit(); this.save(); } } finally { this.asking = false; } }
  forms() { const m = this.m, all = FORMS.map(([k, t]) => { const b = make('button', { className: 'formt', onclick: () => { this.list.hidden = true; this.reform(k); this.stage.focus({ preventScroll: true }); } }, make('i', { className: 'th-' + (k || 'neat') }), make('span', { textContent: t })); b.setAttribute('aria-pressed', (m.form ?? '') === k); return b; }); this.list.replaceChildren(make('div', { className: 'formts' }, ...all)); this.list.hidden = false; }
  // 样子：大字、手写、纸片、画……几个一起改也行
  looks(list = [...this.sel].map((i) => this._node(i)).filter(Boolean)) {
    const set = (k) => () => { for (const n of list) { if (!n.ex && (k === 'card' || k === 'bit')) continue; if (n.ex && !this.m.form && (k === 'card' || k === 'bit')) { delete n.as; n.slim = k === 'bit'; } else { n.as = k; if (n.ex) n.slim = k === 'bit'; } if (k !== 'pic') delete n.pl; } this.commit(); }, now = (n) => this.as?.get(n.id) || (n.ex ? this.slimOf(n) ? 'bit' : 'card' : ''), ex = list.some((n) => n.ex), size = (d) => () => { for (const n of list) { if (!n.as && !this.m.form) n.as = 'line'; n.s = Math.max(-4, Math.min(4, (n.s ?? 0) + d)) || undefined; } this.commit(); }, pics = list.filter((n) => now(n) === 'pic');
    return [...Object.entries(LOOKS).filter(([k]) => ex || k !== 'card' && k !== 'bit').map(([k, t]) => [t, set(k), list.every((n) => now(n) === k)]), ...(list.some((n) => n.as) ? [['原来的样子', () => { for (const n of list) { delete n.as; delete n.s; } this.commit(); }]] : []), null, ['大一点', size(1)], ['小一点', size(-1)], ...(pics.length ? [['换一幅画', () => { for (const n of pics) n.pl = PICS[(PICS.indexOf(n.pl) + 1 + (n.pl ? 0 : n.id.charCodeAt(0))) % PICS.length]; this.commit(); }]] : []), ...(this.m.form && list.some((n) => n.p?.[this.m.form]) ? [['放回原处', () => { for (const n of list) this._unpin(n); this.commit(); }]] : [])];
  }
  _unpin(n, all) { if (!n?.p) return; if (all) delete n.p; else { delete n.p[this.m.form]; if (!Object.keys(n.p).length) delete n.p; } }
  hang() { const n = this.add({ t: '', as: 'pic', pl: PICS[(this.m.nodes.length * 7 + 3) % PICS.length] }, null, this.one?.id ?? this.top); this.pick([n.id]); this.show(n.id); }
  get shape() { return this._t ?? tree(this.m.nodes, this.m.links); }
  hidden() { const h = new Set(), { kids } = this.shape; if (this.root) { if (!kids.has(this.root)) this.root = null; else { const in1 = new Set(under(this.root, kids)); for (const n of this.m.nodes) if (!in1.has(n.id)) h.add(n.id); } } for (const n of this.m.nodes) if (n.fold && n.id !== this.root) for (const i of under(n.id, kids).slice(1)) h.add(i); return h; }
  draw(quick) {
    const m = this.m; if (!m) return; this._t = null; this._t = tree(m.nodes, m.links); const hide = this.hidden(), live = new Set(m.nodes.map((n) => n.id));
    for (const [id, e] of this.els) if (!live.has(id)) { e.remove(); this.els.delete(id); this.size.delete(id); this.at.delete(id); }
    this._dress(); this._guise(); for (const n of m.nodes) { const e = this._fill(n), k = this._t.kids.get(n.id).length, f = e.lastChild; e.hidden = hide.has(n.id); e.classList.toggle('on', this.sel.has(n.id)); f.hidden = !k; f.textContent = n.fold ? under(n.id, this._t.kids).length - 1 : ''; f.title = n.fold ? '展开' : '收起来'; f.classList.toggle('shut', !!n.fold); }
    this.see = m.nodes.filter((n) => !hide.has(n.id)); this.ties = m.links.filter((l) => !hide.has(l.a) && !hide.has(l.b));
    for (const n of this.see) { const e = this.els.get(n.id); this.size.set(n.id, { w: e.offsetWidth, h: e.offsetHeight }); }
    const auto = m.form ? settle(this, tree(this.see, this.ties)) : m.kind === 'flow' || m.nodes.some((n) => n.x == null) ? place(this.see, this.ties, this.size, m.dir, this.ties.some((l) => l.t) ? GAP + 34 : GAP) : null;
    if (m.kind === 'flow') this.at = auto;
    else { // 还没有位置的：照自动排的样子挂在上级旁边，压着别人就往下让
      const by = new Map(m.nodes.map((n) => [n.id, n])), blank = !m.nodes.some((n) => n.x != null);
      for (const i of [...this._t.order]) { const n = by.get(i); if (n.x != null || !auto.has(i)) continue; const p = auto.get(i), up = by.get(this._t.parent.get(i)?.a), q = up && auto.get(up.id); n.x = up?.x != null && q ? up.x + p.x - q.x : p.x; n.y = up?.y != null && q ? up.y + p.y - q.y : p.y; if (!blank) this._clear(n); }
      this.at = new Map(m.nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
    }
    this.stage.classList.toggle('free', m.kind === 'free'); this.stage.classList.toggle('down', m.dir === 'c' && m.kind === 'flow'); this._put(quick); this.rows?.sync();
    // 旁注的页边一长一短，整页都要看得见
    if (m.form === 'side' && this.shown && !this.editing && !this.held && this._seen !== this._lay.key) { const was = this._seen; this._seen = this._lay.key; if (was) this.fit(); }
  }
  // 整个台面换一身：星图是夜空，别的还是纸
  _guise() { const f = this.m.form ?? '', box = this.h.flat ? this.stage : this.el; if (this._form === f) return; this._form = f; for (const [k] of FORMS) if (k) { this.stage.classList.toggle('f-' + k, f === k); } for (const e of this.els.values()) e.style.textAlign = ''; this.stage.classList.toggle('formed', !!f); box.classList.toggle('starry', f === 'star'); }
  _clear(n) { const s = this.size.get(n.id) ?? { w: 220, h: 60 }; for (let k = 0; k < 400; k++) { const o = this.m.nodes.find((o) => { const z = this.size.get(o.id); return o !== n && o.x != null && z && !this.els.get(o.id)?.hidden && n.x < o.x + z.w + 14 && o.x < n.x + s.w + 14 && n.y < o.y + z.h + 14 && o.y < n.y + s.h + 14; }); if (!o) return; n.y = o.y + this.size.get(o.id).h + 16; } }
  _put(quick) {
    this._deco();
    this.world.classList.toggle('quick', !!quick); for (const n of this.see) { const p = this.at.get(n.id); this.els.get(n.id).style.transform = `translate(${p.x}px, ${p.y}px)`; }
    const live = new Set(this.ties.map((l) => l.id)); for (const [id, w] of this.wires) if (!live.has(id)) { w.g.remove(); w.tag.remove(); this.wires.delete(id); }
    for (const l of this.ties) {
      let w = this.wires.get(l.id); if (!w) { const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'), p = () => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); g.append(e); return e; }; w = { g, fat: p(), thin: p(), tip: p(), tag: make('span', { className: 'tag' }) }; w.fat.classList.add('fat'); w.tip.classList.add('tip'); g.dataset.line = w.tag.dataset.line = l.id; this.svg.append(g); this.world.append(w.tag); this.wires.set(l.id, w); }
      const r = this._route(l.a, l.b, null, l); w.fat.setAttribute('d', r.d); w.thin.style.d = `path("${r.d}")`; w.tip.style.d = `path("${r.tip}")`; w.tag.textContent = l.t ?? ''; w.tag.hidden = !l.t; w.tag.style.transform = `translate(${r.x}px, ${r.y}px) translate(-50%, -50%)`;
      w.g.setAttribute('class', r.cls ?? ''); if (r.b) w.g.style.setProperty('--b', r.b); for (const e of [w.g, w.tag]) { e.classList.toggle('on', this.line === l.id); e.classList.toggle('no', l.t === '反驳'); }
    }
  }
  _box(id) { const p = this.at.get(id), s = this.size.get(id) ?? { w: 0, h: 0 }; return { ...p, ...s, cx: p.x + s.w / 2, cy: p.y + s.h / 2 }; }
  _route(a, b, end, l) {
    if (this.m.form && !end && l) return wire(this, l, this._box(a), this._box(b));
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
  bounds(list = this.see) { const b = list.map((n) => this._box(n.id)); if (list === this.see && this.m.form) b.push(...(this._ext ?? [])); if (!b.length) return null; const x = Math.min(...b.map((r) => r.x)), y = Math.min(...b.map((r) => r.y)); return { x, y, w: Math.max(...b.map((r) => r.x + r.w)) - x, h: Math.max(...b.map((r) => r.y + r.h)) - y }; }
  _glide() { this.world.classList.add('glide'); clearTimeout(this.gt); this.gt = setTimeout(() => this.world.classList.remove('glide'), 420); }
  // 看全：太长的图不硬缩成芝麻，从开头看起
  fit(all) { all ||= !!this.m?.form; const b = this.bounds(), W = this.stage.clientWidth, H = this.stage.clientHeight; if (!b || !W) return this._look({ x: W / 2 || 0, y: H / 2 || 0, z: 1 }); const w = W - 70, h = H - 130, z = Math.min(this.m.form && !this.h.flat ? 1.25 : 1, Math.max(this.m.form && !this.h.flat ? .22 : all ? .08 : .5, Math.min(w / b.w, h / b.h))); this._glide(); this._look({ z, x: b.w * z <= w + 1 ? (W - b.w * z) / 2 - b.x * z : 35 - b.x * z, y: b.h * z <= h + 1 ? 58 + (h - b.h * z) / 2 - b.y * z : !this.m.form && this.m.kind === 'flow' && this.m.dir === 'r' && this.see[0] ? H / 2 - this._box(this.see[0].id).cy * z : 62 - b.y * z }); }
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
    n = { id: uid(), ...n }; up ||= this.root; this.m.nodes.push(n); if (up) this.link(up, n.id);
    if (this.m.kind === 'free') { if (at) { n.x = Math.round(at.x); n.y = Math.round(at.y); } else if (!up) { const v = this.view, W = this.stage.clientWidth, H = this.stage.clientHeight; n.x = Math.round((W / 2 - v.x) / v.z - 110); n.y = Math.round((H / 3 - v.y) / v.z); this._fill(n); this.size.set(n.id, { w: this.els.get(n.id).offsetWidth, h: this.els.get(n.id).offsetHeight }); this._clear(n); } }
    this.commit(); return n;
  }
  addEx(id, at, up) {
    const had = this.m.nodes.find((n) => n.ex === id); if (had && !up) { if (at && this.m.kind === 'free') { had.x = Math.round(at.x); had.y = Math.round(at.y); this.commit(); } for (let p = this.shape.parent.get(had.id); p; p = this.shape.parent.get(p.a)) delete this._node(p.a).fold; this.draw(); this.pick([had.id]); this.show(had.id); return had; }
    if (had) { this.move(had.id, up); this.commit(); return had; } if (!this.m.seen.includes(id)) this.m.seen.push(id); const n = this.add({ ex: id }, at, up); this.show(n.id); return n;
  }
  fresh() { const n = this.add({ t: '' }, null, this.m.kind === 'flow' && this.m.nodes.length ? this.top : undefined); if (this.m.nodes.length === 1) this.fit(); this.pick([n.id]); this.edit(n); }
  child(up, at) { const n = this.add({ t: '' }, at, up?.id); if (up) delete up.fold; this.draw(); this.pick([n.id]); this.show(n.id); this.edit(n); }
  sibling(n) { const l = this.shape.parent.get(n.id); if (!l) return this.child(null, this.m.kind === 'free' ? { x: n.x, y: n.y + this.size.get(n.id).h + 20 } : null); const e = { id: uid(), t: '' }, i = this.m.links.indexOf(l); this.m.nodes.push(e); this.m.links.splice(i + 1, 0, { id: uid(), a: l.a, b: e.id }); if (this.m.kind === 'free') { e.x = n.x; e.y = n.y + this.size.get(n.id).h + 16; this.draw(true); this._clear(e); } this.commit(); this.pick([e.id]); this.show(e.id); this.edit(e); }
  nodeOf(ex) { return this.m?.nodes.find((n) => n.ex === ex); }
  get top() { return this.root || this.shape.roots[0]; }
  // 马上把新摘录收进来，不等下一帧
  pull() { const m = this.m; if (m?.auto && grow(m, this.h.all(m.bookId), this.h.book(m.bookId)?.title ?? '', (i) => !!this.h.ex(i), uid)) { this.last = snapshot(m); this.save(); this.draw(); } }
  // 接上一支：一个标题，底下几条。一步就能撤销
  graft(up, t, kids) { const n = { id: uid(), t, tone: 'mist' }; this.m.nodes.push(n); if (up) { this.link(up, n.id); delete this._node(up).fold; } for (const k of kids) { const o = { id: uid(), t: k.t }; this.m.nodes.push(o); this.link(n.id, o.id, k.l); } this.commit(); this.pick([n.id]); this.frame(under(up ?? n.id, this.shape.kids)); return n; }
  // 把这几条整个带到眼前
  frame(ids) { const b = this.bounds(this.see.filter((n) => ids.includes(n.id))), W = this.stage.clientWidth, H = this.stage.clientHeight; if (!b || !W) return; const z = Math.min(1, Math.max(.45, Math.min((W - 50) / b.w, (H - 130) / b.h))); this._glide(); this._look({ z, x: Math.max(25, (W - b.w * z) / 2) - b.x * z, y: 58 + Math.max(0, (H - 130 - b.h * z) / 2) - b.y * z }); }
  // 粘贴：带缩进、带圆点、带 # 的几行，按层级长成一支；别的就是一条
  _paste(t) { const l = lines(t); if (!l) return this.add({ t: t.trim().slice(0, 4000) }, null, this.one?.id ?? this.top); const up = this.one?.id ?? this.top, st = []; for (const [d, s] of l) { while (st.length && st.at(-1)[0] >= d) st.pop(); const n = { id: uid(), t: s }, p = st.at(-1)?.[1] ?? up; this.m.nodes.push(n); if (p) this.link(p, n.id); st.push([d, n.id]); } this.commit(); }
  // 选中的里头，上级也选中了的不算
  get tops() { const { parent } = this.shape; return [...this.sel].filter((i) => { if (!this._node(i)) return false; for (let p = parent.get(i); p; p = parent.get(p.a)) if (this.sel.has(p.a)) return false; return true; }); }
  // 选几个，归到一个新的名目底下
  get down() { const { roots, kids } = this.shape, out = new Map(), st = [...roots].reverse(); while (st.length) { const i = st.pop(); if (out.has(i)) continue; out.set(i, out.size); st.push(...[...kids.get(i)].reverse()); } return out; }
  gather() { const at = this.down, ids = this.tops.sort((a, b) => at.get(a) - at.get(b)); if (!ids.length) return; const l = this.shape.parent.get(ids[0]), n = { id: uid(), t: '' }, L = this.m.links; this.m.nodes.push(n); if (l) L.splice(L.indexOf(l), 0, { id: uid(), a: l.a, b: n.id }); this._t = tree(this.m.nodes, L); for (const i of ids) this.move(i, n.id); this.commit(); this.pick([n.id]); this.show(n.id); this.edit(n); }
  only(id) { this.root = id || null; this.sel.clear(); this.draw(); this.drawBar(); this.drawStrip(); this.fit(); }
  // 盖住回想：先自己想，点一下露出批注，再点一下露出原文
  veil() { this.veiled = true; this.pick([]); this.stage.classList.add('coverup'); for (const e of this.els.values()) e.classList.remove('half', 'bared'); this.drawStrip(); }
  unveil() { if (!this.veiled) return; this.veiled = false; this.stage.classList.remove('coverup'); for (const e of this.els.values()) e.classList.remove('half', 'bared'); }
  _lift(n) { const e = this.els.get(n.id); if (!this.veiled || n.g || e.classList.contains('bared')) return false; e.classList.add(n.ex && e._w.textContent && !e.classList.contains('half') ? 'half' : 'bared'); return true; }
  // 整支挪到另一个节点底下；不许挂到自己的后代上
  move(id, up) { if (id === up || under(id, this.shape.kids).includes(up)) return false; const l = this.shape.parent.get(id); if (l) this.m.links.splice(this.m.links.indexOf(l), 1); this.link(up, id, l?.t); this._unpin(this._node(id), true); this._t = tree(this.m.nodes, this.m.links); return true; }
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
    this.commit(); if (this._node(n.id) && this.shown) this.m.form === 'side' ? this.fit() : this.show(n.id);
  }
  _blank(n) { return !n.g && !n.pl && !this.m.links.some((l) => l.a === n.id); }
  name(l) { const w = this.wires.get(l.id), i = make('input', { className: 'tagin', value: l.t ?? '', placeholder: '写关系', ariaLabel: '写关系' }), r = this._route(l.a, l.b, null, l); i.style.transform = `translate(${r.x}px, ${r.y}px) translate(-50%, -50%)`; w.tag.hidden = true; this.world.append(i); i.focus({ preventScroll: true }); i.select(); let done; const end = (ok) => { if (done) return; done = 1; i.remove(); if (ok) { l.t = i.value.trim() || undefined; } this.commit(); this.stage.focus({ preventScroll: true }); }; i.onblur = () => end(true); i.onkeydown = (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); }; i.onpointerdown = (e) => e.stopPropagation(); }

  // ---- 手 ----
  _down(e) {
    if (!this.m || e.button || e.ctrlKey || e.target.closest('.tagin, .mn .in :is(button, select)')) return; const t = e.target, n = this._grab(t); if (this.editing && this.editing === n && t.closest('.words, .th')) return;
    e.preventDefault(); this.finish(); this.list.hidden = true; this.stage.focus({ preventScroll: true }); if (n && !this._node(n.id)) return;
    if (t.closest('.fold')) { n.fold = !n.fold || undefined; return this.commit(); }
    const line = t.closest('[data-line]')?.dataset.line, start = this._pt(e), v0 = this.view, sx = e.clientX, sy = e.clientY; let moved = false, mode = t.closest('.knob') ? 'wire' : n ? 'node' : e.shiftKey ? 'box' : 'pan', to = null, ghost, was, slot = null, bar; this.again = mode === 'node' && !e.shiftKey && this.sel.size === 1 && this.sel.has(n.id);
    if (mode === 'node' && !this.sel.has(n.id) && !e.shiftKey) this.pick([n.id]);
    const set = mode === 'node' ? new Set((this.sel.has(n.id) ? [...this.sel] : [n.id]).flatMap((i) => this._with(i))) : null; this.stage.setPointerCapture(e.pointerId);
    this.stage.onpointermove = (q) => {
      if (!moved) { if (Math.hypot(q.clientX - sx, q.clientY - sy) < 4) return; moved = true; this.held = set; was = new Map([...this.at].map(([k, p]) => [k, { ...p }])); if (set) for (const i of set) this.els.get(i)?.classList.add('lift'); }
      const p = this._pt(q); let dx = p.x - start.x, dy = p.y - start.y;
      if (mode === 'pan') return this._look({ ...v0, x: v0.x + q.clientX - sx, y: v0.y + q.clientY - sy });
      if (mode === 'box') { ghost ??= this.world.appendChild(make('div', { className: 'lasso' })); const b = { x: Math.min(p.x, start.x), y: Math.min(p.y, start.y), w: Math.abs(dx), h: Math.abs(dy) }; ghost.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`; return this.pick(this.see.filter((o) => { const r = this._box(o.id); return r.x < b.x + b.w && b.x < r.x + r.w && r.y < b.y + b.h && b.y < r.y + r.h; }).map((o) => o.id)); }
      let hot = mode === 'wire' ? this._hit(p, new Set([n.id])) : this._onto(p, set);
      if (mode === 'node') { slot = this._slot(p, set); if (slot?.into) { hot ??= this._node(slot.into); slot = null; } else if (slot && hot) { if (slot.id === hot.id && slot.edge) hot = undefined; else slot = null; } if (slot) { bar ??= this.world.appendChild(make('i', { className: 'slotat' })); bar.style.cssText = slot.css; } if (bar) bar.hidden = !slot; }
      if (hot !== to) { this.els.get(to?.id)?.classList.remove('hot'); this.els.get(hot?.id)?.classList.add('hot'); to = hot; }
      if (mode === 'wire') { if (!ghost) { ghost = document.createElementNS('http://www.w3.org/2000/svg', 'path'); ghost.classList.add('new'); this.svg.append(ghost); } return ghost.setAttribute('d', this._route(n.id, null, p).d); }
      if (mode === 'node') [dx, dy] = this._snap(was, set, dx, dy, q.altKey);
      for (const i of set) { const o = was.get(i); if (o) this.at.set(i, { x: Math.round(o.x + dx), y: Math.round(o.y + dy) }); } this._put(true);
    };
    this.stage.onpointerup = this.stage.onpointercancel = (u) => {
      this.stage.onpointermove = this.stage.onpointerup = this.stage.onpointercancel = null; this.held = null; ghost?.remove(); bar?.remove(); this._snap(); this.els.get(to?.id)?.classList.remove('hot'); if (set) for (const i of set) this.els.get(i)?.classList.remove('lift');
      if (u.type === 'pointercancel') return this.draw();
      if (!moved && mode === 'wire') return this._plus(n); if (!moved) return this._click(e, n, line, start); if (mode === 'pan' || mode === 'box') return;
      if (mode === 'wire') return this._wired(n, to, this._pt(u), u);
      if (slot) return this._tuck(slot); if (this.m.form) return this._landed(set, to); if (to) return this._into(to);
      if (this.m.kind === 'free') { for (const i of set) { const o = this._node(i), p = this.at.get(i); if (o && p) { o.x = p.x; o.y = p.y; } } this._dropped(set); return this.commit(); }
      if (!this._slots || !this.shape.parent.get(n.id)) this._reorder(n); this.commit();
    };
  }
  // 自由的那几种：放哪就是哪。压在谁身上就归谁（拼贴和旁注里压着只是压着）；圈里看落进了哪几个圈
  _landed(set, to) {
    const f = this.m.form, t = this._t, ids = this.tops; if (to && f !== 'paste' && f !== 'side' && !(f === 'ring' && this._lay.geo.rings.has(to.id))) return this._into(to); const rings = f === 'ring' ? this._lay.geo.rings : null;
    const pins = ids.map((i) => [i, pinAt(this, t, i)]); for (const [i, p] of pins) {
      const n = this._node(i); if (rings && !rings.has(i) && !n.g) { const b = this._box(i), home = t.parent.get(i)?.a, inn = [...rings].filter(([r, g]) => { const q = this.at.get(r); return Math.hypot((b.cx - q.x - g.dx) / 1.05, b.cy - q.y - g.dy) < g.r; }).map(([r]) => r), had = [home, ...this.m.links.filter((l) => l.b === i && rings.has(l.a)).map((l) => l.a)].filter((r) => rings.has(r)); if (inn.length && (inn.length !== new Set(had).size || inn.some((r) => !had.includes(r)))) { this.m.links = this.m.links.filter((l) => l.b !== i || !rings.has(l.a) || l.a === home); if (!inn.includes(home)) this.move(i, inn[0]); const main = this.shape.parent.get(i)?.a; for (const r of inn) if (r !== main) this.link(r, i); this._unpin(n); continue; } }
      (n.p ??= {})[f] = p;
    } this.commit();
  }
  _reorder(n) {
    // 在同级里换先后：按松手的位置重排
    const k = this.m.dir === 'c' ? 'x' : 'y', key = (id) => { const s = this.size.get(id); return this.at.get(id)[k] + (k === 'y' ? s.h : s.w) / 2; }, up = this.shape.parent.get(n.id)?.a, L = this.m.links;
    if (up) { const at = L.map((l, i) => l.a === up && this.shape.parent.get(l.b) === l && this.at.has(l.b) ? i : -1).filter((i) => i >= 0), sorted = at.map((i) => L[i]).sort((a, b) => key(a.b) - key(b.b)); at.forEach((i, j) => { L[i] = sorted[j]; }); }
    else { const N = this.m.nodes, at = N.map((o, i) => this.shape.roots.includes(o.id) && this.at.has(o.id) ? i : -1).filter((i) => i >= 0), sorted = at.map((i) => N[i]).sort((a, b) => key(a.id) - key(b.id)); at.forEach((i, j) => { N[i] = sorted[j]; }); }
  }
  // 拖着的时候，松手会插到哪：同级的前后，或者挂到右边空着的那一个底下
  get _slots() { return this.m.kind === 'flow' && !this.m.form; }
  _slot(p, set) {
    if (!this._slots) return null; const row = this.m.dir !== 'c', { parent } = this.shape, u = row ? p.x : p.y, v = row ? p.y : p.x; let best = null, into = null;
    for (const o of this.see) {
      if (set.has(o.id)) continue; const b = this._box(o.id), m0 = row ? b.x : b.y, ml = row ? b.w : b.h, s0 = row ? b.y : b.x, sl = row ? b.h : b.w;
      if (u > m0 + ml + 8 && u < m0 + ml + GAP + 50 && v > s0 - 8 && v < s0 + sl + 8 && !this.shape.kids.get(o.id).some((k) => !set.has(k))) into = o.id;
      if (!parent.get(o.id) || o.id === this.root || u < m0 - 34 || u > m0 + Math.max(ml, 120)) continue;
      const after = v > s0 + sl / 2, far = after ? v - s0 - sl : s0 - v; if (far > 76 || best && far >= best.far) continue;
      const at = after ? s0 + sl + 7 : s0 - 9; best = { id: o.id, up: parent.get(o.id).a, after, far, edge: far > -sl * .28, css: row ? `left:${m0}px;top:${at}px;width:${ml}px;height:3px` : `left:${at}px;top:${m0}px;width:3px;height:${ml}px` };
    }
    return best && (best.far <= 24 || !into) ? best : into ? { into } : null;
  }
  _tuck({ id, up, after }) {
    for (const i of this.tops) { if (i === id) continue; const { parent, kids } = this.shape, L = this.m.links, old = parent.get(i); if (under(i, kids).includes(up)) continue; if (old) L.splice(L.indexOf(old), 1); const dup = L.findIndex((l) => l.a === up && l.b === i); if (dup >= 0) L.splice(dup, 1); L.splice(L.findIndex((l) => l.a === up && l.b === id) + (after ? 1 : 0), 0, { id: uid(), a: up, b: i, ...(old?.t && { t: old.t }) }); if (after) id = i; this._t = tree(this.m.nodes, L); }
    this.commit();
  }
  _snap(_was, _set, dx, dy) { return [dx, dy]; }
  _plus(n) { this.child(n); }
  _grab(t) { return this._node(t.closest('.mn, .deco[data-id], .leafpage u')?.dataset.id); }
  _dropped() { /* 画布里进出一组 */ }
  _flip(l) { [l.a, l.b] = [l.b, l.a]; }
  // 拖一个，谁跟着；拖到谁身上算数；松手以后
  _with(i) { return under(i, this.shape.kids); }
  _onto(p, set) { return this.m.form === 'paste' || this.m.form === 'side' ? undefined : this._hit(p, set); }
  _into(to) { for (const i of this.sel) this.move(i, to.id); delete to.fold; this.commit(); }
  _wired(n, to) { if (!to) return this.child(n); const l = this.link(n.id, to.id); this.commit(); if (l) this.pick([], l.id); }
  _click(e, n, line, p) {
    const twice = performance.now() - (this.tick?.t ?? -1e4) < 380 && this.tick.on === (n?.id ?? line ?? ''); this.tick = { t: performance.now(), on: n?.id ?? line ?? '' };
    if (n) { if (e.shiftKey) { const s = new Set(this.sel); s.has(n.id) ? s.delete(n.id) : s.add(n.id); return this.pick(s); } if (this._lift(n)) return this.pick([n.id]); this.pick([n.id]); if (twice || this.again) this.edit(n); return; }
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

  // ---- 右键 ----
  _menu(e) {
    this.finish(); this.list.hidden = true; const t = e.target, n = this._grab(t), line = t.closest('[data-line]')?.dataset.line, r = { left: e.clientX + 16, right: e.clientX + 16, top: e.clientY - 4, bottom: e.clientY - 4 }, p = this._pt(e); this.gd = null;
    if (n) { if (!this.sel.has(n.id)) this.pick([n.id]); } else if (line) this.pick([], line); else this.pick([]); this.stage.focus({ preventScroll: true }); this.h.menu({ getBoundingClientRect: () => r }, this._around(n, this.m.links.find((l) => l.id === line), p));
  }
  _tieActs(l) { return [...WORDS.map((w) => [w, () => { l.t = l.t === w ? undefined : w; this.commit(); }, l.t === w]), ['自己写', () => this.name(l)], null, ['掉头', () => { this._flip(l); this.commit(); }], ['去掉', () => this.remove()]]; }
  _around(n, l, p) {
    if (l) return this._tieActs(l); if (!n) return [['写想法', () => this.child(null, p)], ['放卡片', () => this.tray()], null, ...(this.past.length ? [['撤销', () => this.undo()]] : []), ['看全', () => this.fit(true)], ['大纲', () => this.rows.open()], ['放一幅画', () => this.hang()]];
    const many = this.sel.size > 1, kids = this.shape.kids.get(n.id).length, x = this.h.ex(n.ex);
    if (many) return [['归到一起', () => this.gather()], ...this._sizes(), null, ['去掉', () => this.remove()]];
    return [['加下级', () => this.child(n)], ['加同级', () => this.sibling(n)], [x ? '写批注' : '改字', () => this.edit(n)], ['放卡片', () => this.tray(n.id)], null, ...(x ? [['回到书里', () => this.h.jump(n)]] : []), ...(kids ? [['只看这一支', () => this.only(n.id)], [n.fold ? '展开' : '收起来', () => { n.fold = !n.fold || undefined; this.commit(); }]] : []), ...this._sizes(), null, ['去掉', () => this.remove()]];
  }
  _sizes() { if (this.label === '导图') return [['样子', () => this.h.menu(this._at(), this.looks())]]; const ex = [...this.sel].map((i) => this._node(i)).filter((o) => o?.ex); return ex.length ? [[this.slimOf(ex[0]) ? '变成卡片' : '收成短条', () => { const v = !this.slimOf(ex[0]); for (const o of ex) o.slim = v; this.commit(); }]] : []; }

  // 右键菜单里再弹一层，落在选中的那个旁边
  _at() { const e = this.els.get([...this.sel][0]), r = e?.getBoundingClientRect() ?? this.stage.getBoundingClientRect(); return { getBoundingClientRect: () => ({ left: r.left + 16, right: r.right, top: r.top, bottom: Math.min(r.bottom, innerHeight - 60) }) }; }

  // ---- 放卡片 ----
  // 摊开一列卡片，点一张放一张，也能直接拖到图上；别的书的也在。once：只挑一张
  tray(up) { this.cards((x) => { const to = this._node(up) ? up : undefined; this.addEx(x.id, null, to ?? (this.m.kind === 'flow' ? this.top : undefined)); }); }
  cards(put, once) {
    const mine = this.h.all(this.m.bookId), rest = this.h.every().filter((x) => x.bookId !== this.m.bookId), flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim(), seek = make('input', { type: 'search', placeholder: '找一句话', ariaLabel: '找一句话' }), box = make('div', { className: 'rows' });
    const row = (x) => { const used = !!this.nodeOf(x.id), b = make('button', { className: used ? 'used' : '', draggable: true, onclick: () => { put(x); if (once) return; draw(); seek.focus({ preventScroll: true }); } }, flat(x.quote).slice(0, 70), make('small', { textContent: ' ' + [x.bookId !== this.m.bookId && `《${x.title}》`, x.chapter, used && '已经在上面'].filter(Boolean).join(' ') })); b.ondragstart = (e) => { e.dataTransfer.setData('text/reader-ex', x.id); e.dataTransfer.effectAllowed = 'copy'; setTimeout(() => { this.list.hidden = true; }, 0); }; return b; };
    const draw = () => { const q = seek.value.trim(), hit = (x, t = '') => !q || (x.quote + (x.note || '') + t).includes(q), a = mine.filter((x) => hit(x)), b = rest.filter((x) => hit(x, x.title)).slice(0, 60), left = a.filter((x) => !this.nodeOf(x.id)), top = box.scrollTop; box.replaceChildren(...(!once && left.length > 1 ? [make('button', { className: 'every', textContent: `这 ${left.length} 张都放上来`, onclick: () => { this.addAll(left.map((x) => x.id), put); this.list.hidden = true; } })] : []), ...(a.length ? a.map(row) : [make('p', { textContent: q ? '这本书里没有' : '这本书还没有摘录' })]), ...(b.length ? [make('h4', { textContent: '别的书' }), ...b.map(row)] : [])); box.scrollTop = top; };
    const leave = () => { this.list.hidden = true; this.stage.focus({ preventScroll: true }); };
    seek.oninput = draw; seek.onkeydown = (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') { box.querySelector('button:not(.every)')?.click(); if (!once) seek.select(); } if (e.key === 'Escape') leave(); }; draw(); this.list.replaceChildren(seek, box); this.list.hidden = false; seek.focus({ preventScroll: true });
  }
  addAll(ids, put) { for (const id of ids) put({ id }); this.fit(); }

  // ---- 按钮 ----
  drawBar() {
    if (!this.bar) return; const m = this.m, b = (t, f, on, title = '') => { const e = make('button', { textContent: t, title, onclick: () => f(e) }); if (on != null) e.setAttribute('aria-pressed', on); return e; }, name = make('button', { className: 'mname', textContent: m ? this.title(m) : this.label, onclick: () => { this.list.hidden = !this.list.hidden; if (!this.list.hidden) this.drawList(); } }), full = this.h.isFull?.() == null ? [] : [b(this.h.isFull() ? '放回书旁' : '占满', () => this.h.full(!this.h.isFull()))];
    if (!m) return this.bar.replaceChildren(...(this.h.maps().length ? [name] : []), make('span', { className: 'gap' }), ...full);
    const { ways, acts } = this._acts(b);
    this.bar.replaceChildren(name, ...(this.root ? [b('‹ 回整张', () => this.only(null))] : []), make('span', { className: 'gap' }), ...ways, ...(this.rows?.on ? [b('回导图', () => this.rows.shut())] : this.label === '导图' ? [] : [b('看全', () => this.fit(true))]), ...full, b('更多', (e) => this.h.menu(e, [['撤销', () => this.undo()], ...(this.next.length ? [['重做', () => this.undo(false)]] : []), null, ...acts, null, ['改名', () => this.rename()], ['存图', () => { this.t = 1; this.flush(); return this.h.shot(m); }], ['导出文字', () => this.h.text(m, this.words())], null, ['删掉', () => this.h.drop(m)]])));
  }
  words() { return outline(this.m, this.h.ex); }
  _acts(b) {
    const m = this.m;
    const cards = m.nodes.some((n) => n.ex) ? [[m.slim ? '全用卡片' : '全用短条', () => { m.slim = !m.slim; for (const n of m.nodes) delete n.slim; this.commit(); this.fit(); }]] : [];
    return { ways: this.rows.on || !m.nodes.length ? [] : [b('形式', () => this.list.hidden || !this.list.querySelector('.formts') ? this.forms() : this.list.hidden = true)], acts: [...(this.rows.on ? [] : [['看全', () => this.fit(true)]]), ...(this.rows.on ? [] : [['大纲', () => this.rows.open()]]), ['放卡片', () => this.tray(this.one?.id)], ['放一幅画', () => this.hang()], ...(m.form && m.nodes.some((n) => n.p?.[m.form]) ? [['重新排一遍', () => { for (const n of m.nodes) this._unpin(n); this.commit(); this.fit(); }]] : []), ...(m.nodes.some((n) => !n.g) ? [['盖住回想', () => this.veil()]] : []), null, ...(m.form ? [] : [[m.dir === 'c' ? '改横排' : '改竖排', () => { m.dir = m.dir === 'c' ? 'r' : 'c'; this.commit(); this.fit(); }]]), ...(m.form ? [] : cards), [m.auto ? '不再自动收摘录' : '自动收摘录', () => { m.auto = !m.auto; this.save(); this.sync(); this.h.say(m.auto ? '这本书的摘录会自己长进来' : '以后要自己把卡片拖进来'); }], ...(m.nodes.length ? [['照这张开一张画布', () => this.h.spread(m, this.at)]] : [])] };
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
    if (this.veiled) return this.strip.replaceChildren(b('全揭开', () => { for (const e of this.els.values()) e.classList.add('bared'); }), b('再盖上', () => this.veil()), b('不盖了', () => { this.unveil(); this.drawStrip(); }));
    if (!this.sel.size) return this.strip.replaceChildren(b('写想法', () => this.fresh()), b('放卡片', () => this.tray()));
    const list = [...this.sel].map((i) => this._node(i)).filter(Boolean), tones = Object.entries(TONES).map(([k, t]) => { const e = b('', () => { for (const o of list) if (!o.ex) o.tone = k || undefined; this.commit(); }, list.every((o) => (o.tone ?? '') === k)); e.className = 'dot ' + k; e.title = e.ariaLabel = t; return e; }), ex = list.filter((o) => o.ex);
    this.strip.replaceChildren(...(n ? [b('加下级', () => this.child(n)), b('加同级', () => this.sibling(n)), b(n.ex ? '写批注' : '改字', () => this.edit(n))] : [make('span', { textContent: `选了 ${list.length} 个` }), b('归到一起', () => this.gather())]), ...(n?.ex ? [b('回到书里', () => this.h.jump(n))] : []), ...(ex.length ? [] : tones), this._lookBtn(b), b('去掉', () => this.remove()));
  }
  _lookBtn(b) { const e = b('样子', () => this.h.menu(e, this.looks())); return e; }
  // 存图用：不要按钮，整张摊开，返回大小
  still(m, k, most) { this.m = m; this.stage.classList.add('flat'); this.draw(true); const b = this.bounds() ?? { x: 0, y: 0, w: 300, h: 200 }, z = Math.min(k, most / (b.w + 96), most / (b.h + 96)); this._look({ z, x: (48 - b.x) * z, y: (48 - b.y) * z }); const s = { w: Math.ceil((b.w + 96) * z), h: Math.ceil((b.h + 96) * z) }; this.el.style.cssText = `width:${s.w}px;height:${s.h}px`; return s; }
}
