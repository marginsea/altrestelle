// 对勘：两边的话摆在同一行。只有字和细线，同一处画线，分歧的几个词标黄
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

const SIDES = ['l', 'r'], HAN = /[㐀-鿿]/, uid = () => crypto.randomUUID(), opp = (k) => k === 'l' ? 'r' : 'l';
export const blank = () => ({ id: uid(), name: '', l: '', r: '', rows: [1, 2, 3].map(() => ({ id: uid(), q: '', note: '', l: null, r: null })), updated: Date.now() });
export const titleOfDuel = (d) => d.name || [d.l, d.r].filter(Boolean).join(' 对 ') || '没起名';
// 作者栏常写成“[德] 海德格尔 著”，只留名字
export const nameFrom = (x) => (x?.author || '').replace(/^\s*[[［【(（〔][^\]］】)）〕]*[\]］】)）〕]\s*/, '').split(/[,，;；/、]/)[0].replace(/\s*(编?著|著|撰|作)$/, '').trim() || x?.title || '';

// 标一段：同一种的并起来；再标一样的就去掉
export function mark(marks, s, e, k) {
  const had = marks.some((m) => m[2] === k && m[0] <= s && m[1] >= e), out = []; if (s >= e) return marks;
  for (const m of marks) { if (m[1] <= s || m[0] >= e) { out.push(m); continue; } if (m[0] < s) out.push([m[0], s, m[2]]); if (m[1] > e) out.push([e, m[1], m[2]]); }
  if (k && !had) out.push([s, e, k]); out.sort((a, b) => a[0] - b[0]);
  return out.reduce((l, m) => { const p = l.at(-1); if (p && p[2] === m[2] && p[1] === m[0]) p[1] = m[1]; else l.push([...m]); return l; }, []);
}
// 中文按两个字一组，外文按词。越少见的词对上了，越算数
const bits = (t) => new Set([...(t.match(/[㐀-鿿]+/g) ?? []).flatMap((s) => s.length < 2 ? [] : Array.from({ length: s.length - 1 }, (_, i) => s.slice(i, i + 2))), ...(t.toLowerCase().match(/\p{Script=Latin}{4,}/gu) ?? [])]);
export function kin(text, xs) {
  const want = bits(text), all = xs.map((x) => bits(x.quote + '\n' + (x.note ?? ''))), df = new Map(); for (const b of all) for (const k of b) if (want.has(k)) df.set(k, (df.get(k) ?? 0) + 1);
  return xs.map((x, i) => { let s = 0; for (const k of all[i]) if (want.has(k)) s += Math.log(1 + xs.length / df.get(k)); return [x, s / Math.sqrt(8 + all[i].size)]; }).sort((a, b) => b[1] - a[1] || b[0].created - a[0].created);
}
// AI 挑回来的：一行一个“编号|理由”，编号不在单子里的不要
export const picks = (text, n) => { const seen = new Set(); return String(text).split('\n').map((l) => /^\D{0,4}(\d{1,3})\D{0,2}[|｜](.*)$/.exec(l.trim())).filter((m) => m && +m[1] >= 1 && +m[1] <= n && !seen.has(m[1]) && seen.add(m[1])).map((m) => [+m[1] - 1, m[2].trim().slice(0, 120)]); };

