// 一本书的页面：它留下的东西都在这里。上面是画和读到哪，中间是划过的句子按章往下排，旁边是日子、导图、画布、文章和随手记
import { artOf, ARTS } from './arts.js';
import { MapCanvas } from './map.js';
import { Board } from './board.js';
import { spot } from './spot.js';
import { long } from './posters.js';
import { move } from './motion.js';
import { Journal } from './journal.js';
import { hueOf, stroke } from './pens.js';
import { logPage, dayName, withWhom, countOf } from './club-log.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
// 和书上是同一支笔画的，字排到哪就画到哪，窗口宽窄变了跟着重画
const DRAWN = new ResizeObserver((l) => l.forEach(({ target: q }) => { const o = q.getBoundingClientRect(), z = q.offsetWidth / o.width || 1, svg = q.querySelector('svg'); if (!o.width) return; svg.replaceChildren(stroke([...q.firstChild.getClientRects()].map((r) => ({ left: (r.left - o.left) * z, right: (r.right - o.left) * z, top: (r.top - o.top) * z, bottom: (r.bottom - o.top) * z, width: r.width * z, height: r.height * z })), { pen: q.dataset.pen, ink: 'currentColor', id: q.dataset.of, say: q.firstChild.textContent.replace(/\s/g, '') })); }));
const penned = (q, id) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('aria-hidden', 'true'); q.dataset.of = id; q.append(s); DRAWN.observe(q); };
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
export const dayOf = (t) => new Date(t + 288e5).toISOString().slice(0, 10);
const cn = (k) => { const [, m, d] = k.split('-'); return `${+m} 月 ${+d} 日`; };
// 日子：读过的，加上划过句子的
export function daysOf(time, cards) { const by = {}; for (const [k, s] of Object.entries(time)) by[k] = { sec: s, n: 0 }; for (const x of cards) if (x.created > 0) (by[dayOf(x.created)] ??= { sec: 0, n: 0 }).n++; return by; }
// 按书里的先后，挨着的同一章归到一起
export function chaptersOf(cards) { const out = []; for (const x of [...cards].sort(spot)) { const c = x.chapter || ''; if (out.at(-1)?.name === c) out.at(-1).list.push(x); else out.push({ name: c, list: [x] }); } return out; }

