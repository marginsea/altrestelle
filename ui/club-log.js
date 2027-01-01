// 共读自己留下的记录。上半是边读边收：谁指了哪句、说了什么、画了什么、停在哪；下半是把一份记录排出来看
import { drawSheet } from './club-ink.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const btn = (t, f, cls = '', more = {}) => make('button', { textContent: t, className: cls, onclick: f, ...more });
const NEAR = 3 * 3600e3, LONG = 120e3, two = (n) => String(n).padStart(2, '0'), clock = (t) => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
export const HUE = ['#b9604f', '#5a86a3', '#8a7431', '#7a639f', '#6c7f45', '#a04f78', '#3f7f7b', '#8b5e3c'];
const list = (l) => l.length > 3 ? `${l.slice(0, 3).join('、')}等 ${l.length} 个人` : l.join('、');
// PDF 的“第 3 页，共 40 页”，记录里只要前半
const place = (s) => (s ?? '').replace(/^(第 \d+ 页)，共 \d+ 页$/, '$1');
export const dayName = (t, now = new Date()) => { const d = new Date(t); return `${d.getFullYear() === now.getFullYear() ? '' : d.getFullYear() + ' 年 '}${d.getMonth() + 1} 月 ${d.getDate()} 日`; };
export const withWhom = (r) => r.names.length ? `和${list(r.names)}` : '一个人';
export const countOf = (r) => [r.said && `说了 ${r.said} 句`, r.points && `指了 ${r.points} 处`, r.strokes && `画了 ${r.strokes} 笔`].filter(Boolean).join('，');

// ---- 收 ----
export class Rec {
  // hooks: all() 已有的几份，read(id)，put(整份)
  constructor(room, me, hooks) {
    // 走开一会儿又回来，还算同一场，接着往下记
    const now = Date.now(), past = hooks.all().filter((r) => r.room === room.id && now - r.end < NEAR).sort((a, b) => b.end - a.end)[0];
    Object.assign(this, { h: hooks, me, id: past?.id ?? crypto.randomUUID(), start: now, last: now, items: new Map(), stops: {}, met: new Set(), first: 0, gone: new Set(), stale: false, q: Promise.resolve() });
    this.old = past ? hooks.read(past.id).catch(() => { this.id = crypto.randomUUID(); return null; }) : Promise.resolve(null);
  }
  touch() { this.last = Date.now(); this.stale = true; }
  add({ k, id, by, at, text, quote, loc, chapter }, now) { if ((k !== 'say' && k !== 'point') || this.items.has(id)) return; this.items.set(id, { k, id, by, at, chapter: place(chapter || now), ...(k === 'say' ? { text } : { quote, loc }) }); this.touch(); }
  came(id) { this.met.add(id); this.first ||= Date.now(); this.touch(); }
  stop(id, { loc, chapter, frac }) { if (!loc || JSON.stringify(this.stops[id]?.loc) === JSON.stringify(loc)) return; this.stops[id] = { loc, chapter: place(chapter), frac: frac ?? null }; this.touch(); }
  wiped(ids) { for (const i of ids) this.gone.add(i); this.touch(); }
  // 现在的样子先照下来，随后再慢慢存；人走了、画清空了也不碍事
  save(room, inks) {
    if (!this.stale) return this.q; this.stale = false;
    const now = { id: this.id, room: room.id, bookId: room.book.id, title: room.book.title, me: this.me, start: this.start, end: this.last, people: room.people, met: [...this.met], items: [...this.items.values()], stops: { ...this.stops }, inks: inks.map(({ id, by, at, pin, pts, kind, c, w, text, chapter }) => ({ id, by, at, pin, pts: [...pts], kind, c, w, chapter: place(chapter), ...(text ? { text } : {}) })) }, gone = new Set(this.gone), long = this.first && Date.now() - this.first > LONG;
    return this.q = this.q.catch(() => {}).then(async () => {
      const old = await this.old; if (!old && !now.items.length && !now.inks.length && !long) { this.stale = true; return null; } // 只是进来看了一眼，不记
      const join = (a, b) => [...new Map([...a, ...b].map((x) => [x.id, x])).values()].sort((x, y) => x.at - y.at), at = new Map((old?.inks ?? []).map((s) => [s.id, s.at]));
      return this.h.put({ ...now, id: this.id, start: old?.start ?? now.start, met: [...new Set([...(old?.met ?? []), ...now.met])], stops: { ...old?.stops, ...now.stops }, items: join(now.items, old?.items ?? []), inks: join((old?.inks ?? []).filter((s) => !gone.has(s.id)), now.inks.map((s) => ({ ...s, at: at.get(s.id) ?? s.at }))) });
    });
  }
}

