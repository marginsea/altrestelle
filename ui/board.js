// 画布。节点有种类，左边进、右边出，线上真的传东西：前面一改，后面跟着变。
// 自由：摆在哪就在哪；流程：从左到右自动排。拖、看、撤销、存沿用导图那一套
import { WEB, parse, spread, sides } from './web.js';
import { MapCanvas, WORDS, TONES, make, uid } from './map.js';
import { place, outline } from './flow.js';
import { KINDS, WAYS, READY, kOf, pickOf, feed, reaches, blocks, article, material, mark, ready, moveLit, flipLit, tidyLit, cutLit } from './wire.js';
import { prose } from './talk.js';
const NS = 'http://www.w3.org/2000/svg', TAKES = ['arg', 'vs', 'ask', 'out'], SIDED = ['note', 'ex'], OUT = { t: [0, -1], r: [1, 0], b: [0, 1], l: [-1, 0] }, BACK = { t: 'b', b: 't', l: 'r', r: 'l' }, edge = (b, s, d) => [b.cx + OUT[s][0] * (b.w / 2 + d), b.cy + OUT[s][1] * (b.h / 2 + d)], one = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const HINT = { arg: '由此得出什么', vs: '同在哪，异在哪', ask: '想怎么问', out: '题目', note: '写点什么' };