export class Tome {
  // hooks: book、cards、maps、essays、days(id)、info(b)、cover(b)、num(b)、jump(x)、keep(x, 批注)、talk(x)、card(x)、wall(b)、read(b)、rest(按钮, b)、map/board/essay(b, 哪一张)、word(b, g)、memo(b, 字)、logs(id) 一起读过的几场、log(id) 整份记录、logDo 记录上的几个按钮、titles、take(b)、run
  constructor(el, hooks) {
    this.el = el; this.h = hooks; this.time = {}; this.fact = null;
    this.page = make('div', { className: 'tpage' }); el.append(this.page);
    // 滚过了书名，顶上才写书名
    this.page.onscroll = () => el.classList.toggle('past', this.page.scrollTop > (this.head?.offsetHeight ?? 300) - 30);
  }
  get book() { return this.h.book(this.id); }
  open(id) {
    const same = this.id === id, y = same ? this.page.scrollTop || this.y || 0 : 0; if (!same) { this.day = this.rec = null; this.all = false; this.time = {}; this.fact = null; } this.id = id; this.draw(); this.page.scrollTop = y; this.page.onscroll();
    const b = this.book;
    this.h.run(Promise.all([this.h.days(id), this.h.info(b).catch(() => null)]).then(([time, fact]) => { if (this.id !== id) return; this.time = { ...fact?.by, ...time }; this.fact = fact; this.drawDays(); }));
  }
  rest() { this.y = this.page.scrollTop; this.writing?.(); this.shutBook(); }
  shutBook() { this.jr?.writing?.(); this.jr?.close(); this.jr = null; }
  // 平时是简约的一列；手帐要自己打开，按书记着
  dress(on) { const b = this.book; this.shutBook(); this.day = null; this.h.dress(b, { ...b.journal, on }); this.drawLines(); this.page.scrollTop = on ? this.head.offsetHeight : 0; move(this.lines, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], 420); }
  draw() {
    const b = this.book; if (!b) return; const at = this.page.scrollTop, a = artOf(b), wr = b.source === 'weread';
    for (const k of ['tint', 'deep', 'line']) this.el.style.setProperty('--' + k, a[k]); this.el.style.setProperty('--art', `url(${a.url})`);
    const num = this.h.num(b), go = make('button', { className: 'solid tread', textContent: b.finished ? '再读一遍' : b.fraction || wr && b.opened ? '接着读' : '开始读', onclick: () => this.h.read(b) });
    this.head = make('header', { className: 'thead' + (wr ? ' wr' : '') + (a.flat ? ' pure' : '') }, make('div', { className: 'art' }, (wr || a.flat) && this.h.cover(b)), make('div', { className: 'in' }, make('div', { className: 'who' }, make('h1', { textContent: b.title, className: b.title.length > 16 ? 'long' : '' }), make('p', { textContent: [b.author, b.category].filter(Boolean).join('，') })), make('div', { className: 'low' }, num && make('div', { className: 'num' }, String(num[0]), make('i', { textContent: num[1] })), b.kind !== 'album' && go), this.h.signed?.(b)));
    this.lines = make('section', { className: 'tlines', ariaLabel: '划过的句子' }); this.side = make('aside', { className: 'tside' });
    this.page.replaceChildren(this.head, make('div', { className: 'tbody' }, this.lines, this.side));
    this.drawLines(); this.drawSide(); this.page.scrollTop = at;
  }
  // 卡片变了：正写着批注就先不动
  sync() { if (this.lines && !this.writing) { const y = this.page.scrollTop; this.drawLines(); this.drawDays(); this.page.scrollTop = y; } }

  // ---- 句子 ----
  drawLines() {
    if (this.rec) return this.drawLog(); const b = this.book, every = this.h.cards(this.id), all = this.day ? every.filter((x) => dayOf(x.created) === this.day) : every; if (!b) return;
    if (this.day && !all.length) { this.shutBook(); this.day = null; return this.drawLines(); }
    const top = make('div', { className: 'ltop' }, make('h2', { textContent: this.day ? `${cn(this.day)}划的` : '划过的句子' }), make('small', { textContent: every.length ? `${all.length} 句` : '' }), this.day && make('button', { textContent: '看全部', onclick: () => { this.day = null; this.drawLines(); this.drawDays(); } }), every.length > 0 && !this.day && make('button', { textContent: '摊成卡片', onclick: () => this.h.wall(b) }));
    if (!every.length) { const wr = b.source === 'weread'; return this.lines.replaceChildren(top, make('div', { className: 'tnone' }, make('p', { textContent: '还没有划过' }), wr && this.h.take && make('button', { textContent: '取回划线', onclick: () => this.h.take(b) }))); }
    this.shutBook();
    if (b.journal?.on && !this.day) { const el = make('div'); this.lines.replaceChildren(top, el); this.jr = new Journal(el, { ex: (i) => this.h.ex(i), cards: () => this.h.cards(this.id), save: (d) => this.h.dress(b, { ...d, on: this.h.book(b.id)?.journal?.on ?? true }), jump: this.h.jump, say: this.h.say, run: this.h.run, title: b.title, author: b.author || ' ', art: artOf(b).pic }, b.journal.items ? structuredClone(b.journal) : null); return; }
    this.lines.replaceChildren(top, ...chaptersOf(all).map((c) => make('section', { className: 'chap' }, make('h3', { textContent: c.name }), make('div', {}, ...c.list.map((x) => this.line(x))))));
  }
  line(x) {
    const el = make('article', { className: 'ln' }), b = (t, f) => make('button', { textContent: t, onclick: () => this.h.run(f()) }); el.dataset.id = x.id;
    const q = make('button', { className: 'q', title: '回到书里这一句', onclick: () => { if (getSelection().isCollapsed) this.h.run(this.h.jump(x)); } });
    q.append(make('span', { textContent: x.quote.trim() })); if (x.pen && x.pen !== 'line') { q.dataset.pen = x.pen; q.style.setProperty('--c', hueOf(x) ?? 'var(--line)'); penned(q, x.id); }
    const note = make('div', { className: 'mine', textContent: x.note || '', title: '点一下改批注', hidden: !x.note });
    const write = () => {
      if (el.querySelector('textarea')) return; const t = make('textarea', { value: x.note || '', placeholder: '写在这里', rows: 1, ariaLabel: '批注' }); let off = false;
      const done = (keep) => { if (off) return; off = true; this.writing = null; const v = t.value.trim(); t.replaceWith(note); if (!keep || v === (x.note || '')) return; note.textContent = v; note.hidden = !v; pen.textContent = v ? '改批注' : '批注'; this.h.run(this.h.keep(x, v).then((n) => { x = n; })); };
      t.onblur = () => done(true); t.onkeydown = (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Escape') done(false); else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) done(true); };
      this.writing?.(); this.writing = () => done(true); note.replaceWith(t); t.focus(); t.setSelectionRange(t.value.length, t.value.length);
    };
    note.onclick = write; const pen = b(x.note ? '改批注' : '批注', write);
    el.append(q, ...(x.theirs ? [make('div', { className: 'theirs2', textContent: x.theirs })] : []), note, make('div', { className: 'lt' }, pen, b(x.talk?.length ? '看讲解' : '讲讲', () => this.h.talk(x)), b('看卡片', () => this.h.card(x))));
    return el;
  }

  // ---- 一起读过的 ----
  // 一场的记录占着中间这一栏，点一下又回到划过的句子
  async openLog(id) { const at = this.id, r = await this.h.log(id); if (this.id !== at || r.bookId !== at) return; this.writing?.(); this.shutBook(); this.day = null; this.rec = r; this.drawLines(); this.drawSide(); this.page.scrollTop = Math.min(this.page.scrollTop, 0) || this.head.offsetHeight; move(this.lines, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], 420); }
  shutLog() { this.rec = null; this.drawLines(); this.drawSide(); move(this.lines, [{ opacity: .2 }, { opacity: 1 }], 320); }
  // 又记了几句，或者撤销了丢掉
  logged(l) { if (l.bookId === this.id && this.side) this.drawSide(); }
  drawLog() {
    const { rec: r, book: b } = this, d = this.h.logDo, l = this.h.logs(this.id).find((x) => x.id === r.id); if (!l) return this.shutLog();
    this.lines.replaceChildren(...logPage(r, l, { run: this.h.run, back: () => this.shutLog(), see: d.see, go: (loc) => d.go(b, loc), had: (loc) => d.had(b, loc), keep: (i) => d.keep(b, i), write: d.write, picture: d.picture, toss: async (x) => { await d.toss(x); this.shutLog(); } }));
  }
  drawLogs() {
    const l = this.h.logs(this.id); if (!l.length) return ''; const show = this.allLogs ? l : l.slice(0, 5);
    return make('section', { className: 'clubs3' }, make('h2', { textContent: '一起读过' }), ...show.map((r) => { const e = make('button', { onclick: () => this.rec?.id === r.id ? this.shutLog() : this.h.run(this.openLog(r.id)) }, make('b', { textContent: dayName(r.start) }), make('span', { textContent: withWhom(r) }), make('small', { textContent: countOf(r) || '静静地读' })); e.setAttribute('aria-pressed', this.rec?.id === r.id); return e; }), l.length > 5 && make('button', { className: 'older', textContent: this.allLogs ? '收起来' : `更早的 ${l.length - 5} 场`, onclick: () => { this.allLogs = !this.allLogs; this.drawSide(); } }));
  }

  // ---- 旁边 ----
  drawSide() {
    const b = this.book, maps = this.h.maps(this.id), essays = this.h.essays(this.id), kinds = [['map', '导图', MapCanvas], ['board', '画布', Board]];
    this.when = make('section', { className: 'when3' }); const things = make('section', { className: 'things' }), peeks = [];
    for (const [k, name, Kind] of kinds) maps.filter((m) => (m.what === 'board' ? 'board' : 'map') === k).forEach((m, i) => {
      const e = make('button', { className: 'thing', onclick: () => this.h[k](b, m) }), label = make('span', {}, make('b', { textContent: name }), this.h.titles.map(m)); 
      if (i < 2 && m.nodes?.length) { const box = make('div', { className: 'peek', inert: true }, make('div')); e.append(box); peeks.push([box.firstChild, Kind, m]); } e.append(label); things.append(e);
    });
    for (const x of essays) things.append(make('button', { className: 'thing paper', onclick: () => this.h.essay(b, x) }, make('div', { className: 'tpaper' }, make('strong', { textContent: this.h.titles.essay(x) }), make('p', { textContent: x.title ? x.brief : '' })), make('span', {}, make('b', { textContent: '文章' }), x.n ? `${x.n} 字` : '')));
    for (const x of this.h.duels(this.id)) { const t = make('strong', { textContent: this.h.titles.duel(x) }); t.dataset.own = ''; things.append(make('button', { className: 'thing paper', onclick: () => this.h.duel(x) }, make('div', { className: 'tpaper' }, t), make('span', {}, make('b', { textContent: '对勘' })))); }
    const fresh = kinds.filter(([k]) => !maps.some((m) => (m.what === 'board' ? 'board' : 'map') === k)).map(([k, name]) => make('button', { textContent: '新' + name, onclick: () => this.h[k](b) }));
    things.append(make('div', { className: 'fresh' }, ...fresh, make('button', { textContent: '新文章', onclick: () => this.h.essay(b) }), make('button', { textContent: '新对勘', onclick: () => this.h.duel() })));
    const memo = make('button', { className: 'tnote', textContent: this.h.noted(b) || '打开', onclick: () => this.h.note(b) });
    const words = (b.glosses ?? []).filter((g) => g.t && g.quote);
    this.side.replaceChildren(make('section', {}, make('h2', { textContent: '笔记' }), memo), this.when, this.drawLogs(), this.h.douban?.(b) ?? '', things, words.length > 0 && make('section', { className: 'words3' }, make('h2', { textContent: '行间批注' }), ...words.map((g) => make('button', { onclick: () => this.h.word(b, g), title: '回到书里' }, make('b', { textContent: g.quote }), make('span', { textContent: g.t })))) || '');
    this.drawDays();
    // 小样是真的那张图缩小的，等排好版再画
    requestAnimationFrame(() => { for (const [el, Kind, m] of peeks) if (el.isConnected) try { new Kind(el, { flat: true, ex: (i) => this.h.ex(i), all: (i) => this.h.cards(i).sort(spot), book: this.h.book, maps: () => [] }).still(structuredClone(m), .8, el.parentElement.clientWidth); } catch (e) { console.warn(e); el.parentElement.remove(); } });
  }
  drawDays() {
    const box = this.when; if (!box) return; const by = daysOf(this.time, this.h.cards(this.id)), keys = Object.keys(by).sort(), f = this.fact; box.hidden = !keys.length && !f?.sec; if (box.hidden) return;
    const sec = f?.sec || Object.values(this.time).reduce((a, s) => a + s, 0), n = f?.days || Object.values(this.time).filter((s) => s >= 60).length;
    const months = [...new Set(keys.map((k) => k.slice(0, 7)))].reverse(), show = this.all ? months : months.slice(0, 2);
    const say = [f?.start && `${f.start.slice(0, 4)} 年 ${cn(f.start)}翻开`, n > 0 && `读了 ${n} 天`, sec >= 60 && `一共 ${long(sec)}`].filter(Boolean).join('，') || '划过句子的日子';
    const line = make('p', { className: 'say3', textContent: say });
    box.replaceChildren(make('h2', { textContent: '读它的日子' }), line, make('div', { className: 'mons' }, ...show.map((m) => {
      const [y, mm] = m.split('-').map(Number), first = (new Date(Date.UTC(y, mm - 1, 1)).getUTCDay() + 6) % 7, len = new Date(Date.UTC(y, mm, 0)).getUTCDate(), grid = make('div', { className: 'ds' });
      for (let i = 1; i <= len; i++) {
        const k = `${m}-${String(i).padStart(2, '0')}`, d = by[k], c = make(d?.n ? 'button' : 'i', { textContent: i, className: d ? d.sec >= 3600 ? 'much' : 'some' : '' }); if (i === 1) c.style.gridColumnStart = first + 1;
        if (d) { const t = [cn(k), d.sec >= 60 && `读了 ${long(d.sec)}`, d.n && `划了 ${d.n} 句`].filter(Boolean).join('，'); c.ariaLabel = t; c.onpointerenter = () => { line.textContent = t; }; c.onpointerleave = () => { line.textContent = say; }; }
        if (d?.n) { c.setAttribute('aria-pressed', this.day === k); c.onclick = () => { if (this.rec) { this.rec = null; this.drawSide(); } this.day = this.day === k ? null : k; this.drawLines(); this.drawDays(); move(this.lines, [{ opacity: .2 }, { opacity: 1 }], 320); }; }
        grid.append(c);
      }
      return make('div', {}, make('h3', {}, MONTHS[mm - 1], make('small', { textContent: y })), grid);
    })), months.length > 2 && make('button', { className: 'older', textContent: this.all ? '收起来' : `更早的 ${months.length - 2} 个月`, onclick: () => { this.all = !this.all; this.drawDays(); } }) || '');
  }
  // 左页往右展开成一整页
  unfold(w) {
    const E = [this.head.querySelector('.in'), this.lines, this.side];
    move(this.el, [{ clipPath: `inset(0 ${innerWidth - w}px 0 0)` }, { clipPath: 'inset(0)' }], 520); E.forEach((e, i) => move(e, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], 460, { delay: 120 + i * 70, fill: 'backwards' }));
  }
}