// ---- 看 ----
// 说的、指的按先后；画的插在当时那个地方，同一个人连着画的并成一条，一张白纸只出现一次
export function linesOf(r) {
  const seen = new Set(), all = [...r.items, ...r.inks.map((s) => ({ ...s, k: s.pin.sheet ? 'sheet' : s.kind === 'text' ? 'word' : 'ink' }))].sort((a, b) => a.at - b.at), out = [];
  for (const i of all) { const p = out.at(-1); if (i.k === 'sheet') { if (!seen.has(i.pin.sheet)) { seen.add(i.pin.sheet); out.push({ k: 'sheet', sheet: i.pin.sheet, at: i.at, chapter: i.chapter, id: i.id }); } } else if (i.k === 'ink' && p?.k === 'ink' && p.by === i.by) p.n++; else out.push(i.k === 'ink' ? { ...i, n: 1 } : i); }
  return out;
}
export const colorIn = (r, id) => HUE[Math.max(0, r.people.findIndex((p) => p.id === id)) % HUE.length];
export const nameIn = (r, id) => id === r.me ? '我' : r.people.find((p) => p.id === id)?.name ?? '书友';
export const paperOf = (r, n) => drawSheet(r.inks, n, (id) => colorIn(r, id));

// hooks: back() 回到划过的句子，see(记录, 哪一条) 回书里看，go(位置)，keep(句子) 摘下来，had(位置)，write(记录)，toss(记录)，picture(名字, 图)，run
export function logPage(r, line, h) {
  const run = (f) => () => h.run(f()), rows = linesOf(r), parts = [], mine = r.stops[r.me], whole = `${dayName(r.start)}，${withWhom(line)}`, last = clock(r.end) === clock(r.start) ? clock(r.start) : `${clock(r.start)} 到 ${clock(r.end)}`;
  for (const i of rows) { if (!parts.length || i.chapter && i.chapter !== parts.at(-1).name) parts.push({ name: i.chapter || '', list: [] }); parts.at(-1).list.push(i); }
  let who = null;
  const row = (i) => {
    const e = make('article', { className: 'cg k-' + i.k, title: clock(i.at) }); e.dataset.id = i.id;
    if (i.k === 'sheet') { who = null; const c = paperOf(r, i.sheet); e.append(make('p', { className: 'cgwho', textContent: '一起画的白纸' }), c, btn('存成图片', run(() => h.picture(`共读《${r.title}》白纸 ${i.sheet}`, c.toDataURL('image/png'))), 'cgdo')); return e; }
    e.style.setProperty('--c', colorIn(r, i.by)); const act = { point: '指着', word: '写在页上', ink: '' }[i.k] ?? '', w = i.by + act; if (w !== who || i.k === 'point' || i.k === 'ink') e.append(make('p', { className: 'cgwho', textContent: nameIn(r, i.by) + act })); else e.classList.add('more'); who = i.k === 'say' ? w : null;
    if (i.k === 'say') e.append(make('p', { className: 'cgsay', textContent: i.text }));
    if (i.k === 'point') e.append(btn(i.quote.trim(), run(() => h.see(r, i)), 'cgq', { title: '回到书里这一句' }), ...(h.had(i.loc) ? [] : [btn('摘下来', (d) => h.run(h.keep(i).then(() => d.target.remove())), 'cgdo')]));
    if (i.k === 'word') e.append(btn(i.text, run(() => h.see(r, i)), 'cgsay', { title: '回到书里看' }));
    if (i.k === 'ink') { e.firstChild.append(`在页上画了 ${i.n} 笔`); e.append(btn('回书里看', run(() => h.see(r, i)), 'cgdo show')); }
    return e;
  };
  const ends = r.people.filter((p) => r.stops[p.id] && (p.id === r.me || r.met.includes(p.id))), at = (s) => s.chapter || (s.frac != null ? `${Math.round(s.frac * 100)}%` : '这里');
  return [make('div', { className: 'ltop' }, make('h2', { textContent: whole }), make('small', { textContent: last }), btn('回到划过的句子', h.back)),
    make('div', { className: 'cgbar' }, mine && btn('从停下的地方接着读', run(() => h.go(mine.loc)), 'main'), rows.length > 0 && btn('写成文章', () => h.write(r)), btn('丢掉', run(() => h.toss(r)))),
    ...(rows.length ? parts.map((c) => make('section', { className: 'chap' }, make('h3', { textContent: c.name }), make('div', {}, ...c.list.map(row)))) : [make('div', { className: 'tnone' }, make('p', { textContent: '静静地读' }))]),
    ...(ends.length ? [make('section', { className: 'chap cgend' }, make('h3', { textContent: '停在' }), make('div', {}, ...ends.map((p) => { const b = btn('', run(() => h.go(r.stops[p.id].loc)), '', { title: '翻到那里' }); b.append(make('b', { textContent: nameIn(r, p.id) }), at(r.stops[p.id])); b.style.setProperty('--c', colorIn(r, p.id)); return b; })))] : [])];
}
