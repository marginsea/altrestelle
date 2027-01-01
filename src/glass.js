// 玻璃看板：在读的书、要查要想的事、划过的句子。只读写本机的书目，不碰窗口
const crypto = require('crypto');
const DAY = 864e5, FRESH = 90 * DAY, MOST = 6;
const flat = (s, n = 300) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const words = (x) => [x.note, x.source === 'weread' ? x.theirs : ''].filter(Boolean).join('\n');
// 批注里的问句：一句一句拆开，只留问号收尾的
const asks = (note) => flat((String(note ?? '').match(/[^。！？!?…\n]+[。！？!?…]*/g) ?? []).map((s) => s.trim()).filter((s) => /[？?][”"’」』）)]*$/.test(s) && s.length > 2).join(' '), 200);
const isBook = (b) => b && !b.removed && b.kind !== 'album';

function view(data, now = Date.now(), day = '') {
  const state = data.asked ?? {}, mine = Object.values(data.todos ?? {}), list = Object.values(data.books).filter(isBook), need = new Set(mine.filter((t) => !t.done).map((t) => t.bookId));
  const reading = list.filter((b) => b.opened && !b.finished).sort((a, b) => b.opened - a.opened);
  const main = new Set([...reading.filter((b) => !b.rest && b.opened > now - FRESH).slice(0, MOST), ...list.filter((b) => need.has(b.id) || b.rest)].map((b) => b.id));
  const rows = [
    ...mine.map((t) => ({ id: t.id, kind: 'todo', bookId: isBook(data.books[t.bookId]) ? t.bookId : '', text: t.text, done: !!t.done, rest: !!t.rest, at: t.at, made: t.made ?? t.at })),
    ...Object.values(data.excerpts).flatMap((x) => { const text = asks(words(x)); if (!text || !isBook(data.books[x.bookId])) return []; const s = state[x.id]?.text === text ? state[x.id] : {}; return [{ id: x.id, kind: 'ask', bookId: x.bookId, text, quote: flat(x.quote, 80), done: !!s.done, rest: !!s.rest, at: s.at ?? x.updated ?? x.created, made: x.created }]; }),
  ].filter((r) => r.done || r.rest || r.kind === 'todo' || main.has(r.bookId)).sort((a, b) => b.made - a.made);
  const shown = new Set([...main, ...rows.map((r) => r.bookId)]);
  return {
    books: list.filter((b) => shown.has(b.id) || b.finished && b.ended).sort((a, b) => (b.opened || 0) - (a.opened || 0)).map((b) => ({ id: b.id, title: b.title, author: b.author, chapter: b.chapter || '', fraction: b.fraction ?? null, opened: b.opened || 0, finished: !!b.finished, ended: b.ended || 0, rest: !!b.rest, local: b.source === 'local', art: b.art, now: main.has(b.id) })),
    more: reading.filter((b) => !main.has(b.id)).slice(0, 12).map((b) => ({ id: b.id, title: b.title, fraction: b.fraction ?? null })),
    pick: list.sort((a, b) => (b.opened || 0) - (a.opened || 0)).slice(0, 60).map((b) => ({ id: b.id, title: b.title })),
    rows, secs: Object.values(data.time?.[day] ?? {}).reduce((a, s) => a + s, 0), any: list.length > 0,
  };
}
function cards(data, q = '', seed = 0) {
  const all = Object.values(data.excerpts), k = flat(q).toLowerCase(), out = (x) => ({ id: x.id, quote: flat(x.quote, 400), note: flat(words(x), 160), title: x.title, author: x.author, chapter: x.chapter || '', art: x.art, at: x.created, back: isBook(data.books[x.bookId]) });
  if (k) return { lead: null, list: all.filter((x) => [x.quote, x.note, x.theirs, x.title].some((t) => t && flat(t, 1e4).toLowerCase().includes(k))).sort((a, b) => b.created - a.created).slice(0, 60).map(out) };
  const good = all.filter((x) => { const n = flat(x.quote).length; return n >= 6 && n <= 90; }).sort((a, b) => a.id < b.id ? -1 : 1), lead = good.length ? good[(Math.imul(seed + 1, 2654435761) >>> 0) % good.length] : null;
  return { lead: lead && out(lead), list: all.filter((x) => x !== lead).sort((a, b) => b.created - a.created).slice(0, 40).map(out) };
}
function add(data, bookId, text) {
  text = flat(text); if (!text) throw new Error('还没写内容');
  const all = data.todos ??= {}; if (Object.keys(all).length >= 2000) throw new Error('记得太多了，先擦掉一些做完的');
  const id = crypto.randomUUID(); return all[id] = { id, bookId: data.books[bookId] ? bookId : '', text, done: false, rest: false, at: Date.now(), made: Date.now() };
}
function mark(data, id, patch) {
  const p = {}; for (const k of ['done', 'rest']) if (k in patch) p[k] = !!patch[k];
  if (p.done) p.rest = false; p.at = Date.now();
  if (data.todos?.[id]) return Object.assign(data.todos[id], p);
  const x = data.excerpts[id]; if (!x) return null;
  const text = asks(words(x)), was = data.asked?.[id]; return (data.asked ??= {})[id] = { ...(was?.text === text ? was : {}), ...p, text };
}
function book(data, id, patch) {
  const b = data.books[id]; if (!b) return null;
  if ('rest' in patch) b.rest = !!patch.rest;
  if ('finished' in patch && b.source === 'local') { b.finished = !!patch.finished; b.ended = b.finished ? Date.now() : 0; if (b.finished) b.rest = false; }
  return b;
}
const drop = (data, id) => { const t = data.todos?.[id]; if (t) delete data.todos[id]; return t ?? null; };
module.exports = { view, cards, add, mark, book, drop, asks };