export class Duel {
  constructor(el, hooks) { this.el = el; this.h = hooks; this.d = null; }
  open(d) { this.d = d; this.word = ''; this.draw(); this.el.scrollTop = 0; }
  leave() { if (!this.d) return; clearTimeout(this.t); if (this.dirty) this.save(); this.busy = null; CSS.highlights.delete('same'); this.word = ''; this.d = null; }
  save() { this.dirty = false; this.d.updated = Date.now(); this.h.keep(this.d); }
  keep() { this.dirty = true; clearTimeout(this.t); this.t = setTimeout(() => this.d && this.save(), 300); }
  text(c) { return (c?.ex && this.h.ex(c.ex)?.quote) || c?.t || ''; }
  cells(k) { return this.d.rows.map((r) => r[k]).filter(Boolean); }
  books(k) { const m = new Map(); for (const c of this.cells(k)) { const x = c.ex && this.h.ex(c.ex); if (x) m.set(x.bookId, x); } return m; }
  who(k) { return this.d[k] || [...this.books(k).values()].map(nameFrom)[0] || (k === 'l' ? '左边' : '右边'); }
  used() { return new Set(SIDES.flatMap((k) => this.cells(k)).map((c) => c.ex).filter(Boolean)); }

  // 改一下，能撤回来
  change(fn, said) { const d = this.d, was = structuredClone(d.rows); fn(); this.keep(); this.draw(); if (said) this.h.say(said, '撤销', () => { d.rows = was; if (this.d === d) { this.keep(); this.draw(); } else this.h.keep(d); }); }
  cellOf(x) { return { ex: x.id, t: x.quote, m: [] }; }
  // 一批句子放进一边：先填空着的，不够再加行
  fill(k, xs) { for (const x of xs) { let r = this.d.rows.find((r) => !r[k]); if (!r) this.d.rows.push(r = { id: uid(), q: '', note: '', l: null, r: null }); r[k] = this.cellOf(x); } }
  sideFor(x) { return SIDES.find((k) => this.books(k).has(x.bookId)) ?? SIDES.find((k) => !this.cells(k).length) ?? 'r'; }

