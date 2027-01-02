// 分格：一棵树，叶子是格子的名字，枝是一刀（r 左右分，c 上下分，p 是前一半占多少）。
// 只算位置、不搬元素：书页里是 iframe，一搬就要重新载入
export const KINDS = { book: '书', cards: '卡片', ai: 'AI', ai2: 'AI 2', ai3: 'AI 3', ai4: 'AI 4', toc: '目录', memo: '笔记', map: '导图', board: '画布', essay: '文章', club: '共读' };
export const PRESETS = [['只看书', 'book'], ['书和卡片', { d: 'r', a: 'book', b: 'cards' }], ['左一格，右两格', { d: 'r', p: .7, a: 'book', b: { d: 'c', p: .5, a: 'cards', b: 'ai' } }], ['书和 AI', { d: 'r', p: .66, a: 'book', b: 'ai' }], ['书和两个 AI', { d: 'r', p: .6, a: 'book', b: { d: 'c', p: .5, a: 'ai', b: 'ai2' } }], ['四宫格', { d: 'c', p: .5, a: { d: 'r', p: .5, a: 'book', b: 'map' }, b: { d: 'r', p: .5, a: 'ai', b: 'memo' } }], ['书在左，右边三格', { d: 'r', p: .5, a: 'book', b: { d: 'c', p: .5, a: 'map', b: { d: 'r', p: .5, a: 'ai', b: 'memo' } } }], ['三栏', { d: 'r', p: .23, a: 'cards', b: { d: 'r', p: .66, a: 'book', b: 'ai' } }], ['上书下记', { d: 'c', p: .68, a: 'book', b: { d: 'r', p: .5, a: 'memo', b: 'ai' } }], ['书和导图', { d: 'r', p: .5, a: 'book', b: 'map' }], ['书和画布', { d: 'r', p: .42, a: 'book', b: 'board' }], ['书和文章', { d: 'r', p: .5, a: 'book', b: 'essay' }]];
export const AIS = ['ai', 'ai2', 'ai3', 'ai4'], isAi = (k) => AIS.includes(k);
const WIDE = ['map', 'board', 'essay'];
const BAR = 52, HEAD = 32, RAIL = 300;
const make = (tag, cls, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const trade = (t, a, b) => typeof t === 'string' ? t === a ? b : t === b ? a : t : { ...t, a: trade(t.a, a, b), b: trade(t.b, a, b) };
export const leaves = (t) => typeof t === 'string' ? [t] : [...leaves(t.a), ...leaves(t.b)];
const swap = (t, k, f) => typeof t === 'string' ? t === k ? f(t) : t : { ...t, a: swap(t.a, k, f), b: swap(t.b, k, f) };
const without = (t, k) => typeof t === 'string' ? t === k ? null : t : ((a, b) => a && b ? { ...t, a, b } : a ?? b)(without(t.a, k), without(t.b, k));
export function clean(t) {
  const walk = (x) => typeof x === 'string' ? Object.hasOwn(KINDS, x) : !!x && 'rc'.includes(x.d) && x.d.length === 1 && (x.p == null || x.p > .05 && x.p < .95) && walk(x.a) && walk(x.b);
  try { if (!walk(t)) return null; } catch { return null; }
  const l = leaves(t); return l.includes('book') && new Set(l).size === l.length ? t : null;
}
// 每一格的位置，和每一刀的位置
export function cut(t, r, min = [200, 130], path = '') {
  if (typeof t === 'string') return { cells: { [t]: r }, lines: [] };
  const row = t.d === 'r', full = row ? r.w : r.h, m = Math.min(full / 2, min[row ? 0 : 1]), n = Math.round(Math.min(full - m, Math.max(m, t.p == null ? full - RAIL : full * t.p)));
  const a = cut(t.a, row ? { ...r, w: n } : { ...r, h: n }, min, path + 'a'), b = cut(t.b, row ? { ...r, x: r.x + n, w: r.w - n } : { ...r, y: r.y + n, h: r.h - n }, min, path + 'b');
  return { cells: { ...a.cells, ...b.cells }, lines: [{ path, row, at: row ? r.x + n : r.y + n, r }, ...a.lines, ...b.lines] };
}

export class Panes {
  // hooks: els 每种格子的元素；changed(树) 存下来；placed(格子) 摆好以后；shut(名字) 关掉一格
  constructor(root, hooks) { this.root = root; this.h = hooks; this.tree = PRESETS[1][1]; this.on = false; this.heads = {}; this.lines = []; addEventListener('resize', () => this.place()); }
  // 上面有一条标签时，整块往下让；格子只算自己这一块里的位置
  get top() { return this.root.offsetTop; }
  get high() { return innerHeight - this.top; }
  // 两份并排时地方不够，右边那条卡片先让开；人自己点开的才留
  get tucked() { return !!this.two && this.plain && !this.kept; }
  get view() { return this.tucked ? 'book' : this.tree; }
  tuck(on) { if (!!this.two === on) return; this.two = on; this.kept = false; if (!on && this.lost) { this.lost = false; if (!this.has('cards')) return this.add('cards'); } this.place(); }
  has(k) { return leaves(this.view).includes(k); }
  get plain() { const t = this.tree; return t.d === 'r' && t.a === 'book' && t.b === 'cards'; }
  set(t, quiet) { this.tree = clean(t) ?? PRESETS[1][1]; if (!quiet) { if (this.two && this.plain) this.kept = true; this.h.changed(this.tree); } this.place(); }
  // beside：和已经开着的导图、画布、文章并排，不换掉它
  add(k, beside) {
    if (this.has(k)) return; if (this.tucked) { if (k === 'cards') { this.kept = true; return this.place(); } this.tree = 'book'; this.lost = true; } const t = this.tree, by = (o, node) => swap(t, o, () => node);
    // 共读靠右，窄窄一条；右边已经有卡片，就叠在卡片上面
    if (k === 'club') { this.old = this.plain; return this.set(this.plain && !this.root.classList.contains('bare') ? { d: 'r', a: 'book', b: { d: 'c', p: .6, a: 'club', b: 'cards' } } : { d: 'r', ...(t === 'book' || this.plain ? {} : { p: .76 }), a: this.plain ? 'book' : t, b: 'club' }); }
    const big = WIDE.includes(k), other = WIDE.find((o) => o !== k && this.has(o));
    // 从顶上开，导图、画布、文章一次一个，开一个就换掉另一个；从分格里开就并排
    if (big && other) return beside ? this.split(other, 'c', k) : this.swap(other, k); const ai = AIS.find((o) => this.has(o));
    if (big && (this.plain || t === 'book')) { this.was = t; return this.set({ d: 'r', p: .5, a: 'book', b: k }); }
    if (k === 'memo' && (this.plain || t === 'book')) { this.was = t; return this.set({ d: 'r', p: .6, a: 'book', b: 'memo' }); }
    this.set(big ? { d: 'r', p: .55, a: t, b: k } : k === 'toc' ? { d: 'r', p: .2, a: 'toc', b: t }
      : isAi(k) ? this.has('cards') ? this.plain ? { d: 'r', p: .7, a: 'book', b: { d: 'c', p: .45, a: 'cards', b: k } } : by('cards', { d: 'c', p: .45, a: 'cards', b: k }) : { d: 'r', p: .68, a: t, b: k }
      : k === 'cards' ? ai ? by(ai, { d: 'c', p: .45, a: 'cards', b: ai }) : t === 'book' ? PRESETS[1][1] : { d: 'r', p: .74, a: t, b: 'cards' }
      : this.has('cards') && !this.plain ? by('cards', { d: 'c', p: .6, a: 'cards', b: 'memo' }) : by('book', { d: 'c', p: .72, a: 'book', b: 'memo' }));
  }
  swap(a, b) { if (this.full === a) this.full = b; this.set(swap(this.tree, a, () => b)); }
  remove(k) { if (k === 'cards' && this.two && this.plain) { this.kept = false; return this.place(); } if (k !== 'book' && this.has(k)) { let t = without(this.tree, k); if (k === 'club' && t === 'book' && this.old) t = PRESETS[1][1]; if (WIDE.includes(k) || k === 'memo') { this.full = null; if (t === 'book' && this.was) t = this.was; this.was = null; } if (t.d === 'r' && t.a === 'book' && t.b === 'cards') t = PRESETS[1][1]; this.set(t); } }
  // 两格对调；把一格换成别的，那样东西已经开着，就是对调；在一格旁边再切出一格
  trade(a, b) { this.set(trade(this.tree, a, b)); }
  turn(k, to) { if (k === to) return; if (this.full === k) this.full = null; this.has(to) ? this.trade(k, to) : this.set(swap(this.tree, k, () => to)); }
  split(k, d, kind) { const t = this.has(kind) && kind !== 'book' ? without(this.tree, kind) : this.tree; if (k === kind || this.has(kind) && kind === 'book') return; this.full = null; this.set(swap(t, k, () => ({ d, p: .5, a: k, b: kind }))); }
  // 再开一个 AI：从最大的那个 AI 格里切，够高就上下切，不够高就左右切，不叠成一摞薄片
  get spare() { return AIS.find((k) => !this.has(k)); }
  more(k) {
    const n = this.spare; if (!n) return null; if (!this.has(k)) { this.add(n); return n; }
    const { cells } = cut(this.view, { x: 0, y: 0, w: innerWidth, h: this.high }), size = (o) => cells[o].w * cells[o].h, from = AIS.filter((o) => cells[o]).sort((a, b) => size(b) - size(a) - (a === k) + (b === k))[0], r = cells[from]; this.split(from, r.h >= 600 || r.w < 460 ? 'c' : 'r', n); return n;
  }
  dock(k, to, side) { if (k === to) return; if (side === 'mid') return this.trade(k, to); const t = without(this.tree, k), first = side === 'left' || side === 'top'; this.set(swap(t, to, () => ({ d: side === 'left' || side === 'right' ? 'r' : 'c', p: .5, a: first ? k : to, b: first ? to : k }))); }
  leave() { this.on = false; this.full = null; this.root.classList.remove('filled'); for (const [k, e] of Object.entries(this.h.els)) { e.classList.remove('cell'); if (k !== 'book') { e.style.cssText = ''; if (!isAi(k)) e.hidden = true; } } for (const e of [...Object.values(this.heads), ...this.lines]) e.remove(); this.heads = {}; this.lines = []; }
  enter() { this.on = true; this.place(); }

  place(live) {
    if (!this.on) return; const H = this.high, { cells, lines } = cut(this.view, { x: 0, y: 0, w: innerWidth, h: H }), { els } = this.h, bare = this.plain && this.root.classList.contains('bare');
    const full = cells[this.full] ? this.full : null; this.root.classList.toggle('filled', !!full);
    for (const [k, e] of Object.entries(els)) {
      let r = k === full ? { x: 0, y: 0, w: innerWidth, h: H } : cells[k]; e.classList.toggle('cell', !!r); e.classList.toggle('filledcell', !!full && k === full); if (!isAi(k)) e.hidden = !r; if (!r) { this.heads[k]?.remove(); delete this.heads[k]; continue; }
      if (k !== 'book') {
        if (r.y < BAR) r = { ...r, y: BAR, h: r.h - BAR + r.y }; const named = !this.plain && k !== full;
        if (named) { const h = this.heads[k] ??= this.head(k); if (!h.isConnected) this.root.append(h); h.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${HEAD}px`; r = { ...r, y: r.y + HEAD, h: r.h - HEAD }; } else { this.heads[k]?.remove(); delete this.heads[k]; }
      } else { const s = this.root.style; s.setProperty('--bx', r.x + 'px'); s.setProperty('--by', r.y + 'px'); s.setProperty('--bw', r.w + 'px'); s.setProperty('--bh', r.h + 'px'); s.setProperty('--find', Math.max(0, Math.min(350 - r.x, innerWidth - r.x - r.w)) + 'px'); s.setProperty('--shift', (cells.cards?.w ?? 0) / 2 + 'px'); }
      e.style.left = r.x + 'px'; e.style.top = r.y + (isAi(k) ? this.top : 0) + 'px'; e.style.width = r.w + 'px'; e.style.height = r.h + 'px';
    }
    while (this.lines.length > lines.length) this.lines.pop().remove();
    lines.forEach((l, i) => { const e = this.lines[i] ??= this.line(); if (!e.isConnected) this.root.append(e); e._l = l; e.className = 'cutline ' + (l.row ? 'row' : 'col'); e.hidden = bare; const top = l.row ? Math.max(BAR, l.r.y) : 0; e.style.cssText = l.row ? `left:${l.at - 5}px;top:${top}px;height:${l.r.y + l.r.h - top}px` : `top:${l.at - 5}px;left:${l.r.x}px;width:${l.r.w}px`; });
    this.h.placed(cells, live);
  }
  line() {
    const e = make('div', 'cutline'); e.setAttribute('role', 'separator');
    e.onpointerdown = (d) => {
      d.preventDefault(); e.setPointerCapture(d.pointerId); document.body.classList.add('cutting'); let moved = false;
      e.onpointermove = (m) => { const l = e._l, p = l.row ? (m.clientX - l.r.x) / l.r.w : (m.clientY - this.top - l.r.y) / l.r.h, walk = (t, path) => path ? { ...t, [path[0]]: walk(t[path[0]], path.slice(1)) } : { ...t, p: Math.min(.9, Math.max(.1, p)) }; moved = true; this.tree = walk(this.tree, l.path); this.raf ??= requestAnimationFrame(() => { this.raf = null; this.place(true); }); };
      e.onpointerup = e.onpointercancel = () => { e.onpointermove = e.onpointerup = e.onpointercancel = null; cancelAnimationFrame(this.raf); this.raf = null; document.body.classList.remove('cutting'); if (moved) this.set(this.tree); };
    };
    return e;
  }
  // 按住格子的名字拖：落在别的格子边上就嵌进那一边，落在正中就对调。点一下名字换成别的、再切一格
  head(k) {
    const h = make('div', 'cellhead'), name = make('button', 'cname', KINDS[k]); name.title = '点一下换成别的，按住拖到别处'; name.onclick = () => { if (!h._moved) this.h.menu(name, k); }; h.append(name); h.dataset.k = k;
    if (isAi(k)) { const a = make('button', 'moreai', '再开一个'); a.onclick = () => this.h.more(k); h.append(a); } else { const x = make('button', '', '收起'); x.onclick = () => this.h.shut(k); h.append(x); }
    h.onpointerdown = (d) => { h._moved = false; if (d.target.closest('button:not(.cname)') || d.button) return; this.drag(h, d, k, (m) => [m.clientX, m.clientY - this.top], () => ({ x: 0, y: 0, w: innerWidth, h: this.high }), this.root); };
    return h;
  }
  // 拖一格。真的格子和小图里的格子用同一套；at 把手的位置换成那块地方里的位置
  drag(h, d, k, at, area, home) {
    let drop = null, to = null; document.body.classList.add('headheld');
    h.onpointermove = (m) => {
      if (!drop) { if (Math.hypot(m.clientX - d.clientX, m.clientY - d.clientY) < 6) return; h._moved = true; h.setPointerCapture(d.pointerId); drop = make('div', 'dropzone'); home.append(drop); document.body.classList.add('cutting'); }
      const [mx, my] = at(m), { cells } = cut(this.tree, area(), home === this.root ? undefined : [20, 16]), hit = Object.entries(cells).find(([, r]) => mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h); to = null;
      if (hit && hit[0] !== k) { const [n, r] = hit, x = (mx - r.x) / r.w, y = (my - r.y) / r.h, mid = x > .3 && x < .7 && y > .3 && y < .7, side = mid ? 'mid' : Object.entries({ left: x, right: 1 - x, top: y, bottom: 1 - y }).sort((a, b) => a[1] - b[1])[0][0], row = side === 'left' || side === 'right', col = side === 'top' || side === 'bottom'; to = [n, side]; drop.style.cssText = `left:${r.x + (side === 'right' ? r.w / 2 : 0)}px;top:${r.y + (side === 'bottom' ? r.h / 2 : 0)}px;width:${row ? r.w / 2 : r.w}px;height:${col ? r.h / 2 : r.h}px`; }
      drop.hidden = !to;
    };
    h.onpointerup = h.onpointercancel = (u) => { h.onpointermove = h.onpointerup = h.onpointercancel = null; document.body.classList.remove('cutting', 'headheld'); drop?.remove(); if (to && u.type === 'pointerup') { this.dock(k, ...to); this.h.moved?.(); } setTimeout(() => { h._moved = false; }, 0); };
  }
  // 眼下这一版的小图：点一格换成别的或再切一刀，拖着换位置
  plan(w, h) {
    const e = make('div', 'plan'), { cells } = cut(this.view, { x: 0, y: 0, w, h }, [20, 16]); e.style.cssText = `width:${w}px;height:${h}px`;
    for (const [k, r] of Object.entries(cells)) { const b = make('button', k, KINDS[k]); b.dataset.k = k; b.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w - 3}px;height:${r.h - 3}px`; b.onclick = () => { if (!b._moved) this.h.menu(b, k); }; b.onpointerdown = (d) => { b._moved = false; if (!d.button) this.drag(b, d, k, (m) => { const q = e.getBoundingClientRect(); return [m.clientX - q.x, m.clientY - q.y]; }, () => ({ x: 0, y: 0, w, h }), e); }; e.append(b); }
    return e;
  }
}
// 小图：按同一套算法画格子
export function mini(t) { const e = make('span', 'mini'), { cells } = cut(clean(t) ?? 'book', { x: 0, y: 0, w: 60, h: 42 }, [4, 4]); if (t.d && t.p == null) return mini({ ...t, p: .72 }); for (const [k, r] of Object.entries(cells)) { const i = make('i', k); i.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w - 2}px;height:${r.h - 2}px`; e.append(i); } return e; }