export class Board extends MapCanvas {
  // 多出来的 hooks：every() 所有摘录；tell(请求, 流式) 问 AI；who() 发给谁；copy(文字)
  constructor(el, hooks) { super(el, hooks); this.ports = new Map(); this.runs = new Map(); this.stage.classList.add('board'); if (!hooks.flat) { this.page = make('div', { className: 'mread', hidden: true, tabIndex: -1 }); el.append(this.page); this.page.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') this.shut(); }; } }
  get label() { return '画布'; }
  title(m) { return m.name || one(m.nodes.map((n) => n.h || n.t || n.q || this.h.ex(n.ex)?.quote).find(Boolean)).slice(0, 18) || '空白画布'; }

  // ---- 哪一张 ----
  begin(bookId) { this.close(); this.bookId = bookId; const m = this.h.maps().filter((m) => m.bookId === bookId).sort((a, b) => b.updated - a.updated)[0]; m ? this.open(m) : this.empty(); }
  empty() { this.close(); this.none.hidden = false; this.none.replaceChildren(this._choices()); this.drawBar(); this.drawStrip(); }
  _choices() { const b = (t, sub, f, pic) => make('button', { onclick: f }, pic, make('b', { textContent: t })); return make('div', { className: 'ready' }, b('空白画布', '想到哪摆到哪', () => this.create(), make('span', { className: 'thumb' }, ...[['ex', 24, 20, 38, 30], ['note', 86, 40, 44, 20], ['note', 48, 68, 40, 18]].map(([c, x, y, w, h]) => { const i = make('i', { className: c }); i.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`; return i; }))), ...READY.map(([t, sub, kind = 'flow']) => b(t, sub, () => this.create(kind, t), thumb(t))), ...(this.h.web ? [b('关系图', '', (e) => this.webMenu(e.currentTarget), thumb('关系图'))] : [])); }
  create(kind = 'free', name = '') { const r = name ? ready(name, this.h.all(this.bookId), uid) : { nodes: [], links: [] }; this.open({ id: uid(), what: 'board', bookId: this.bookId, name, kind, dir: 'r', auto: false, slim: false, seen: [], ...r }); this.save(); }
  close() { if (this.page) this.page.hidden = true; if (this.none) this.none.hidden = true; if (this.list) this.list.hidden = true; super.close(); this.ports.clear(); this.frames?.clear(); this.held = this.gd = null; CSS.highlights?.delete('lit'); }
  sync() { if (this.wait) return; this.wait = requestAnimationFrame(() => { this.wait = 0; if (this.m) { this.draw(); this.drawStrip(); } }); }
  commit() { const m = this.m; if (m.groups?.length) { const live = new Set(m.nodes.map((n) => n.id)); for (const g of m.groups) g.ids = g.ids.filter((i) => live.has(i)); m.groups = m.groups.filter((g) => g.ids.length); } if (m.kind === 'free') this._order(); super.commit(); }
  words() { const o = this.m.nodes.filter((n) => kOf(n) === 'out'); return o.length ? o.map((n) => article(n.t, this.flow.get(n.id)?.ins[0] ?? [])).join('\n') : outline({ ...this.m, nodes: this.m.nodes.map((n) => n.h ? { ...n, t: [n.h, n.t].filter(Boolean).join('：') } : n) }, this.h.ex) + (this.m.groups ?? []).map((g) => `\n## ${g.name || '一组'}\n\n${g.ids.map((i) => this._node(i)).filter(Boolean).map((n) => `- ${one([n.h, n.ex ? this.xOf(n).quote : n.t].filter(Boolean).join('：'))}`).join('\n')}\n`).join(''); }

  // ---- 画 ----
  hidden() { return new Set(); }
  draw(quick) { if (!this.m) return; this.sided = this.m.kind === 'free' && this.m.links.some((l) => l.sa || l.sb); this.flow = feed(this.m, (n) => this.xOf(n), this.h.all?.(this.m.bookId) ?? []); super.draw(quick); this._glow(); }
  // 标亮不动字，只在字底下上色；写的时候也看得见
  _glow() {
    if (!globalThis.Highlight) return; const all = []; for (const n of this.see) if (n.hl && !n.ex) { const w = this.els.get(n.id)._w, at = (v) => { const k = document.createTreeWalker(w, NodeFilter.SHOW_TEXT); let o = 0, t; while ((t = k.nextNode())) { if (v <= o + t.length) return [t, v - o]; o += t.length; } return null; }; for (const [a, b] of n.hl) { const p = at(a), q = at(b) ?? at(w.textContent.length); if (p && q) { const r = document.createRange(); r.setStart(...p); r.setEnd(...q); all.push(r); } } } CSS.highlights.set('lit', new Highlight(...all));
  }
  _fill(n) {
    const k = kOf(n); let e;
    if (k === 'note' || n.ex) { e = super._fill(n); e.classList.remove('box', 'slot'); e._secs = null; if (k === 'note' && !n.g) { if (!e._h?.isConnected) { e._h = make('div', { className: 'th' }); e._w.before(e._h); } const on = this.editing === n; if (!on && e._h.textContent !== (n.h ?? '')) e._h.textContent = n.h ?? ''; e._h.hidden = !n.h && !on; e.classList.toggle('titled', !!n.h); e.classList.toggle('wide', (n.t ?? '').length > 150); } }
    else { e = this._shell(n); this._make(n, k, e); if (this.editing !== n && e._w.textContent !== (n.t ?? '')) e._w.textContent = n.t ?? ''; }
    e._w.dataset.ph = n.ex ? '' : HINT[k] ?? ''; e.dataset.k = k;
    if (e._p !== k) { e._p = k; for (const p of e.querySelectorAll(':scope > .port')) p.remove(); KINDS[k].ins.forEach((name, i) => { const p = make('i', { className: 'port', title: name ? `接到“${name}”` : '从这里接进来' }); p.dataset.i = i; e.lastChild.before(p); }); for (const q of [...e.querySelectorAll(':scope > .knob')].slice(1)) q.remove(); const r = e.querySelector(':scope > .knob'); r.hidden = !!KINDS[k].end; r.dataset.s = 'r'; if (!KINDS[k].end) for (const s of SIDED.includes(k) ? 'tbl' : 'tb') { const q = make('button', { className: 'knob', tabIndex: -1, title: '拉出一条线' }); q.dataset.s = s; e.lastChild.before(q); } }
    for (const p of e.querySelectorAll(':scope > .port')) p.classList.toggle('has', this.m.links.some((l) => l.b === n.id && !(this.sided && SIDED.includes(k)) && (l.i ?? 0) === +p.dataset.i));
    return e;
  }
  _make(n, k, e) {
    const { ins } = this.flow.get(n.id), run = this.runs.get(n.id), pile = k === 'ask' ? material(ins[0]) : null, sig = pile && mark((WAYS[n.way] || n.t || '') + pile.text), xs = k === 'pile' ? this.h.all(this.m.bookId) : null;
    const key = JSON.stringify([k, n.from, n.way, n.a, !!run, ins, sig && [n.sig === sig, pile.n], xs && pickOf(n.from, xs).map((x) => [x.id, x.quote, x.note]), xs?.length, k === 'ask' && this.h.who?.()]); if (e._k === key) return;
    const was = e._k; e._k = key; e.className = 'mn ' + (k === 'ex' ? 'slot' : 'box'); e.classList.toggle('on', this.sel.has(n.id));
    const w = e._w = make('div', { className: 'words' }), box = e.firstChild, btn = (t, f, cls = '') => make('button', { textContent: t, className: cls, onclick: f }), head = (r = '') => make('div', { className: 'nh' }, make('b', { textContent: KINDS[k].name }), make('small', { textContent: r }));
    const said = (i) => [i.h, i.t].filter(Boolean).join('：'), row = (i, full) => make('li', { title: i.q || said(i) }, ...(i.rel ? [make('em', { textContent: i.rel })] : []), i.q ? `“${full ? i.q : one(i.q)}”` : full ? said(i) : one(said(i))), sec = (name, items, empty, full) => make('section', {}, make('h4', { textContent: name }), items.length ? make('ol', { className: full ? 'full' : '' }, ...items.map((i) => row(i, full))) : make('p', { className: 'wait', textContent: empty }));
    const clip = (...kids) => make('div', { className: 'clip' }, ...kids); let secs = null;
    if (k === 'ex') box.replaceChildren(btn('挑一张卡片', () => this.choose(n)));
    if (k === 'pile') {
      const got = pickOf(n.from, xs), sel = make('select', { ariaLabel: '收哪些' }), opts = [['', '整本书'], ['note', '写了批注的'], ...[...new Set([...xs.map((x) => x.chapter).filter(Boolean), ...(n.from?.startsWith('ch:') ? [n.from.slice(3)] : [])])].map((c) => ['ch:' + c, c])];
      sel.append(...opts.map(([v, t]) => make('option', { value: v, textContent: t }))); sel.value = n.from ?? ''; sel.onchange = () => { n.from = sel.value; this.commit(); }; sel.onkeydown = (d) => d.stopPropagation();
      box.replaceChildren(head(`${got.length} 条`), sel, got.length ? make('ol', {}, ...got.slice(0, 5).map((x) => make('li', { textContent: `“${one(x.quote)}”`, title: x.quote }))) : make('p', { className: 'wait', textContent: '还没有，摘了就会自己进来' }), ...(got.length > 5 ? [make('small', { className: 'more', textContent: `还有 ${got.length - 5} 条` })] : []));
    }
    if (k === 'arg') { secs = [sec('前提', ins[0], '把卡片接到这里'), sec('反驳', ins[1], '有人不同意吗')]; box.replaceChildren(head(ins[0].length ? `${ins[0].length} 条前提` : ''), ...secs, make('h4', { className: 'so', textContent: '所以' }), w); }
    if (k === 'vs') { secs = [sec('这边', ins[0], '接一段过来', true), sec('那边', ins[1], '再接一段', true)]; box.replaceChildren(head(), ...secs, make('h4', { className: 'so', textContent: '我看' }), w); }
    if (k === 'ask') {
      const way = Object.hasOwn(WAYS, n.way) ? n.way : '串起来', seg = make('div', { className: 'seg' }, ...Object.keys(WAYS).map((t) => { const b = btn(t, () => { n.way = t; this.commit(); this.pick([n.id]); if (t === '自己问') this.edit(n); }); b.setAttribute('aria-pressed', t === way); return b; }));
      const name = this.h.who?.() ?? 'AI', old = n.a && n.sig !== sig, text = clip(...(n.a ? prose(n.a) : [])); e._ans = text;
      box.replaceChildren(head('AI'), seg, ...(way === '自己问' ? [w] : []), ...(run ? [make('p', { className: 'wait', textContent: '正在看这些材料' }), text, btn('停', () => this.stopRun(n.id), 'go')] : [
        make('p', { className: 'wait', textContent: !pile.n ? '先接几张卡片进来' : old ? '接进来的改过了' : n.a ? '' : `会把这 ${pile.n} 条连同批注发给 ${name}${pile.left ? `，太长，后面 ${pile.left} 条不发` : ''}` }), text, ...(pile.n && (!n.a || old) ? [btn(n.a ? '重新讲' : '讲', () => this.tell(n.id), 'go')] : [])]));
    }
    if (k === 'out') { const b = blocks(ins[0]), len = b.reduce((s, x) => s + x.text.length, 0); box.replaceChildren(head(len ? `${len} 字` : ''), w, b.length ? clip(...b.flatMap(para)) : make('p', { className: 'wait', textContent: '接进来的会在这里连成一篇' })); }
    e._secs = secs; const c = box.querySelector('.clip'); if (c && !this.h.flat) c.classList.toggle('long', c.scrollHeight > c.clientHeight + 4);
    // 前面改了，这里亮一下
    if (was && !run && !this.h.flat && !matchMedia('(prefers-reduced-motion: reduce)').matches) box.animate([{ boxShadow: '0 0 0 3px var(--line)' }, { boxShadow: '0 0 0 9px #0000' }], { duration: 620, easing: 'ease-out' });
  }
  _put(quick) {
    for (const n of this.see) { const e = this.els.get(n.id), h = this.size.get(n.id)?.h ?? 0, at = KINDS[kOf(n)].ins.map((_, i) => e._secs?.[i] ? e._secs[i].offsetTop + 11 : h / 2); this.ports.set(n.id, at); for (const p of e.querySelectorAll(':scope > .port')) p.style.top = at[p.dataset.i] + 'px'; }
    super._put(quick); this._frames();
  }
  _route(a, b, end, l) {
    // 拖出来时挑了边的：从那一边出，从那一边进，箭头指着去处
    // 有一条挑过边，整张都用箭头，不混着来
    const sa = end ? this.side : l?.sa, sb = end ? null : l?.sb ?? (this.sided && SIDED.includes(kOf(this._node(b) ?? {})) ? 'l' : undefined);
    if (this.m.kind === 'free' && (sa && sa !== 'r' || sb)) {
      const A = this._box(a), B = end ? null : this._box(b), i = l?.i ?? 0, ps = end ? null : this.ports.get(b), P = edge(A, sa || 'r', 5), Q = end ? [end.x, end.y] : sb ? edge(B, sb, 6) : [B.x - 6, B.y + (ps?.[Math.min(i, ps.length - 1)] ?? B.h / 2)], u = OUT[sa || 'r'], v = end ? null : OUT[sb || 'l'], k = Math.min(170, Math.max(26, Math.hypot(Q[0] - P[0], Q[1] - P[1]) / 2.3)), c = [P[0] + u[0] * k, P[1] + u[1] * k], d = v ? [Q[0] + v[0] * k, Q[1] + v[1] * k] : Q, mid = (j) => (P[j] + 3 * c[j] + 3 * d[j] + Q[j]) / 8;
      return { d: `M${P[0]} ${P[1]} C${c[0]} ${c[1]} ${d[0]} ${d[1]} ${Q[0]} ${Q[1]}`, tip: v ? `M${Q[0]} ${Q[1]} L${Q[0] + v[0] * 8 - v[1] * 4} ${Q[1] + v[1] * 8 - v[0] * 4} L${Q[0] + v[0] * 8 + v[1] * 4} ${Q[1] + v[1] * 8 + v[0] * 4} Z` : 'M0 0', x: mid(0), y: mid(1) };
    }
    const A = this._box(a), p = [A.x + A.w + 4, A.cy], B = end ? null : this._box(b), i = l?.i ?? 0, at = end ? null : this.ports.get(b), q = end ? [end.x, end.y] : [B.x - 5, B.y + (at?.[Math.min(i, at.length - 1)] ?? B.h / 2)], dx = q[0] - p[0], tip = 'M0 0'; if (!end && Math.abs(q[1] - p[1]) < 2) q[1] = p[1];
    if (this.m.kind === 'flow' && !end && dx > 30) { const m = q[0] - 34 - i * 10; return { d: `M${p[0]} ${p[1]} L${m} ${p[1]} L${m} ${q[1]} L${q[0]} ${q[1]}`, tip, x: (p[0] + m) / 2, y: p[1] }; }
    const k = dx > 0 ? Math.max(34, dx / 2) : Math.min(190, 60 - dx / 3); return { d: `M${p[0]} ${p[1]} C${p[0] + k} ${p[1]} ${q[0] - k} ${q[1]} ${q[0]} ${q[1]}`, tip, x: (p[0] + q[0]) / 2, y: (p[1] + q[1]) / 2 };
  }

  // ---- 接 ----
  // 上面的在前：摆放的高低就是先后，成文也按这个来
  _order() { const y = (id) => { const n = this._node(id), p = this.at.get(id), v = this.m.kind === 'free' ? n?.y : p?.y; return v == null ? 1e9 : v + (this.size.get(id)?.h ?? 0) / 2; }, ys = new Map(this.m.nodes.map((n) => [n.id, y(n.id)])); this.m.links.sort((p, q) => ys.get(p.a) - ys.get(q.a) || ys.get(p.b) - ys.get(q.b)); if (this.m.kind === 'flow') this.m.nodes.sort((a, b) => ys.get(a.id) - ys.get(b.id)); }
  _reorder() { this._order(); }
  // 接一条。接不上就说为什么。i 是接哪个端口，没说就挑空的
  tie(a, b, i) {
    const A = this._node(a), B = this._node(b), ins = B && KINDS[kOf(B)].ins; if (!A || !B || a === b) return null;
    if (KINDS[kOf(A)].end) return this.h.say('成文是最后一步，后面不接东西'), null; if (!ins.length) return this.h.say('一组摘录自己会收，不用接'), null;
    if (reaches(this.m.links, b, a)) return this.h.say('这样连会绕成一圈'), null;
    if (i == null) { i = 0; if (kOf(B) === 'vs' && this.m.links.some((l) => l.b === b && !l.i)) i = 1; }
    const had = this.m.links.find((l) => l.a === a && l.b === b); if (had) { had.i = i || undefined; return had; } const l = { id: uid(), a, b, ...(i ? { i } : {}) }; this.m.links.push(l); return l;
  }
  link(a, b) { return this.tie(a, b); }
  _port(n, p) { const at = this.ports.get(n.id) ?? [], y = p.y - this._box(n.id).y; return at.length > 1 ? y > (at[1] - 16) ? 1 : 0 : undefined; }
  _paste(t) { const n = this.add({ k: 'note', t: t.trim().slice(0, 4000) }); this.pick([n.id]); }
  get _slots() { return false; }
  // 点一下边上的圆点：旁边长出一张接好的便笺，直接写
  _plus(n) { const s = this.m.kind === 'free' ? this.side || 'r' : 'r', b = this._box(n.id), [x, y] = edge(b, s, 60); this.put('note', { x, y: s === 'r' ? y + 12 : y, side: s, clear: true }, [n.id]); }
  // 拖着对齐：靠近别人的边和中线就吸过去，按住 ⌥ 不吸
  _snap(was, set, dx, dy, off) {
    this.lay ??= ['x', 'y'].map((c) => make('i', { className: 'guide ' + c, hidden: true })); if (!this.lay[0].isConnected) this.world.append(...this.lay); const [gx, gy] = this.lay; gx.hidden = gy.hidden = true; if (!set || this.m.kind !== 'free') return [dx, dy]; if (off) return [dx, dy];
    const bs = [...set].filter((i) => was.has(i)).map((i) => ({ ...was.get(i), ...this.size.get(i) })); if (!bs.length) return [dx, dy]; const x = Math.min(...bs.map((b) => b.x)) + dx, y = Math.min(...bs.map((b) => b.y)) + dy, r = Math.max(...bs.map((b) => b.x + b.w)) + dx, d = Math.max(...bs.map((b) => b.y + b.h)) + dy, near = 7 / this.view.z; let bx, by;
    for (const o of this.see) { if (set.has(o.id)) continue; const b = this._box(o.id); if (Math.abs(b.cx - (x + r) / 2) > 1400 || Math.abs(b.cy - (y + d) / 2) > 1400) continue; for (const [a, q] of [[x, b.x], [r, b.x + b.w], [(x + r) / 2, b.cx]]) { const v = q - a; if (Math.abs(v) < near && (!bx || Math.abs(v) < Math.abs(bx.v))) bx = { v, q, b }; } for (const [a, q] of [[y, b.y], [d, b.y + b.h], [(y + d) / 2, b.cy]]) { const v = q - a; if (Math.abs(v) < near && (!by || Math.abs(v) < Math.abs(by.v))) by = { v, q, b }; } }
    const X = x + (bx?.v ?? 0), Y = y + (by?.v ?? 0), w = 1 / this.view.z; if (bx) { const t = Math.min(Y, bx.b.y); gx.hidden = false; gx.style.cssText = `left:${bx.q - w / 2}px;top:${t}px;width:${w}px;height:${Math.max(Y + d - y, bx.b.y + bx.b.h) - t}px`; } if (by) { const t = Math.min(X, by.b.x); gy.hidden = false; gy.style.cssText = `top:${by.q - w / 2}px;left:${t}px;height:${w}px;width:${Math.max(X + r - x, by.b.x + by.b.w) - t}px`; }
    return [dx + (bx?.v ?? 0), dy + (by?.v ?? 0)];
  }
  // 照样再来一份，连同它们之间的线
  twin() { const ids = [...this.sel].filter((i) => this._node(i)), to = new Map(ids.map((i) => [i, uid()])); if (!ids.length) return; for (const i of ids) { const { ex, ...n } = structuredClone(this._node(i)); this.m.nodes.push({ ...n, ...(ex && { ex }), id: to.get(i), ...(n.x != null && { x: n.x + 28, y: n.y + 28 }) }); } for (const l of this.m.links.filter((l) => to.has(l.a) && to.has(l.b))) this.m.links.push({ ...l, id: uid(), a: to.get(l.a), b: to.get(l.b) }); this.commit(); this.pick([...to.values()]); }
  _around(n, l, p) {
    const at = { x: p.x, y: p.y }, rest = ['pile', ...TAKES].map((k) => [KINDS[k].name, () => this.put(k, at, [])]);
    if (l) return this._tieActs(l); if (!n) return [['写便笺', () => this.put('note', at, [])], ['放卡片', () => this.tray()], null, ...rest, null, ...(this.past.length ? [['撤销', () => this.undo()]] : []), ...(this.m.kind === 'free' && this.m.nodes.length > 1 ? [['理一理', () => this.tidy()]] : []), ['看全', () => this.fit(true)]];
    const k = kOf(n), many = this.sel.size > 1, gives = [...this.sel].some((i) => !KINDS[kOf(this._node(i))].end);
    return [...(many ? [] : k === 'ex' && n.ex ? [['写批注', () => this.edit(n)], ['回到书里', () => this.h.jump(n)], ['换一张', () => this.choose(n)]] : [[k === 'ex' ? '挑一张' : '改字', () => this.edit(n)]]), ...(gives ? [null, ...['note', ...TAKES].map((x) => [`接到${KINDS[x].name}`, () => this.put(x)])] : []), null, ...(many && this.m.kind === 'free' ? [['圈成一组', () => this.circle()]] : []), ['再来一份', () => this.twin()], ...this._sizes(), null, ['去掉', () => this.remove()]];
  }
  tidy() { for (const [i, p] of place(this.see, this.ties, this.size, 'r', 90)) Object.assign(this._node(i), p); this.commit(); this.fit(); }
  _with(i) { return [i]; }
  _onto(p, set) { if (this.gd) return null; this.dp = p; const t = this._hit(p, set); return t && TAKES.includes(kOf(t)) && [...set].some((i) => !KINDS[kOf(this._node(i))].end) ? t : null; }
  _into(to) { const i = this._port(to, this.dp); for (const s of [...this.sel]) this.tie(s, to.id, i); this.commit(); }
  _down(e) { this.side = e.target.closest('.knob')?.dataset.s; super._down(e); }
  _sides(l, sa, sb) { if (!l || this.m.kind !== 'free') return; l.sa = sa && sa !== 'r' ? sa : undefined; l.sb = sb && sb !== 'l' ? sb : undefined; }
  // 松在谁身上，接离手最近的一边；松在正中，接朝着来处的那边
  _side(to, p, from) { if (!SIDED.includes(kOf(to))) return; const B = this._box(to.id); let u = (p.x - B.cx) / B.w, v = (p.y - B.cy) / B.h; if (Math.abs(u) < .24 && Math.abs(v) < .24) { const A = this._box(from); u = (A.cx - B.cx) / (A.w + B.w); v = (A.cy - B.cy) / (A.h + B.h); } return Math.abs(u) >= Math.abs(v) ? u > 0 ? 'r' : 'l' : v > 0 ? 'b' : 't'; }
  _flip(l) { const { sa, sb } = l; super._flip(l); if (sa || sb) this._sides(l, SIDED.includes(kOf(this._node(l.a))) ? sb ?? 'l' : 'r', SIDED.includes(kOf(this._node(l.b))) ? sa ?? 'r' : 'l'); }
  _wired(n, to, p, u) {
    const side = this.side; if (to) { const sb = this._side(to, p, n.id), l = this.tie(n.id, to.id, this._port(to, p)); this._sides(l, side, sb); this.commit(); if (l) this.pick([], l.id); return; }
    const dot = this.world.appendChild(make('i', { className: 'dotat' })); dot.style.transform = `translate(${p.x}px, ${p.y}px)`; this.h.menu(dot, ['note', ...TAKES].map((k) => [KINDS[k].name, () => this.put(k, { x: p.x, y: p.y, side: this.m.kind === 'free' ? side : 'r' }, [n.id])])); setTimeout(() => dot.remove(), 0);
  }
  // 加一个。选着别的就接上：来源接到它前面，其余接到后面
  put(k, at, from) {
    const near = from ?? [...this.sel].filter((i) => this._node(i)), source = k === 'ex' || k === 'pile', to = source && near.length === 1 && TAKES.includes(kOf(this._node(near[0]))) ? near[0] : null, ups = source ? [] : near.filter((i) => !KINDS[kOf(this._node(i))].end);
    const n = { id: uid(), k, t: '', ...(k === 'ask' && { way: '串起来' }), ...(k === 'pile' && { from: '' }) }; this.m.nodes.push(n); for (const i of ups) { const l = this.tie(i, n.id); if (at?.side) this._sides(l, at.side, k === 'note' ? BACK[at.side] : 'l'); } if (to) this.tie(n.id, to);
    if (this.m.kind === 'free') {
      this.draw(true); const s = this.size.get(n.id), r = ups.map((i) => this._box(i)), v = this.view, W = this.stage.clientWidth, H = this.stage.clientHeight; delete n.x; delete n.y;
      const p = at?.side ? { r: { x: at.x + 6, y: at.y - 40 }, l: { x: at.x - s.w - 6, y: at.y - s.h / 2 }, b: { x: at.x - s.w / 2, y: at.y + 6 }, t: { x: at.x - s.w / 2, y: at.y - s.h - 6 } }[at.side] : at ?? (r.length ? { x: Math.max(...r.map((b) => b.x + b.w)) + 90, y: r.reduce((t, b) => t + b.cy, 0) / r.length - s.h / 2 } : to ? { x: this._box(to).x - s.w - 90, y: this._box(to).y } : { x: (W / 2 - v.x) / v.z - s.w / 2, y: (H / 2 - v.y) / v.z - s.h / 2 }); n.x = Math.round(p.x); n.y = Math.round(p.y); if (!at || at.clear) this._clear(n);
    }
    this.born = k === 'note' ? n.id : null; this.commit(); this.pick([n.id]); this.show(n.id); if (k === 'ex') this.choose(n); else if (k === 'note' || k === 'arg' || k === 'vs') this.edit(n); return n;
  }
  addEx(id, at, up) {
    const to = this._node(up); if (to && kOf(to) === 'ex' && !to.ex) { to.ex = id; this.commit(); this.pick([to.id]); return to; }
    let n = this.m.nodes.find((o) => o.ex === id); const takes = to && TAKES.includes(kOf(to)); if (n && at && this.m.kind === 'free') { n.x = Math.round(at.x); n.y = Math.round(at.y); }
    if (!n) { const b = takes && this.m.kind === 'free' && this._box(to.id); n = { id: uid(), k: 'ex', t: '', ex: id }; if (b) { n.x = Math.round(b.x - 300); n.y = Math.round(b.y); this.m.nodes.push(n); this.draw(true); this._clear(n); } else n = this.add(n, at); }
    if (takes) this.tie(n.id, to.id, at ? this._port(to, at) : undefined); this.commit(); this.pick([n.id]); this.show(n.id); return n;
  }
  child(up, at) { if (up && KINDS[kOf(up)].end) return; const n = this.add({ k: 'note', t: '' }, at, up?.id); this.born = n.id; this.pick([n.id]); this.show(n.id); this.edit(n); }
  sibling(n) { const k = kOf(n); if (k !== 'note' && k !== 'ex') return this.edit(n); super.sibling(n); const e = this.editing, g = e && this._group(n.id); this.born = e?.id; if (g) { g.ids.push(e.id); this._frames(); } }
  _blank(n) { return kOf(n) === 'note' && !n.g && !n.h && (this.born === n.id || !this.m.links.some((l) => l.a === n.id || l.b === n.id)); }
  edit(n, title = this.onTitle) {
    this.onTitle = false; if (kOf(n) === 'ex' && !n.ex) return this.choose(n); const e = this.els.get(n.id); if (!e?._w.isConnected) return; super.edit(n); const w = e._w, h = kOf(n) === 'note' && !n.g ? e._h : null; if (!h || this.editing !== n) return;
    const write = w.oninput, leave = (d) => { if (this.editing === n && d.relatedTarget !== h && d.relatedTarget !== w) this.finish(); };
    w.oninput = () => { if (n.hl) n.hl = moveLit(n.hl, n.t ?? '', w.innerText.replace(/\n$/, '')); write(); }; w.onblur = h.onblur = leave; h.contentEditable = 'plaintext-only'; h.oninput = () => { n.h = one(h.innerText) || undefined; this.draw(true); this.save(); };
    if (title) { h.focus({ preventScroll: true }); getSelection().selectAllChildren(h); getSelection().collapseToEnd(); }
  }
  finish() { const n = this.editing, h = n && this.els.get(n.id)?._h; if (h?.isContentEditable) { h.onblur = h.oninput = this.els.get(n.id)._w.onblur = null; n.h = one(h.innerText).slice(0, 300) || undefined; h.contentEditable = 'false'; const t = this.els.get(n.id)._w.innerText.replace(/\s+$/, ''); if (n.hl) n.hl = moveLit(n.hl, n.t ?? '', t); } super.finish(); this.born = null; }
  // 选中几个字标亮；再标一次熄掉
  light() { const n = this.editing, w = n && this.els.get(n.id)?._w, s = getSelection(); if (!w) return; if (!s.rangeCount || s.isCollapsed || !w.contains(s.anchorNode) || !w.contains(s.focusNode)) return this.h.say('先选中几个字'); const r = s.getRangeAt(0), q = document.createRange(); q.selectNodeContents(w); q.setEnd(r.startContainer, r.startOffset); const a = q.toString().length; n.hl = flipLit(n.hl, a, a + r.toString().length, w.textContent.length); this.draw(true); this.save(); }
  _key(e) { if (!this.editing && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); e.stopPropagation(); return this.twin(); } const n = this.editing, h = n && this.els.get(n.id)?._h; if (n && !e.isComposing && e.keyCode !== 229) { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e' && kOf(n) === 'note') { e.preventDefault(); e.stopPropagation(); return this.light(); } if (h && e.target === h && (e.key === 'Enter' || e.key === 'ArrowDown')) { e.preventDefault(); e.stopPropagation(); const w = this.els.get(n.id)._w; w.focus({ preventScroll: true }); getSelection().selectAllChildren(w); return getSelection().collapseToEnd(); } } super._key(e); }

  // ---- 圈成一组 ----
  _group(id) { return this.m.groups?.find((g) => g.ids.includes(id)); }
  _ring(ids) { const b = super.bounds(ids.filter((i) => this.at.has(i) && this.size.has(i)).map((id) => ({ id }))); return b && { x: b.x - 24, y: b.y - 54, w: b.w + 48, h: b.h + 78 }; }
  // 拖着的那张还沾着这一圈就还算这一组，拖远了就脱开
  _stay(g, held = this.held) { const rest = held ? g.ids.filter((i) => !held.has(i)) : g.ids; if (!rest.length || rest.length === g.ids.length) return g.ids; const r = this._ring(rest); return g.ids.filter((i) => { if (!held.has(i)) return true; const b = this._box(i); return b.x < r.x + r.w && r.x < b.x + b.w && b.y < r.y + r.h && r.y < b.y + b.h; }); }
  _dropped(set) {
    if (this.gd || !this.m.groups?.length) return; for (const g of this.m.groups) g.ids = this._stay(g, set);
    for (const i of set) { const own = this._group(i); if (own) continue; const b = this._box(i), g = this.m.groups.find((g) => { const r = this._ring(g.ids.filter((j) => !set.has(j))); return r && b.cx > r.x && b.cx < r.x + r.w && b.cy > r.y && b.cy < r.y + r.h; }); g?.ids.push(i); }
  }
  _frames() {
    this.frames ??= new Map(); const list = this.m.kind === 'free' ? this.m.groups ?? [] : [], live = new Set(list.map((g) => g.id)); for (const [id, f] of this.frames) if (!live.has(id)) { f.box.remove(); f.name.remove(); this.frames.delete(id); }
    for (const g of list) {
      let f = this.frames.get(g.id); const r = this._ring(this._stay(g)); if (!r) continue; if (!f) { f = { box: make('div', { className: 'ring' }), name: make('button', { className: 'gname', tabIndex: -1, title: '拖着走一整组；双击改名' }) }; f.name.dataset.g = g.id; this.svg.before(f.box); this.svg.after(f.name); this.frames.set(g.id, f); }
      f.box.className = 'ring ' + (g.tone ?? ''); f.name.className = 'gname' + (g.name ? '' : ' no'); f.name.textContent = g.name || '给这组起个名'; f.box.style.cssText = `transform:translate(${r.x}px,${r.y}px);width:${r.w}px;height:${r.h}px`; f.name.style.cssText = `transform:translate(${r.x + 14}px,${r.y + 8}px);max-width:${r.w - 28}px`;
    }
  }
  bounds(list = this.see) { const b = super.bounds(list); if (!b || list !== this.see || this.m.kind !== 'free') return b; const all = [b, ...(this.m.groups ?? []).map((g) => this._ring(g.ids)).filter(Boolean)], x = Math.min(...all.map((r) => r.x)), y = Math.min(...all.map((r) => r.y)); return { x, y, w: Math.max(...all.map((r) => r.x + r.w)) - x, h: Math.max(...all.map((r) => r.y + r.h)) - y }; }
  circle() { const ids = [...this.sel]; for (const g of this.m.groups ??= []) g.ids = g.ids.filter((i) => !this.sel.has(i)); const g = { id: uid(), name: '', ids }; this.m.groups.push(g); this.commit(); this.pick(ids); this.callGroup(g); }
  callGroup(g) {
    const f = this.frames.get(g.id); if (!f) return; const i = make('input', { className: 'tagin gin', value: g.name, placeholder: '这一组叫什么', ariaLabel: '这一组叫什么', maxLength: 60 }); i.style.transform = f.name.style.transform; f.name.hidden = true; this.world.append(i); i.focus({ preventScroll: true }); i.select(); let done;
    const m = this.m, end = (ok) => { if (done) return; done = 1; if (ok) g.name = i.value.trim(); i.remove(); f.name.hidden = false; if (this.m !== m) return; this.commit(); this.stage.focus({ preventScroll: true }); }; i.onblur = () => end(true); i.onpointerdown = (e) => e.stopPropagation(); i.onkeydown = (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); };
  }
  _grab(t) { const id = t.closest('.gname')?.dataset.g; this.gd = id ? this.m.groups.find((g) => g.id === id) : null; if (!this.gd) return super._grab(t); this.pick(this.gd.ids); return this._node(this.gd.ids[0]); }
  _click(e, n, line, p) { const g = this.gd; this.gd = null; if (g) { const twice = performance.now() - (this.gt0?.t ?? -1e4) < 380 && this.gt0.id === g.id; this.gt0 = { t: performance.now(), id: g.id }; this.pick(g.ids); if (twice) this.callGroup(g); return; } this.onTitle = !!e.target.closest?.('.th'); super._click(e, n, line, p); this.onTitle = false; }
  remove() { if (this.line) return super.remove(); if (!this.sel.size) return; for (const i of this.sel) this.stopRun(i); this.m.nodes = this.m.nodes.filter((n) => !this.sel.has(n.id)); this.m.links = this.m.links.filter((l) => !this.sel.has(l.a) && !this.sel.has(l.b)); this.sel.clear(); this.commit(); this.stage.focus({ preventScroll: true }); }

  // ---- 挑卡片 ----
  choose(n) { this.cards((x) => { this.list.hidden = true; const o = this._node(n.id); if (!o) return; o.ex = x.id; this.commit(); this.pick([o.id]); this.show(o.id); this.stage.focus({ preventScroll: true }); }, true); }
  tray() { this.cards((x) => this.addEx(x.id)); }
  // 一次放很多张：排成几列，放在已有的东西右边
  // ---- 关系图 ----
  webMenu(at) { this.h.menu(at, [['理这一章', () => this.web('chapter')], ['理我的摘录', () => this.web('mine')]]); }
  // 点了才问。理出来的单独一张画布，改、连、删都和自己画的一样
  async web(from) {
    if (this.webbing) return this.h.say('正在理，等一等'); const bookId = this.bookId; this.webbing = true; let r;
    try { const got = await this.h.web(bookId, from, WEB); if (!got) return; r = parse(got.text); if (!r) return this.h.say('这次没理出来，再试一次'); r.name = got.name; } finally { this.webbing = false; }
    if (this.bookId !== bookId) { this.h.say('换了书，没有摆出来'); return; }
    this.finish(); this.flush(); this.none.hidden = true; const ids = r.nodes.map(uid), nodes = r.nodes.map((n, i) => ({ id: ids[i], k: 'note', h: n.n, t: n.d, x: 0, y: 0 })), links = r.links.map(([a, b, t]) => ({ id: uid(), a: ids[a], b: ids[b], ...(t && { t }) }));
    this.open({ id: uid(), what: 'board', bookId, name: r.name, kind: 'free', dir: 'r', auto: false, slim: false, seen: [], nodes, links }); this.draw(true);
    const size = ids.map((i) => this.size.get(i)), at = spread(ids.length, r.links, size), mid = at.findIndex((p) => !p.x && !p.y);
    nodes.forEach((n, i) => { n.x = at[i].x - Math.round(size[i].w / 2); n.y = at[i].y - Math.round(size[i].h / 2); }); if (mid >= 0) nodes[mid].tone = 'dark'; links.forEach((l, i) => { const [a, b] = r.links[i]; [l.sa, l.sb] = sides(at[a], at[b], size[a], size[b]); });
    this.commit(); this.fit();
  }
  addAll(ids) {
    const b = this.m.nodes.length ? this.bounds() : null, was = new Set(this.m.nodes.map((n) => n.id)), fresh = ids.filter((i) => !this.nodeOf(i)).map((ex) => ({ id: uid(), k: 'ex', t: '', ex, x: 0, y: 0 })); this.m.nodes.push(...fresh);
    if (this.m.kind === 'free') { this.draw(true); const cols = Math.min(4, Math.ceil(Math.sqrt(fresh.length))), y = Array(cols).fill(b?.y ?? 0), x0 = b ? b.x + b.w + 80 : 0; for (const n of fresh) { const c = y.indexOf(Math.min(...y)), z = this.size.get(n.id); n.x = Math.round(x0 + c * 276); n.y = Math.round(y[c]); y[c] += z.h + 24; } }
    this.commit(); this.pick(fresh.map((n) => n.id).filter((i) => !was.has(i))); this.fit();
  }

  // ---- 讲一讲 ----
  async tell(id) {
    const m = this.m, n = this._node(id), way = Object.hasOwn(WAYS, n.way) ? n.way : '串起来', q = WAYS[way] || n.t?.trim(), pile = material(this.flow.get(id).ins[0]), last = n.a; if (this.runs.has(id) || !pile.n) return; if (!q) return this.edit(n);
    const run = { id: uid(), text: '' }; this.runs.set(id, run); const now = () => m.nodes.find((o) => o.id === id); let t0 = 0; this.draw();
    try {
      const r = await this.h.tell({ id: run.id, bookId: m.bookId, q, pile: pile.text }, (text) => { if (this.m !== m || this.runs.get(id) !== run) return; const e = this.els.get(id); if (!e?._ans) return; e._ans.replaceChildren(...prose(text)); if (e._ans.previousSibling?.className === 'wait') e._ans.previousSibling.textContent = ''; if (performance.now() - t0 > 140) { t0 = performance.now(); this.draw(true); } });
      const o = now(); if (r?.cut && last) this.h.say('没讲完，留着原来那份'); else if (r?.text && o) { o.a = r.text; o.sig = mark(q + pile.text); if (r.cut) this.h.say('没讲完就停了'); }
    } catch (e) { this.h.say(e.message); }
    this.runs.delete(id); if (this.m === m) { const o = now(), e = this.els.get(id); if (e) e._k = ''; o && o.a !== last ? this.commit() : this.draw(); this.drawStrip(); } else if (now()) this.h.save(m);
  }
  stopRun(id) { const r = this.runs.get(id); if (r) this.h.stop(r.id); }

  // ---- 读全文 ----
  read(n) {
    const k = kOf(n), items = this.flow.get(n.id).ins[0] ?? [], text = k === 'out' ? article(n.t, items) : n.a, b = (t, f) => make('button', { textContent: t, onclick: f });
    this.page.replaceChildren(make('nav', {}, make('span', { className: 'gap' }), b('拷走', () => this.h.copy(text)), b('存成文字', () => this.h.text(this.m, text)), ...(k === 'out' ? [b('变成文章', () => this.toEssay(n))] : []), b('收起', () => this.shut())), make('article', {}, ...(k === 'out' ? [...(n.t ? [make('h1', { textContent: n.t })] : []), ...blocks(items).flatMap(para)] : prose(n.a)))); this.page.hidden = false; this.page.scrollTop = 0; this.page.focus({ preventScroll: true });
  }
  toEssay(n) { const l = blocks(this.flow.get(n.id).ins[0] ?? []); if (!l.length) return this.h.say('还没有接进来的东西'); this.h.write(n.t, l.map((b) => b.hl ? { ...b, parts: cutLit(b.text, b.hl) } : b)); }
  shut() { this.page.hidden = true; this.stage.focus({ preventScroll: true }); }

  // ---- 按钮 ----
  _acts(b) {
    const m = this.m, as = (k) => () => { if (m.kind === k) return; if (k === 'free') for (const n of m.nodes) if (n.x == null) { const p = this.at.get(n.id); if (p) { n.x = p.x; n.y = p.y; } } m.kind = k; this.commit(); this.fit(); };
    const cards = m.nodes.some((n) => n.ex) ? [[m.slim ? '全用卡片' : '全用短条', () => { m.slim = !m.slim; for (const n of m.nodes) delete n.slim; this.commit(); this.fit(); }]] : [], tidy = m.kind === 'free' && m.nodes.length > 1 ? [['理一理', () => this.tidy()]] : [];
    return { ways: [], acts: [['自由摆', as('free'), m.kind === 'free'], ['自动排成流程', as('flow'), m.kind === 'flow'], null, ...tidy, ...cards, ...(this.h.web ? [['关系图：这一章', () => this.web('chapter')], ['关系图：我的摘录', () => this.web('mine')]] : [])] };
  }
  drawList() {
    const all = this.h.maps().sort((a, b) => b.updated - a.updated), row = (m) => { const b = make('button', { onclick: () => this.open(m) }, this.title(m) + ' ', make('small', { textContent: m.bookId !== this.bookId ? `《${this.h.book(m.bookId)?.title ?? '拿走的书'}》` : '' })); if (m.id === this.m?.id) b.className = 'now'; return b; };
    this.list.replaceChildren(...all.filter((m) => m.bookId === this.bookId).map(row), ...all.filter((m) => m.bookId !== this.bookId).map(row), make('div', {}, make('h4', { textContent: '新开一张' }), make('button', { textContent: '空白画布', onclick: () => this.create() }), ...READY.map(([t, sub, kind = 'flow']) => make('button', { onclick: () => this.create(kind, t) }, t + ' ', make('small', { textContent: sub })))));
  }
  drawStrip() {
    if (!this.strip) return; const m = this.m; if (!m || this.line || this.editing && (kOf(this.editing) !== 'note' || this.editing.g)) return super.drawStrip();
    const b = (t, f, on) => { const e = make('button', { textContent: t, onclick: () => { f(e); if (!this.editing && this.list.hidden && this.page.hidden && !this.world.querySelector('.tagin')) this.stage.focus({ preventScroll: true }); } }); e.onpointerdown = (d) => d.preventDefault(); if (on != null) e.setAttribute('aria-pressed', on); return e; }, list = [...this.sel].map((i) => this._node(i)).filter(Boolean), n = this.one;
    if (this.editing) { const w = this.editing; return this.strip.replaceChildren(b('标题', () => this.els.get(w.id)._h.focus({ preventScroll: true })), b('标亮', () => this.light())); }
    if (!list.length) return this.strip.replaceChildren(b('便笺', () => this.put('note')), b('卡片', () => this.tray()), b('别的', (e) => this.h.menu(e, ['pile', ...TAKES].map((k) => [KINDS[k].name, () => this.put(k)]))));
    const k = n && kOf(n), takes = n && TAKES.includes(k), gives = list.some((o) => !KINDS[kOf(o)].end), more = b('接上', (e) => this.h.menu(e, [...(takes ? ['ex', 'pile'].map((x) => [`放进${KINDS[x].name}`, () => this.put(x)]) : []), ...(gives ? ['note', ...TAKES].map((x) => [`接到${KINDS[x].name}`, () => this.put(x)]) : [])]));
    const ring = m.kind === 'free' && list.length && m.groups?.find((g) => g.ids.length === list.length && g.ids.every((i) => this.sel.has(i))), dots = (now, set) => Object.entries(TONES).map(([c, t]) => { const e = b('', () => { set(c || undefined); this.commit(); }, now === c); e.className = 'dot ' + c; e.title = e.ariaLabel = t; return e; });
    if (ring && list.length > 1) return this.strip.replaceChildren(make('span', { textContent: ring.name || '这一组' }), b('改名', () => this.callGroup(ring)), more, ...dots(ring.tone ?? '', (c) => { ring.tone = c; }), b('散开', () => { m.groups = m.groups.filter((g) => g !== ring); this.commit(); }), b('去掉', () => this.remove()));
    const notes = list.filter((o) => kOf(o) === 'note'), tones = notes.length === list.length ? Object.entries(TONES).map(([c, t]) => { const e = b('', () => { for (const o of notes) o.tone = c || undefined; this.commit(); }, notes.every((o) => (o.tone ?? '') === c)); e.className = 'dot ' + c; e.title = e.ariaLabel = t; return e; }) : [], ex = list.filter((o) => o.ex);
    const own = !n ? [make('span', { textContent: `选了 ${list.length} 个` })] : k === 'ex' ? n.ex ? [b('写批注', () => this.edit(n)), b('回到书里', () => this.h.jump(n)), b('换一张', () => this.choose(n))] : [b('挑一张', () => this.choose(n))] : k === 'note' ? [b('改字', () => this.edit(n)), ...(n.g ? [] : [b(n.h ? '改标题' : '加标题', () => this.edit(n, true))])] : k === 'arg' ? [b('写结论', () => this.edit(n))] : k === 'vs' ? [b('写看法', () => this.edit(n))]
      : k === 'ask' ? this.runs.has(n.id) ? [b('停', () => this.stopRun(n.id))] : [b(n.a ? '重新讲' : '讲', () => this.tell(n.id)), ...(n.a ? [b('读全文', () => this.read(n)), b('抄成便笺', () => { const o = this.add({ k: 'note', t: n.a.slice(0, 4000) }); this.pick([o.id]); this.show(o.id); })] : [])] : k === 'out' ? [b('改题目', () => this.edit(n)), b('读全文', () => this.read(n)), b('变成文章', () => this.toEssay(n))] : [];
    this.strip.replaceChildren(...own, more, ...(!n && m.kind === 'free' ? [b('圈成一组', () => this.circle())] : []), ...(ex.length ? [b(this.slimOf(ex[0]) ? '变成卡片' : '收成短条', () => { const v = !this.slimOf(ex[0]); for (const o of ex) o.slim = v; this.commit(); })] : []), ...tones, b('去掉', () => this.remove()));
  }
}
const para = (b) => b.ai ? [...prose(b.text), make('small', { textContent: 'AI 讲的' })] : b.k === 'q' ? make('blockquote', {}, ...(b.rel ? [make('em', { textContent: b.rel })] : []), b.text, ...(b.src ? [make('cite', { textContent: b.src })] : [])) : make(b.k === 'h' ? 'h2' : 'p', {}, ...(b.rel ? [make('em', { textContent: b.rel })] : []), ...(b.hl ? cutLit(b.text, b.hl).map(([s, on]) => on ? make('mark', { textContent: s }) : s) : [b.text]));
// 由一张导图开出来：位置照旧，底下的接着连
export function fromMap(m, at) { return { id: uid(), what: 'board', bookId: m.bookId, name: m.name, kind: 'free', dir: 'r', auto: false, slim: m.slim, seen: [], links: structuredClone(m.links), nodes: m.nodes.map(({ fold: _f, ...n }) => ({ ...structuredClone(n), ...at.get(n.id) })) }; }
// 小图：按同一套排法画个样子
function thumb(name) {
  let k = 0; const xs = ['甲', '乙', '丙'].map((chapter, i) => ({ id: 'x' + i, chapter })), { nodes, links } = ready(name, xs, () => 'k' + ++k), big = { ex: [34, 26], pile: [34, 22], note: [30, 18], arg: [40, 46], vs: [40, 50], ask: [38, 40], out: [36, 50] }, size = new Map(nodes.map((n) => { const [w, h] = big[kOf(n)]; return [n.id, { w, h }]; })), at = nodes[0].x == null ? place(nodes, links, size, 'r', 18) : new Map(nodes.map((n) => [n.id, { x: n.x / 5, y: n.y / 5 }]));
  const box = nodes.map((n) => ({ ...at.get(n.id), ...size.get(n.id), k: kOf(n), id: n.id })), by = new Map(box.map((b) => [b.id, b])), x0 = Math.min(...box.map((b) => b.x)), y0 = Math.min(...box.map((b) => b.y)), W = Math.max(...box.map((b) => b.x + b.w)) - x0, H = Math.max(...box.map((b) => b.y + b.h)) - y0, z = Math.min(1.15, 144 / W, 94 / H), e = make('span', { className: 'thumb' }), svg = document.createElementNS(NS, 'svg'), X = (v) => (v - x0) * z + (164 - W * z) / 2, Y = (v) => (v - y0) * z + (106 - H * z) / 2;
  for (const l of links) { const a = by.get(l.a), b = by.get(l.b), p = document.createElementNS(NS, 'path'), y = l.sa ? b.y + b.h / 2 : b.y + b.h * (b.k === 'arg' || b.k === 'vs' ? l.i ? .62 : .3 : .5); p.setAttribute('d', l.sa ? `M${X(a.x + a.w / 2)} ${Y(a.y + a.h / 2)} L${X(b.x + b.w / 2)} ${Y(y)}` : `M${X(a.x + a.w)} ${Y(a.y + a.h / 2)} H${X(b.x - 9)} V${Y(y)} H${X(b.x)}`); svg.append(p); }
  e.append(svg, ...box.map((b) => { const i = make('i', { className: b.k }); i.style.cssText = `left:${X(b.x)}px;top:${Y(b.y)}px;width:${b.w * z}px;height:${b.h * z}px`; return i; })); return e;
}