  draw() {
    const { d } = this, grid = make('div', { className: 'dgrid' }); this.seen = {}; grid.append(this.head());
    for (const r of d.rows) grid.append(this.row(r));
    this.el.replaceChildren(grid, make('button', { className: 'dmore', textContent: '加一行', onclick: () => { this.change(() => d.rows.push({ id: uid(), q: '', note: '', l: null, r: null })); this.el.scrollTop = 1e6; } })); this.light();
  }
  head() {
    const side = (k) => {
      const name = make('input', { className: 'dname', value: this.d[k], placeholder: this.who(k), ariaLabel: k === 'l' ? '左边是谁' : '右边是谁', oninput: () => { this.d[k] = name.value.trim(); this.keep(); } }); if (this.books(k).size) name.dataset.own = '';
      const src = make('small', { textContent: [...this.books(k).values()].map((x) => `《${x.title}》`).join(' ') }); src.dataset.own = '';
      return make('div', { className: 'dhead' }, name, src, make('button', { textContent: '挑几句', onclick: () => this.h.run(this.pick(k)) }));
    };
    return make('div', { className: 'drow top0' }, make('i'), side('l'), side('r'), make('i'));
  }
  row(r) {
    const write = (key, cls, ph) => { const a = make('textarea', { className: cls, value: r[key], placeholder: ph, ariaLabel: ph, rows: 1, oninput: () => { r[key] = a.value; this.keep(); } }); return a; };
    const el = make('div', { className: 'drow' }, write('q', 'dq', '问题'), this.cell(r, 'l'), this.cell(r, 'r'), write('note', 'dnote', '批注')); el.dataset.id = r.id; return el;
  }
  cell(r, k) {
    const c = r[k], box = make('div', { className: 'dcell' }), run = this.h.run; box.dataset.side = k;
    if (!c) {
      box.classList.add('none'); box.append(make('button', { textContent: '挑一句', onclick: () => run(this.pick(k, r)) }), make('button', { textContent: '写一句', onclick: () => { this.change(() => { r[k] = { t: '', m: [] }; }); this.at(r, k)?.querySelector('textarea')?.focus(); } }));
      if (this.text(r[opp(k)])) box.append(make('button', { textContent: '找一句来对', onclick: () => run(this.match(r, k)) })); return box;
    }
    const grip = make('button', { className: 'dgrip', ariaLabel: '这一句', title: '这一句' }); this.grip(grip, r, k);
    if (c.hide) {
      const a = make('textarea', { className: 'dguess', value: c.g ?? '', placeholder: '你猜他怎么说', ariaLabel: '你猜他怎么说', rows: 2, oninput: () => { c.g = a.value; this.keep(); } });
      box.classList.add('hid'); box.append(a, make('button', { className: 'dopen', textContent: '揭开', onclick: () => { this.change(() => { c.hide = false; c.g = (c.g ?? '').trim(); }); const p = this.at(r, k)?.querySelector('.dtext'); this.h.move(p, [{ opacity: 0, filter: 'blur(7px)' }, { opacity: 1, filter: 'blur(0)' }], 620); } }), grip); return box;
    }
    if (!c.ex && (!c.t || this.edit === c)) { const a = make('textarea', { className: 'dtext', value: c.t, placeholder: '写一句', ariaLabel: '写一句', rows: 1, oninput: () => { this.edit = c; c.t = a.value; c.m = []; this.keep(); }, onblur: () => { this.edit = null; const t = c.t = a.value.trim(); if (!t) r[k] = null; this.keep(); setTimeout(() => this.redo(r), 120); } }); box.append(a); return box; }
    const t = this.text(c), p = make('p', { className: 'dtext' }); p.dataset.own = ''; let at = 0;
    for (const [s, e, kind] of c.m ?? []) { if (s >= t.length) break; p.append(t.slice(at, s), make(kind === 'u' ? 'u' : 'mark', { textContent: t.slice(s, e) })); at = e; } p.append(t.slice(at));
    p.onpointerup = () => setTimeout(() => this.select(p, c)); box.append(p, grip);
    if (c.g) { const g = make('p', { className: 'dsaid g' }, make('small', { textContent: '你猜的' }), make('span', { textContent: c.g })); g.lastChild.dataset.own = ''; box.append(g); }
    if (this.busy === c) box.append(make('p', { className: 'dsaid' }, make('small', { textContent: '正在想' })));
    else if (c.re) { const s = make('div', { className: 'dsaid' }, make('small', { textContent: 'AI 代他回' }), make('div', {}, ...this.h.prose(c.re))); s.lastChild.dataset.own = ''; box.append(s); }
    return box;
  }
  // 只换这一行的两格，正在别处写的字不受打扰
  redo(r) { if (!this.d?.rows.includes(r)) return; for (const k of SIDES) { const old = this.at(r, k); if (old && !old.contains(document.activeElement)) old.replaceWith(this.cell(r, k)); } this.light(); }
  at(r, k) { return this.el.querySelector(`[data-id="${CSS.escape(r.id)}"] [data-side=${k}]`); }

  select(p, c) {
    const s = getSelection(); if (!p.isConnected || s.isCollapsed || !p.contains(s.anchorNode) || !p.contains(s.focusNode)) return;
    const g = s.getRangeAt(0), pre = document.createRange(); pre.selectNodeContents(p); pre.setEnd(g.startContainer, g.startOffset); let a = pre.toString().length, t = g.toString(); a += t.length - t.trimStart().length; t = t.trim(); const b = a + t.length; if (!t) return;
    const put = (k) => () => { this.h.hide(); s.removeAllRanges(); this.change(() => { c.m = mark(c.m ?? [], a, b, k); }); };
    this.h.pop(g.getBoundingClientRect(), [['标黄', put('y')], ['画线', put('u')], ...(t.length <= 24 ? [['同一个词', () => { this.h.hide(); s.removeAllRanges(); this.same(t); }]] : []), ...((c.m ?? []).some((m) => m[0] < b && m[1] > a) ? [['去掉', put(null)]] : [])]);
  }
  // 同一个词：两边凡是说到它的地方都亮起来
  same(t) { this.word = t; const n = this.light(); this.h.say(`“${t}”：${this.who('l')} ${n.l} 处，${this.who('r')} ${n.r} 处`, '收起', () => { this.word = ''; this.light(); }); }
  light() {
    const n = { l: 0, r: 0 }, w = this.word.toLowerCase(), out = []; CSS.highlights.delete('same'); if (!w) return n;
    for (const p of this.el.querySelectorAll('p.dtext')) {
      const walk = document.createTreeWalker(p, 4), ns = []; let full = '', x; while (x = walk.nextNode()) { ns.push([full.length, x]); full += x.data; } const low = full.toLowerCase(); if (low.length !== full.length) continue;
      const spotOf = (i, end) => { const q = ns.findLast(([s]) => end ? s < i : s <= i); return [q[1], i - q[0]]; };
      for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) { if (!HAN.test(w) && (/\p{L}/u.test(low[i - 1] ?? '') || /\p{L}/u.test(low[i + w.length] ?? ''))) continue; const g = document.createRange(); g.setStart(...spotOf(i)); g.setEnd(...spotOf(i + w.length, true)); out.push(g); n[p.parentElement.dataset.side]++; }
    }
    if (out.length) CSS.highlights.set('same', new Highlight(...out)); return n;
  }

  // 点开是单子，按住能拖到这一边的另一行
  grip(g, r, k) {
    let moved = false; g.onclick = () => { if (moved) { moved = false; return; } this.h.menu(g, this.acts(r, k)); };
    g.onpointerdown = (e) => {
      if (e.button) return; const from = g.parentElement, x0 = e.clientX, y0 = e.clientY; let to = null; moved = false; g.setPointerCapture(e.pointerId);
      g.onpointermove = (m) => {
        if (!moved && Math.hypot(m.clientX - x0, m.clientY - y0) < 5) return; if (!moved) { moved = true; this.h.hide(); from.classList.add('held'); } const b = this.el.getBoundingClientRect(); if (m.clientY > b.bottom - 50) this.el.scrollTop += 14; else if (m.clientY < b.top + 50) this.el.scrollTop -= 14;
        from.style.translate = `0 ${m.clientY - y0}px`; const hit = [...this.el.querySelectorAll(`[data-side=${k}]`)].find((c) => { const q = c.parentElement.getBoundingClientRect(); return m.clientY >= q.top && m.clientY < q.bottom; }); to?.classList.remove('hot'); to = hit && hit !== from ? hit : null; to?.classList.add('hot');
      };
      g.onpointerup = g.onpointercancel = (u) => { g.onpointermove = g.onpointerup = g.onpointercancel = null; from.classList.remove('held'); from.style.translate = ''; to?.classList.remove('hot'); if (!moved || u.type !== 'pointerup' || !to) return; const o = this.d.rows.find((q) => q.id === to.parentElement.dataset.id); this.change(() => { [r[k], o[k]] = [o[k], r[k]]; }); };
    };
  }
  acts(r, k) {
    const c = r[k], x = c.ex && this.h.ex(c.ex), other = !r[opp(k)]?.hide && this.text(r[opp(k)]), change = (f, s) => () => this.change(f, s), on = this.d.rows.length > 1;
    return [...(c.hide ? [] : [['盖住，先猜', change(() => { c.hide = true; c.g = ''; })]]), ...(other && !c.hide ? [['让他回一句', () => this.reply(r, k)]] : []), null,
      ...(x ? !this.h.has(x) ? [] : [['回到书里', () => this.h.jump(x)]] : [['改一改', () => { this.edit = c; this.draw(); this.at(r, k)?.querySelector('textarea')?.focus(); }]]), ['换一句', () => this.pick(k, r)], ...(other ? [['找一句来对', () => this.match(r, k)]] : []), null,
      ...(c.g && !c.hide ? [['去掉猜的', change(() => { c.g = ''; }, '去掉了')]] : []), ...(c.re ? [['去掉回的', change(() => { c.re = ''; }, '去掉了')]] : []), ['拿开这一句', change(() => { r[k] = null; }, '拿开了')], ...(on ? [['删掉这一行', change(() => { this.d.rows = this.d.rows.filter((q) => q !== r); }, '删掉了')]] : [])];
  }
  async pick(k, r) {
    const d = this.d, got = await this.h.pick([...this.books(k).keys()][0] ?? '', this.used()); if (!got?.length || this.d !== d) return; const xs = got.map((i) => this.h.ex(i)).filter(Boolean);
    this.change(() => { if (r) r[k] = this.cellOf(xs.shift()); this.fill(k, xs); });
  }
  async match(r, k) {
    const d = this.d, src = r[opp(k)], text = this.text(src), from = src.ex && this.h.ex(src.ex)?.bookId, used = this.used(), xs = this.h.every().filter((x) => x.quote && x.bookId !== from && !used.has(x.id)); if (!xs.length) return this.h.say('别的书里还没有摘录');
    const x = await this.h.match(kin(text, xs).slice(0, 60).map(([x]) => x), (l) => this.choose(text, r.q, l)); if (x && this.d === d) this.change(() => { r[k] = this.cellOf(x); });
  }
  async choose(text, q, l) {
    const a = await this.h.ask(`读者在做对勘，要给下面这句话找一句能摆在对面的：两句谈的是同一件事，说法有同有异，比着读有收获。\n\n这句话：${text.slice(0, 900)}${q ? `\n读者要比的问题：${q.slice(0, 200)}` : ''}\n\n从材料里挑出最合适的，最多 5 句，好的在前；没有合适的就少挑，宁缺毋滥。每行只写“编号|为什么能对上”，理由不超过 20 个字，不要写别的。`, l.map((x, i) => `${i + 1}. 《${x.title}》${x.quote.replace(/\s+/g, ' ').slice(0, 220)}`).join('\n'));
    return a == null ? null : picks(a, l.length).map(([i, why]) => [l[i], why]);
  }
  // 让他回一句：只许用他自己的话，不够就直说
  async reply(r, k) {
    const c = r[k], d = this.d, me = this.who(k), you = this.who(opp(k)); if (this.busy) return this.h.say('上一句还没回完'); const q = `请替“${me}”回应“${you}”的这句话${r.q ? `，围绕“${r.q.slice(0, 200)}”` : ''}：\n\n${this.text(r[opp(k)]).slice(0, 1600)}\n\n只能根据材料里“${me}”自己的话来回应，材料撑不起的就直说“他没有谈到这里”，不要编引文。用第一人称，不超过 120 个字，只写回应本身，不要标题和开场白。`;
    const pile = `“${me}”在这一行的话：${this.text(c)}\n\n“${me}”别处的话：\n${this.cells(k).filter((o) => o !== c && !o.hide).map((o) => '- ' + this.text(o)).join('\n')}`;
    try { this.busy = c; this.redo(r); const a = await this.h.ask(q, pile); if (a?.trim() && !d.gone) { c.re = a.trim(); d.updated = Date.now(); this.h.keep(d); } } finally { if (this.busy === c) this.busy = null; if (this.d === d) this.redo(r); }
  }
  // 变成文章：一行一节，摘录还是卡片
  blocks() {
    const out = []; for (const r of this.d.rows) { if (!r.q && !r.note && !r.l && !r.r) continue; if (r.q.trim()) out.push({ k: 'h', text: r.q.trim() }); for (const k of SIDES) { const c = r[k]; if (!c || c.hide) continue; out.push({ k: 'q', id: c.ex && this.h.ex(c.ex) ? c.ex : undefined, text: this.text(c), rel: this.who(k) }); if (c.re) out.push({ k: 'p', text: c.re, ai: true, rel: `AI 代${this.who(k)}回` }); } if (r.note.trim()) out.push({ k: 'p', text: r.note.trim() }); }
    return out;
  }
}
