import { lay, carry, shrink, LOOKS as WX } from './wechat.js';
import { artOf, freeArt, artFor, nextArt, ARTS, FLATS, CREDIT } from './arts.js';
import { Turner } from './turn.js';
import { Cat } from './cat.js';
import { grayFor, nextGray } from './grays.js';
import { face, plateOf, PLATES, LOOKS, fits, standing } from './cards.js';
import { keepOres, oresKept, setOre, oreOf, ORES, allOre, oreKey } from './ores.js';
import { BookReader } from './read-book.js';
import { HANDS } from './journal.js';
import { CN, EN, stackOf, nameOf, prune, missing } from './types.js';
import { keys } from './os.js';
import { PAPERS, THEMES, HEADS, PARAS, SUIT, isNight, suitOf, wears } from './themes.js';
import { speak, watch, say, know } from './lang.js';
import { PdfReader, desk } from './read-pdf.js';
import { Stacks } from './stack.js';
import { faces } from './faces.js';
import { Pair } from './pair.js';
import { Talk, PROMPTS, promptsOf, DEFINE, GLOSS, glossOf, prose, bareOf } from './talk.js';
import { AiDesk } from './aidesk.js';
import { Panes, PRESETS, KINDS, AIS, isAi, mini } from './panes.js';
import { MapCanvas } from './map.js';
import { Board, fromMap } from './board.js';
import { spot } from './spot.js';
import { titleOf } from './flow.js';
import { Tome } from './tome.js';
import { dayName, withWhom, linesOf } from './club-log.js';
import { PENS, HUES, hueOf, sample } from './pens.js';
import { Year } from './year.js';
import { Go } from './go.js';
import { Friends } from './friends.js';
import { Hall } from './hall.js';
import { Club } from './club.js';
import { sayWhen } from './club-date.js';
import { Essay, drawEssays, titleOfEssay } from './essay.js';
import { fromMd, fromBlocks, toNode } from './essay-doc.js';
import { Duel, blank, titleOfDuel } from './duel.js';
import { dawn, turnOf, WAYS } from './dawn.js';
import { hello } from './hello.js';
import { Deck } from './deck.js';
import { Ruler } from './ruler.js';
import { Sign, inkPic, dateOf } from './sign.js';
import { Clock } from './clock.js';
import { WebReader } from './read-web.js';
import { Pencil } from './pencil.js';
import { Poem } from './poem.js';
import { Douban } from './douban.js';
import { Lexis, sentenceOf } from './lexis.js';
import { Hints } from './hints.js';
import { Words } from './words.js';
import { Paper, FOUR } from './paper.js';
import { move, settled, flyFrom, tilt, rip, reflow } from './motion.js';

const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const DEFAULTS = { tapWord: true, hint: 0, hintAsked: false, deepWord: false, leaf: false, cat: false, font: 'song', fontEn: '', uiFont: 'song', uiEn: '', lang: 'zh', size: 19, leading: 1.95, width: 34, flow: 'page', cols: 2, turn: 'slide', twin: false, pturn: 'scroll', paper: 'white', head: '', para: '', frame: false, themes: [], rail: true, half: null, pen: 'line', hue: '', panes: null, dawn: true, dawnWords: '', dawnTurn: 0, dawnWay: 'hello', ruler: 0, way: 'pile', sign: null, clock: 25, rim: false, lead: 100, clubWith: [], clubLay: null, clubLays: [] };

// 摘录一有变化，开着的导图和画布就跟着变
class Cards extends Map { set(k, v) { super.set(k, v); S.stir?.(); return this; } delete(k) { const r = super.delete(k); S.stir?.(); return r; } }
const S = { books: new Map(), ex: new Cards(), maps: new Map(), essays: new Map(), duels: new Map(), notes: new Map(), clubs: new Map(), set: { ...DEFAULTS }, hasKey: false, at: 'shelf', lead: null, reader: null, book: null, sel: null, tab: 'toc', order: null };
const fail = (e) => toast(e?.message || '没有成功');
const run = (p) => Promise.resolve(p).catch(fail);

// ---- 小部件 ----
let toastT;
function toast(msg, act, fn) {
  const t = $('#toast'); t.replaceChildren(make('span', { textContent: msg }));
  if (act) t.append(make('button', { textContent: act, onclick: () => { t.hidden = true; fn(); } }));
  t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, act ? 6000 : 3000);
}
function ask({ title, text, input, fields, wrong, foot, extra, yes = '好', link, nodes, code }) {
  const d = $('#ask');
  return new Promise((res) => {
    const f = make('form', { method: 'dialog' }, make('h2', { textContent: title }));
    if (text) f.append(make('p', { textContent: text }));
    if (link) f.append(make('p', {}, make('a', { textContent: link[0], onclick: () => { if (typeof link[1] !== 'function') return window.api.openOut(link[1]); d.close(); link[1](); } })));
    if (code) f.append(make('p', { className: 'code', textContent: code })); if (nodes) f.append(...nodes);
    const i = input && make('input', { type: input.secret ? 'password' : 'text', placeholder: input.hint ?? '', value: input.value ?? '', autocomplete: 'off' });
    if (i) f.append(i);
    const many = (fields ?? []).map((o) => [o.key, make('input', { type: o.secret ? 'password' : 'text', placeholder: o.hint ?? '', value: o.value ?? '', autocomplete: 'off', spellcheck: false }), o.label]);
    for (const [, el, label] of many) f.append(make('label', { className: 'field' }, make('span', { textContent: label }), el));
    if (wrong) f.append(make('p', { className: 'wrong', role: 'alert', textContent: wrong })); if (foot) f.append(make('p', { className: 'small', textContent: foot }));
    f.append(make('div', { className: 'acts' }, ...(extra ? [make('button', { type: 'button', className: 'aside', textContent: extra[0], onclick: () => d.close(extra[1]) })] : []), make('button', { type: 'button', textContent: '算了', onclick: () => d.close('') }), make('button', { type: 'submit', className: 'solid', textContent: yes, value: 'yes' })));
    d.replaceChildren(f); d.returnValue = '';
    d.onclose = () => { d.onclose = null; wereadCover(false); res(extra && d.returnValue === extra[1] ? extra[1] : d.returnValue === 'yes' ? (fields ? Object.fromEntries(many.map(([k, el]) => [k, el.value])) : i ? i.value : true) : null); };
    wereadCover(true); d.showModal(); (i ?? many[0]?.[1] ?? nodes?.find((e) => e.matches('input')))?.focus();
  });
}
const exOf = (id) => [...S.ex.values()].filter((x) => x.bookId === id);
const bookOf = (x) => S.books.get(x.bookId) ?? { id: x.bookId };
const inkOf = (x) => ({ ...x, ink: hueOf(x) ?? x.ink ?? artOf(bookOf(x)).line });
const pct = (f) => Math.round((f || 0) * 100);
const paintArt = (el, a) => { for (const k of ['tint', 'deep', 'line']) el.style.setProperty('--' + k, a[k]); el.style.setProperty('--art', `url(${a.url})`); el.classList.toggle('pure', !!a.flat); if (a.flat) { el.style.setProperty('--flat', a.flat); el.style.setProperty('--flatink', a.ink); } };

function show(at) {
  const stay = piles.moving || S.at === 'read' && at === 'read' && piles.now; piles.hideTip();
  if (S.at === 'shelf' && at !== 'shelf') S.wrAt = $('#covers').scrollTop;
  if (S.at === 'tome' && at !== 'tome') tome.rest(); if (at !== S.at) S.home = S.at === 'tome' && at !== 'shelf' ? tome.id : null;
  for (const t of Object.values(talks)) t.rest(); talk = talks.ai; duel.leave(); if (at !== 'paper') paper.close(); if (at !== 'read') panes.leave(); if (at !== 'read' && at !== 'essay') { essay.close(); essay.on = null; } if (at !== 'read') { note.close(); note.on = null; } if (at !== 'read' && at !== 'map') for (const c of Object.values(sheets)) { c.close(); c.on = null; } $('#note').hidden = true; if (at !== 'year') yearBook.leave(); if (at !== 'hall') hall.close(); deck.close(); $('#wall').inert = false; $('#sign').hidden = true; sign.lamp.drop(); if (at !== 'read') ruler.close(); if (at !== 'friends') pals.on = false; S.at = at; document.body.dataset.at = at; club.nav();
  for (const m of $$('.screen')) m.hidden = m.id !== at;
  $('#look').hidden = true; hidePop(); shut(true); $('#toast').hidden = true;
  if (!stay) move($('#' + at), [{ opacity: 0 }, { opacity: 1 }], 260); if (at === 'shelf') piles.settle();
}

// ---- 书架 ----
const shelved = (src = 'local') => [...S.books.values()].filter((b) => !b.removed && b.source === src).sort((a, b) => (b.opened || 0) - (a.opened || 0));
const pressed = (list, now, fn) => list.map(([k, t]) => { const b = make('button', { textContent: t, onclick: () => fn(k) }); b.setAttribute('aria-pressed', k === now); return b; });
// 一个书架，两栏：左边自己的书，右边微信读书，一样的封面、筛选和年份。没连微信读书就只有一栏
function pickLead(id, pile = null) { if (pile) S.leadPile = pile; else { S.leadPile = null; S.lead = id; } drawLead(); for (const x of $$('#cols .vol')) x.setAttribute('aria-current', !pile && x.dataset.id === id); for (const x of $$('#piles .mound')) x.setAttribute('aria-pressed', x.dataset.id === pile); }
function drawShelf() {
  const mine = shelved('local'), wr = shelved('weread'), q = $('#seek').value.trim().toLowerCase(), hit = (b) => !q || (b.title + b.author).toLowerCase().includes(q), held = new Set(piles.shown().flatMap((s) => piles.ids(s))), loose = mine.filter((b) => q || !held.has(b.id)), own = (b) => (STATES[S.ownState] ?? STATES.all)[1](b) && (!S.ownCate || cateOf(b) === S.ownCate), a = loose.filter((b) => hit(b) && own(b)), c = wr.filter((b) => hit(b) && sifted(b)), two = S.hasKey || wr.length > 0, newest = (l) => [...l].sort((x, y) => (y.opened || 0) - (x.opened || 0))[0];
  // 在一摊里的 PDF 收在上面那几摞里，下面只摆别的书；找的时候都找得到
  const heaps = piles.shown(); if (S.leadPile && !heaps.some((s) => s.id === S.leadPile)) S.leadPile = null; if (!S.leadPile && !q && heaps.length) { const top = newest([...a, ...c]); S.leadPile = heaps.find((s) => s.ids.includes(S.lead))?.id ?? (!S.lead && heaps[0].opened > (top?.opened || 0) ? heaps[0].id : null); }
  if (![...a, ...c].some((b) => b.id === S.lead)) S.lead = (newest(q ? [...a, ...c] : S.books.get(S.lead)?.source === 'weread' && c.length ? c : [...a, ...c]) ?? newest([...mine, ...wr]))?.id ?? null;
  $('#shelf').classList.toggle('empty', !mine.length && !wr.length); drawGather();
  $('#stack').hidden = $('#split').hidden = !two; $('#cols').classList.toggle('two', two); $('#wrLink').hidden = two; sizeCols();
  $('#piles').classList.toggle('lone', !q && !loose.length && !wr.length); piles.drawPiles(q, S.leadPile, (s) => pickLead(null, s.id)); drawLead(); drawOwn(mine, loose, a); if (two) drawCovers(wr, c); else seenOf.get($('#covers'))?.disconnect();
}
// 两栏一样宽，拖过就听拖的
function sizeCols() { $('#cols').style.setProperty('--mine', shelved().length ? (S.set.half || .5) * 100 + '%' : '190px'); }
$('#split').onpointerdown = (e) => {
  if (e.button) return; e.preventDefault(); const t = e.currentTarget, r = $('#cols').getBoundingClientRect(); t.setPointerCapture(e.pointerId); t.classList.add('on'); let to = null;
  t.onpointermove = (m) => { to = Math.min(.75, Math.max(150 / r.width, (m.clientX - r.left) / r.width)); $('#cols').style.setProperty('--mine', to * 100 + '%'); };
  t.onpointerup = t.onpointercancel = () => { t.onpointermove = t.onpointerup = t.onpointercancel = null; t.classList.remove('on'); if (to != null) { S.set.half = to; window.api.settings({ half: to }); } };
};
$('#split').ondblclick = () => { S.set.half = null; window.api.settings({ half: null }); sizeCols(); };
const shortTitle = (b) => b.title.replace(/[（(【\[].*$/, '').trim() || b.title;

// 微信读书的书架：封面朝外，按读到它的年份往回排
const STATES = { all: ['全部', () => true], now: ['在读', (b) => b.kind !== 'album' && !b.rest && !b.finished && b.opened > Date.now() - 90 * 864e5], old: ['翻过', (b) => b.kind !== 'album' && !b.rest && b.opened && !b.finished && b.opened <= Date.now() - 90 * 864e5], new: ['没翻开', (b) => b.kind !== 'album' && !b.rest && !b.opened && !b.finished], hold: ['搁置', (b) => b.rest && !b.finished], done: ['读完', (b) => b.finished], hear: ['有声书', (b) => b.kind === 'album'] };
const sifted = (b) => (STATES[S.state] ?? STATES.all)[1](b) && (!S.cate || cateOf(b) === S.cate);
const cateOf = (b) => b.cate || (b.category || '').split(/[-/]/)[0].trim();
// 封面按原来的长宽摆，不裁；高矮不同的，都站在同一条线上
const SLOT = 5 / 7.2, stand = (b) => make('span', { className: 'stand' }, coverOf(b));
function coverOf(b) {
  const e = make('span', { className: 'cover' }, make('b', { textContent: artOf(b).flat ? shortTitle(b) : standing(shortTitle(b)) })); paintArt(e, artOf(b)); if (artOf(b).flat) e.append(make('i', { textContent: (b.author || '').split(/[,，、;；&]/)[0] }));
  if (b.cover) { const i = make('img', { alt: '', loading: 'lazy', decoding: 'async', draggable: false, onload: () => { const r = i.naturalWidth / i.naturalHeight; if (r > .45 && r < 1.05) { const h = e.closest('.stand') ?? e; h.style.setProperty('--ratio', r); h.style.setProperty('--w', Math.min(1, r / SLOT) * 100 + '%'); } e.classList.add('in'); }, onerror: () => i.remove() }); i.src = '/cover/' + b.id; e.append(i); }
  return e;
}
function shelfGroups(list) {
  const g = new Map(), put = (k, b) => g.get(k)?.push(b) ?? g.set(k, [b]);
  for (const b of list) if (b.top) put('置顶', b);
  for (const b of list) if (!b.top && b.opened) put(String(new Date(b.opened).getFullYear()), b);
  for (const b of list) if (!b.top && !b.opened) put('还没翻开', b);
  return [...g];
}
// 两栏是同一种摆法，o 说清楚是哪一栏：摆在哪、筛到哪一档、空着时说什么
const seenOf = new Map(), dealt = new Map();
function tally(el, all, now, pick) {
  const n = (k) => all.filter(STATES[k][1]).length;
  el.replaceChildren(...(all.length ? pressed(Object.keys(STATES).filter((k) => k === 'all' || n(k)).map((k) => [k, `${STATES[k][0]} ${n(k)}`]), now ?? 'all', pick) : []));
}
function drawBooks(box, list, none) {
  seenOf.get(box)?.disconnect(); const at = box.scrollTop;
  if (!list.length) return box.replaceChildren(make('p', { className: 'hint', textContent: none }));
  // 书多的时候边滚边摆
  const jobs = shelfGroups(list).flatMap(([t, bs]) => bs.map((b, i) => [i ? null : t, b, bs.length])); let i = 0, row;
  const end = make('div', { className: 'end' }); box.replaceChildren(end);
  const more = (k) => { for (const [t, b, c] of jobs.slice(i, i += k)) {
    if (t) { row = make('div', { className: 'row' }); end.before(make('h2', { className: /^\d/.test(t) ? 'year' : '' }, t, make('small', { textContent: `${c} 本` })), row); }
    const e = make('button', { className: 'vol', title: [b.title, b.author].filter(Boolean).join('，') }, stand(b), make('span', { className: 'cap', textContent: shortTitle(b) }));
    if (b.finished || b.fraction) e.append(make('small', { textContent: b.finished ? '读完' : pct(b.fraction) + '%' }));
    e.dataset.id = b.id; e.setAttribute('aria-current', !S.leadPile && b.id === S.lead);
    e.onclick = () => pickLead(b.id); e.ondblclick = () => openBook(b.id);
    row.append(e);
  } };
  more(Math.max(90, dealt.get(box) ?? 0)); box.scrollTop = at;
  const seen = new IntersectionObserver((x) => { if (x[0].isIntersecting && i < jobs.length) { more(90); dealt.set(box, i); seen.unobserve(end); seen.observe(end); } }, { root: box, rootMargin: '1200px' }); seenOf.set(box, seen); seen.observe(end);
}
// 有两类以上才出来挑
function cateBox(e, all, now) { const m = new Map(); for (const b of all) { const c = cateOf(b); if (c) m.set(c, (m.get(c) ?? 0) + 1); } e.replaceChildren(new Option('所有分类', ''), ...[...m].sort((a, b) => b[1] - a[1]).map(([c, k]) => new Option(`${c}（${k}）`, c))); e.value = now ?? ''; return m; }
function drawOwn(all, loose, list) { const cs = cateBox($('#ownCate'), all, S.ownCate); $('#ownCate').hidden = !cs.size; if (S.ownCate && !cs.has(S.ownCate)) { S.ownCate = ''; return drawShelf(); }
  $('#ownStates').parentNode.hidden = $('#stack').hidden && new Set(loose.map((b) => Object.keys(STATES).find((k) => k !== 'all' && STATES[k][1](b)))).size < 2; // 只有一栏、又全是一档的书，这排字没用
  tally($('#ownStates'), loose, S.ownState, (k) => { S.ownState = k; $('#own').scrollTop = 0; drawShelf(); });
  drawBooks($('#own'), list, !all.length ? '还没有书' : loose.length || $('#seek').value.trim() ? '这边没有' : '都在上面的几摊里');
}
function drawCovers(all, list) {
  const cates = cateBox($('#cate'), all, S.cate); $('#cate').hidden = cates.size < 2;
  tally($('#states'), all, S.state, (k) => { S.state = k; $('#covers').scrollTop = 0; drawShelf(); });
  drawBooks($('#covers'), list, all.length ? '这边没有' : '微信读书的书架还是空的');
}
// 进来时书架超过十分钟没更新，就在后台取一次
// 一次收齐所有划线：在后台一本本取，能停，再点只取有变化的
function drawGather() { const g = S.gather; $('#gatherBtn').hidden = !g; $('#gatherBtn').textContent = g ? g.total ? `停下，收到 ${g.done}/${g.total}` : '停下，正在数' : '收齐划线'; $('#gatherBtn').title = g?.title ?? '把所有书的划线和想法都收成卡片'; }
window.api.on('gather', (p) => { if (S.gather) { S.gather = p; drawGather(); } });
async function gather(self) {
  if (S.gather) { S.noSoak = true; return window.api.wrGatherStop(); }
  S.gather = { done: 0, total: 0 }; drawGather(); let r;
  try { r = await window.api.wrGather(); } finally { S.gather = null; drawGather(); }
  await reload(); if (S.at === 'shelf') drawLead(); refresh();
  if (self === true && !r.added) return;
  const got = r.added ? `收了 ${r.added} 张卡片` : '没有新的划线', miss = r.failed.length ? `，${r.failed.length} 本没取到，再点一次会补上` : '';
  toast(r.error ? `${r.error}。${got}，再点接着收` : r.stopped ? `停下了，${got}，再点接着收` : r.total ? `${r.books} 本书都看过了，${got}${miss}` : '都收齐了，没有新的', ...(r.added ? ['看卡片', () => openCards()] : []));
}
let syncing = null;
function sync() { return syncing ??= (async () => { const n = await window.api.wrShelf(); await reload(); if (S.at === 'shelf') { const y = $('#covers').scrollTop; drawShelf(); $('#covers').scrollTop = y; } return n; })().finally(() => { syncing = null; }); }
function freshen() { if (S.hasKey) run((async () => { if (Date.now() - (S.synced ?? 0) > 6e5) await sync(); await soak(); })()); }
// 划线自己收：连着微信读书就在后台收，每六小时看一次有没有新的。人按了停下，这次打开就不再自己收；出了错也一样，不反复试
async function soak() { if (!S.hasKey || S.gather || S.noSoak || S.quiet && !S.soaks || Date.now() - (S.gathered ?? 0) < 216e5) return; if (!S.gathered) toast('正在把微信读书的划线收进来'); try { await gather(true); } catch (e) { S.noSoak = true; throw e; } }
const asked = new Map();
async function askProgress(b) {
  if (b.kind !== 'weread' || !b.opened || !S.hasKey || Date.now() - (asked.get(b.id) ?? 0) < 60000) return;
  asked.set(b.id, Date.now());
  try { const f = await window.api.wrProgress(b.id), now = S.books.get(b.id); if (f == null || !now) return; now.fraction = f; if (S.lead === b.id && S.at === 'shelf') drawLead(); } catch { asked.delete(b.id); }
}
$('#ownCate').onchange = (e) => { S.ownCate = e.target.value; $('#own').scrollTop = 0; drawShelf(); };
$('#cate').onchange = (e) => { S.cate = e.target.value; $('#covers').scrollTop = 0; drawShelf(); };
// 一本书不常做的事，书架左页和这本书的页面共用
const redraw = () => S.at === 'tome' ? tome.draw() : drawShelf();
// 搁着的书再翻开，就又是在读了
const holdAct = (b) => b.finished || b.kind === 'album' ? [] : [[b.rest ? '不搁置了' : '搁置', async () => { await patch(b, { rest: !b.rest }); drawShelf(); toast(b.rest ? '拿回来了' : '搁到一边了', '撤销', () => run(patch(b, { rest: !!b.rest }).then(drawShelf))); }]];
async function pickCate(b) { const list = [...new Set(shelved('local').map(cateOf).filter(Boolean))], put = async (c) => { await patch(b, { cate: c }); drawShelf(); }, d = $('#ask'), nodes = list.length ? [make('div', { className: 'catepick' }, ...list.map((c) => { const e = make('button', { type: 'button', textContent: c, onclick: () => { d.close(); run(put(c === b.cate ? '' : c)); } }); e.setAttribute('aria-pressed', c === b.cate); return e; }))] : undefined, t = await ask({ title: '归类', nodes, input: { hint: '新的一类' } }); if (t?.trim()) await put(t.trim().slice(0, 20)); }
const restOf = (b) => b.source === 'weread' ? [...holdAct(b), ...(b.kind === 'weread' && S.hasKey ? [['取回划线', () => pullMarks(b)], ...(b.finished ? [['纪念页', () => run(openYear(null, b.id))]] : [])] : []), ...(b.link ? [['推荐给书友', () => pals.send({ b })]] : [])] : [[b.signed ? '看签名' : '读完签名', () => signBook(b)], ...(b.finished ? [['纪念页', () => run(openYear(null, b.id))]] : []), ['归类', () => pickCate(b)], ...holdAct(b), ['送给书友', () => pals.send({ b })], ['一起读', () => openHall(b.id)], [b.cover ? '换配画' : '换封面', () => pickArt(b)], ['拿走', () => removeBook(b)]];
const numOf = (b) => b.kind === 'album' ? [b.tracks, 'tracks'] : b.source === 'weread' && b.fraction == null ? null : [pct(b.fraction), 'percent'];
function drawPileLead(s) {
  const box = $('#lead'), top = make('div', { className: 'art' }), inn = make('div', { className: 'in' }, ...piles.lead(s, false)); paintArt(box, ARTS[s.art] ?? ARTS.coral); box.replaceChildren(top, inn); box.classList.remove('wr'); box.classList.add('pile1');
  if (S.drawn !== s.id) { if (S.drawn !== undefined && !piles.moving) { move(top, [{ opacity: .25 }, { opacity: 1 }], 480); [...inn.children].forEach((e, i) => move(e, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 380, { delay: i * 45, fill: 'backwards' })); } S.drawn = s.id; }
}
function drawLead() {
  const heap = S.leadPile && piles.all.get(S.leadPile); if (heap) return drawPileLead(heap); $('#lead').classList.remove('pile1');
  const box = $('#lead'), b = S.books.get(S.lead), a = b ? artOf(b) : ARTS.coral;
  paintArt(box, a);
  const inn = make('div', { className: 'in' }), wr = b?.source === 'weread', top = make('div', { className: 'art' });
  if (wr || a.flat && b) top.append(coverOf(b)); if (wr) askProgress(b);
  if (!b) inn.append(make('h1', { textContent: '把书拖进来' }), make('div', { className: 'low' }, make('div', { className: 'acts' }, make('button', { className: 'solid', textContent: '加书', onclick: () => cmd.add() }))));
  else {
    const last = exOf(b.id).sort((x, y) => y.created - x.created)[0], n = exOf(b.id).length;
    inn.append(make('h1', {}, make('button', { textContent: b.title, title: '这本书的页面', onclick: () => openTome(b.id) })), make('p', { className: 'by', textContent: [b.author, b.category].filter(Boolean).join('，') }));
    if (last) inn.append(make('blockquote', { textContent: last.quote }));
    const acts = make('div', { className: 'acts' });
    if (n) inn.append(make('button', { className: 'more3', textContent: `${n} 张卡片`, onclick: () => openCards(b.id) }));
    top.classList.add('way'); top.onclick = () => openTome(b.id);
    const rest = [['这本书的页面', () => openTome(b.id)], ['笔记', () => openNote(b.id)], null, ...restOf(b)];
    { const m = make('button', { textContent: '更多', onclick: () => menu(m, rest) }); acts.append(m); }
    if (b.kind !== 'album') acts.append(make('button', { className: 'solid', textContent: b.finished ? '再读一遍' : b.fraction || wr && b.opened ? '接着读' : '开始读', onclick: () => openBook(b.id) }));
    const num = numOf(b);
    if (b.kind === 'album') inn.append(make('p', { textContent: '有声书要在微信读书的手机应用里听' }));
    inn.append(make('div', { className: 'low' }, num ? make('div', { className: 'num' }, String(num[0]), make('i', { textContent: num[1] })) : '', acts));
  }
  box.replaceChildren(top, inn); box.classList.toggle('wr', !!top.firstChild);
  if (S.drawn !== S.lead) {
    if (S.drawn !== undefined) { move(top, [{ opacity: .25 }, { opacity: 1 }], 480); move($('.cover', top), [{ transform: 'translateY(26px)' }, { transform: 'none' }], 520); [...inn.children].forEach((e, i) => move(e, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 380, { delay: i * 45, fill: 'backwards' })); }
    S.drawn = S.lead;
  }
}
async function pullMarks(b) { toast('正在取划线'); const r = await window.api.wrMarks(b.id); await reload(); if (S.at === 'shelf' && S.lead === b.id) drawLead(); refresh(); toast(r?.added ? `取回 ${r.added} 条，都做成卡片了` : '没有新的划线'); }
async function patch(b, p) { const x = await window.api.patchBook(b.id, p); if (x) S.books.set(b.id, x); return x; }
async function removeBook(b) {
  const n = exOf(b.id).length;
  if (!await ask({ title: `把《${b.title}》从书架拿走？`, text: `放进废纸篓。${n ? `${n} 张卡片会留着。` : ''}`, yes: '拿走' })) return;
  await window.api.removeBook(b.id).then(() => { b.removed = true; S.lead = null; piles.forget(b.id); S.at === 'tome' ? goShelf() : drawShelf(); }).catch(fail);
}
async function addBooks(results, quiet) {
  const ok = results.filter((r) => r.book), bad = results.filter((r) => r.error);
  for (const { book } of ok) {
    S.books.set(book.id, book);
    if (!book.art) await patch(book, { art: freeArt(book, new Set(shelved().filter((b) => b.id !== book.id).map((b) => artOf(b).id))) });
    if (!book.parsed) await readMeta(S.books.get(book.id));
  }
  if (ok.length) { S.lead = ok.at(-1).book.id; if (!quiet) S.leadPile = null; $('#seek').value = ''; }
  if (S.at === 'shelf') drawShelf();
  if (bad.length) toast(`${bad[0].name}：${bad[0].error}`); else if (ok.length && !quiet) toast(ok.every((r) => r.had) ? '已经在书架上了' : ok.length === 1 ? '放上书架了' : `放上了 ${ok.length} 本`);
}
const fetchBook = async (b) => { const r = await fetch('/book/' + b.id); if (!r.ok) throw new Error('这本书的文件不见了，重新加一次就好'); return r.blob(); };
// 加书时就读出书名和作者，不必等到打开
async function readMeta(b) {
  const host = make('div'); host.style.cssText = 'position:fixed;left:-3000px;width:900px;height:700px'; document.body.append(host);
  const r = newReader(b, host, new Proxy({}, { get: () => () => {} }));
  try { await r.open(b, await fetchBook(b)); await patch(b, { ...r.meta, parsed: true }); } catch (e) { console.warn(e); } finally { r.close(); host.remove(); }
}

// ---- 阅读 ----
const newReader = (b, host, hooks) => new (b.kind === 'pdf' ? PdfReader : BookReader)(host, hooks);
// 自己画的猫，画了“坐”那张才出现在选项里
const cats = () => [[false, '箭头'], ['purr', '小黑猫'], ...(S.kitty?.includes('坐') ? [['mine', '我的猫']] : [])];
const cat = new Cat(() => [document, ...(S.reader?.here ? S.reader.view.renderer.getContents().map((c) => c.doc) : [])]);
// 几份 PDF 摆在一起时，纸色和大小各归各的；只读一份，还是大家共用一套
const lookOf = (b = S.book) => { const l = b?.kind === 'pdf' && b.look; return l ? { ...S.set, ...(l.paper in PAPERS ? { paper: l.paper } : {}), ...(l.size ? { size: l.size } : {}) } : b?.look?.own ? { ...S.set, ...b.look.own } : S.set; };
function setOwn(p, b = S.book) { const look = { ...b.look, ...p }; for (const k in look) if (look[k] == null) delete look[k]; b.look = look; const n = S.books.get(b.id); if (n) n.look = look; run(window.api.patchBook(b.id, { look })); piles.tell(); }
const readerSettings = (b = S.book) => { const l = lookOf(b), p = PAPERS[l.paper] ?? PAPERS.white; return { ...l, en: !!b?.en, night: isNight(l.paper), leading: Math.max(l.leading, S.set.hint && b?.en ? 1.9 : 1.6), leaf: l.leaf && S.set.flow === 'page', frame: l.frame && S.set.flow === 'page', ink: p[2], sel: p[3], line: b && artOf(b).line, ...laid() }; };
// 实际排几栏：要几栏给几栏，只有窄到双栏一栏不满十六个字、三栏不满十二个字才少排。每栏不超过定好的行长
const colsIn = (w) => { const s = lookOf(); let n = s.flow === 'page' ? Math.max(1, Math.min(3, s.cols | 0 || 2)) : 1; while (n > 1 && w / n - w * (n > 2 ? .053 : .075) < s.size * (n > 2 ? 12 : 16)) n--; return n; };
function laid() { const s = lookOf(), w = $('#page').clientWidth, rim = rimOf(), n = colsIn(w - 2 * rim), most = Math.round(s.size * s.width); return { rim, cols: n, line1: n > 1 ? Math.max(120, Math.min(most, Math.floor((w - 2 * rim) / n))) : most }; }
// 页边留多宽：这本书里有铅笔字、或者选了“留宽”，而且正文不会因此太窄，才留
function rimOf() { const b = S.book, s = lookOf(), w = $('#page').clientWidth, n = colsIn(w); if (!b || b.kind === 'pdf' || !(s.rim || b.lead || b.pencil?.some((x) => x.k !== 'gap'))) return 0; if (n < 2 && (w - s.size * s.width) / 2 > 148) return 0; return w - 296 >= n * s.size * 19 ? 148 : 0; }
const laidKey = () => Object.values(laid()).join();
let rimNow; function rim() { if (!S.reader || S.book?.kind === 'pdf') return pencil.later(); const n = laidKey(); if (n !== rimNow) { rimNow = n; S.reader.style(readerSettings()); } pencil.later(); }
// 书里发生的事交给谁管。并排时，不在读的那一半只记自己停在哪
const turner = new Turner($('#page'), { shot: (r) => window.api.shot(r), flat: () => S.book?.kind !== 'pdf' && !lookOf().leaf && !lookOf().frame, top: () => $('#bar').getBoundingClientRect().bottom, calm: () => { if (!S.set.cat && $('#toast').hidden) return null; const l = document.documentElement.classList; l.add('shooting'); return () => l.remove('shooting'); } });
const inBook = {
  turn: (way, dir, go) => turner.turn(way, dir, go), select: onSelect, mark: onMark, moved: onMoved, key: onKey, move: onMove, before: calm, tap: (x, y) => lexis.tap(x, y) || pencil.tap(x, y), press: closeFloat, drop: onDrop, leap, note: showNote, gloss: (id, at) => pencil.open1(id, at) || onGloss(id, at), cite: (k, at) => peekAt(k, at), link: (u) => window.api.openOut(new URL(u, 'https://x/').href), drawn: () => { drawRail(); pencil.later(); hints.later(); } };
const aside = { moved: (h, m) => { const b = S.books.get(h.id); if (!b || S.book?.id === h.id) return; const p = { loc: m.loc, fraction: m.fraction, chapter: m.chapter }; Object.assign(b, p); clearTimeout(h.t); h.t = setTimeout(() => { h.t = null; window.api.patchBook(h.id, p); }, 500); if (!m.reflow) { clearTimeout(h.f); h.f = setTimeout(() => faces.stale(b) && faces.renew(b), 1500); } }, drawn: () => sideHints.later() };
const hooksOf = (h) => Object.fromEntries(Object.entries(inBook).map(([k, f]) => [k, (...a) => { const mine = !pair.on || pair.now === h, out = mine ? f(...a) : aside[k]?.(h, ...a); if (k === 'moved') { pair.moved(h, ...a); if (!mine) sideHints.later(); } return out; }]));
let opening = 0;
function curtain() {
  const r = $('#lead .art').getBoundingClientRect(), v = make('div', { className: 'veil' }); paintArt(v, artOf(S.books.get(S.lead))); document.body.append(v);
  const a = move(v, [{ clipPath: `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px)` }, { clipPath: 'inset(0)' }], 420, { fill: 'both' }), up = settled(a, 420);
  let gone; return () => gone ??= up.then(() => settled(move(v, [{ opacity: 1 }, { opacity: 0 }], 460, { fill: 'forwards' }), 460)).then(() => v.remove());
}
async function openBook(id, seated) {
  const b = S.books.get(id);
  if (!b) return;
  if (b.kind === 'album') return toast('有声书要在微信读书的手机应用里听'); if (b.rest) await patch(b, { rest: false });
  if (b.source === 'weread') return openWebBook(b);
  leaveWeread();
  // 正并排着：点到旁边那一份，换过去就是；点别的，只换眼前这一半
  const stay = S.at === 'read' && pair.on && b.kind === 'pdf' && !!piles.now?.ids.includes(id); if (stay && !seated) { const i = pair.find(id); if (i >= 0) return void (i !== pair.i && focusHalf(i)); }
  const veil = S.at === 'shelf' && S.lead === id && !S.leadPile ? curtain() : null;
  if (S.book) keepPlace(); piles.take(id); leaveBook(stay);
  const turn = ++opening, half = stay ? pair.seat(id, true) : bothOf(b) ?? pair.seat(id); keepPair();
  S.book = b; for (const k in SHEETS) sheetHome(k, '#read'); essayHome('#read'); show('read'); $('#read').classList.remove('down', 'web'); piles.drawStrip(); moreOne(); $('#read').classList.toggle('bare', !exOf(id).some((x) => x.loc)); $('#read').classList.remove('finding'); applyLook(); S.back = null; $('#backBtn').hidden = true; panes.enter(); paintArt($('#read'), artOf(b));
  $('#name').textContent = b.title; $('#chapter').textContent = ''; $('#percent').textContent = ''; $('#rail').replaceChildren(); $('#drawer').hidden = true;
  $('#read').classList.toggle('free', b.kind === 'pdf' || S.set.flow === 'scroll'); $('#peek').hidden = $('#pmini').hidden = true; paperBar();
  const r = newReader(b, $('#page'), hooksOf(half)); r.beside = stay; r.stale = () => turn !== opening;
  pencil.open(); rimNow = laidKey(); r.settings = readerSettings(); cat.loading(true);
  try {
    const file = b.kind === 'pdf' && desk.has(id) ? null : await fetchBook(b);
    if (turn !== opening) return veil?.();
    await r.open(b, file); if (turn === opening && r.box) { half.reader = r; pair.draw(); } if (b.kind === 'pdf' && b.look?.crop) { const f = await r.trim(true, b.look.frame).catch(() => null); if (f && !b.look.frame && turn === opening) setOwn({ frame: f }); }
    if (turn !== opening) { veil?.(); return r.close(); }
    S.reader = r;
    for (const x of exOf(id)) if (x.loc) r.mark(inkOf(x)); if (S.set.gloss !== false) for (const g of b.glosses ?? []) r.gloss(g);
    await r.start(b.loc); hints.open(r);
    patch(b, { opened: Date.now(), ...(r.meta?.isbn && !b.isbn ? { isbn: r.meta.isbn } : {}) }); veil?.(); drawTocPane(); if (b.kind === 'pdf') b.paper?.on ? asPaper() : run(maybePaper(b, r)); for (const k of AIS) if (panes.has(k)) wholeBook(true, talks[k]); club.opened(); if (pair.on) { if (!pair.other.reader) run(fillHalf(pair.other)); else { twin(); sideHints.open(pair.other.reader); } }
  } catch (e) {
    veil?.();
    console.error(e); r.close(); S.reader = null; if (turn !== opening) return;
    goShelf(); toast(/password/i.test(e?.name + e?.message) ? '这个 PDF 有密码，暂时打不开' : e?.message?.includes('不见了') ? e.message : '这本书打不开，文件可能坏了，或者加了密');
  } finally { cat.loading(false); }
}
let saveT;
// 停在哪：书架和标签上看的是另一份记录，走之前对齐
function keepPlace() { const b = S.book, n = b && S.books.get(b.id); if (n && n !== b) Object.assign(n, { loc: b.loc, fraction: b.fraction, chapter: b.chapter }); }
// 放下手里这一份：没写完的存好，铅笔、难词收起来。书本身还开着
function letGo() { keepPlace(); clearTimeout(faceT); if (saveT) { clearTimeout(saveT); saveT = null; if (S.book?.loc) window.api.patchBook(S.book.id, { loc: S.book.loc, fraction: S.book.fraction, chapter: S.book.chapter }); } note.flush(); for (const c of Object.values(sheets)) { c.finish(); c.flush(); } essay.flush(); hints.close(); pencil.close(); S.sel = null; }
function leaveBook(stay) { opening++; letGo(); S.reader?.close(); S.reader = null; S.book = null; if (!stay) { sideHints.close(); pair.clear(); $('#page').replaceChildren(); } desk.rest(); }
function goShelf() { const y = $('#covers').scrollTop; if (S.at === 'read' || S.at === 'desk') { piles.tidy(); S.leadPile = piles.now?.id ?? null; if (S.at === 'read' && !S.leadPile && S.book) S.lead = S.book.id; } leaveBook(); leaveWeread(); show('shelf'); applyLook(); drawShelf(); $('#covers').scrollTop = y || S.wrAt || 0; freshen(); }

// 读到最后一页，问一句要不要签名。一本书只问一次
// 刚翻开时版面还没量好，进度会闪过一次头，停稳了再认
let endT; function atEnd(f) { clearTimeout(endT); const b = S.book, no = () => b.source !== 'local' || b.finished || b.signed || S.asked === b.id; if (f < .995 || no()) return; endT = setTimeout(() => { if (S.at === 'read' && S.book?.id === b.id && S.book.fraction >= .995 && !no()) sayEnd(b); }, 500); }
function sayEnd(b) { S.asked = b.id; toast('读到最后一页了', '签个名', () => signBook(b)); }
function signBook(b) { sign.open(S.books.get(b.id) ?? b); }
const poem = new Poem($('#poem'), {
  ex: (id) => S.ex.get(id), all: () => [...S.ex.values()], key: () => aiKey(), name: () => S.ai?.name || 'AI', toast, run, jump: (x) => run(jump(x)),
  ask: async (b, q, pile) => (await window.api.aiAsk({ id: crypto.randomUUID(), book: b.id, title: b.title, author: b.author, pile, long: true, turns: [{ q }] })).text,
  save: (b, p) => { for (const o of [S.books.get(b.id), S.book]) if (o?.id === b.id) o.poem = p; run(patch(b, { poem: p })); },
});
const verse = (b) => poem.open(S.books.get(b.id) ?? b);
const sign = new Sign($('#sign'), {
  poem: (b) => exOf(b.id).length > 0, verse: (b) => verse(b),
  mine: () => S.set.sign, keep: (ink) => { S.set.sign = ink; window.api.settings({ sign: ink }); },
  fact: (b) => { const n = exOf(b.id).length; return n ? `划了 ${n} 句` : ''; },
  done: (b, signed) => run((async () => { S.signing = b.id; await patch(b, { signed }); if (b.source === 'local' && !b.finished) await window.api.glassBook(b.id, { finished: true }); const n = S.books.get(b.id); if (n) { n.signed = signed; if (b.source === 'local') n.finished = true; } if (S.book?.id === b.id) Object.assign(S.book, { signed, finished: n?.finished }); if (S.at === 'tome' && tome.id === b.id) tome.draw(); if (S.at === 'shelf') drawShelf(); })()),
});
// 书的页面上：签过的摆出来，读完了还没签的给个按钮
function signedOf(b) {
  if (b.signed?.ink) { const e = make('button', { className: 'signed', title: '看扉页', onclick: () => signBook(b) }, inkPic(b.signed.ink, 40, getComputedStyle($('#tome')).getPropertyValue('--deep')), make('small', { textContent: dateOf(b.signed.at) })); return e; }
  return b.kind !== 'album' && (b.finished || b.source === 'local' && b.fraction > .97) ? make('button', { className: 'signit', textContent: '读完了，签个名', onclick: () => signBook(b) }) : null;
}
function onMoved({ loc, fraction, chapter, tocId, reflow }) {
  cat.paint();
  if (!S.reader || !S.book) return; drawMini(loc);
  Object.assign(S.book, { loc, fraction, chapter }); if (S.tocId !== tocId) { S.tocId = tocId; drawTocPane(); } if (S.back && !reflow && ++S.back.n > 14) { S.back = null; $('#backBtn').hidden = true; } $('#note').hidden = true;
  $('#chapter').textContent = chapter; $('#percent').textContent = pct(fraction); $('#seekbar').value = fraction * 1000;
  clearTimeout(saveT); saveT = setTimeout(() => { saveT = null; if (S.book) window.api.patchBook(S.book.id, { loc, fraction, chapter }); }, 500);
  if (S.book.kind === 'pdf') pdfMoved(reflow); club.moved({ reflow }); drawRibbon(); drawRail(); pencil.moved(reflow); hints.later(); if (S.set.ruler) ruler.n ? ruler.moved() : ruler.set(S.set.ruler); atEnd(fraction);
  // 只是重新排版，人没翻页：选中的字还在，弹条跟着挪过去
  const at = reflow && S.sel && S.reader.picked?.(); at ? onSelect(S.sel, at) : reflow && menuAt instanceof Element ? 0 : hidePop();
}
// 有标签时，往下读就把下面那条收起来；停住了，悄悄把这一页的小图换新
let faceT, barY = 0;
function pdfMoved(reflow) {
  if (!piles.now) return; const y = S.reader.box.scrollTop, d = y - barY; if (reflow) barY = y; else if (Math.abs(d) > 6) { $('#read').classList.toggle('down', d > 0 && y > 60 && $('#look').hidden && $('#pop').hidden); barY = y; }
  clearTimeout(faceT); faceT = setTimeout(() => { if (S.book && S.reader && faces.stale(S.book)) faces.renew(S.book); }, 1500);
}
const sameSpot = (a, b) => a && b && (a.cfi ? a.cfi === b.cfi || !!S.reader?.holds?.(a) : a.page === b.page && Math.abs((a.y ?? 0) - (b.y ?? 0)) < .5);
function drawRibbon() { const on = !!S.book?.bookmarks?.some((m) => sameSpot(m.loc, S.book.loc)); $('#ribbon').setAttribute('aria-pressed', on); $('#ribbon').hidden = !on || !!S.book?.paper?.on; } // 夹着书签的页才露出那条带子，点一下取下来

// 页边：只放眼前这一页的摘录，落在对应那一行旁边
let railRaf;
function drawRail() { cancelAnimationFrame(railRaf); railRaf = requestAnimationFrame(layRail); }
function layRail() {
  if (!S.reader || !S.book || !panes.has('cards')) return; if (S.reader.web) { $('#rail').classList.toggle('wide', $('#rail').clientWidth > 560); return drawWrRail(); }
  const box = $('#rail'), typing = document.activeElement?.closest?.('#rail .slip')?.dataset.id;
  const list = S.reader.visible(exOf(S.book.id).filter((x) => x.loc)).sort((a, b) => a.top - b.top || a.x.created - b.x.created);
  const old = new Map($$('.slip', box).map((e) => [e.dataset.id, e]));
  const bare = !exOf(S.book.id).some((x) => x.loc); if ($('#read').classList.contains('bare') !== bare) { const x0 = $('#page').getBoundingClientRect().x; $('#read').classList.toggle('bare', bare); panes.place(); const dx = x0 - $('#page').getBoundingClientRect().x; if (dx) move($('#page'), [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], 420); }
  const slips = list.map(({ x }) => typing === x.id && old.get(x.id) ? old.get(x.id) : old.get(x.id)?.dataset.v === ver(x) ? old.get(x.id) : slip(x));
  if (slips.length !== box.children.length || slips.some((e, i) => e !== box.children[i])) box.replaceChildren(...slips);
  const wide = box.clientWidth > 560; box.classList.toggle('wide', wide); if (wide) return slips.forEach((e) => { e.style.marginTop = ''; });
  const top = box.getBoundingClientRect().top; let y = 12;
  slips.forEach((e, i) => { e.style.marginTop = ''; const h = e.offsetHeight + 22, want = Math.max(y, list[i].top - top - 6); e._gap = want - y; y = want + h; });
  // 对齐那一行；底下放不下，就从后往前往上收，收够为止
  let over = Math.max(0, y - box.clientHeight); for (const e of [...slips].reverse()) { const cut = Math.min(over, e._gap); over -= cut; e._gap -= cut; }
  slips.forEach((e) => { e.style.marginTop = e._gap + 'px'; });
}

function slip(x, wall, big) {
  const el = make('article', { className: 'slip' }); el.dataset.id = x.id; el.dataset.v = ver(x);
  const card = face(x);
  const redo = async (p) => { const n = await window.api.putExcerpt({ id: x.id, bookId: x.bookId, quote: x.quote, ...p }); S.ex.set(n.id, n); if (big) syncWall(n); return n; };
  const swap = (n) => { const e = slip(n, wall, big); e.style.animation = 'none'; el.replaceWith(e); drawRail(); move($('.card', e), [{ opacity: .1, transform: 'perspective(900px) rotateY(-28deg)' }, { opacity: 1, transform: 'perspective(900px) rotateY(0)' }], 420); if (!big && !wall) { e.classList.add('on'); setTimeout(() => e.classList.remove('on'), 900); } };
  const area = make('textarea', { value: x.note || '', placeholder: wall || big ? '批注' : '在这里批注', rows: 1, ariaLabel: '批注' });
  let t; const keep = () => { clearTimeout(t); if (area.value === (x.note || '')) return; run(redo({ note: area.value }).then((n) => { x = n; el.dataset.v = ver(n); S.reader?.mark(inkOf(n)); if (wall) swap(n); })); };
  area.oninput = () => { if (!wall) { clearTimeout(t); t = setTimeout(keep, 600); } }; area.onblur = () => { keep(); el.classList.remove('edit'); };
  area.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') area.blur(); };
  const b = (t2, f) => make('button', { textContent: t2, onclick: () => run(f()) });
  const tools = make('div', { className: 'tools' });
  const rest = [['版型', () => pickPlate(x, async (p) => { const n = await redo(p); swap(n); offerOre(n); offerGray(n); })], plateOf(x) === 'ore' ? ['换颜色', () => pickOre(x, $('.tools', $('#big').contains(el) ? $('#big') : el).getBoundingClientRect())] : plateOf(x) === 'gray' ? ['换照片', async () => swap(await redo({ art: nextGray(grayFor(x).id), plate: 'gray' }))] : ['换画', async () => swap(await redo({ art: nextArt(artFor(x).id), plate: plateOf(x) === 'pic' || plateOf(x) === 'full' ? x.plate : 'pic' }))], null, ['卡片图', [['拷贝', '拷贝卡片图', async () => { await window.api.saveCard(x.id, true); toast('卡片图拷好了'); }], ['存下', '存成图片', async () => { if (await window.api.saveCard(x.id)) toast('存好了'); }]]], ['文章', [['写进', '写进文章', () => writeInto(x)], ['连上', '连到文章', () => tieTo(x)]]], ['放进对勘', () => duelWith(x)], ['送给书友', () => pals.send({ x: S.ex.get(x.id) ?? x })]];
  if (wall) tools.append(b('批注', async () => { el.classList.add('edit'); area.focus(); }));
  const back = (wall || big) && (x.source === 'weread' || S.books.has(x.bookId) && !bookOf(x).removed) ? [['回到书里', () => jump(x)]] : [];
  tools.prepend(b(x.talk?.length ? '看讲解' : '讲讲', () => explain(x)));
  if (big) tools.append(...[...back, rest.shift()].map(([t, f]) => b(t, f))); tools.append(b('删掉', () => tear(S.ex.get(x.id) ?? x, el))); // 展开了地方大，常用的两样露在外面
  const m = b('更多', () => menu(m, [...(big ? [] : back), ...(!wall && !big ? openSheet().map((k) => ['放进' + SHEETS[k][1], () => sheets[k].addEx(x.id, null, sheets[k].one?.id)]) : []), ...rest])); tools.append(m);
  if (x.kind && FOUR[x.kind]) el.append(make('span', { className: 'kindtag k-' + x.kind, textContent: FOUR[x.kind][0] }));
  el.append(card);
  // 页边的卡片能拖进导图和画布
  if (!wall && !big) { card.onpointerdown = (e) => { card.draggable = (panes.has('map') || panes.has('board') || panes.has('essay')) && !e.target.closest('.ed'); }; card.ondragstart = (e) => { e.dataTransfer.setData('text/reader-ex', x.id); e.dataTransfer.effectAllowed = 'copy'; }; }
  const theirs = x.theirs && !wall ? [make('div', { className: 'theirs', textContent: x.theirs })] : [], inner = !wall && !big;
  if (!inner) el.append(...theirs);
  if (x.talk?.length && !wall) el.append(make('button', { className: 'hint2', title: '看讲解', onclick: () => run(explain(x)) }, ...prose(x.talk[0].a).slice(0, 1)));
  // 页边：批注和按钮就写在卡片上，一张里看全
  const into = wall ? [] : intoOf(x), where = into.length ? [make('div', { className: 'into' }, ...into.map((e) => make('button', { title: '打开这篇文章', textContent: titleOfEssay(e), onclick: () => openEssay(e.id, { at: x.id }) })))] : [];
  if (inner) $('.body', card).append(make('div', { className: 'ed' }, ...theirs, area, ...where, tools)); else el.append(area, ...where, tools);
  if (wall) { card.onclick = () => expand(x.id, card); card.tabIndex = 0; card.setAttribute('role', 'button'); card.ariaLabel = '展开这张卡片'; card.onkeydown = (e) => { if (e.key === 'Enter') { e.stopPropagation(); expand(x.id, card); } }; }
  // 指着页边的卡片，书里那一句也亮起来
  if (!wall && !big && x.loc && x.source !== 'weread') { card.onclick = (e) => { if (!e.target.closest('.ed')) S.reader?.go(x.loc); }; const lit = (on) => { const n = S.ex.get(x.id); if (n && S.book?.id === n.bookId) S.reader?.mark({ ...inkOf(n), lit: on }); }; card.onmouseenter = () => lit(true); card.onmouseleave = () => lit(false); }
  return el;
}
// 十四种颜色摆出来，点哪个整本就换成哪个
function pickOre(x, rect) {
  const p = $('#pop'), now = oreOf(x).id; pop(rect, []); p.className = 'pens ores'; const name = make('small', { textContent: ORES[now].name });
  p.replaceChildren(make('div', { className: 'hues' }, ...Object.values(ORES).map((o) => { const b = make('button', { className: 'hue', title: o.name, ariaLabel: o.name, onclick: () => { hidePop(); setOre(x, { id: o.id }); oresDone(); toast(`《${x.title}》换成${o.name}了`); }, onpointerenter: () => { name.textContent = o.name; }, onpointerleave: () => { name.textContent = ORES[now].name; } }); b.style.setProperty('--c', o.color); b.setAttribute('aria-pressed', o.id === now); return b; }), name)); setPop(rect);
}
// 色卡是按书一套的：换了一张，问一句要不要整本都换；换走了一张，问要不要整本换回去
function oresDone() { run(window.api.settings({ ore: oresKept() })); if (S.at === 'cards') { const big = S.big; drawWall(true); if (big) expand(big); } else refresh(); }
function offerGray(x) {
  if (x.plate !== 'gray') return; const mates = [...S.ex.values()].filter((y) => y.bookId === x.bookId && y.id !== x.id && y.plate !== 'gray' && fits(y, 'gray')); if (!mates.length) return;
  const dress = async (l) => { for (const [y, plate, art] of l) { const n = await window.api.putExcerpt({ id: y.id, bookId: y.bookId, quote: y.quote, plate, art }); S.ex.set(n.id, n); } oresDone(); }, was = mates.map((y) => [y, y.plate, y.art]); let g = grayFor(x).id; // 照片轮着发，一本书里不重样
  toast(`《${x.title}》的卡片都用灰笺？`, '都用', () => run((async () => { await dress(mates.map((y) => [y, 'gray', g = nextGray(g)])); toast('都换好了，太长的除外', '撤销', () => run(dress(was))); })()));
}
function offerOre(x) {
  const all = allOre(x), ore = x.plate === 'ore', mates = [...S.ex.values()].filter((y) => y.bookId === x.bookId && y.id !== x.id); if (ore === all || !mates.length) return;
  toast(ore ? '换成色卡了' : '只换了这一张', ore ? '整本都换' : '整本换回去', () => run((async () => {
    const was = [...mates, x].filter((y) => ore ? y.plate : y.plate === 'ore').map((y) => [y.id, y.plate]), put = async (id, plate) => { const y = S.ex.get(id); if (y) { const n = await window.api.putExcerpt({ id, bookId: y.bookId, quote: y.quote, plate }); S.ex.set(id, n); } };
    for (const [id] of was) await put(id, undefined); setOre(x, { all: ore }); oresDone();
    toast(ore ? `《${x.title}》的卡片都是色卡了，太长的除外` : '都换回去了', '撤销', () => run((async () => { setOre(x, { all }); for (const [id, p] of was) await put(id, p); oresDone(); })()));
  })()));
}
async function tear(x, el) {
  const gone = await window.api.dropExcerpt(x.id); S.ex.delete(x.id); S.reader?.unmark(x);
  if (el?.isConnected) rip(el, el.closest('#wall') ?? document.body);
  const mine = $(`#wall .slip[data-id="${CSS.escape(x.id)}"]`); if ($('#big').contains(el)) shut(true); if (deck.on) deck.sync(wallList());
  if (S.at === 'cards' && mine) reflow($$('#wall .slip:not(.ghost)'), () => { mine.remove(); drawWhich($('#which').value); if (!$('#wall .slip:not(.ghost)')) drawWall(); }); else refresh();
  toast('删掉了', '撤销', () => run(window.api.restoreExcerpt(gone).then((y) => { S.ex.set(y.id, y); if (S.book?.id === y.bookId) S.reader?.mark(inkOf(y)); if (S.at === 'cards') { drawWhich($('#which').value); drawWall(true); } else refresh(); })));
}
// 展开：卡片从墙上飞到中间，旁边写批注、看讲解；左右键换下一张
function syncWall(n) { if (deck.on) { deck.sync(wallList(), n.id); if (S.big === n.id && deck.cardOf(n.id)) deck.cardOf(n.id).style.visibility = 'hidden'; } const e = $(`#wall .slip[data-id="${CSS.escape(n.id)}"]`); if (!e) return; const s = slip(n, true); s.style.animation = 'none'; e.replaceWith(s); if (S.big === n.id) $('.card', s).style.visibility = 'hidden'; }
const onWall = (id) => deck.on ? deck.cardOf(id ?? '') : $(`#wall .slip[data-id="${CSS.escape(id ?? '')}"] .card`);
function expand(id, from, dir = 0) {
  const x = S.ex.get(id), box = $('#big'); if (!x) return;
  const r = from?.getBoundingClientRect(), old = onWall(S.big); if (old) old.style.visibility = '';
  S.big = id; const s = slip(x, false, true); s.style.animation = 'none'; box.hidden = false;
  const l = wallList(), i = l.findIndex((y) => y.id === id), step = (d, t) => { const b = make('button', { className: d < 0 ? 'step prev' : 'step next', textContent: t, onclick: () => stepBig(d) }); b.disabled = !l[i + d]; return b; };
  $('.card', s).after(make('p', { className: 'where', textContent: [`《${x.title}》`, x.chapter].filter(Boolean).join('　') }));
  box.replaceChildren(step(-1, '上一张'), s, step(1, '下一张'), make('button', { className: 'step close', textContent: '合上', onclick: () => shut() }));
  if (onWall(id)) onWall(id).style.visibility = 'hidden';
  if (r) { move(box, [{ backgroundColor: 'transparent' }, {}], 320); flyFrom($('.card', s), r, 460); [...s.children].slice(1).forEach((e, k) => move(e, [{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }], 360, { delay: 140 + k * 45, fill: 'backwards' })); }
  else if (dir) move(s, [{ opacity: 0, transform: `translateX(${dir * 46}px)` }, { opacity: 1, transform: 'none' }], 340);
}
function stepBig(d) { const l = wallList(), n = l[l.findIndex((y) => y.id === S.big) + d]; if (n) { document.activeElement?.blur?.(); expand(n.id, null, d); } }
async function shut(now) {
  const box = $('#big'); if (box.hidden || !S.big) return; if (box.contains(document.activeElement)) document.activeElement.blur();
  const id = S.big; if (deck.on) deck.jump(id); const to = onWall(id), card = $('.card', box); S.big = null; talk.close();
  const r = to?.getBoundingClientRect(), c = card?.getBoundingClientRect();
  if (!now && r && c && r.bottom > 0 && r.top < innerHeight) { box.classList.add('going'); await settled(move(card, [{ transformOrigin: '0 0', transform: 'none' }, { transformOrigin: '0 0', transform: `translate(${r.x - c.x}px, ${r.y - c.y}px) scale(${r.width / c.width})` }], 340, { fill: 'forwards' }), 340); }
  box.classList.remove('going'); const back = onWall(id); if (back) back.style.visibility = ''; if (S.big) return; box.hidden = true; box.replaceChildren();
}
$('#big').addEventListener('click', (e) => { if (e.target === e.currentTarget || e.target.matches('#big > .slip')) shut(); });
tilt(document.documentElement);
function refresh(x) { if (x && S.at === 'cards') { syncWall(x); if (S.big === x.id && !$('#big').contains(document.activeElement)) expand(x.id); return; } if (S.at === 'read') drawRail(); if (S.at === 'tome') tome.sync(); if (S.at === 'cards') drawWall(); }
async function jump(x) { await openBook(x.bookId); if (x.source !== 'weread' && S.reader && x.loc) { await S.reader.go(x.loc); flash(x.id); } }
function flash(id) { setTimeout(() => { const e = $(`#rail .slip[data-id="${CSS.escape(id)}"]`); if (!e) return; e.classList.add('on'); e.scrollIntoView({ block: 'nearest' }); setTimeout(() => e.classList.remove('on'), 1600); }, 260); }

// 选中文字
function onSelect(sel, rect, plain) {
  if (!sel) lexis.left(S.sel); S.sel = sel; S.selAt = rect;
  if (!sel) return hidePop();
  // 英文词先查词典；查不到的词组，还是平常那一条
  if (!plain && lexis.wants(sel.quote)) return run(lexis.open(sel, rect).then((ok) => ok || S.sel !== sel || onSelect(sel, rect, true)));
  // 露五个：选的是一个词就给释义，一句话就给讲讲，另一样和少用的收在“更多”里
  const q = sel.quote, word = q.length <= (/[\u2e80-\u9fff]/.test(q) ? 6 : 24), writing = panes.has('essay') && essay.e, ai = [['释义', () => short(q) ? glossSel() : explainSel(true)], ['讲讲', () => explainSel()]]; if (!word) ai.reverse();
  const at = { getBoundingClientRect: () => rect }, show1 = club.together ? [['指给大家', () => { const s = S.sel; S.sel = null; S.reader.clear(); hidePop(); if (s) club.point(s); }]] : [], rest = [ai[1], ...(openAis().length && panes.spare ? [['另开一个 AI 讲', () => { const s = S.sel; if (!s) return; moreAi(openAis().at(-1)); S.sel = s; explainSel(); }]] : []), ...(writing ? [['拷贝', () => { window.api.copyText(sel.quote); S.reader.clear(); hidePop(); toast('拷好了'); }]] : []), ['写在页边', () => { const s = S.sel; S.sel = null; S.reader.clear(); hidePop(); if (s) pencil.write({ ...s, rect }); }], ];
  const copy = ['拷贝', () => { window.api.copyText(sel.quote); S.reader.clear(); hidePop(); toast('拷好了'); }], think1 = ['写想法', () => keepSel(true, null, rect)];
  if (S.book?.paper?.on) { pop(rect, [...Object.entries(FOUR).map(([k, [t]]) => [t, () => keepSel(false, k)]), ['更多', () => menu(at, [...show1, ['划线', () => keepSel()], think1, ...(writing ? [['写进文章', async () => { const x = await keepSel(); if (x) essay.addCards([x.id]); }]] : []), null, ...ai, copy])]]); [...$('#pop').children].forEach((e, i) => { if (i < 4) e.className = 'k-' + Object.keys(FOUR)[i]; }); return $('#pop').lastChild.before(penKey(rect)); }
  pop(rect, [['划线', () => keepSel()], think1, writing ? ['写进文章', async () => { const x = await keepSel(); if (x) essay.addCards([x.id]); }] : copy, ai[0], ['更多', () => menu(at, rest)]].toSpliced(1, 0, ...show1)); $('#pop').firstChild.after(penKey(rect));
}
function onMark(x, rect) {
  if (x.club) { const i = club.item(x.club); return i && pop(rect, [[club.name(i.by) + '指的，摘下来', () => { hidePop(); return club.keep(i); }]]); }
  if (panes.has('cards')) flash(x.id);
  const pap = S.book?.paper?.on, sort = (k) => async () => { hidePop(); const n = await window.api.putExcerpt({ id: x.id, bookId: x.bookId, quote: x.quote, kind: k, hue: FOUR[k][1] }); S.ex.set(n.id, n); S.reader?.mark(inkOf(n)); refresh(n); };
  const live = S.ex.get(x.id) ?? x, del = () => { hidePop(); const y = S.ex.get(x.id); return y && run(tear(y)); };
  pop(rect, [[live.note ? '改想法' : '写想法', () => { hidePop(); thinkAt(S.ex.get(x.id) ?? x, rect); }], ...(live.note ? [['删想法', () => { const was = live.note; hidePop(); return think(x.id, '').then(() => toast('想法删掉了', '撤销', () => run(think(x.id, was)))); }]] : []), [live.note ? '删划线' : '删掉', del], ...(pap ? [['归到', () => menu({ getBoundingClientRect: () => rect }, Object.entries(FOUR).map(([k, [t]]) => [t, sort(k), S.ex.get(x.id)?.kind === k]))]] : []), ['换笔', () => penMark(x.id, rect)], ...(panes.has('cards') ? [] : [['看卡片', () => { hidePop(); setLook({ rail: true }); flash(x.id); }]])]); S.marked = { del, at: $('#pop').firstChild }; // 弹条开着时，按删除键也行
}
// 挑笔：五支笔、几个颜色。选中了字就直接划下去，点已经划过的就换掉
function pens(rect, now, line, set) {
  const p = $('#pop'), ink = hueOf(now) ?? line;
  const one = (k, t) => { const b = make('button', { className: 'pen', title: t, ariaLabel: t, onclick: () => run(set({ pen: k }, true)) }, sample(k, ink)); b.setAttribute('aria-pressed', (now.pen ?? 'line') === k); return b; };
  const dot = ([k, [t, c]]) => { const b = make('button', { className: 'hue', title: t, ariaLabel: t, onclick: () => run(set({ hue: k }, false)) }); b.style.setProperty('--c', c ?? line); b.setAttribute('aria-pressed', (now.hue ?? '') === k); return b; };
  pop(rect, []); p.className = 'pens'; p.replaceChildren(...Object.entries(PENS).map(([k, t]) => one(k, t)), make('div', { className: 'hues' }, ...Object.entries(HUES).map(dot), make('small', { textContent: '颜色' }))); setPop(rect);
}
const penKey = (rect) => { const b = make('button', { className: 'penkey', title: '换笔', ariaLabel: '换笔', onclick: () => penSel(rect) }, sample(S.set.pen ?? 'line', hueOf(S.set) ?? artOf(S.book).line)); return b; };
function penSel(rect) { const line = artOf(S.book).line; pens(rect, S.set, line, (p, go) => { Object.assign(S.set, p); window.api.settings(p); return go ? keepSel() : penSel(rect); }); }
function penMark(id, rect) {
  const x = S.ex.get(id); if (!x) return hidePop();
  pens(rect, x, artOf(bookOf(x)).line, async (p) => { const n = await window.api.putExcerpt({ id, bookId: x.bookId, quote: x.quote, pen: x.pen ?? 'line', hue: x.hue ?? '', ...p }); S.ex.set(id, n); S.reader?.mark(inkOf(n)); Object.assign(S.set, p); window.api.settings(p); penMark(id, rect); });
}
function setPop(r) { const p = $('#pop'), w = p.offsetWidth, h = p.offsetHeight, above = r.top - h - 10; p.style.left = Math.max(10, Math.min((r.left + r.right) / 2 - w / 2, innerWidth - w - 10)) + 'px'; p.style.top = (above > 60 ? above : Math.min(r.bottom + 12, innerHeight - h - 10)) + 'px'; }
function pop(r, acts) {
  const p = $('#pop'); p.className = ''; p.replaceChildren(...acts.map(([t, f]) => make('button', { textContent: t, onclick: () => run(f()) }))); p.hidden = false;
  setPop(r);
}
function hidePop() { S.marked = null; $('#pop').hidden = true; menuAt = null; }
// 不常用的收在“更多”里，点了才摊开
// 竖着一列：null 是一道细线；[名字, 做什么, 开着没有]；意思相近的两样并成一行：[名字, [[短名, 全名, 做什么], …]]
let menuAt, menuGone; // 单子开着时再点一次“更多”就是收起
function menu(at, acts) {
  if (menuGone?.at === at && performance.now() - menuGone.t < 500) { menuGone = null; return; }
  const p = $('#pop'), one = (t, f, more) => make('button', { textContent: t, onclick: () => { hidePop(); run(f()); }, ...more }), r = at.getBoundingClientRect();
  p.className = 'menu'; p.replaceChildren(...acts.filter((a, i) => a || i && acts[i - 1] && i < acts.length - 1).map((a) => {
    if (!a) return make('hr'); const [t, f, on] = a; if (Array.isArray(f)) return make('div', { className: 'pair' }, make('span', { textContent: t }), ...f.map(([s, full, g]) => one(s, g, { ariaLabel: full, title: full })));
    const e = one(t, f); if (on != null) e.setAttribute('aria-pressed', on); return e;
  })); p.hidden = false; menuAt = at;
  const w = p.offsetWidth, h = p.offsetHeight, low = r.bottom + 8; p.style.left = Math.max(10, Math.min(r.left - 16, innerWidth - w - 10)) + 'px'; p.style.top = (low + h < innerHeight - 10 ? low : Math.max(10, Math.min(r.top - h - 8, innerHeight - h - 10))) + 'px';
}
$('#pop').addEventListener('pointerdown', (e) => e.preventDefault());
async function keepSel(note, kind, rect = S.selAt) {
  const x0 = $('#page').getBoundingClientRect().x;
  if (!S.sel || !S.book) return; const { near: _n, ...s } = S.sel;
  S.sel = null; hidePop();
  const same = exOf(S.book.id).find((x) => JSON.stringify(x.loc) === JSON.stringify(s.loc)), sort = kind ? { kind, hue: FOUR[kind][1] } : null;
  const x = same ? sort ? await window.api.putExcerpt({ id: same.id, bookId: same.bookId, quote: same.quote, ...sort }) : same : await window.api.putExcerpt({ ...s, bookId: S.book.id, source: 'local', ...(S.set.pen !== 'line' ? { pen: S.set.pen } : {}), ...(S.set.hue ? { hue: S.set.hue } : {}), ...sort });
  S.ex.set(x.id, x); S.reader.clear(); await S.reader.mark(inkOf(x));
  const here = () => { const d = $('#page').getBoundingClientRect().x - x0; thinkAt(x, { left: rect.left + d, right: rect.right + d, top: rect.top, bottom: rect.bottom }); }; // 想法就在这一句旁边写
  if (!panes.has('cards')) { if (note) here(); if (kind) toast(`归到“${FOUR[kind][0]}”了`); else if (!note && !panes.has('memo')) toast('划好了', '看笔记', () => cmd.note()); return x; }
  layRail(); if (note) here(); const e = $(`#rail .slip[data-id="${CSS.escape(x.id)}"]`);
  e?.scrollIntoView({ block: 'nearest' }); return x;
}

// ---- 讲解 ----
const hear = new Map(), canBring = (id) => S.hasKey && S.books.get(id)?.kind === 'weread';
const talkHooks = (k) => ({
  key: aiKey, stop: (id) => window.api.aiStop(id), copy: (t) => { window.api.copyText(t); toast('拷好了'); },
  async ask({ turns, ...r }, on) { hear.set(r.id, on); try { return await window.api.aiAsk({ ...r, trail: true, withBook: !!S.withBook && canBring(r.book), turns: turns.map(({ q, a }) => ({ q, a })) }); } finally { hear.delete(r.id); } },
  async keep(s, turns) {
    const base = s.x ?? exOf(s.book.id).find((x) => s.sel.loc ? JSON.stringify(x.loc) === JSON.stringify(s.sel.loc) : x.quote === s.sel.quote), { near: _n, ...sel } = s.sel ?? {};
    const x = await window.api.putExcerpt({ ...(base ? { id: base.id, quote: base.quote } : { ...sel, source: 'local' }), bookId: s.book.id, talk: turns.filter((t) => t.a) });
    S.ex.set(x.id, x); if (S.book?.id === x.bookId && S.reader) { S.reader.clear(); S.reader.mark(inkOf(x)); } refresh(x); return x;
  },
  model: (t) => S.hasAi && modelName(modelOf(t), true), models: (at, t) => pickModel(at, t), front: (t) => { if (S.at !== 'read' || talk === t) return; talk = t; frontAi(); }, grow: (t) => run(growTalk(t)), growName: () => S.at !== 'read' || !S.reader ? '' : panes.has('board') && !panes.has('map') ? '进画布' : '进导图', prompts: () => S.prompts ?? PROMPTS,
  extra: (s) => canBring(s.book.id) && { on: !!S.withBook, set: (v) => { S.withBook = v; window.api.settings({ withBook: v }); }, label: '带上这本书的资料和划线' },
  closed: () => { if (S.at === 'read') panes.remove(k); if (talk === talks[k]) talk = AIS.map((o) => talks[o]).find((t) => t.open) ?? talks.ai; frontAi(); }, pinned: () => S.at === 'read',
});
// 最多四个 AI 窗口，各问各的。新的问题给空着的那个，都用着就给刚点过的那个（名字粗的）
const talks = Object.fromEntries(AIS.map((k, i) => [k, new Talk($('#talk' + (i ? i + 1 : '')), talkHooks(k))])); let talk = talks.ai;
const openAis = () => AIS.filter((k) => talks[k].open), redrawAis = () => { for (const t of Object.values(talks)) t.redraw(); };
const frontAi = () => { const many = openAis().length > 1; for (const [k, h] of Object.entries(panes.heads)) h.classList.toggle('front', many && talks[k] === talk); };
function moreAi(k = openAis().at(-1) ?? 'ai') { const n = panes.more(k); if (!n) return toast('最多开四个'); talk = talks[n]; if (!talk.open) wholeBook(true, talk); frontAi(); return talk; }
window.api.on('ai', ({ id, text, thinking, steps }) => hear.get(id)?.(text, thinking, steps));
const aiInfo = (s) => { S.hasAi = s.hasAi; S.ai = { url: s.aiUrl ?? '', model: s.aiModel ?? '', name: s.aiName, deep: s.aiDeep, tail: s.aiTail ?? '' }; };
const DS = { url: 'https://api.deepseek.com', model: 'deepseek-flash' };
// 侧页左下角换模型。DeepSeek 两个现成的，自己填过别的也留着；别家的去 AI 调控台填
function modelName(m, short) { const n = { 'deepseek-flash': 'Flash', 'deepseek-v4-pro': 'Pro' }[m]; return n ? short ? n : 'DeepSeek ' + n : m; }
// 只开着一个窗口时，换了就一直用它；开着好几个，只换这一个
const modelOf = (t) => t?.m || S.ai.model || DS.model;
function pickModel(at, t) {
  const now = modelOf(t), l = [...new Set([...(S.ai.deep ? ['deepseek-flash', 'deepseek-v4-pro'] : []), now])];
  menu(at, [...l.map((m) => [modelName(m), async () => { if (m === now) return; if (t && openAis().length > 1) { t.m = m; return t.redraw(); } if (t) t.m = ''; aiInfo(await window.api.aiSet({ key: '', url: S.ai.url, model: m })); redrawAis(); }, m === now]), null, ['填别的', () => aiDesk.open('net')]]); $('#pop').classList.add('pick');
}
const aiDesk = new AiDesk($('#aiDesk'), {
  prompts: () => S.prompts ?? PROMPTS, setPrompts: (l) => { S.prompts = l; window.api.settings({ prompts: l }); }, saved: () => { redrawAis(); toast(S.loose ? '能用了。系统没让存密钥，退出后要再填一次' : '存下了'); S.loose = false; },
  who: () => ({ url: S.ai.url || DS.url, model: S.ai.model || DS.model, deep: S.ai.deep, has: S.hasAi, tail: S.ai.tail }), test: () => window.api.aiTry(), openOut: (u) => window.api.openOut(u), cover: (on) => wereadCover(on),
  connect: async (v) => { const s = await window.api.aiSet(v); aiInfo(s); S.loose = s.aiLoose; }, forget: async () => { aiInfo(await window.api.aiForget()); redrawAis(); toast('密钥删掉了'); },
});
// AI 讲完的那一条变成导图里的一支：用的是已经讲出来的脉络，不再问一次
const TURN = { 因: '因为', 故: '所以', 转: '但是', 例: '例如' };
function branchOf(t) {
  const c = t.mind?.chain ?? []; if (c.length) return c.map(([k, s]) => ({ t: s, l: TURN[k] }));
  const hot = [...t.a.matchAll(/==(?![=\s])(.+?)==/g)].map((m) => m[1].replace(/\*\*/g, '')); if (hot.length) return hot.slice(0, 8).map((s) => ({ t: s }));
  return t.a.split(/\n+/).map((p) => p.replace(/^[\s#>*·-]+|\*\*/g, '').trim()).filter(Boolean).slice(0, 8).map((p) => ({ t: /^.{4,}?[。！？!?]|^.{4,}?\.(?=\s)/.exec(p)?.[0] ?? p.slice(0, 90) }));
}
async function growTalk(t) {
  const s = t.s, one = t.turns.at(-1); if (!one?.a || S.at !== 'read') return;
  if (panes.has('board') && !panes.has('map') && board.m) { const n = board.add({ k: 'note', h: (s.quote || one.name || one.q).slice(0, 60), t: bareOf(one.a).slice(0, 4000) }); board.pick([n.id]); board.show(n.id); return toast('放进画布了', '撤销', () => board.undo()); }
  if (!s.x && s.sel && !s.book.id.startsWith('wr:')) { s.x = await talkHooks('ai').keep(s, t.turns); if (t.s === s) t.draw(); }
  if (!panes.has('map')) panes.add('map'); if (!canvas.m) canvas.create(); canvas.pull(); const up = s.x ? canvas.addEx(s.x.id, null, canvas.nodeOf(s.x.id) ? undefined : canvas.top) : canvas._node(canvas.top);
  canvas.graft(up?.id, one.name || one.q, branchOf(one)); toast('长进导图了', '撤销', () => canvas.undo());
}
async function aiKey(change) { return S.hasAi && !change ? true : aiDesk.open('net', true); }
// 微信读书的正文我们读不到：在书里复制一句，再点这里
async function explainCopied() {
  const b = S.wr, quote = (await window.api.copied()).replace(/\s*\n\s*/g, '\n');
  if (!b) return; if (!quote) return toast('先在书里选一句，点复制，再点这里');
  const x = exOf(b.id).find((y) => y.quote === quote); if (x) return explain(x);
  return openTalk({ sel: { quote, before: '', after: '', chapter: '' }, book: b, quote, chapter: '' });
}
function openTalk(s, quiet, on) { if (!quiet) { hidePop(); closeDrawer(); $('#look').hidden = true; } if (S.at !== 'read') talk = talks.ai; else if (on) talk = on; else { if (!AIS.some((k) => panes.has(k))) panes.add('ai'); const l = AIS.filter((k) => panes.has(k)).map((k) => talks[k]); talk = l.find((t) => t.blank || !t.open) ?? (l.includes(talk) ? talk : l[0]); } talk.show(s, quiet); frontAi(); }
function explainSel(define) { const s = S.sel; if (!s) return; S.sel = null; openTalk({ sel: s, book: S.book, quote: s.quote, ...s.near, chapter: s.chapter }); if (define) return talk.say(DEFINE, false, '释义'); }
// ---- 行间批注 ----
// 词和短语写在行间；一整句的意思装不下，还是去侧页
const short = (q) => !q.includes('\n') && q.length <= (/[\u2e80-\u9fff]/.test(q) ? 16 : 60), asking = new Map();
const glossBy = (id) => S.book?.glosses?.find((g) => g.id === id);
// 问的时候人可能合上又翻开了这本书：总是写进眼下这一份
const nowBook = (b) => S.book?.id === b.id ? S.book : S.books.get(b.id);
function keepGloss(b, g) { b = nowBook(b); if (!b) return; const l = b.glosses ??= [], i = l.findIndex((o) => o.id === g.id); i < 0 ? l.push(g) : l[i] = g; run(patch(b, { glosses: l.filter((o) => o.t) })); }
// 词典里挑的意思，直接写在词下面，不用 AI
function glossAs(sel, t) {
  const { near, ...s } = sel, b = S.book, had = b.glosses?.find((g) => JSON.stringify(g.loc) === JSON.stringify(s.loc)), g = { ...(had ?? { id: crypto.randomUUID(), loc: s.loc, quote: s.quote, chapter: s.chapter, before: (near?.before ?? s.before ?? '').slice(-300), after: (near?.after ?? s.after ?? '').slice(0, 200) }), t };
  S.sel = null; hidePop(); if (S.set.gloss === false) setLook({ gloss: true }); keepGloss(b, g); S.reader.clear(); S.reader.gloss(g); if (S.reader.loose()) toast(`注好了：${t}`);
}
async function glossSel() {
  const { near, ...s } = S.sel, b = S.book, had = b.glosses?.find((g) => JSON.stringify(g.loc) === JSON.stringify(s.loc)); S.sel = null; hidePop();
  if (S.set.gloss === false) { S.set.gloss = true; window.api.settings({ gloss: true }); for (const g of b.glosses ?? []) S.reader.gloss(g); } if (had) { S.reader.clear(); return onGloss(had.id, S.reader.glossSpot(had.id)); }
  const g = { id: crypto.randomUUID(), loc: s.loc, quote: s.quote, chapter: s.chapter, before: near.before.slice(-300), after: near.after.slice(0, 200), t: '' };
  const got = await aiKey(); if (S.book !== b || !S.reader) return; S.reader.clear(); if (!got) return editGloss(g); return askGloss(b, g);
}
// 问来之前先占好位置；没问到，原来有的留着，没有的撤掉
async function askGloss(b, g) {
  if (asking.has(g.id)) return; const r = S.reader; asking.set(g.id, 1); r.gloss({ ...g, t: '' });
  try {
    const a = await window.api.aiAsk({ id: g.id, book: b.id, title: b.title, author: b.author, chapter: g.chapter, quote: g.quote, before: g.before, after: g.after, turns: [{ q: GLOSS }] }), t = glossOf(a.text); if (!t) throw new Error('这次没有答出来，再试一次');
    g = { ...g, t }; keepGloss(b, g); asking.delete(g.id); if (S.book?.id === b.id && S.reader) { S.reader.gloss(g); if (S.reader === r && r.loose()) onGloss(g.id, r.glossSpot(g.id)); }
  } catch (e) { if (S.reader === r) g.t ? r.gloss(g) : r.ungloss(g.id); throw e; } finally { asking.delete(g.id); }
}
function onGloss(id, rect) {
  const g = glossBy(id), b = S.book; if (!g || asking.has(id)) return; rect ??= { left: innerWidth / 2, right: innerWidth / 2, top: 200, bottom: 220 };
  const acts = [['改', () => editGloss(g, rect)], ['重查', async () => await aiKey() && askGloss(b, g)], ['细讲', () => { openTalk({ sel: { quote: g.quote, before: g.before, after: g.after, loc: g.loc, chapter: g.chapter }, book: b, quote: g.quote, before: g.before, after: g.after, chapter: g.chapter }); return talk.say(DEFINE, false, '释义'); }], ['删掉', () => dropGloss(b, g)]];
  if (!S.reader.loose()) return pop(rect, acts.map(([t, f]) => [t, () => { hidePop(); return f(); }]));
  float(rect, make('p', { textContent: g.t }), make('div', { className: 'acts' }, ...acts.map(([t, f]) => make('button', { textContent: t, onclick: () => { $('#note').hidden = true; run(f()); } }))));
}
function dropGloss(b, g) { b = nowBook(b); if (!b) return; b.glosses = b.glosses.filter((o) => o.id !== g.id); S.reader?.ungloss(g.id); run(patch(b, { glosses: b.glosses })); toast('删掉了', '撤销', () => { keepGloss(b, g); if (S.book?.id === b.id) S.reader?.gloss(g); }); }
function editGloss(g, rect = S.reader.glossSpot(g.id)) {
  const b = S.book, i = make('input', { value: g.t, maxLength: 120, placeholder: `“${g.quote.slice(0, 16)}”是什么意思`, ariaLabel: '行间批注' }); let done;
  const end = (save) => { if (done) return; done = 1; $('#note').hidden = true; const t = i.value.trim(); if (!save || t === g.t) return; if (!t) return glossBy(g.id) && dropGloss(b, g); g = { ...g, t }; keepGloss(b, g); if (S.book === b) S.reader?.gloss(g); };
  i.onkeydown = (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); }; i.onblur = () => end(true); float(rect ?? { left: innerWidth / 2, right: innerWidth / 2, top: 200, bottom: 220 }, i); i.focus();
}
// 没选字的时候，AI 那一格对着整本书；章节跟着翻页走
function wholeBook(quiet, on) { const b = S.book; return openTalk({ book: b, quote: '', get chapter() { return S.book?.id === b.id ? S.book.chapter ?? '' : ''; } }, quiet, on); }
const explain = (x) => openTalk({ x: S.ex.get(x.id) ?? x, book: { id: x.bookId, title: x.title, author: x.author }, quote: x.quote, before: x.before, after: x.after, chapter: x.chapter });

// 目录、书签、摘录、查找
function drawer(tab) {
  const d = $('#drawer');
  if (!d.hidden && S.tab === tab) return closeDrawer();
  if (tab !== 'find') S.reader?.endFind();
  S.tab = tab; d.hidden = false; $('#read').classList.toggle('finding', tab === 'find'); for (const b of $$('nav [data-tab]', d)) b.setAttribute('aria-pressed', b.dataset.tab === tab);
  $('#findForm').hidden = tab !== 'find'; const box = $('#list'); box.replaceChildren();
  const row = (label, sub, fn, cls = '') => { const b = make('button', { className: cls, onclick: fn }, label); if (sub) b.append(make('small', { textContent: sub })); box.append(b); return b; };
  const none = (t) => box.append(make('p', { textContent: t }));
  if (tab === 'toc') {
    fillToc(box, closeDrawer); if (!box.children.length) none('这本书没有目录'); $('.now', box)?.scrollIntoView({ block: 'center' });
  } else if (tab === 'marks') { for (const m of S.book.bookmarks ?? []) row(m.chapter || '没有标题的一页', `${pct(m.fraction)}%`, () => { leap(); run(S.reader.go(m.loc)); closeDrawer(); }); if (!box.children.length) none('还没有书签'); const gs = S.book.glosses ?? []; const ps = S.book.pencil ?? []; if (ps.length) { box.append(make('h4', { textContent: `写在书里的（${ps.length}）` })); for (const x of ps) row(x.says[0]?.[1] ?? '', x.chapter, () => { leap(); run(S.reader.go(x.loc)); closeDrawer(); }); } if (gs.length) { box.append(make('h4', { textContent: `注过的词（${gs.length}）` })); for (const g of gs) row(g.quote, g.t, () => { leap(); run(S.reader.go(g.loc)); closeDrawer(); }); } }
  else if (tab === 'notes') { for (const x of exOf(S.book.id).filter((x) => x.loc).sort((a, b) => a.created - b.created)) row(x.quote.length > 70 ? x.quote.slice(0, 70) + '…' : x.quote, x.note || x.chapter, () => { leap(); run(S.reader.go(x.loc).then(() => flash(x.id))); closeDrawer(); }); if (!box.children.length) none('还没有摘录'); }
  else $('#q').select();
}
function fillToc(box, after) { const walk = (l, deep) => { for (const t of l) { const b = make('button', { className: t.id != null && t.id === S.tocId ? 'now' : '', textContent: t.label?.trim() || '（无题）', onclick: () => { leap(); run(S.reader.goToc(t)); after?.(); } }); b.style.paddingInlineStart = deep * 18 + 'px'; box.append(b); if (t.subitems) walk(t.subitems, deep + 1); } }; walk(S.reader?.toc ?? [], 0); }
function closeDrawer() { $('#drawer').hidden = true; $('#read').classList.remove('finding'); S.reader?.endFind(); }
let finding = 0;
$('#findForm').onsubmit = async (e) => {
  e.preventDefault(); const q = $('#q').value.trim(), box = $('#list'), me = ++finding; if (!q) return;
  box.replaceChildren(make('p', { textContent: '正在找' })); let n = 0;
  try {
    for await (const r of S.reader.find(q)) {
      if (me !== finding || $('#drawer').hidden) return;
      if (!n++) box.replaceChildren();
      if (n > 300) { box.append(make('p', { textContent: '太多了，只列出前 300 处' })); return; }
      box.append(make('button', { onclick: () => { leap(); run(S.reader.go(r.loc)); } }, r.pre, make('mark', { textContent: r.match }), r.post, make('small', { textContent: r.label })));
    }
    if (!n) box.replaceChildren(make('p', { textContent: '没有找到' }));
  } catch (err) { fail(err); }
};

// ---- 分格 ----
const panes = new Panes($('#read'), {
  els: { book: $('#page'), cards: $('#rail'), ...Object.fromEntries(AIS.map((k) => [k, talks[k].el])), toc: $('#tocPane'), memo: $('#memoPane'), map: $('#mapPane'), board: $('#boardPane'), essay: $('#essayPane'), club: $('#clubPane') },
  changed: (t) => { S.set.panes = t; window.api.settings({ panes: t }); },
  shut: (k) => isAi(k) ? talks[k].close() : panes.remove(k), more: (k) => moreAi(k), menu: (at, k) => cellMenu(at, k), moved: () => { if (!$('#look').hidden) drawCells(); },
  placed: (c, live) => { if (live && S.at === 'read') rim(); $('#read').classList.toggle('many', !panes.plain); $('#boardBtn').setAttribute('aria-pressed', panes.has('board')); $('#mapBtn').setAttribute('aria-pressed', panes.has('map')); club.nav(); if (c.club) club.draw(); club.ink.draw(); for (const k of AIS) { const t = talks[k]; if (S.reader && c[k] && !t.open) wholeBook(true, t); else if (!c[k] && t.open && S.at === 'read') t.rest(); } frontAi(); if (c.toc && !$('#tocPane').children.length) drawTocPane(); drawRail(); S.reader?.stir?.(); if (S.at === 'read') { for (const k in sheets) sheetPlaced(k, !!c[k]); essayPlaced(!!c.essay); notePlaced(!!c.memo); } },
});
function drawTocPane() { const box = $('#tocPane'); if (!panes.has('toc') || !S.reader) return box.replaceChildren(); box.replaceChildren(); fillToc(box); if (!box.children.length) box.append(make('p', { textContent: '这本书没有目录' })); $('.now', box)?.scrollIntoView({ block: 'nearest' }); }
// 一格能换成什么。书只有一本，共读要先进了屋子才有
const cellKinds = () => Object.entries(KINDS).filter(([k]) => k !== 'book' && !isAi(k) && !(S.reader?.web && k === 'toc') && (k !== 'club' || panes.has('club')));
function cellMenu(at, k) {
  const r = at.getBoundingClientRect(), spot = { getBoundingClientRect: () => r }, redo = () => { if (!$('#look').hidden) drawCells(); }, name = (o) => isAi(o) ? 'AI' : KINDS[o];
  const pick = (title, f) => () => menu(spot, [...(panes.spare ? [[`${title}AI`, () => f(panes.spare)]] : []), ...cellKinds().filter(([o]) => o !== k).map(([o, t]) => [title + t, () => f(o)])]), cutIn = (d) => pick('', (o) => { panes.split(k, d, o); redo(); });
  const to = k === 'book' ? [] : [...(!isAi(k) && panes.spare ? [['换成AI', () => { panes.turn(k, panes.spare); redo(); }]] : []), ...cellKinds().filter(([o]) => o !== k).map(([o, t]) => [`换成${t}`, () => { panes.turn(k, o); redo(); }])];
  menu(spot, [['右边加一格', cutIn('r')], ['下面加一格', cutIn('c')], ...(k === 'book' ? [] : [null, ...to, null, ['收起', () => { panes.h.shut(k); redo(); }]])]);
}
function drawCells() {
  const web = !!S.reader?.web, now = JSON.stringify(panes.view), okay = (t) => !web || !/"(toc|club)"/.test(JSON.stringify(t)), way = (t, tree, i) => { const b = make('button', { title: t, ariaLabel: t, onclick: () => { panes.set(tree); drawCells(); } }, mini(tree)); b.setAttribute('aria-pressed', JSON.stringify(tree) === now); return i == null ? b : make('div', { className: 'tile' }, b, make('button', { className: 'del', textContent: '×', ariaLabel: '删掉这一版', onclick: () => keepWays(mine().toSpliced(i, 1)) })); };
  const mine = () => S.set.cells ?? [], keepWays = (l) => { S.set.cells = l; window.api.settings({ cells: l }); drawCells(); }, known = [...PRESETS.map((p) => p[1]), ...mine()].some((t) => JSON.stringify(t) === now), ways = [...mine().map((t, i) => okay(t) && way('自己存的', t, i)).filter(Boolean), ...PRESETS.filter(([, t]) => okay(t)).map(([t, tree]) => way(t, tree))];
  const kinds = Object.entries(KINDS).filter(([k]) => k !== 'book' && (k === 'ai' || !isAi(k)) && !(web && ['toc', 'club'].includes(k))).map(([k, t]) => { const on = k === 'ai' ? AIS.some((o) => panes.has(o)) : panes.has(k), b = make('button', { textContent: t, onclick: () => { if (k === 'club' && !club.on) { $('#look').hidden = true; return run(cmd.club()); } if (k === 'ai') { if (on) for (const o of openAis()) talks[o].close(); else panes.add(k); } else if (!on) k === 'club' && club.win ? club.unpop() : panes.add(k, true); else panes.remove(k); drawCells(); } }); b.setAttribute('aria-pressed', on); return b; });
  $('#look').replaceChildren(panes.plan(288, 176), ...(known || now === '"book"' ? [] : [make('button', { className: 'keepit', textContent: '存下这一版', onclick: () => keepWays([structuredClone(panes.view), ...mine()].slice(0, 12)) })]), make('div', { className: 'ways' }, ...ways), make('div', { className: 'r' }, ...kinds));
}
// ---- 并排 ----
const pair = new Pair($('#page'), $('#read'), {
  title: (id) => S.books.get(id)?.title ?? '', focus: (i) => focusHalf(i), fold: (i) => foldHalf(i), save: (id) => { const b = S.books.get(id); if (b) window.api.patchBook(id, { loc: b.loc, fraction: b.fraction, chapter: b.chapter }); }, kept: () => { keepPair(); $('#syncBtn').setAttribute('aria-pressed', pair.sync); },
  look: (e, id) => { const l = colors(lookOf(S.book?.id === id ? S.book : S.books.get(id))); for (const [k, v] of l) e.style.setProperty(k, v); e.style.colorScheme = l.night ? 'dark' : 'light'; return l.night; },
  count: (two) => { panes.tuck(two); $('#syncBtn').hidden = !two; $('#syncBtn').setAttribute('aria-pressed', pair.sync); if (!two) sideHints.close(); },
});
const sideHints = new Hints({ level: () => S.set.hint, ink: () => 'currentColor', english: () => { const b = pair.other && S.books.get(pair.other.id); if (b && !b.en) { b.en = true; run(patch(b, { en: true })); } } });
// 这一摊记住：左右是哪两份、各占多宽、是不是一起翻
function keepPair() { const s = piles.now; if (!s) return; const views = pair.on ? pair.ids() : []; if (!views.length && !s.views?.length) return; Object.assign(s, { views, ratio: pair.p, sync: pair.sync }); piles.save(s); if (S.at === 'read') piles.drawTabs(); }
// 上回是并排着的，接着并排。先翻开要读的这一份，再翻旁边那份
function bothOf(b) { const s = piles.now, v = s?.views; if (b.kind !== 'pdf' || v?.length !== 2 || !v.includes(b.id) || !v.every((id) => piles.has(id))) return null; const l = v.map((id) => ({ id })), i = v.indexOf(b.id); pair.p = s.ratio ?? .5; pair.set(l, i); pair.sync = !!s.sync; $('#syncBtn').setAttribute('aria-pressed', pair.sync); return l[i]; }
// 同一份开两边，画线和字两边都要有
function twin() { const [a, b] = pair.halves.map((h) => h.reader); for (const h of pair.halves) if (h.reader) h.reader.echo = null; if (pair.on && a && b && pair.halves[0].id === pair.halves[1].id) { a.echo = b; b.echo = a; } }
async function fillHalf(h, loc) {
  const b = S.books.get(h.id), gone = () => !pair.halves.includes(h); if (!b) return foldHalf(pair.halves.indexOf(h)); const r = newReader(b, $('#page'), hooksOf(h)); r.beside = true; r.stale = gone; r.settings = readerSettings(b);
  try {
    const file = desk.has(b.id) ? null : await fetchBook(b); if (gone()) return; await r.open(b, file); if (gone()) return r.close(); h.reader = r; pair.draw();
    if (b.look?.crop) { const f = await r.trim(true, b.look.frame).catch(() => null); if (gone()) return; if (f && !b.look.frame) setOwn({ frame: f }, b); }
    for (const x of exOf(b.id)) if (x.loc) r.mark(inkOf(x)); if (S.set.gloss !== false) for (const g of b.glosses ?? []) r.gloss(g); pencil.seed(r, b); await r.start(loc ?? b.loc, true); if (gone()) return; twin(); if (pair.now !== h) sideHints.open(r);
  } catch (e) { console.error(e); if (gone()) return; foldHalf(pair.halves.indexOf(h)); toast(`“${b.title}”打不开，先只看这一份`); }
}
// 换到另一半去读：顶上的目录、版式、问书、铅笔都跟过去，两边的纸都不动
function focusHalf(i) {
  const to = pair.halves[i]; if (!pair.on || i === pair.i || !S.reader || !to?.reader?.on) return false; const from = pair.now, b = S.books.get(to.id); if (!b) return false;
  closeDrawer(); closeFloat(); from.back = S.back; const same = from.id === to.id; letGo(); clearTimeout(to.t); clearTimeout(to.f); to.t = null; pair.i = i; S.book = b; S.reader = to.reader; Object.assign(b, { loc: to.loc ?? b.loc, fraction: to.fraction ?? b.fraction, chapter: to.chapter ?? b.chapter }); piles.take(b.id);
  if (!same) { for (const k in SHEETS) sheetHome(k, '#read'); essayHome('#read'); paintArt($('#read'), artOf(b)); if (panes.has('memo')) notePlaced(true); } $('#read').classList.toggle('bare', !exOf(b.id).some((x) => x.loc)); $('#read').classList.remove('down', 'finding'); $('#rail').replaceChildren(); $('#peek').hidden = $('#pmini').hidden = true;
  $('#name').textContent = b.title; $('#chapter').textContent = b.chapter ?? ''; $('#percent').textContent = pct(b.fraction ?? 0); $('#seekbar').value = (b.fraction ?? 0) * 1000; S.back = to.back ?? null; $('#backBtn').hidden = !S.back; barY = to.reader.box.scrollTop;
  applyLook(); keepPair(); panes.enter(); pencil.open(); rimNow = laidKey(); to.reader.style(readerSettings()); hints.open(to.reader); sideHints.open(from.reader); paperBar(); S.zones = to.reader.study?.two ? to.reader.study.pages.map((p) => p.zones) : null; if (b.paper?.on && !to.reader.study) asPaper(); else { paper.id = b.id; drawMini(b.loc); }
  S.tocId = null; drawTocPane(); drawRibbon(); drawRail(); pencil.later(); if (S.set.ruler) ruler.moved(); if (!same) for (const k of AIS) if (panes.has(k) && talks[k].blank) wholeBook(true, talks[k]); club.opened(); club.nav(); to.reader.box.focus({ preventScroll: true }); return true;
}
// 收起一半，剩下那份占满。书还在标签上
function foldHalf(k) {
  if (!pair.on || k < 0) return; if (k === pair.i && !focusHalf(1 - k)) return; const left = pair.now; if (left.reader) left.reader.echo = null; pair.set([left], 0); keepPair(); applyLook(); drawRail(); pencil.later(); hints.later(); desk.rest();
}
// 把一份放到眼前这份的旁边；side 是 0 左、1 右。就是眼前这份，便是同一份开两边
async function beside(id, side = 1) {
  if (S.at !== 'read' || !S.reader || S.book.kind !== 'pdf' || !piles.has(id)) return; if ($('#page').clientWidth < 600) return toast('地方太窄，放不下两份。把窗口拉宽一点');
  const had = pair.on ? pair.halves[pair.find(id)] : null, keep = had === pair.now && pair.on ? pair.other : pair.now; if (!keep.reader) return; pair.p = .5;
  if (had) { const now = pair.now; pair.set(side ? [keep, had] : [had, keep], 0); pair.i = pair.halves.indexOf(now); pair.draw(); if (now !== had) focusHalf(side); return keepPair(); }
  closeDrawer(); closeFloat(); keep.back = S.back; const loc = S.book.loc; letGo(); S.reader = null; S.book = null; const o = { id }; pair.set(side ? [keep, o] : [o, keep], side); if (keep.id === id) S.books.get(id).loc = loc; await openBook(id, true); if (pair.on && pair.now.id === id && pair.now.reader) move(pair.now.reader.box, [{ opacity: 0, translate: '0 12px' }, { opacity: 1, translate: '0 0' }], 320);
}
// 旁边那份的纸色、大小、白边也换了：照着重排
async function sideLook() { const h = pair.other, b = h && S.books.get(h.id), r = h?.reader; if (!b || !r?.on) return; pair.draw(); r.style(readerSettings(b)); if (!!b.look?.crop !== !!r.frame && !r.strips) { const f = await r.trim(!!b.look?.crop, b.look?.frame ?? null).catch(() => null); if (f && !b.look.frame) setOwn({ frame: f }, b); } sideHints.later(); }

// ---- 一摊 PDF ----
const piles = new Stacks({ strip: $('#strip'), tipBox: $('#tabTip'), piles: $('#piles'), lead1: $('#deskLead'), sheets: $('#sheets') }, {
  run, toast, menu, art: paintArt, quiet: () => S.quiet && !S.showy, at: () => S.at, books: (id) => S.book?.id === id ? S.book : S.books.get(id), pdfs: () => shelved('local').filter((b) => b.kind === 'pdf'), cards: exOf,
  reading: () => S.at === 'read' ? S.book?.id ?? null : null, page: () => $('#page'), seat: (id) => pair.on ? pair.box(id) : S.book?.id === id ? $('#page') : null, views: () => S.at === 'read' ? pair.ids() : [], beside: (id, side) => beside(id, side), fold: (id) => { if (!pair.on || pair.find(id) < 0) return null; if (pair.halves.every((h) => h.id === id)) { foldHalf(1 - pair.i); return null; } foldHalf(pair.find(id)); return pair.on ? null : pair.now.id; },
  open: (id) => openBook(id), view: (id) => outside(id), paper: (b) => { const k = b.look?.paper in PAPERS ? b.look.paper : S.set.paper in PAPERS ? S.set.paper : 'white'; return [PAPERS[k][1], isNight(k)]; },
  left: () => { moreOne(); panes.place(); pencil.later(); }, fresh: (id) => { if (id) S.leadPile = id; if (S.at === 'shelf') drawShelf(); }, renamed: () => S.at === 'desk' ? piles.drawDesk() : S.at === 'shelf' && drawShelf(), shelf: () => cmd.shelf(), desk: () => { leaveBook(); leaveWeread(); show('desk'); applyLook(); },
  took: (r) => addBooks(r, true), pick: async () => { const r = await window.api.pick(true); await addBooks(r, true); return r.filter((x) => x.book).map((x) => x.book.id); }, choose: pickPdf,
});
// 拿出去的那个窗口里画什么：纸色、大小、白边、画过的线，都照这边的来
function outside(id) {
  const b = S.book?.id === id ? S.book : S.books.get(id), l = lookOf(b), c = colors(l), a = ARTS[piles.now?.art] ?? artOf(b), glosses = S.set.gloss === false ? [] : (b.glosses ?? []).map(({ id, loc, t, m }) => ({ id, loc, t, m })); pencil.seed({ gloss: (g) => glosses.push(g) }, b);
  return { id, lang: S.set.lang, title: b.title, loc: b.loc ?? null, wide: (b.face?.a ?? .707) > 1.15, colors: [...c], paper: c[0][1], night: c.night, tint: a.tint, deep: a.deep, line: artOf(b).line, settings: { size: l.size }, crop: !!b.look?.crop, frame: b.look?.frame ?? null, marks: exOf(id).filter((x) => x.loc).map(inkOf).map(({ id, loc, ink, pen, note }) => ({ id, loc, ink, pen, note })), glosses };
}
const outAt = new Map(); // 那边停在哪，隔一会儿记一次
window.api.on('out', (m) => {
  const b = S.books.get(m.id); if (!b || !piles.away(m.id)) return; if (!outAt.has(m.id)) outAt.set(m.id, { id: m.id });
  if (m.kind === 'moved') aside.moved(outAt.get(m.id), m); else if (m.kind === 'place') piles.place(m.id, m.at); else if (m.kind === 'back') piles.bring(m.id); else if (m.kind === 'look') piles.tell();
  else if (m.kind === 'drag') piles.hover(m.at); else if (m.kind === 'drop') { const on = piles.hover(m.at); piles.hover(null); if (on) piles.bring(m.id, true); }
  else if (m.kind === 'size') setOwn({ size: Math.max(13, Math.min(34, lookOf(b).size + (m.by > 0 ? 1 : -1))) }, b); else if (m.kind === 'frame') setOwn({ frame: m.frame }, b);
  else if (m.kind === 'keep') run((async () => { const had = exOf(b.id).find((x) => JSON.stringify(x.loc) === JSON.stringify(m.sel.loc)), x = had ?? await window.api.putExcerpt({ ...m.sel, bookId: b.id, source: 'local', ...(S.set.pen !== 'line' ? { pen: S.set.pen } : {}), ...(S.set.hue ? { hue: S.set.hue } : {}) }); S.ex.set(x.id, x); refresh(); if (S.at === 'desk') piles.drawDesk(); })());
});
faces.use({ fetch: (b) => fetchBook(b), save: async (b, face, bytes) => { const n = await window.api.putFace(b.id, face, bytes); for (const o of [S.books.get(b.id), S.book]) if (o?.id === b.id) o.face = n.face; return n; } });
desk.want = (id) => S.book?.id === id || !!piles.now?.ids.includes(id); desk.now = () => [S.book?.id, ...pair.ids()];
const moreOne = () => { $('#moreOne').hidden = S.book?.kind !== 'pdf' || piles.on; };
function pickPdf(list) {
  return new Promise((res) => {
    const seek = make('input', { type: 'search', placeholder: '找书名', ariaLabel: '找书名' }), d = chooser(true, '再开哪一份', seek), rows = make('div', { className: 'rows' }); let got = null;
    const draw = () => { const q = seek.value.trim().toLowerCase(); rows.replaceChildren(...list.filter((b) => !q || (b.title + b.author).toLowerCase().includes(q)).slice(0, 200).map((b) => make('button', { type: 'button', onclick: () => { got = b; d.close(); } }, make('b', { textContent: b.title }), make('small', { textContent: b.author.slice(0, 16) })))); };
    seek.oninput = draw; seek.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); rows.firstElementChild?.click(); } }; draw(); d.append(rows); opened(d, () => res(got)); seek.focus();
  });
}
async function setCrop(on) {
  const b = S.book, r = S.reader, f = await r.trim(on, on ? b.look?.frame ?? null : null); if (S.reader !== r) return; if (on && !f) toast('这一份的白边本来就窄，不用裁'); setOwn({ crop: on && !!f || null, ...(f ? { frame: f } : {}) }); if (pair.other?.id === b.id) run(sideLook()); if (!$('#look').hidden) drawLook(); drawRail(); pencil.later(); hints.later();
}
// 这一摊都照眼前这份的样子
function sameLook() { const l = lookOf(), crop = S.book.look?.crop ?? null, ids = piles.ids(); setOwn({ paper: l.paper, size: l.size }); for (const id of ids) { const b = S.books.get(id); if (id === S.book.id || !b) continue; const look = { ...b.look, paper: l.paper, size: l.size }; if (crop) look.crop = true; else delete look.crop; b.look = look; run(window.api.patchBook(id, { look })); } run(sideLook()); piles.drawTabs(); piles.tell(); $('#look').hidden = true; toast(`${ids.length} 份都换好了`); }
// 拖进来、从访达双击来的：正在读 PDF 就添进手头这一摊；一次来了几份，就凑成一摊
async function gotFiles(r, opened) {
  const pdfs = r.filter((x) => x.book?.kind === 'pdf').map((x) => x.book.id), into = S.at === 'read' && S.book?.kind === 'pdf' || S.at === 'desk'; if (!pdfs.length || !into && !(opened && pdfs.length > 1)) return false;
  await addBooks(r, true); if (!into) { goShelf(); piles.now = null; const s = piles.begin(pdfs); piles.now = s; await openBook(pdfs[0]); } else await piles.add(pdfs); return true;
}
// ---- 论文 ----
const paper = new Paper($('#paper'), {
  book: (id) => S.books.get(id), books: () => shelved('local'), cards: exOf, patch: async (b, p) => { const n = await patch(b, p); if (S.book?.id === b.id) S.book.paper = n.paper; return n; }, file: fetchBook, run, toast, menu, ask, jump: (x) => run(jump(x)),
  read: (id, loc) => run((async () => { if (S.book?.id !== id || S.at !== 'read') await openBook(id); if (loc && S.reader) await S.reader.go(loc); })()), aiName: () => S.ai?.name || 'DeepSeek', copy: (t, html) => window.api.copyText(t, html),
  ai: async ({ b, q, pile }) => { if (!await aiKey()) return null; return (await window.api.aiAsk({ id: crypto.randomUUID(), book: b.id, title: b.paper?.known?.title || b.title, author: b.author, pile, long: true, turns: [{ q }] })).text; },
  sets: () => S.set.papers ?? [], setSets: (l) => { S.set.papers = l; window.api.settings({ papers: l }); }, back: (far) => far ? goShelf() : S.fromBook && S.books.has(S.fromBook) ? openBook(S.fromBook) : goBack(), learned: () => { if (S.at === 'paper' && ['table', 'line'].includes(paper.view)) paper.draw(); },
});
function openPaper(id, view) { S.fromBook = S.at === 'read' ? S.book?.id : null; leaveBook(); show('paper'); applyLook(); return paper.open(id, view); }
const paperBar = () => { const on = !!S.book?.paper?.on; $('#paperBtn').hidden = !on; drawRibbon(); };
// 打开着的这份 PDF 认好结构：引文能点，没有目录的补一份，两栏的可以一栏一栏读
async function asPaper() {
  const b = S.book, r = S.reader; S.zones = null; try { const { d } = await paper.get(b); if (S.reader !== r || !S.book?.paper?.on) return; paper.id = b.id; if (d.scanned) return toast('这份 PDF 是扫描的图片，认不出文字'); r.cites(d.links); r.study = d;
    if (!r.toc.length && d.heads.length) { const root = []; for (const h of d.heads) { const t = { label: h.text, loc: { page: h.page, y: h.y / d.pages[h.page].h, c: h.c }, subitems: [] }; (h.deep && root.length ? root.at(-1).subitems : root).push(t); } r.toc = root; drawTocPane(); }
    if (d.two) { S.zones = d.pages.map((p) => p.zones); if (b.paper.col) byColumn(true); } } catch (e) { console.warn(e); }
}
function byColumn(on) { const d = S.reader?.study; if (!d) return; $('#peek').hidden = true; S.reader.split(on ? S.zones : null, d.pages.map((p) => ({ w: p.w, h: p.h }))); if (!!S.book.paper.col !== on) run(paper.save({ col: on }, S.book)); drawMini(S.book.loc); }
function drawMini(loc) {
  const box = $('#pmini'), d = S.reader?.study; if (!d || !S.reader.strips || !loc) return void (box.hidden = true); const p = d.pages[loc.page], y = loc.y * p.h, now = p.zones.findIndex((z) => z.c === loc.c && y >= z.y - 8 && y <= z.y + z.h + 8), frame = make('div'); frame.style.aspectRatio = `${p.w} / ${p.h}`;
  p.zones.forEach((z, i) => { const e = make('button', { className: i === now ? 'on' : '', ariaLabel: `第 ${i + 1} 块`, onclick: () => run(S.reader.go({ page: p.n, y: Math.max(.001, z.y / p.h), c: z.c })) }); e.style.cssText = `left:${z.x / p.w * 100}%;top:${z.y / p.h * 100}%;width:${z.w / p.w * 100}%;height:${z.h / p.h * 100}%`; frame.append(e); });
  box.replaceChildren(frame, make('small', { textContent: `${p.n + 1} 页${(p.cuts?.length === 2 ? ['左栏', '中栏', '', '右栏'] : ['左栏', '右栏', ''])[loc.c ?? 2] ?? ''}` })); box.hidden = false;
}
async function peekAt(k) { const id = S.book.id, { d, pdf } = await paper.get(S.book); if (S.book?.id !== id) return; closeFloat(); paper.id = id; paper.peek(k, d, pdf, $('#peek'), (loc) => { leap(); run(S.reader.go(loc)); }); }
async function paperOn(on) {
  const b = S.book; await paper.save({ on }, b); S.book.paper = S.books.get(b.id).paper; paperBar(); if (on) { toast('按论文来读：引文、图、公式都能点；选中一句可以归类'); await asPaper(); const t = S.reader?.study?.title; if (t && S.book?.id === b.id && !S.reader.titled && t !== b.title) { const n = await patch(b, { title: t, author: S.reader.study.authors || b.author }); Object.assign(S.book, { title: n.title, author: n.author }); $('#name').textContent = n.title; } }
  else { S.reader?.cites([]); if (S.reader?.strips) S.reader.split(null); S.reader.study = null; S.zones = null; $('#peek').hidden = $('#pmini').hidden = true; }
}
// 看着像论文的，问一句，只问一次
async function maybePaper(b, r) {
  if (b.paper || S.set.quietPaper || r.pdf.numPages > 60) return; const text = async (n) => (await (await r.pdf.getPage(n)).getTextContent()).items.map((i) => i.str + (i.hasEOL ? '\n' : '')).join(''), n = r.pdf.numPages; try { const a = await text(1); if (!/abstract|摘\s*要/i.test(a)) return; let e = ''; for (let i = Math.max(1, n - 3); i <= n; i++) e += await text(i); if (!/references|bibliography|参考文献|\[1\]/i.test(e) || S.reader !== r || S.books.get(b.id).paper) return; await paper.save({ on: false }, b); toast('这像是一篇论文', '用论文模式', () => S.reader === r && paperOn(true)); } catch { /* 认不出就算了 */ }
}
// ---- 导图和画布 ----
// 两样东西，各有各的格子和单独一屏；拖、看、存是同一套
const SHEETS = { map: ['#mapPane', '导图'], board: ['#boardPane', '画布'] }, whatOf = (m) => m.what === 'board' ? 'board' : 'map';
const sheetHooks = (k) => ({
  ex: (id) => S.ex.get(id), all: (id) => exOf(id).sort(spot), every: () => [...S.ex.values()], book: (id) => S.books.get(id) ?? exOf(id)[0], maps: () => [...S.maps.values()].filter((m) => whatOf(m) === k), say: (t) => toast(t), copy: (t) => { window.api.copyText(t); toast('拷好了'); },
  save: (m) => { m.updated = Date.now(); S.maps.set(m.id, m); run(window.api.putMap(m)); },
  drop: (m) => { const c = sheets[k]; S.maps.delete(m.id); c.t = 0; c.m = null; run(window.api.dropMap(m.id)); c.h.maps().some((o) => o.bookId === c.bookId) ? c.begin(c.bookId) : c.empty(); toast('删掉了', '撤销', () => { S.maps.set(m.id, m); c.open(m); c.save(); }); },
  keepNote: (id, note) => { const x = S.ex.get(id); if (x) run(window.api.putExcerpt({ id, bookId: x.bookId, quote: x.quote, note }).then((n) => { S.ex.set(n.id, n); if (S.book?.id === n.bookId) S.reader?.mark(inkOf(n)); if (S.at === 'read') drawRail(); })); },
  lit: (n, on) => { const x = S.ex.get(n.ex); if (x?.loc && S.at === 'read' && S.book?.id === x.bookId && S.reader) S.reader.mark({ ...inkOf(x), lit: on }); },
  around: async (xs) => S.at === 'read' && S.reader?.around && xs.every((x) => x.bookId === S.book?.id) ? S.reader.around(xs) : null,
  jump: (n) => run(sheetJump(k, n)), menu, shot: async (m) => { if (await window.api.saveMap(m.id, m.name || (k === 'map' ? titleOf(m) : '画布'))) toast('存好了'); }, text: async (m, t) => { if (await window.api.exportMap(m.name || (k === 'map' ? titleOf(m) : '画布'), t)) toast('存好了'); },
  isFull: () => S.at === 'read' ? panes.full === k : null, full: (on) => { panes.full = on ? k : null; panes.place(); for (const c of Object.values(sheets)) c.drawBar(); const c = sheets[k]; requestAnimationFrame(() => c.m && c.fit()); }, escape: () => S.at === 'map' ? goBack() : panes.full && sheets[k].h.full(false),
  // 导图照样开一张画布
  spread: (m, at) => { const n = fromMap(m, at); S.maps.set(n.id, n); run(window.api.putMap(n)); if (S.at === 'map') return openMap(m.bookId, n); board.on = S.book.id; board.bookId = S.book.id; S.keepMap = 'board'; try { if (!panes.has('board')) panes.swap('map', 'board'); } finally { S.keepMap = null; } board.open(n); board.fit(); },
  write: (title, l) => { const e = essay.create(sheets[k].bookId, { doc: fromBlocks(title, l) }); keepEssay(e); S.at === 'read' ? showEssay(e) : openEssay(e.id); toast('变成文章了，画布没有动'); },
  // 只在点了“讲”之后才发，发的是接进来的那几条
  who: () => S.ai?.name || 'DeepSeek', stop: (id) => window.api.aiStop(id),
  ...(k === 'board' ? { web: async (bookId, from, q) => {
    const b = S.books.get(bookId) ?? exOf(bookId)[0] ?? {}; let pile = '', name = '关系图';
    if (from === 'chapter') { const c = S.at === 'read' && S.book?.id === bookId && await S.reader?.section?.(S.book.loc); if (!c?.text) { toast('先把书翻到要理的那一章'); return null; } pile = c.text; name = `${c.chapter || '这一章'}：关系图`; }
    else { const l = exOf(bookId).sort(spot); if (l.length < 2) { toast('摘录太少，先划几句'); return null; } pile = l.map((x) => `“${x.quote}”${x.chapter ? `（${x.chapter}）` : ''}${x.note ? `\n批注：${x.note}` : ''}`).join('\n'); name = '摘录：关系图'; }
    if (!await aiKey()) return null; toast(`正在理，发给 ${S.ai?.name || 'AI'} 的是${from === 'chapter' ? '这一章' : '这本书的摘录'}`);
    const r = await window.api.aiAsk({ id: crypto.randomUUID(), book: bookId, title: b.title ?? '', author: b.author ?? '', pile, long: true, turns: [{ q }] }); return { text: r.text, name };
  } } : {}),
  async tell({ id, bookId, q, pile }, on) { if (!await aiKey()) return null; const b = S.books.get(bookId) ?? exOf(bookId)[0] ?? {}; hear.set(id, on); try { return await window.api.aiAsk({ id, book: bookId, title: b.title ?? '', author: b.author ?? '', pile, turns: [{ q }] }); } finally { hear.delete(id); } },
});
const canvas = new MapCanvas($('#mapPane'), sheetHooks('map')), board = new Board($('#boardPane'), sheetHooks('board')), sheets = { map: canvas, board };
S.stir = () => { canvas.sync(); board.sync(); essay.sync(); note.sync(); piles.tell(); }; addEventListener('blur', () => { canvas.flush(); board.flush(); essay.flush(); note.flush(); });
const openSheet = () => ['map', 'board'].filter((k) => panes.has(k) && sheets[k].m);
function sheetHome(k, at) { const e = $(SHEETS[k][0]); if (!e.parentElement.matches(at)) $(at).append(e); }
function sheetPlaced(k, on) { const c = sheets[k]; if (!on) { if (c.m || c.on) c.close(); c.on = null; return; } if (!S.book || c.on === S.book.id) return; c.on = S.book.id; if (S.keepMap === k && c.m) { c.bookId = S.book.id; c.drawBar(); } else c.begin(S.book.id); }
async function sheetJump(k, n) {
  const x = S.ex.get(n.ex) ?? { id: n.ex, bookId: n.b, loc: n.loc }, b = S.books.get(x.bookId); if (!b || b.removed) return toast('这本书已经拿走了');
  if (S.at !== 'read' || S.book?.id !== b.id) { S.keepMap = k; try { if (!panes.has(k)) panes.add(k); await openBook(b.id); } finally { S.keepMap = null; } } else { if (panes.full) sheets[k].h.full(false); leap(); }
  if (x.loc && S.reader) { await S.reader.go(x.loc); flash(x.id); }
}
// 不翻开书也能看：单独一屏
function openMap(bookId, m, k = m ? whatOf(m) : 'map') {
  const c = sheets[k]; for (const s of Object.values(sheets)) { s.close(); s.on = null; } leaveBook(); leaveWeread(); show('map'); for (const o in sheets) { sheetHome(o, o === k ? '#map' : '#read'); $(SHEETS[o][0]).hidden = o !== k; } applyLook(); $(SHEETS[k][0]).style.cssText = '';
  const b = S.books.get(bookId); $('#mapBook').textContent = b?.title ?? exOf(bookId)[0]?.title ?? ''; $('#mapRead').hidden = !b || b.removed; S.mapAt = k; if (m) { c.bookId = bookId; c.open(m); } else c.begin(bookId);
}

// ---- 一本书的页面 ----
// ---- 豆瓣 ----
const db = new Douban($('#douban'), { api: window.api, toast, run, menu, books: () => [...shelved('local'), ...shelved('weread')].filter((b) => b.kind !== 'album'), open: (b) => openTome(b.id), cover: stand, sync: () => { if (S.at === 'tome' && tome.side) tome.drawSide(); } });
function openDouban() { leaveBook(); leaveWeread(); show('douban'); applyLook(); db.q = $('#dbSeek').value = ''; db.map = null; db.draw(true); if (!S.quiet) run(window.api.dbFresh()); }
window.api.on('douban', (m) => db.news(m)); $('#dbSeek').addEventListener('input', (e) => { db.q = e.target.value; db.draw(); });
const tome = new Tome($('#tome'), { douban: (b) => db.of(b) && db.aside(b), signed: signedOf,
  book: (id) => S.books.get(id), ex: (id) => S.ex.get(id), cards: exOf, maps: (id) => [...S.maps.values()].filter((m) => m.bookId === id).sort((a, b) => b.updated - a.updated), essays: (id) => [...S.essays.values()].filter((e) => e.bookId === id).sort((a, b) => b.updated - a.updated),
  days: (id) => window.api.bookDays(id), info: async (b) => b?.kind === 'weread' && b.opened && S.hasKey ? window.api.wrDone(b.id) : null, cover: (b) => coverOf(b), num: numOf,
  jump, talk: (x) => explain(x), card: (x) => { openCards(x.bookId); expand(x.id, null, 1); }, wall: (b) => openCards(b.id), read: (b) => openBook(b.id), take: (b) => run(S.hasKey ? pullMarks(b) : wrKey()),
  keep: async (x, note) => { const n = await window.api.putExcerpt({ id: x.id, bookId: x.bookId, quote: x.quote, note }); S.ex.set(n.id, n); return n; },
  map: (b, m) => openMap(b.id, m), board: (b, m) => openMap(b.id, m, 'board'), essay: (b, e) => e ? openEssay(e.id) : openEssay(essay.create(b.id), { focus: true }),
  duels: (id) => duelsBy().filter((d) => d.rows.some((r) => [r.l, r.r].some((c) => S.ex.get(c?.ex)?.bookId === id))), duel: (d) => openDuel(d ?? undefined),
  logs: (id) => [...S.clubs.values()].filter((r) => r.bookId === id).sort((a, b) => b.start - a.start), log: (id) => window.api.clubLog(id),
  logDo: {
    see: (r, i) => club.recall(r, i), go: async (b, loc) => { await openBook(b.id); await S.reader?.go(loc); }, had: (b, loc) => exOf(b.id).some((x) => JSON.stringify(x.loc) === JSON.stringify(loc)), write: (r) => club.write(linesOf(r), { people: r.people, book: { id: r.bookId, title: r.title } }, r.start),
    keep: async (b, i) => { const x = await window.api.putExcerpt({ quote: i.quote, loc: i.loc, chapter: i.chapter, before: '', after: '', bookId: b.id, source: 'local' }); S.ex.set(x.id, x); toast('摘下来了'); }, picture: async (name, data) => { if (await window.api.clubPicture(name, data)) toast('存好了'); },
    toss: async (r) => { const all = await window.api.clubToss(r.id); S.clubs.delete(r.id); toast('记录丢掉了', all ? '撤销' : '', all && (() => run((async () => { const l = await window.api.clubKeep(all); S.clubs.set(l.id, l); if (S.at === 'tome') tome.logged(l); })()))); },
  },
  word: (b, g) => run(jump({ ...g, bookId: b.id })), dress: (b, journal) => { b.journal = journal; run(window.api.patchBook(b.id, { journal })); }, say: (...a) => toast(...a), note: (b) => openNote(b.id), noted: (b) => S.notes.get('note-' + b.id)?.brief || b.memo || '', titles: { map: (m) => whatOf(m) === 'map' ? titleOf(m) : board.title(m), essay: titleOfEssay, duel: titleOfDuel }, run,
});
function openTome(id) {
  const b = S.books.get(id); if (!b || b.removed) return toast('这本书不在书架上'); const w = S.at === 'shelf' && $('#lead').offsetWidth;
  leaveBook(); leaveWeread(); show('tome'); applyLook(); S.lead = id; $('#tomeName').textContent = b.title; $('#tomeMore').hidden = !restOf(b).length && !exOf(id).length; $('#tomeRead').hidden = b.kind === 'album'; tome.open(id);
  if (w) { $('#shelf').hidden = false; tome.unfold(w); setTimeout(() => { $('#shelf').hidden = S.at !== 'shelf'; }, 540); }
}
// 从哪本书的页面来，就回到哪本
const goBack = () => S.home && S.books.has(S.home) ? openTome(S.home) : goShelf();

// ---- 文章 ----
// 一份编辑器，读书时是一格，单独写时占一整屏
const intoOf = (x) => [...S.essays.values()].filter((e) => e.cards?.includes(x.id) || x.links?.includes(e.id)), ver = (x) => [x.updated, x.kind, oreKey(x), ...intoOf(x).map((e) => e.id + titleOfEssay(e))].join();
const keepEssay = (e) => { if (e.note) { S.notes.set(e.id, e); return run(window.api.putEssay(e)); } const fresh = !S.essays.has(e.id); if (!e.updated) e.updated = Date.now(); S.essays.set(e.id, e); run(window.api.putEssay(e)); if (S.at === 'read') drawRail(); return fresh; };
const paperHooks = {
  hue: (x) => inkOf(x).ink, thought: (id, t) => run(think(id, t)),
  ex: (id) => S.ex.get(id), cards: (id) => exOf(id).sort(spot), every: () => [...S.ex.values()], book: (id) => S.books.get(id) ?? exOf(id)[0], list: () => [...S.essays.values()], say: (t) => toast(t), copy: (t) => { window.api.copyText(t); toast('拷好了'); }, out: (u) => window.api.openOut(u),
  artFor: (id) => S.books.has(id) ? artOf(S.books.get(id)).id : Object.keys(ARTS)[Math.floor(Math.random() * Object.keys(ARTS).length)], save: keepEssay, open: (id) => openEssay(id), addPic: (b) => window.api.addPic(b), file: pickFile,
  drop: (e) => { S.essays.delete(e.id); run(window.api.dropEssay(e.id)); const read = S.at === 'read'; if (read) essayFor(e.bookId || S.book.id); else openEssays(); toast('删掉了', '撤销', () => { keepEssay(e); if (S.at === 'essays') drawEssayList(); else if (S.at === 'read' && panes.has('essay')) essay.open(e); }); },
  wechat: (e) => run(wechat(e)), jump: (x) => run(essayJump(x)), look: (x) => { openCards(x.bookId); expand(x.id, null, 1); }, pickEssay: (e) => pickEssay('连到哪一篇', { bookId: e.bookId, title: S.books.get(e.bookId)?.title }, e.id), unlink: (x, e) => run(tie(x, e.id, false).then(() => toast('断开了'))), pickCards,
  md: (n, t, pics) => run(window.api.exportEssay(n, t, pics).then((f) => f && toast('存好了'))), pdf: (e) => { toast('正在排成 PDF'); run(window.api.putEssay(e).then(() => window.api.pdfEssay(e.id, titleOfEssay(e))).then((f) => f && toast('存好了'))); },
  home: goShelf, all: () => openEssays(), read: (id) => run(withEssay(() => openBook(id))), leave: () => S.at === 'essay' ? S.home ? goBack() : openEssays() : panes.full && essay.h.full(false), isFull: () => S.at === 'read' ? panes.full === 'essay' : null, full: (on) => { panes.full = on ? 'essay' : null; panes.place(); essay.drawBar(); },
};
const essay = new Essay($('#essayPane'), paperHooks);
// 每本书一份笔记：划过的句子自己排进来，别的随便写，存出去是 .md
const note = new Essay($('#memoPane'), { ...paperHooks, jump: (x) => run((async () => { if (panes.full) paperFull(false); leap(); if (x.loc && S.reader) await S.reader.go(x.loc); })()), leave: () => panes.full && paperFull(false), isFull: () => panes.full === 'memo', full: (on) => paperFull(on) });
function paperFull(on) { panes.full = on ? 'memo' : null; panes.place(); note.drawBar(); }
const noteOf = (b) => S.notes.get('note-' + b.id) ?? { id: 'note-' + b.id, note: true, bookId: b.id, title: b.title, brief: '', n: 0, art: '', cards: [], refs: [], gone: [], created: Date.now(), doc: { type: 'doc', content: [blankOf(b.title), ...(b.memo?.trim() ? fromMd(b.memo).content.slice(1) : []), { type: 'para' }] } }; // 从前的“随手记”接在开头
const blankOf = (t) => ({ type: 'title', ...(t ? { content: [{ type: 'text', text: t }] } : {}) });
function notePlaced(on) { $('#noteBtn').setAttribute('aria-pressed', on); if (!on) { if (note.e) note.close(); note.on = null; return; } if (!S.book || note.on === S.book.id && note.e) return; note.on = S.book.id; note.open(noteOf(S.book)); }
// 不翻开书也能看：单独占一屏
function openNote(id) { const b = S.books.get(id); if (!b) return; if (S.at === 'read' && S.book?.id === id) return panes.has('memo') ? null : panes.add('memo'); leaveBook(); leaveWeread(); show('essay'); essayHome('#essay'); $('#essayPane').hidden = false; applyLook(); essay.open(noteOf(b)); }
async function think(id, t) { const x = S.ex.get(id); if (!x) return; const n = await window.api.putExcerpt({ id, bookId: x.bookId, quote: x.quote, note: t }); S.ex.set(n.id, n); if (S.book?.id === n.bookId) S.reader?.mark(inkOf(n)); refresh(n); return n; }
// 想法就写在那一句旁边，回车存下
function thinkAt(x, rect) {
  const i = make('textarea', { value: x.note || '', placeholder: '写想法', ariaLabel: '想法', rows: 2, className: 'think' }); let done, t1; i.oninput = () => { clearTimeout(t1); t1 = setTimeout(() => { if (!done) run(think(x.id, i.value.trim())); }, 700); };
  const end = () => { if (done) return; done = 1; clearTimeout(t1); $('#note').hidden = true; const t = i.value.trim(); if (t !== (S.ex.get(x.id)?.note || '')) run(think(x.id, t)); };
  i.onkeydown = (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); end(); } if (e.key === 'Escape') end(); }; i.onblur = end; float(rect, i); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
}
function essayHome(at) { const e = $('#essayPane'); if (!e.parentElement.matches(at)) { essay.close(); e.style.cssText = ''; $(at).append(e); } essay.solo = at === '#essay'; }
function essayPlaced(on) { if (!on) { if (essay.e || essay.on) essay.close(); essay.on = null; return; } if (!S.book || essay.on === S.book.id) return; essay.on = S.book.id; const e = S.keepEssay; S.keepEssay = null; if (e) { essay.open(e); essay.bookId = S.book.id; } else essayFor(S.book.id); }
// 这本书最近写的那篇；还没写过，就问要不要写
function essayFor(id) {
  const mine = [...S.essays.values()].filter((e) => e.bookId === id).sort((a, b) => b.updated - a.updated)[0]; if (mine) return essay.open(mine); essay.close(); essay.bookId = id; essay.page.hidden = true; const rest = [...S.essays.values()].sort((a, b) => b.updated - a.updated).slice(0, 5);
  essay.none.replaceChildren(make('p', { textContent: '' }), make('button', { className: 'solid', textContent: '新写一篇', onclick: () => essay.open(essay.create(id), { focus: true }) }), ...(rest.length ? [make('div', { className: 'rest' }, make('p', { textContent: '或者接着写' }), ...rest.map((e) => make('button', { textContent: titleOfEssay(e), onclick: () => essay.open(e) })))] : [])); essay.none.hidden = false; essay.drawBar();
}
function showEssay(e, o) { if (panes.has('essay')) { essay.on = S.book.id; return essay.open(e, o); } S.keepEssay = e; panes.add('essay'); if (o?.at) essay.goto(o.at); }
function openEssay(id, o) { const e = typeof id === 'string' ? S.essays.get(id) : id; if (!e) return toast('这篇文章不在了'); if (S.at === 'read') return showEssay(e, o); leaveBook(); leaveWeread(); show('essay'); essayHome('#essay'); $('#essayPane').hidden = false; applyLook(); essay.open(e, o); }
function openEssays() { leaveBook(); leaveWeread(); show('essays'); applyLook(); $('#essaySeek').value = ''; drawEssayList(); }
const plain = new WeakMap(), textOf = (e) => { let t = plain.get(e.doc); if (t == null) { const walk = (n) => n.text ?? (n.content ?? []).map(walk).join(n.type === 'doc' ? '\n' : ''); plain.set(e.doc, t = walk(e.doc)); } return t; };
function drawEssayList() { const q = $('#essaySeek').value.trim().toLowerCase(); drawEssays($('#essayList'), [...S.essays.values()].filter((e) => !q || (textOf(e) + (S.books.get(e.bookId)?.title ?? '')).toLowerCase().includes(q)).sort((a, b) => b.updated - a.updated), { open: (id) => openEssay(id), book: (id) => S.books.get(id), q }); }
$('#essaySeek').oninput = drawEssayList;
// 从文章里翻到书的那一句：文章留在旁边
function withEssay(fn) { const e = essay.e; essay.flush(); if (e?.note) { if (!panes.has('memo')) panes.add('memo'); } else if (e) { S.keepEssay = e; if (!panes.has('essay')) panes.add('essay'); } return Promise.resolve(fn()).finally(() => { S.keepEssay = null; }); }
async function essayJump(x) { const b = S.books.get(x.bookId); if (!b || b.removed) return toast('这本书已经拿走了'); if (S.at !== 'read' || S.book?.id !== b.id) await withEssay(() => openBook(b.id)); else { if (panes.full) essay.h.full(false); leap(); } if (x.loc && S.reader) { await S.reader.go(x.loc); flash(x.id); } }
function pickFile(accept, many = true) { return new Promise((res) => { const i = make('input', { type: 'file', accept, multiple: many }); i.onchange = () => res([...i.files]); i.oncancel = () => res([]); i.click(); }); }
async function readMds(files) { let last = null, bad = 0; for (const f of files) { try { if (f.size > 5e6) throw new Error('太大'); const doc = fromMd(await f.text(), { find: (t) => essay._find(t) }), t = doc.content[0]; if (!t.content) t.content = [{ type: 'text', text: f.name.replace(/\.\w+$/, '') }]; toNode(doc); last = essay.create('', { doc }); keepEssay(last); } catch (e) { console.warn(e); bad++; } } if (S.at === 'essays') drawEssayList(); if (last && files.length === 1) openEssay(last.id); else if (last) toast(`读进来 ${files.length - bad} 篇`, '看看', () => openEssays()); if (bad) toast('有的文件读不出来'); }
// 卡片这一头：写进去是放进正文，连过去只在文末记着
async function tie(x, id, on) { x = S.ex.get(x.id) ?? x; const links = (x.links ?? []).filter((i) => i !== id); if (on) links.push(id); const n = await window.api.putExcerpt({ id: x.id, bookId: x.bookId, quote: x.quote, links }); S.ex.set(n.id, n); refresh(n); return n; }
async function tieTo(x) { const e = await pickEssay('连到哪一篇', x); if (!e) return; await tie(x, e.id, true); toast(`连上了《${titleOfEssay(e)}》`, '打开', () => openEssay(e.id)); }
async function writeInto(x) {
  const e = await pickEssay('写进哪一篇', x); if (!e) return; x = S.ex.get(x.id) ?? x; const card = { type: 'card', attrs: { ex: x.id, as: 'strip', snap: null } };
  if (essay.e?.id === e.id && essay.view) { const s = essay.view.state, l = s.doc.lastChild; essay.addCards([x.id], l.type.name === 'para' && !l.content.size && s.doc.childCount > 2 ? s.doc.content.size - 2 : s.doc.content.size); essay.flush(); } else { const c = [...e.doc.content], tail = c.at(-1); if (tail.type === 'para' && !tail.content) c.pop(); e.doc = essay._fresh({ type: 'doc', content: [...c, card, { type: 'para' }] }); e.cards = [...new Set([...e.cards, x.id])]; e.updated = Date.now(); keepEssay(e); }
  refresh(x); toast(`写进《${titleOfEssay(e)}》了`, '打开', () => openEssay(e.id, { at: x.id }));
}
function chooser(thin, title, ...head) { const d = $('#choose'); d.classList.toggle('thin', thin); d.setAttribute('aria-label', title); d.replaceChildren(make('header', {}, make('h2', { textContent: title }), ...head)); d.returnValue = ''; d.onclick = (e) => { if (e.target === d) d.close(); }; return d; }
function opened(d, res) { d.onclose = () => { d.onclose = null; wereadCover(false); res(); }; wereadCover(true); d.showModal(); }
function pickEssay(title, x, not) {
  return new Promise((res) => {
    const seek = make('input', { type: 'search', placeholder: '找文章', ariaLabel: '找文章' }), d = chooser(true, title, seek), rows = make('div', { className: 'rows' }); let got = null; const take = (e) => { got = e; d.close(); };
    const draw = () => { const q = seek.value.trim(), l = [...S.essays.values()].filter((e) => e.id !== not && (!q || titleOfEssay(e).toLowerCase().includes(q.toLowerCase()))).sort((a, b) => (b.bookId === x.bookId) - (a.bookId === x.bookId) || b.updated - a.updated).slice(0, 40); rows.replaceChildren(make('button', { type: 'button', className: 'new', textContent: q ? `新写一篇“${q}”` : '新写一篇', onclick: () => { const e = essay.create(x.bookId, { title: q || (S.books.get(x.bookId) ? `读《${x.title}》` : '') }); e.title = e.doc.content[0].content?.[0].text ?? ''; keepEssay(e); take(e); } }), ...l.map((e) => make('button', { type: 'button', onclick: () => take(e) }, make('b', { textContent: titleOfEssay(e) }), make('small', { textContent: x.id && e.cards.includes(x.id) ? '已经在里面' : x.links?.includes(e.id) ? '连着' : S.books.get(e.bookId)?.title.slice(0, 14) ?? '' })))); };
    seek.oninput = draw; seek.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); (rows.children[seek.value.trim() && rows.children.length > 1 ? 1 : 0]).click(); } }; draw(); d.append(rows); opened(d, () => res(got)); seek.focus();
  });
}
// ---- 对勘 ----
const keepDuel = (d) => { S.duels.set(d.id, d); return run(window.api.putDuel(d)); };
const duel = new Duel($('#duelIn'), { keep: keepDuel, ex: (id) => S.ex.get(id), every: () => [...S.ex.values()], run, pop, menu, hide: hidePop, prose, move, say: (...a) => toast(...a), pick: pickCards, match: pickMatch, jump: (x) => jump(x), has: (x) => !!S.books.get(x.bookId) && !S.books.get(x.bookId).removed,
  ask: async (q, pile) => await aiKey() ? (await window.api.aiAsk({ id: crypto.randomUUID(), book: '', title: '', author: '', pile, long: true, turns: [{ q }] })).text : null });
$('#duelName').oninput = (e) => { if (duel.d) { duel.d.name = e.target.value.trim(); duel.keep(); } };
function openDuel(d = blank()) { leaveBook(); leaveWeread(); show('duel'); applyLook(); $('#duelName').value = d.name; duel.open(d); }
const duelsBy = () => [...S.duels.values()].sort((a, b) => b.updated - a.updated);
// 没做过就直接开一份；做过的先挑
async function openDuels() { if (!S.duels.size) return openDuel(); const d = await pickDuel('对勘'); if (d) openDuel(d); }
function pickDuel(title) { return new Promise((res) => { const d = chooser(true, title), rows = make('div', { className: 'rows' }); let got = null; const take = (x) => { got = x; d.close(); }; rows.append(make('button', { type: 'button', className: 'new', textContent: '新对勘', onclick: () => take(blank()) }), ...duelsBy().map((x) => { const b = make('b', { textContent: titleOfDuel(x) }); b.dataset.own = ''; return make('button', { type: 'button', onclick: () => take(x) }, b, make('small', { textContent: dayName(x.updated) })); })); d.append(rows); opened(d, () => res(got)); }); }
// 一张卡片放进对勘：认得是哪一边的书就放哪一边
async function duelWith(x) { const d = S.duels.size ? await pickDuel('放进哪一份') : blank(); if (!d) return; openDuel(d); duel.change(() => duel.fill(duel.sideFor(x), [x])); }
function pickMatch(l, ai) {
  return new Promise((res) => {
    const go = make('button', { type: 'button', textContent: '让 AI 挑' }), d = chooser(false, '找一句来对', go), all = make('div', { className: 'all' }); let got = null, gone = false; const one = ([x, why]) => { const t = make('span', {}, make('b', { textContent: x.quote }), make('small', { textContent: `《${x.title}》` }), ...(why ? [make('span', { className: 'why', textContent: why })] : [])), b = make('button', { type: 'button', className: 'opt', onclick: () => { got = x; d.close(); } }, make('i'), t); t.dataset.own = ''; b.dataset.id = x.id; paintArt(b, artFor(x)); return b; };
    const draw = (top = []) => { const s = new Set(top.map(([x]) => x.id)); all.replaceChildren(...[...top, ...l.filter((x) => !s.has(x.id)).map((x) => [x])].map(one)); all.scrollTop = 0; }; draw();
    go.onclick = () => { if (!S.hasAi) { d.close(); return run(aiKey()); } go.disabled = true; go.textContent = '正在挑'; run(ai(l).then((top) => { if (!gone && top) { draw(top); if (!top.length) go.textContent = '没有合适的'; } }).finally(() => { if (go.textContent === '正在挑') go.textContent = '让 AI 挑'; go.disabled = false; })); };
    d.append(all); opened(d, () => { gone = true; res(got); });
  });
}
function dropDuel() { const d = duel.d; d.gone = true; duel.dirty = false; clearTimeout(duel.t); duel.leave(); S.duels.delete(d.id); run(window.api.dropDuel(d.id)); goBack(); toast('删掉了', '撤销', () => { delete d.gone; keepDuel(d); openDuel(d); }); }
// 发公众号：看一眼手机里的样子，挑一套，拷去粘贴
async function wechat(e) {
  essay.flush(); const { doc } = essay.view.state, seen = new Map(), get = (k, fn) => { if (!seen.has(k)) seen.set(k, fn()); return seen.get(k); }, name = doc.firstChild.textContent.trim(); if (doc.content.content.slice(1).every((n) => n.isTextblock && !n.content.size)) return toast('还没写什么，先写几句');
  toast('正在排'); const box = await lay(doc, { x: (n) => essay.x(n), pic: (s) => get(s, () => shrink(s)), face: (id) => get(id, async () => { const p = await window.api.facePng(id); return p && shrink(p); }) }), dress = (k) => { box.className = 'wx t-' + k; for (const b of side.children) b.setAttribute('aria-pressed', b.dataset.k === k); };
  const d = chooser(false, '发公众号', make('button', { type: 'button', textContent: '打开公众号后台', onclick: () => window.api.openOut('https://mp.weixin.qq.com/') }), make('button', { type: 'button', textContent: '关上', onclick: () => d.close() })), side = make('div', { className: 'wxlooks' }, ...WX.map(([k, t, c]) => { const i = make('i'); i.style.background = c; const b = make('button', { type: 'button', onclick: () => { dress(k); S.set.wxLook = k; window.api.settings({ wxLook: k }); go.textContent = '拷正文'; } }, i, t); b.dataset.k = k; return b; }));
  const go = make('button', { type: 'button', className: 'solid', textContent: '拷正文', onclick: () => run(window.api.copyRich(carry(box), box.innerText).then(() => { go.textContent = '拷好了，去后台粘贴'; })) }), head = make('button', { type: 'button', textContent: '拷题目', disabled: !name, onclick: () => { window.api.copyText(name); head.textContent = '题目拷好了'; } });
  d.classList.add('wxbox'); d.append(make('div', { className: 'wxbody' }, make('div', { className: 'wxphone' }, make('div', {}, ...(name ? [make('h1', { textContent: name })] : []), box)), side), make('footer', {}, make('span'), head, go)); dress(WX.some(([k]) => k === S.set.wxLook) ? S.set.wxLook : 'ink'); $('#toast').hidden = true; opened(d, () => d.classList.remove('wxbox')); go.focus();
}
function pickCards(bookId, had) {
  return new Promise((res) => {
    const n = new Map(); for (const x of S.ex.values()) n.set(x.bookId, [x.title, (n.get(x.bookId)?.[1] ?? 0) + 1]); if (!n.size) { toast('还没有卡片，先在书里摘几句'); return res(null); }
    const seek = make('input', { type: 'search', placeholder: '找一句话', ariaLabel: '找一句话' }), sel = make('select', { ariaLabel: '哪本书' }, new Option(`所有的书（${S.ex.size}）`, ''), ...[...n].map(([k, [t, c]]) => new Option(`${t.slice(0, 18)}（${c}）`, k))), d = chooser(false, '插卡片', sel, seek), all = make('div', { className: 'all' }), picked = []; sel.value = n.has(bookId) ? bookId : ''; let ok = false;
    const go = make('button', { type: 'button', className: 'solid', onclick: () => { ok = true; d.close(); } }), foot = make('footer', {}, make('span'), make('button', { type: 'button', textContent: '算了', onclick: () => d.close() }), go), say = () => { go.textContent = picked.length ? `插进去（${picked.length}）` : '插进去'; go.disabled = !picked.length; go.style.opacity = picked.length ? '' : .4; for (const b of all.querySelectorAll('.opt')) { const i = picked.indexOf(b.dataset.id); b.setAttribute('aria-pressed', i >= 0); b.querySelector('em').hidden = i < 0; b.querySelector('em').textContent = i + 1; } };
    const draw = () => { const q = seek.value.trim().toLowerCase(), l = [...S.ex.values()].filter((x) => (!sel.value || x.bookId === sel.value) && (!q || [x.quote, x.note, x.theirs].join('\n').toLowerCase().includes(q))), l2 = sel.value ? l.sort(spot) : l.sort((a, b) => b.created - a.created); all.replaceChildren(...l2.slice(0, 300).map((x) => { const b = make('button', { type: 'button', className: 'opt' + (had.has(x.id) ? ' used' : ''), title: had.has(x.id) ? '这篇里已经有了' : '', onclick: () => { const i = picked.indexOf(x.id); i < 0 ? picked.push(x.id) : picked.splice(i, 1); say(); }, ondblclick: () => { if (!picked.includes(x.id)) picked.push(x.id); ok = true; d.close(); } }, make('i'), make('span', {}, make('b', { textContent: x.quote }), make('small', { textContent: [sel.value ? '' : `《${x.title}》`, x.chapter].filter(Boolean).join('　') })), make('em', { hidden: true })); b.dataset.id = x.id; paintArt(b, artFor(x)); return b; }), ...(l2.length ? [] : [make('p', { textContent: '没有找到这样的句子' })])); say(); };
    seek.oninput = sel.onchange = draw; seek.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (picked.length) go.click(); else if (seek.value.trim()) all.querySelector('.opt')?.click(); } }; draw(); d.append(all, foot); opened(d, () => res(ok ? picked : null)); seek.focus();
  });
}

// ---- 跳走能回来，注释就地看 ----
function leap() { if (S.book?.loc && S.at === 'read') { S.back = { loc: S.back?.loc ?? S.book.loc, n: 0 }; $('#backBtn').hidden = false; } }
function showNote(text, at, go) { float(at, make('p', { textContent: text }), make('button', { textContent: '翻到那里', onclick: () => { $('#note').hidden = true; run(go()); } })); }
function float(at, ...k) {
  const n = $('#note'); hidePop(); n.classList.toggle('thin', k[0].localName === 'input'); n.replaceChildren(...k); n.hidden = false; n.scrollTop = 0;
  const w = n.offsetWidth, h = n.offsetHeight; n.style.left = Math.max(12, Math.min((at.left + at.right) / 2 - w / 2, innerWidth - w - 12)) + 'px'; n.style.top = (at.bottom + h + 24 < innerHeight ? at.bottom + 12 : Math.max(60, at.top - h - 12)) + 'px';
}
// 封面：这本书换上每种纯色、每幅画的样子，看着挑
function pickArt(b) {
  const d = $('#plates'), old = artOf(b).id, box = make('div', { className: 'faces' }), one = (id, name) => { const e = make('button', { type: 'button', title: name, ariaLabel: name, onclick: () => { d.close(); run(patch(b, { art: id }).then(redraw)); } }, coverOf({ ...b, cover: null, art: id })); e.setAttribute('aria-pressed', id === old); return e; };
  box.append(...FLATS.map((f) => one(f.id, f.name)), ...Object.keys(ARTS).map((id) => one(id, CREDIT[id].split('\n')[0])));
  d.replaceChildren(make('header', {}, make('h2', { textContent: b.cover ? '换配画' : '换封面' }), make('button', { type: 'button', textContent: '算了', onclick: () => d.close() })), box);
  d.onclick = (e) => { if (e.target === d) d.close(); }; d.onclose = () => wereadCover(false); wereadCover(true); d.showModal(); [...box.children].forEach((e, i) => move(e, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], 320, { delay: i * 12, fill: 'backwards' }));
}
// 字体：正文和界面分开，中文和英文分开，每款用自己的字写样子。点了就换，不用关
function pickFace(on = 'book') {
  const d = $('#plates'), box = make('div', { className: 'types' });
  const draw = () => {
    const [kc, ke] = on === 'book' ? ['font', 'fontEn'] : ['uiFont', 'uiEn'], s = S.set, one = (k, id, name, say, face, big) => { const b = make('button', { type: 'button', onclick: () => { setLook({ [k]: id }); draw(); } }, make('span', { textContent: say }), make('small', { textContent: name })); b.firstChild.style.fontFamily = face; b.setAttribute('aria-pressed', (s[k] ?? '') === id); return b; };
    const tabs = [['book', '正文'], ['ui', '界面']].map(([k, t]) => { const b = make('button', { type: 'button', textContent: t, onclick: () => { on = k; draw(); } }); b.setAttribute('aria-pressed', on === k); return b; });
    const at = box.scrollTop, cn = Object.entries(CN).map(([k, [t, f]]) => one(kc, k, t, '后园有两株树', f)), en = Object.entries(EN).map(([k, t]) => one(ke, k, t, 'To the Lighthouse', k ? stackOf(s[kc], k, true) : stackOf(s[kc])));
    if (on === 'book') cn.push(one(kc, 'book', '原书', '书里自带的', stackOf('song')));
    const talk = [['zh', '中文'], ['en', 'English']].map(([v, t]) => { const b = make('button', { type: 'button', textContent: t, onclick: () => { setLook({ lang: v }); draw(); } }); b.dataset.own = ''; b.setAttribute('aria-pressed', s.lang === v); return b; });
    box.replaceChildren(...(on === 'ui' ? [make('h3', { textContent: '语言' }), make('div', { className: 'tongues' }, ...talk)] : []), make('h3', { textContent: '中文' }), make('div', { className: 'tys' }, ...cn), ...(on === 'book' && s.font === 'book' ? [] : [make('h3', { textContent: '英文' }), make('div', { className: 'tys en' }, ...en)]));
    d.replaceChildren(make('header', {}, make('h2', { textContent: '字体' }), ...tabs, make('button', { type: 'button', textContent: '好了', onclick: () => d.close() })), box); box.scrollTop = at;
  };
  draw(); d.onclick = (e) => { if (e.target === d) d.close(); }; d.onclose = () => wereadCover(false); if (!d.open) { wereadCover(true); d.showModal(); }
}
// 版型：这句话在每种版式里的真样子，看着挑
function pickPlate(x, put) {
  const d = $('#plates'), old = plateOf(x), box = make('div', { className: 'all' }); let art = artFor(x).id;
  const draw = () => box.replaceChildren(...PLATES.filter((p) => fits(x, p) && (p !== 'both' || x.before || x.after)).map((p) => { const b = make('button', { type: 'button', onclick: () => { d.close(); run(put({ plate: p, art })); } }, face({ ...x, art, note: '', theirs: '' }, p), make('span', { textContent: LOOKS[p][0] })); b.setAttribute('aria-pressed', p === old); return b; }));
  draw(); d.replaceChildren(make('header', {}, make('h2', { textContent: '版型' }), make('button', { type: 'button', textContent: '换一幅画', onclick: () => { art = nextArt(art); draw(); } }), make('button', { type: 'button', textContent: '算了', onclick: () => d.close() })), box);
  d.onclick = (e) => { if (e.target === d) d.close(); }; d.onclose = () => wereadCover(false); wereadCover(true); d.showModal(); [...box.children].forEach((e, i) => move(e, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], 360, { delay: i * 26, fill: 'backwards' }));
}

// 版式
// 一份的纸色墨色。并排时两边各上各的
function colors(l) { const [, paper, ink, sel] = PAPERS[l.paper] ?? PAPERS.white, night = isNight(l.paper); return Object.assign([['--paper', paper], ['--ink', ink], ['--sel', sel], ['--pen-blend', night ? 'normal' : 'multiply'], ['--soft', night ? '#958f96' : '#6d6670'], ['--hair', night ? '#ffffff2b' : '#26222a26'], ['--ui', (S.set.lang === 'en' && !S.set.uiEn ? 'Eq-ui, ' : '') + stackOf(S.set.uiFont, S.set.uiEn, S.set.lang === 'en')]], { night }); }
function applyLook() {
  const l = lookOf(), c = colors(l), { night } = c, r = document.documentElement.style;
  for (const [k, v] of c) r.setProperty(k, v); r.setProperty('--fs', l.size + 'px'); r.setProperty('--lk', S.set.lead / 100); if (pair.on) pair.draw(); r.colorScheme = night ? 'dark' : 'light';
  $('#read').classList.toggle('night', night); $('#read').classList.toggle('leaf', !!l.leaf && S.set.flow === 'page'); $('#read').classList.toggle('framed', !!l.frame && S.set.flow === 'page' && S.book?.kind !== 'pdf' && !S.reader?.web); cat.set(S.set.cat, S.kitty); for (const e of [...Object.values(SHEETS).map(([s]) => s), '#essayPane', '#memoPane', '#essays', '#words', '#tome', '#paper']) $(e).classList.toggle('night', night);
  if (S.book) $('#read').classList.toggle('free', S.book.kind === 'pdf' || S.book.source === 'weread' || S.set.flow === 'scroll'); speak(S.set.lang); if (club.win) club.h.look(club.win.document); club.ink.draw(); piles.tell();
}
// 字号、行距、行长常常连着点：数字先变，书页等这一帧画完再排，连点几下只排最后一次
let styling; function soonStyle() { if (styling) return; const go = () => { if (styling !== me) return; styling = null; S.reader?.style(readerSettings()); }, me = styling = {}; requestAnimationFrame(() => setTimeout(go)); setTimeout(go, 50); } // 窗口被挡住时没有下一帧，最多等 50 毫秒
const alone = (on) => { setOwn({ own: on ? { ...suitOf(lookOf()), size: lookOf().size } : null }); setLook({}); };
function setLook({ rail, ...p }) { const all = Object.keys(p); if ('hint' in p) setTimeout(() => hints.fresh()); if ('gloss' in p) pencil.later(); if ('gloss' in p && S.reader) for (const g of S.book.glosses ?? []) p.gloss ? S.reader.gloss(g) : S.reader.ungloss(g.id); if (rail != null) rail ? panes.add('cards') : panes.remove('cards'); if (S.book?.kind === 'pdf' && ('paper' in p || 'size' in p)) { const { paper, size, ...rest } = p, mine = { ...(paper ? { paper } : {}), ...(size ? { size } : {}) }; if (piles.on) { setOwn(mine); p = rest; piles.drawTabs(); } else if (Object.keys(mine).some((k) => S.book.look?.[k])) setOwn(Object.fromEntries(Object.keys(mine).map((k) => [k, null]))); } else if (S.at === 'read' && S.book?.look?.own) { const own = {}; p = { ...p }; for (const k of [...SUIT, 'size']) if (k in p) { own[k] = p[k]; delete p[k]; } if (Object.keys(own).length) setOwn({ own: { ...S.book.look.own, ...own } }); } Object.assign(S.set, p); window.api.settings(p); applyLook(); if (S.reader?.web && 'paper' in p) wrPaper(); rimNow = laidKey(); if (S.reader && S.book?.kind !== 'pdf' && all.length && all.every((k) => ['size', 'leading', 'width'].includes(k))) soonStyle(); else S.reader?.style(readerSettings()); if (pair.on) run(sideLook()); pencil.later(); setTimeout(() => pencil.later(), 260); if (!$('#look').hidden && !$('#look').classList.contains('cells')) drawLook(); drawRail(); if ('ruler' in p) ruler.set(p.ruler); }
function drawLook() {
  const pdf = S.book?.kind === 'pdf', s = lookOf(), many = pdf && piles.on, box = $('#look');
  const row = (name, ...k) => make('div', { className: 'r' }, make('span', { textContent: name }), ...k);
  const pick = (key, list) => list.map(([v, t]) => { const b = make('button', { textContent: t, onclick: () => setLook({ [key]: v }) }); b.setAttribute('aria-pressed', s[key] === v); return b; });
  const step = (key, d, min, max, fmt = String) => { const go = (k) => setLook({ [key]: Math.round(Math.min(max, Math.max(min, s[key] + d * k)) * 100) / 100 }); return [make('button', { className: 'st', textContent: '−', ariaLabel: '减', onclick: () => go(-1) }), make('output', { textContent: fmt(s[key]) }), make('button', { className: 'st', textContent: '+', ariaLabel: '加', onclick: () => go(1) })]; };
  const sw = Object.entries(PAPERS).map(([k, [t, c]]) => { const b = make('button', { className: 'sw', title: t, ariaLabel: t, onclick: () => setLook({ paper: k }) }); b.style.background = c; b.setAttribute('aria-pressed', s.paper === k); return b; });
  if (S.reader?.web) return box.replaceChildren(row('纸色', ...sw)); // 字和版面归那边管
  const ways = (now, set) => row('翻法', ...[['slide', '滑动'], ['cover', '覆盖'], ['curl', '掀页'], ['none', '直接'], ['scroll', '滚动']].map(([v, t]) => { const b = make('button', { textContent: t, onclick: () => setLook(set(v)) }); b.setAttribute('aria-pressed', now === v); return b; }));
  const leaf = [[false, '平常'], [true, '书页']].map(([v, t]) => { const b = make('button', { textContent: t, title: v ? '书名在左上角，章名在右上角，页码在下角，字用旧铅字' : '', onclick: () => setLook({ leaf: v, ...(v ? s.font === 'song' ? { font: 'old' } : {} : s.font === 'old' ? { font: 'song' } : {}) }) }); b.setAttribute('aria-pressed', !!s.leaf === v); return b; });
  // 主题：每块就是它自己的样子。自己调好的能存在后面
  const mine = S.set.themes ?? [], keep = (l) => { S.set.themes = l; window.api.settings({ themes: l }); drawLook(); }, tile = (t, i) => { const [, bg, ink] = PAPERS[t.paper] ?? PAPERS.white, b = make('button', { className: 'suit' + (t.frame ? ' fr' : '') + (t.head ? ' h-' + t.head : ''), onclick: () => setLook({ ...suitOf(t) }) }, make('b', { textContent: t.name ?? '我的' }), make('i'), make('i'), make('i')); b.style.cssText = `background:${bg};color:${ink};font-family:${t.font === 'book' ? 'inherit' : stackOf(t.font, t.fontEn)}`; b.setAttribute('aria-pressed', wears(s, t)); return i == null ? b : make('div', { className: 'tile' }, b, make('button', { className: 'del', textContent: '×', ariaLabel: '删掉这一套', onclick: () => keep(mine.toSpliced(i, 1)) })); };
  const suits = pdf ? [] : [make('div', { className: 'suits' }, ...THEMES.map((t) => tile(t)), ...mine.map(tile), ...([...THEMES, ...mine].some((t) => wears(s, t)) ? [] : [make('button', { className: 'suit plus', textContent: '存下', onclick: () => keep([...mine, suitOf(s)].slice(-12)) })]))];
  const own = S.book && !pdf ? [row('用在', ...[[false, '所有的书'], [true, '只这本书']].map(([v, t]) => { const b = make('button', { textContent: t, onclick: () => { if (!!S.book.look?.own !== v) alone(v); } }); b.setAttribute('aria-pressed', !!S.book.look?.own === v); return b; }))] : [];
  box.replaceChildren(...(many ? [make('p', { className: 'lookof', textContent: `只管“${S.book.title}”` })] : []), ...suits, ...(pdf ? [row('纸色', ...sw)] : []), row(pdf ? '大小' : '字号', ...step('size', 1, 13, 34)), ...(pdf && !S.reader?.strips ? [row('白边', ...[[false, '留着'], [true, '裁掉']].map(([v, t]) => { const b = make('button', { textContent: t, onclick: () => run(setCrop(v)) }); b.setAttribute('aria-pressed', !!S.book.look?.crop === v); return b; }))] : []), ...(many ? [make('button', { className: 'same', textContent: '这一摊都照这样', onclick: sameLook })] : []), ...(S.book?.paper?.on && S.zones ? [row('读法', ...[[false, '整页'], [true, '一栏一栏']].map(([v, t]) => { const b = make('button', { textContent: t, onclick: () => { byColumn(v); drawLook(); } }); b.setAttribute('aria-pressed', !!S.book.paper.col === v); return b; }))] : []), ...own, ...(pdf ? [] : [row('纸色', ...sw), row('字体', make('button', { className: 'fnow', textContent: nameOf(s.font, s.fontEn), onclick: () => pickFace('book') })), row('行距', ...step('leading', .05, 1.6, 2.6)), row('行长', ...step('width', 2, 20, 48)), row('标题', ...(s.leaf && s.flow === 'page' ? [make('button', { textContent: '跟着书页', ariaPressed: 'true' })] : pick('head', HEADS))), row('段落', ...pick('para', PARAS)), ...(s.flow === 'page' ? [row('边框', ...pick('frame', [[false, '不要'], [true, '细线框']]))] : []), ways(s.flow === 'scroll' ? 'scroll' : s.turn, (v) => v === 'scroll' ? { flow: 'scroll' } : { flow: 'page', turn: v }), row('分栏', ...[[1, '单栏'], [2, '双栏'], [3, '三栏']].map(([v, t]) => { const b = make('button', { textContent: t, onclick: () => setLook(v > 1 ? { cols: v, flow: 'page' } : { cols: v }) }); b.setAttribute('aria-pressed', (s.flow === 'page' ? s.cols : 1) === v); return b; })), ...(s.flow === 'page' ? [row('排法', ...leaf)] : [])]), ...(pdf && !S.reader?.strips && !pair.on ? [ways(s.pturn, (v) => ({ pturn: v })), row('页面', ...pick('twin', [[false, '单页'], [true, '双页']]))] : []), ...(pdf ? [] : [row('页边', ...pick('rim', [[false, '平常'], [true, '留宽']])), row('排版', make('button', { textContent: '换回原来的', onclick: () => { const { font, fontEn, size, leading, width, flow, cols, turn, leaf, rim, head, para, frame } = DEFAULTS; setLook({ font, fontEn, size, leading, width, flow, cols, turn, leaf, rim, head, para, frame }); drawLook(); } }))]), ...(S.book ? [row('铅笔字', ...[[false, '不要'], [true, '写在这本书里']].map(([v, t]) => { const b = make('button', { textContent: t, title: v ? '翻到哪儿，AI 偶尔在页边用铅笔写一句' : '', onclick: () => run(setLead(v)) }); b.setAttribute('aria-pressed', !!S.book.lead === v); return b; }))] : []), ...(S.book?.lead || S.book?.pencil?.length ? [row('铅笔大小', ...step('lead', 5, 80, 135, (v) => v + '%'))] : []), ...(S.book?.glosses?.length || S.book?.pencil?.length ? [row('行间批注', ...[[true, '显示'], [false, '收起']].map(([v, t]) => { const b = make('button', { textContent: t, onclick: () => setLook({ gloss: v }) }); b.setAttribute('aria-pressed', (s.gloss !== false) === v); return b; }))] : []), ...(S.book?.en ? [row('点词', ...pick('tapWord', [[true, '查词典'], [false, '不用']])), row('难词', make('div', { className: 'opts' }, ...pick('hint', [[0, '不注'], ['gk', '高中'], ['cet4', '四级'], ['cet6', '六级'], ['ielts', '雅思'], ['gre', 'GRE']])))] : []), row('阅读尺', ...pick('ruler', [[0, '不用'], [1, '一行'], [3, '三行'], [5, '五行']])), row('光标', ...pick('cat', cats())));
  // 平时只露主题、字号、用在哪；其余收进“细调”
  if (!pdf) { const l = [...box.children], i = suits.length + own.length + 1, fine = make('div', { className: 'fine', hidden: !S.fine }, ...l.slice(i)), b = make('button', { className: 'finer', textContent: '细调', onclick: () => { S.fine = !S.fine; fine.hidden = !S.fine; b.setAttribute('aria-expanded', S.fine); } }); b.setAttribute('aria-expanded', !!S.fine); box.append(b, fine); }
}
// ---- 查词、难词、生词本 ----
const lexis = new Lexis({
  on: () => S.set.tapWord, now: () => S.sel, reader: () => S.reader, box: () => $('#pop'), words: () => S.words, quiet: () => S.quiet, auto: () => true, run, dwell: S.dwell, hinting: () => !!S.set.hint && !!S.book?.en,
  deep: (v) => { if (v == null) return S.set.deepWord; S.set.deepWord = v; window.api.settings({ deepWord: v }); },
  gloss: glossAs, take: () => run(keepSel()), explain: () => explainSel(), more: (sel, rect) => onSelect(sel, rect, true),
  async keep(sel, r, t) { const [a, b] = sentenceOf(sel.before?.length < 120 ? sel.before : sel.near?.before ?? sel.before, sel.after?.length < 120 ? sel.after : sel.near?.after ?? sel.after), had = S.words.has(r.key), m = r.list[0], w = await window.api.putWord({ k: r.key, w: m?.w ?? r.phrase?.w ?? r.said, phon: m?.phon, t, spot: S.book && { bookId: S.book.id, a, w: sel.quote, b, loc: sel.loc, chapter: sel.chapter } }); S.words.set(w.k, w); if (!had && S.set.hint) hints.fresh(); return w; },
  drop: (k) => dropWord(k), know: (k, w) => { S.sel = null; S.reader?.clear(); hidePop(); return run(knowWord(k, true).then(() => toast(`“${w}”以后不注了`, '撤销', () => run(knowWord(k, false))))); },
});
async function knowWord(k, on) { const w = await window.api.knowWord(k, on); if (w) S.words.set(k, w); hints.fresh(); }
async function dropWord(k) { const w = await window.api.dropWord(k); S.words.delete(k); if (S.set.hint) hints.fresh(); if (S.at === 'words' && w) toast(`“${w.w}”去掉了`, '撤销', () => run(window.api.restoreWord(w).then((o) => { S.words.set(k, o); if (S.at === 'words') words.draw(); }))); }
const hints = new Hints({
  level: () => S.set.hint, ink: () => { const p = PAPERS[lookOf().paper] ?? PAPERS.white; return `color-mix(in srgb, ${S.book ? artOf(S.book).line : p[2]} 62%, ${p[2]})`; },
  // 认出是英文书：记一笔；头一回，说一声难词能自动注
  english(r) { const b = S.book; if (!b || S.reader !== r) return; if (!b.en) { b.en = true; run(patch(b, { en: true })); if (S.set.hint) r.style(readerSettings()); } if (!S.set.hintAsked && !S.set.hint && !S.quiet && $('#toast').hidden) { S.set.hintAsked = true; window.api.settings({ hintAsked: true }); toast('英文书：点一下词就查，难词还能自动注上中文', '挑水平', () => { $('#look').hidden = false; $('#look').classList.remove('cells'); S.fine = true; drawLook(); }); } },
});
const words = new Words($('#words'), { words: () => S.words, quiet: () => S.quiet, run, has: (id) => !!S.books.get(id) && !S.books.get(id).removed, know: knowWord, drop: dropWord, go: (s) => run((async () => { await openBook(s.bookId); if (S.reader && s.loc) await S.reader.go(s.loc); })()) });
function openWords() { const from = S.book?.id ?? null; leaveBook(); leaveWeread(); show('words'); applyLook(); S.wordsFrom = from; $('#wordSeek').value = words.q = ''; words.draw(true); $('#words [data-do=wordsOut]').hidden = !S.words.size; }
$('#wordSeek').addEventListener('input', (e) => { words.q = e.target.value; words.draw(); }); $('#words select').addEventListener('change', (e) => { words.book = e.target.value; words.draw(true); });
function closeFloat() { $('#look').hidden = $('#note').hidden = true; hidePop(); if (!$('#drawer').hidden && S.tab !== 'find') closeDrawer(); }
const ruler = new Ruler($('#page'), { reader: () => S.reader, next: () => S.reader?.next(), prev: () => S.reader?.prev() });
// 铅笔字一本一本开：它会自己去问，花的是用户自己的钱
async function setLead(on) { const b = S.book; if (!b || on && !await aiKey() || S.book?.id !== b.id) return; b.lead = on; await patch(b, { lead: on }); if (S.book?.id !== b.id) return; S.book.lead = on; rim(); pencil.moved(); drawLook(); if (on) toast(`翻几页会有一句。会把眼前这一页和前面几页发给 ${S.ai?.name || 'AI'}`); }
function calm() { pencil.calm = ['#pop', '#note', '#look', '#drawer'].every((q) => $(q).hidden) && !S.sel && !pencil.draft && !document.activeElement?.closest?.('#pencil, #rail textarea, #talk, .talk'); }
const pencil = new Pencil($('#pencil'), {
  reader: () => S.reader, book: () => S.book, now: (b) => nowBook(b), key: () => aiKey(), askable: () => S.hasAi, run, quiet: () => S.set.gloss === false, lead: () => !!S.book?.lead, tight: () => pair.on, sized: () => rim(), dwell: S.dwell,
  save: (b, l) => { run(patch(b, { pencil: l.filter((x) => x.says.length) }).then(() => { if (S.book?.id === b.id) rim(); })); },
  seen: (b, leadAt) => run(patch(b, { leadAt })),
  ask: async (b, x, q, pile) => (await window.api.aiAsk({ id: x.id ?? crypto.randomUUID(), book: b.id, title: b.title, author: b.author, chapter: x.chapter, quote: x.quote, before: x.before, after: x.after, pile, turns: [{ q }] })).text,
  pop: (r, acts) => pop(r, acts.map(([t, f]) => [t, () => { hidePop(); return f(); }])), shut: closeFloat, float: (at, ...k) => { float(at, ...k); $('#note').classList.toggle('thin', k[0].localName === 'textarea'); }, sink: () => { $('#note').hidden = true; }, toast,
  talk: (x) => { openTalk({ sel: { quote: x.quote, before: x.before, after: x.after, loc: x.loc, chapter: x.chapter }, book: S.book, quote: x.quote, before: x.before, after: x.after, chapter: x.chapter }); return run(talk.say('细讲这一段：先说它在讲什么，再说难在哪里、和上下文怎么接。', false, '细讲')); },
});
$('#page').addEventListener('click', (e) => { if (S.at === 'read' && !e.target.closest('.pdf')) pencil.tap(e.clientX, e.clientY); }); document.addEventListener('pointerdown', (e) => { if (S.at === 'read' && !e.target.closest('.pdf')) calm(); }, true);
const clock = new Clock($('#clock'), { book: () => S.book, mins: () => S.set.clock, keep: (n) => { S.set.clock = n; window.api.settings({ clock: n }); }, back: () => $('#page').focus?.({ preventScroll: true }) });
function onMove(x, y) { cat.stir(); if (S.at !== 'read') return; if (y < 98) $('#read').classList.remove('down'); pencil.follow(x, y); if (S.set.ruler && !S.sel) ruler.follow(x, y); $('#foot').classList.toggle('on', y > innerHeight - 70); }
document.addEventListener('mousemove', (e) => onMove(e.clientX, e.clientY));
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#look, [data-do=look], [data-do=cells]')) $('#look').hidden = true; if (!e.target.closest('#note')) $('#note').hidden = true; if (!e.target.closest('#pop, #page')) { if (!$('#pop').hidden && menuAt instanceof Element && menuAt.contains(e.target)) menuGone = { at: menuAt, t: performance.now() }; hidePop(); } });
$('#seekbar').onchange = (e) => leap() ?? run(S.reader?.goFraction(e.target.value / 1000));

// ---- 卡片墙 ----
function openCards(id = '') { leaveBook(); leaveWeread(); show('cards'); applyLook(); S.order = null; $('#cardSeek').value = ''; drawWhich(id); drawWall(); }
function drawWhich(id) {
  const n = new Map(); for (const x of S.ex.values()) n.set(x.bookId, [x.title, (n.get(x.bookId)?.[1] ?? 0) + 1]);
  $('#which').replaceChildren(new Option(`所有的书（${S.ex.size}）`, ''), ...[...n].map(([k, [t, c]]) => new Option(`${t.slice(0, 24)}（${c}）`, k))); $('#which').value = n.has(id) ? id : '';
}
function wallList() {
  const id = $('#which').value, q = $('#cardSeek').value.trim().toLowerCase();
  const l = [...S.ex.values()].filter((x) => (!id || x.bookId === id) && (!q || [x.quote, x.note, x.theirs, x.title, x.author].join('\n').toLowerCase().includes(q)));
  return S.order ? l.sort((a, b) => (S.order.get(a.id) ?? 9) - (S.order.get(b.id) ?? 9)) : l.sort((a, b) => b.created - a.created);
}
let wallSeen;
// 随便翻翻：洗一遍，拿在手里拨。墙还在底下，摊开就是这个顺序
const deck = new Deck($('#deck'), { face, open: (id, card) => expand(id, card), way: (way) => { S.set.way = way; window.api.settings({ way }); }, close: () => { deck.close(); $('#wall').inert = false; $('#wall').scrollTop = 0; move($('#wall'), [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], 380); }, tip: (x) => [`《${x.title}》`, x.chapter].filter(Boolean).join('　') });
function drawWall(stay) {
  const list = wallList(), box = $('#wall'), y = stay === true ? box.scrollTop : 0, had = y ? $$('.slip', box).length : 0, cols = make('div', { className: 'cols' }); wallSeen?.disconnect(); deck.sync(list);
  if (!list.length) return box.replaceChildren(make('p', { className: 'hint', textContent: S.ex.size ? '没有找到这样的句子' : '还没有卡片' }));
  let i = 0; const more = () => { for (const x of list.slice(i, i += 60)) cols.append(slip(x, true)); };
  const end = make('div'); end.style.height = '1px'; do more(); while (i < had && i < list.length); box.replaceChildren(cols, end); box.scrollTop = y;
  if (!y) $$('.slip', cols).slice(0, 14).forEach((e, k) => { e.style.animation = 'none'; move(e, [{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], 460, { delay: k * 28, fill: 'backwards' }); }); $$('.slip', cols).slice(14).forEach((e) => { e.style.animation = 'none'; });
  wallSeen = new IntersectionObserver((e) => { if (e[0].isIntersecting && i < list.length) more(); }, { root: box, rootMargin: '900px' }); wallSeen.observe(end);
}
$('#wall').addEventListener('scroll', hidePop, { passive: true });
$('#which').onchange = () => drawWall(); $('#cardSeek').oninput = () => drawWall(); $('#seek').oninput = drawShelf;

// ---- 微信读书 ----
let wrTimer, wrBusy = false;
const wrBounds = () => { const r = $('#wrPage').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
const wereadCover = (hide) => { if (S.at === 'weread') window.api.wrPlace(hide ? { x: 0, y: 0, width: 0, height: 0 } : wrBounds()); };
const wrPaper = () => { const p = PAPERS[S.set.paper]; return window.api.wrPaper(p[1], isNight(S.set.paper)); }, wrSide = $('#wrSide'); wrSide.remove();
// 微信读书的首页，没有挑哪本书
async function openWeread() {
  leaveBook(); S.book = null; S.wr = null; show('weread'); applyLook();
  $('#wrName').textContent = '微信读书'; $('#wrMsg').textContent = '正在打开'; $('#wrKeyBtn').hidden = S.hasKey; wrPaper();
  await run(window.api.wrOpen(null, wrBounds()));
}
// 微信读书的一本书：网页放在“书”那一格，旁边的画布、导图、文章、笔记、分格、时间都照常
async function openWebBook(b) {
  if (S.at === 'read' && S.reader?.web && S.book?.id === b.id) { if (panes.full) { panes.full = null; panes.place(); } return; }
  leaveWeread(); if (S.book) keepPlace(); piles.take(b.id); leaveBook(); S.book = S.wr = b; S.side = 'mine'; S.hotIn = 0; S.revKind = 0;
  for (const k in SHEETS) sheetHome(k, '#read'); essayHome('#read'); show('read'); $('#read').classList.remove('down', 'bare', 'finding'); $('#read').classList.add('web'); piles.drawStrip(); moreOne(); applyLook(); S.back = null; $('#backBtn').hidden = $('#drawer').hidden = $('#peek').hidden = $('#pmini').hidden = true; paperBar(); drawRibbon();
  $('#name').textContent = b.title; $('#chapter').textContent = $('#percent').textContent = ''; $('#rail').replaceChildren(wrSide); $('#wrRail').replaceChildren(); drawTabs(); S.tocId = null; $('#tocPane').replaceChildren(); paintArt($('#read'), artOf(b));
  const r = S.reader = new WebReader($('#page'), { away: () => !!panes.full && panes.full !== 'book', shut: () => { clearInterval(wrTimer); S.wr = undefined; } }); panes.enter(); wrPaper(); await run(r.open(b)); if (S.reader === r) watchMarks();
}
function watchMarks() { clearInterval(wrTimer); if (!S.wr || !S.hasKey) return; takeMarks(true); wrTimer = setInterval(() => { if (!document.hidden) takeMarks(true); }, 20000); }
function leaveWeread() { if (S.linking) { S.linking = false; window.api.wrLinkEnd(); $('#weread').classList.remove('linking'); } clearInterval(wrTimer); if (S.wr !== undefined) { window.api.wrClose(); S.wr = undefined; } }
async function reload() { const s = await window.api.state(); S.books = new Map(s.books.map((b) => [b.id, b])); S.ex = new Cards(s.excerpts.map((x) => [x.id, x])); if (!S.maps.size) S.maps = new Map((s.maps ?? []).map((m) => [m.id, m])); if (!S.essays.size) S.essays = new Map((s.essays ?? []).filter((e) => !e.note).map((e) => [e.id, e])); if (!S.duels.size) S.duels = new Map((s.duels ?? []).map((d) => [d.id, d])); if (!S.notes.size) S.notes = new Map((s.essays ?? []).filter((e) => e.note).map((e) => [e.id, e])); S.clubs = new Map((s.clubs ?? []).map((r) => [r.id, r])); S.words = new Map((s.words ?? []).map((w) => [w.k, w])); S.hasKey = s.settings.hasKey; piles.set(s.stacks ?? []); aiInfo(s.settings); S.prompts = promptsOf(s.settings.prompts); S.synced = s.settings.wrSynced ?? 0; S.gathered = s.settings.wrGathered ?? 0; S.withBook = !!s.settings.withBook; S.posterArt = s.settings.posterArt ?? {}; return s; }
async function takeMarks(quiet) {
  const b = S.wr; if (!b || wrBusy) return; wrBusy = true;
  try {
    const r = await window.api.wrMarks(b.id); 
    if (r?.added || r?.gone || !quiet) { await reload(); if (S.wr?.id === b.id) { S.book = S.wr = S.books.get(b.id); drawRail(); S.stir(); } }
    if (!quiet) toast(r.added ? `取回 ${r.added} 条` : '没有新的划线');
  } catch (e) { if (quiet) clearInterval(wrTimer); fail(e); } finally { wrBusy = false; }
}
function drawWrRail() {
  const box = $('#wrRail'); if (!S.wr || S.side !== 'mine' || document.activeElement?.closest?.('#wrRail textarea')) return;
  const list = exOf(S.wr.id).sort((a, b) => b.created - a.created), old = new Map($$('.slip', box).map((e) => [e.dataset.id, e]));
  if (list.length) { const l = list.slice(0, 80).map((x) => old.get(x.id)?.dataset.v === ver(x) ? old.get(x.id) : slip(x)); if (l.length !== box.children.length || l.some((e, i) => e !== box.children[i])) box.replaceChildren(...l); return; }
  box.replaceChildren(make('p', { className: 'hint', textContent: '还没有划线' }));
}
// 右侧栏三页：自己的、热门划线、点评
function drawTabs() {
  const n = $('#wrTabs'); n.hidden = !S.wr || !S.hasKey;
  n.replaceChildren(...pressed([['mine', '我的'], ['hot', '热门划线'], ['said', '点评']], S.side, (k) => { S.side = k; drawTabs(); $('#wrRail').scrollTop = 0; k === 'mine' ? drawWrRail() : run(k === 'hot' ? drawHot() : drawSaid()); }));
}
const sideNow = () => { const b = S.wr, k = S.side; return () => S.wr?.id === b?.id && S.side === k && !!S.reader?.web; };
async function sideLoad(fn) {
  const now = sideNow(), box = $('#wrRail'); box.replaceChildren(make('p', { className: 'hint', textContent: '正在取' }));
  try { const r = await fn(S.wr.id); return now() ? r : null; } catch (e) { if (now()) box.replaceChildren(make('p', { className: 'hint', textContent: e.message })); return null; }
}
async function drawHot() {
  const uid = S.hotIn, r = await sideLoad((id) => Promise.all([window.api.wrHot(id, uid), window.api.wrChapters(id).catch(() => [])]));
  if (!r || uid !== S.hotIn) return; const [list, chs] = r, b = S.wr, have = (q) => exOf(b.id).find((x) => x.quote === q);
  const sel = make('select', { ariaLabel: '哪一章', onchange: () => { S.hotIn = +sel.value; run(drawHot()); } }, new Option('全书最热的', 0), ...chs.map((c) => new Option('　'.repeat(Math.min(2, c.level - 1)) + c.title, c.uid))); sel.value = uid;
  $('#wrRail').replaceChildren(...(chs.length ? [sel] : []), ...list.map((h) => {
    const take = make('button', { textContent: have(h.quote) ? '收下了' : '收成卡片', disabled: !!have(h.quote), onclick: () => run((async () => { take.disabled = true; try { const x = have(h.quote) ?? await window.api.putExcerpt({ quote: h.quote, chapter: h.chapter, bookId: b.id, source: 'local' }); S.ex.set(x.id, x); take.textContent = '收下了'; } catch (e) { take.disabled = false; throw e; } })()) });
    return make('article', { className: 'hot' }, make('p', { textContent: h.quote }), make('small', {}, make('b', { textContent: h.count.toLocaleString() }), ' 人划过' + (h.chapter && !uid ? `，${h.chapter}` : '')), make('div', {}, take, make('button', { textContent: '讲讲', onclick: () => { const x = have(h.quote); run(x ? explain(x) : openTalk({ sel: { quote: h.quote, before: '', after: '', chapter: h.chapter }, book: b, quote: h.quote, chapter: h.chapter })); } })));
  }), ...(list.length ? [] : [make('p', { className: 'hint', textContent: uid ? '这一章还没有热门划线' : '这本书还没有热门划线' })]));
}
async function drawSaid() {
  const kind = S.revKind, b = S.wr, r = await sideLoad((id) => window.api.wrReviews(id, kind)); if (!r || kind !== S.revKind) return;
  const box = $('#wrRail'), one = (v) => { const p = make('p', { textContent: v.text }), e = make('article', { className: 'said1' }, ...(v.star ? [make('small', {}, make('b', { textContent: v.star }), ' 星')] : []), p); if (v.text.length > 160) { p.className = 'cut'; e.append(make('button', { textContent: '看全', onclick: (ev) => { p.className = ''; ev.target.remove(); } })); } return e; };
  const more = make('button', { className: 'morebtn', textContent: '再看一些' }), now = sideNow(); let next = r.next; more.hidden = !next;
  more.onclick = () => run((async () => { more.disabled = true; try { const x = await window.api.wrReviews(b.id, kind, next); if (!now() || kind !== S.revKind) return; more.before(...x.list.map(one)); next = x.next; more.hidden = !next; } finally { more.disabled = false; } })());
  box.replaceChildren(make('div', { className: 'kinds2' }, ...pressed([[0, '全部'], [1, '推荐'], [4, '一般'], [2, '不行'], [3, '最新']], kind, (k) => { S.revKind = k; run(drawSaid()); })), ...r.list.map(one), more, ...(r.list.length ? [] : [make('p', { className: 'hint', textContent: '还没有这样的点评' })]));
}

// ---- 阅读报告 ----
const yearBook = new Year($('#yearIn'), {
  run, toast, has: (id) => !!id && S.books.has(id) && !S.books.get(id).removed, page: (id) => openTome(id), cover: (id) => stand(S.books.get(id) ?? { id, title: '' }), arts: () => S.posterArt, setArt: (k, a) => { S.posterArt = { ...S.posterArt, [k]: a }; window.api.settings({ posterArt: S.posterArt }); },
  // 挑自己划过的一句：写了批注或想法的优先，长短要合适
  quote: (id) => exOf(id).filter((x) => x.quote.length >= 8 && x.quote.length <= 64 && !x.quote.includes('\n')).sort((a, b) => !!(b.note || b.theirs) - !!(a.note || a.theirs) || a.created - b.created)[0]?.quote ?? '',
});
// 自己的书计时（微信读书那边自己会记，这里不重复算）：开着、在前台、三分钟内有动静才算，十五秒记一次
let stirred = 0; const stir = () => { stirred = Date.now(); };
for (const k of ['pointermove', 'keydown', 'wheel']) document.addEventListener(k, stir, { passive: true, capture: true });
function beat(sure) { if (S.at === 'read' && S.reader && !S.reader.web && S.book && (sure || !document.hidden && document.hasFocus() && Date.now() - stirred < 18e4)) return window.api.addTime(S.book.id, 15); }
setInterval(() => { beat()?.catch(() => {}); }, 15000);

// ---- 书友 ----
const pals = new Friends($('#frWho'), $('#gifts'), {
  run, toast, ask, menu: (...a) => menu(...a), copy: (t) => window.api.copyText(t), cover: coverOf, out: (u) => window.api.openOut(u), openBook: (id) => openBook(id), had: (id) => S.books.get(id) && !S.books.get(id).removed,
  kept: (x) => S.ex.set(x.id, x), openCard: (id) => { const x = S.ex.get(id); if (!x) return toast('这张卡片删掉了'); openCards(x.bookId); expand(id, null, 1); },
});
// ---- 共读 ----
const club = new Club($('#clubPane'), $('#clubInk'), $('#clubFree'), {
  run, toast, ask, leap, quiet: () => S.quiet, book: () => S.at === 'read' ? S.book : null, reader: () => S.at === 'read' ? S.reader : null, books: (id) => { const b = S.books.get(id); return b && !b.removed ? b : null; }, open: (id) => openBook(id), art: (b) => artOf(b).id,
  peers: () => pals.v.peers, invite: () => pals.add(), friends: () => pals.v, copyInvite: (t) => pals.copyCard(t), ready: async () => !!(pals.v.name && pals.v.server) || pals.setup(), set: () => S.set, keepSet: (p) => { Object.assign(S.set, p); window.api.settings(p); }, paned: () => panes.has('club'), pane: (on, low) => { if (!on) panes.remove('club'); else if (S.at === 'read' && !panes.has('club')) { if (!low) return panes.add('club'); const { plain, tree } = panes; panes.old = plain; panes.set({ d: 'c', p: .7, a: plain ? 'book' : tree, b: 'club' }); } }, picture: async (name, data) => { const r = data && await window.api.clubPicture(name, data); if (r) toast('存好了'); },
  had: (loc) => S.book && exOf(S.book.id).some((x) => JSON.stringify(x.loc) === JSON.stringify(loc)), mark: (x) => S.reader?.mark(x), unmark: (x) => { if (S.book?.id === x.bookId && S.reader && (S.book.kind === 'pdf' || !club.h.had(x.loc))) S.reader.unmark(x); },
  keep: async (s) => { const x = await window.api.putExcerpt({ ...s, bookId: club.room.book.id, source: 'local' }); S.ex.set(x.id, x); if (S.book?.id === x.bookId) S.reader?.mark(inkOf(x)); refresh(x); toast('摘下来了'); return x; },
  write: (id, title, l) => { const e = essay.create(S.books.has(id) ? id : '', { doc: fromBlocks(title, l) }); keepEssay(e); openEssay(e.id); }, claim: (from, id) => { const i = pals.v.items.find((x) => x.dir === 'in' && x.peer === from && x.book?.id === id && ['offer', 'taking'].includes(x.state)); if (i?.state === 'offer') { S.wanted = i.id; run(window.api.frWant(i.id)); } return !!i; }, sent: (to, id) => pals.v.items.some((i) => i.dir === 'out' && i.peer === to && i.book?.id === id && !['lost', 'gone'].includes(i.state)), heard: (t, r) => { if (['shelf', 'cards', 'year', 'friends'].includes(S.at) && !$('#ask').open) toast(t, '看看', () => run(club.meet(r))); }, bring: (to, id) => window.api.frSend({ to: [to], bookId: id, word: '共读的这一本', look: { art: artOf(S.books.get(id)).id } }),
  logs: { all: () => [...S.clubs.values()], read: (id) => window.api.clubLog(id), put: async (r) => { const l = await window.api.clubKeep(r); S.clubs.set(l.id, l); if (S.at === 'tome') tome.logged(l); return l; } }, look2: (r) => { openTome(r.bookId); run(tome.openLog(r.id)); },
  hush: () => { $('#toast').hidden = true; }, look: (d) => { if (!d?.body) return; /* 小窗还没装好，装好时会再来一次 */ d.documentElement.style.cssText = document.documentElement.style.cssText; d.body.style.colorScheme = document.documentElement.style.colorScheme; watch(d); }, nav: () => club.nav(),
});
const hall = new Hall($('#hallMine'), $('#rooms'), {
  club, run, card: () => pals.card(), add: () => cmd.add(), cover: (b) => coverOf(b), paint: (el, b) => { const a = b ? artOf(b) : ARTS.sea; paintArt(el, a); $('.art', el).replaceChildren(...(a.flat ? [coverOf(b)] : [])); },
  books: () => [...S.books.values()].filter((b) => b.source === 'local' && !b.removed).sort((a, b) => (b.opened || 0) - (a.opened || 0)),
});
function openHall(id) { const b = S.books.get(id ?? S.book?.id ?? (S.at === 'tome' ? tome.id : leadBook())); leaveBook(); leaveWeread(); show('hall'); applyLook(); hall.open(b?.source === 'local' ? b.id : null); }
// 顶上和角上的字：有人请、正在读、麦克风和摄像头开没开，哪一屏都看得见
club.nav = () => {
  const { on } = club, hot = on ? null : club.hot, live = on && club.calls && (club.calls.cam || club.calls.mic), n = club.here().length + 1, seen = club.shown; $('#clubFree').hidden = !on || S.at !== 'read'; if (S.at !== 'read') { if (club.ink?.tool) club.draws(null); club.forget?.(); }
  for (const e of [$('#clubBtn'), $('#clubBar')]) { e.hidden = on ? e.id === 'clubBtn' : !hot || e.id === 'clubBar' && !['now', 'call'].includes(hot.kind); e.textContent = on ? `共读 ${n}` : hot?.text ?? ''; e.classList.toggle('calm', hot?.kind === 'next'); e.classList.toggle('cllive', !!live); if (on) e.setAttribute('aria-pressed', seen); else e.removeAttribute('aria-pressed'); }
  const p = $('#clubPill'); p.hidden = !on || seen || S.at === 'read' || S.at === 'hall'; hall.draw(); if (!p.hidden) { p.classList.toggle('cllive', !!live); p.replaceChildren(make('span', { textContent: `正在共读，${n} 个人${live ? `，${[club.calls.mic && '麦克风', club.calls.cam && '摄像头'].filter(Boolean).join('和')}开着` : ''}` }), make('button', { textContent: '回去', onclick: () => club.back() }), make('button', { textContent: '离开', onclick: () => run(club.leave()) })); }
};
window.api.on('club', (v) => { const r = v.rooms.find((x) => x.fresh && x.id !== v.now); if (r && S.told !== r.id + (r.when ?? '') + !!r.off) { S.told = r.id + (r.when ?? '') + !!r.off; if (['shelf', 'cards', 'year', 'friends'].includes(S.at) && !$('#ask').open) toast(r.off ? `${r.hostName}取消了${sayWhen(r.when)}的共读` : r.when ? `${r.hostName}${r.moved ? '把共读改到' : '约你'}${sayWhen(r.when)}${r.moved ? '' : `一起读《${r.book.title}》`}` : `${r.hostName}请你一起读《${r.book.title}》`, '看看', () => run(r.when ? club.meet(r) : club.join(r))); } });
setInterval(() => { if (!club.on && club.invites.some((r) => r.when)) club.nav(); }, 15e3); // “明天”会变成“今天”，到点了字也要变
function gotFriends(v) {
  const was = new Set(pals.v.items.filter((i) => i.fresh).map((i) => i.id)), asks = pals.v.requests.length, hot = v.items.find((i) => i.fresh && !was.has(i.id)); pals.set(v);
  club.knocks(); hall.draw(); $('#frBtn').hidden = !v.fresh; $('#frBtn').textContent = `书友 ${v.fresh}`;
  // 共读时自己要的那一本，不用再点收下
  if (club.on && club.asked) { const i = v.items.find((x) => x.dir === 'in' && x.state === 'offer' && x.book?.id === club.room.book.id && x.peer === club.room.host); if (i && S.wanted !== i.id) { S.wanted = i.id; run(window.api.frWant(i.id)); } }
  // 读书的时候不打扰，回到书架自然看得见
  if (!['shelf', 'cards', 'year'].includes(S.at) || $('#ask').open || club.asked && hot?.book?.id === club.room?.book.id) return;
  if (v.requests.length > asks && !club.on) toast(`${v.requests.at(-1).name} 想和你做书友`, '看看', () => cmd.friends()); else if (hot && S.seenFr) toast(hot.said.length && !hot.said.at(-1).mine ? `${hot.name}回了一句` : hot.kind === 'card' ? `${hot.name}送来一张卡片` : hot.state === 'done' ? `《${hot.book.title}》收好了` : `${hot.name}送来一本书`, '看看', () => cmd.friends());
}
window.api.on('friends', gotFriends);
window.api.on('friends:book', (id) => run((async () => {
  S.books = new Map((await window.api.state()).books.map((b) => [b.id, S.book?.id === b.id ? S.book : b])); const b = S.books.get(id); if (!b) return;
  if (!b.art) await patch(b, { art: pals.v.items.find((i) => i.book?.id === id)?.book.art ?? artOf(b).id }); if (!b.parsed) await readMeta(S.books.get(id));
  if (S.at === 'shelf') drawShelf(); if (pals.on) { $('#gifts').replaceChildren(); pals.draw(); }
  if (club.on && club.room.book.id === id) await club.arrive();
})()));

// ---- 开场 ----
// 上面那句话：自己写了就用自己写的；没写就从划过的句子里随手抽一句，还没有就用最近那本书的名字
function dawnLine() {
  if (S.set.dawnWords) return { words: S.set.dawnWords }; const l = [...S.ex.values()].filter((x) => x.quote?.length >= 5 && x.quote.length <= 42 && !x.quote.includes('\n')), x = l[Math.floor(Math.random() * l.length)];
  if (x) return { words: x.quote, from: `《${S.books.get(x.bookId)?.title ?? x.title ?? ''}》` }; const b = [...S.books.values()].filter((b) => b.opened).sort((a, b) => b.opened - a.opened)[0]; return b ? { words: b.title, from: b.author ?? '' } : {};
}
// 头一回打开：先挑浅色深色，点“进入”才到书架
function greet() { return S.hello = hello({ night: isNight(S.set.paper), pick: (on) => { if (on !== (isNight(S.set.paper))) setLook({ paper: on ? 'night' : 'white' }); } }); }
function playDawn(el) { if (S.set.dawnWay === 'hello') { S.dawn = hello({ night: isNight(S.set.paper), pass: true }); el?.remove(); return S.dawn; } el ??= document.body.appendChild(make('div', { id: 'dawn', ariaHidden: 'true' })); const l = dawnLine(), which = turnOf(S.set.dawnWay, S.set.dawnTurn, l.words); S.set.dawnTurn = (S.set.dawnTurn + 1) % 1200; window.api.settings({ dawnTurn: S.set.dawnTurn }); return S.dawn = dawn(el, { which, ...l }); }
const dawnActs = () => [['看一遍开场', () => { goShelf(); playDawn(); }], ['开场的字', async () => { const t = await ask({ title: '开场的字', text: '', input: { hint: '还没想好就空着', value: S.set.dawnWords } }); if (t == null) return; S.set.dawnWords = t.trim().slice(0, 60); if (S.set.dawnWay === 'hello') S.set.dawnWay = 'garden'; window.api.settings({ dawnWords: S.set.dawnWords, dawnWay: S.set.dawnWay }); goShelf(); playDawn(); }],
  ...Object.entries(WAYS).filter(([k]) => k !== S.set.dawnWay).map(([k, t]) => [t, () => { S.set.dawnWay = k; window.api.settings({ dawnWay: k }); goShelf(); playDawn(); }]),
  ['欢迎页', () => { goShelf(); greet(); }],
  [S.set.dawn ? '以后不放开场' : '以后放开场', () => { S.set.dawn = !S.set.dawn; window.api.settings({ dawn: S.set.dawn }); toast(S.set.dawn ? '下次打开就有' : '下次打开直接到书架'); }]];

// ---- 一处找到 ----
const go = new Go($('#go'), {
  run, covered: (on) => wereadCover(on || $('#ask').open), books: () => [...shelved('local'), ...shelved('weread')].filter((b) => b.kind !== 'album').sort((a, b) => (b.opened || 0) - (a.opened || 0)), cards: () => [...S.ex.values()],
  openBook: (b) => openBook(b.id), openCard: (x) => { openCards(x.bookId); expand(x.id, null, 1); },
  acts: () => [
    ...piles.shown().map((s) => ['一摊：' + s.name, () => piles.resume(s), 'pdf 标签 几份 ' + piles.ids(s).map((id) => piles.title(id)).join(' ')]), ...(S.at === 'read' && S.book?.kind === 'pdf' ? [['再开一份 PDF', () => cmd.moreOne(), '标签 加 打开', '⌘⇧O'], ...(piles.on ? [[pair.on ? '不并排了' : '并排看两份', () => cmd.pair(), '两份 对照 左右 旁边 对着看', '⌘\\'], ...(pair.on ? [[pair.sync ? '不一起翻了' : '一起翻', () => cmd.sync(), '同步 滚动 对照'], ['换到另一边', () => cmd.otherHalf(), '左右 切换']] : []), ['拿到单独的窗口', () => cmd.takeOut(), '拿出去 新窗口 另一个屏幕', '⌘⇧N'], ['摊开', () => cmd.desk(), '看全 标签 几份', '⌘⇧D']] : [])] : []),
    ...[...S.maps.values()].sort((a, b) => b.updated - a.updated).map((m) => [whatOf(m) === 'map' ? '导图：' + titleOf(m) : '画布：' + (m.name || S.books.get(m.bookId)?.title || '没起名'), () => openMap(m.bookId, m), (whatOf(m) === 'map' ? '思维导图 ' : '画布 ') + (S.books.get(m.bookId)?.title ?? '')]),
    ...[...S.essays.values()].sort((a, b) => b.updated - a.updated).map((e) => ['文章：' + titleOfEssay(e), () => openEssay(e.id), textOf(e)]), ...[...S.notes.values()].filter((e) => S.books.get(e.bookId) && !S.books.get(e.bookId).removed).map((e) => ['笔记：' + S.books.get(e.bookId).title, () => openNote(e.bookId), textOf(e)]), ['新写一篇文章', () => cmd.essayNew(), '写 笔记 markdown'], ...[...S.clubs.values()].filter((r) => S.books.get(r.bookId) && !S.books.get(r.bookId).removed).sort((a, b) => b.start - a.start).map((r) => [`共读记录：${dayName(r.start)}${withWhom(r)}`, () => club.h.look2(r), `《${r.title}》 读书会 一起读`]), ['所有文章', () => openEssays(), '笔记', '⌘⇧E'], ['新对勘', () => openDuel(), '对比 比较 并排'], ...duelsBy().map((d) => ['对勘：' + titleOfDuel(d), () => openDuel(d), '对比 比较 ' + d.rows.map((r) => r.q).join(' ')]), ...(S.book || S.wr || S.at === 'shelf' && S.lead ? [['这本书的页面', () => cmd.tome(), '划过的句子 导图 日子', '⌘I']] : []),
    ...((b) => b && exOf(b.id).length ? [[b.poem ? '看那首诗' : '拼一首诗', () => verse(b), '诗 集句 题画 读完']] : [])(S.book ?? (S.at === 'tome' ? tome.book : null)),
    ['豆瓣书单', () => openDouban(), 'douban 想读 在读 读过 短评 评分'], ...((b) => b ? [['在豆瓣看这本', () => db.see(b), 'douban 评分 书评 短评']] : [])(S.book ?? S.wr ?? (S.at === 'tome' ? tome.book : null)),
    ['年终报告', () => openYear(undefined, null, null), '阅读日历 年历 统计 时长 阅读报告'], ['月历报告', () => openYear(undefined, null, new Date(Date.now() + 288e5).getUTCMonth() + 1), '阅读日历 统计 时长 本月 阅读报告'], ['所有卡片', () => openCards(), '摘录 划线 卡片墙', '⌘⇧K'], ['待办', () => window.api.glassShow(), '玻璃看板 玻璃待办 要查的 要想的 todo', '⌘⇧G'], ['生词本', () => openWords(), '单词 英文 查过的词 词典 anki 背'], ['加书', () => cmd.add(), '导入 打开', '⌘O'], ['字体', () => pickFace(S.at === 'read' ? 'book' : 'ui'), '换字体 正文 界面 英文 font'], [S.set.lang === 'en' ? '换成中文' : 'English', () => cmd.tongue(), '语言 切换 中文 英文 language chinese'], ['书友', () => cmd.friends(), '朋友 好友 送 分享 卡片 书'], [club.on ? '回到共读' : '共读', () => club.on ? club.back() : cmd.club(), '读书会 一起读 视频 摄像头 语音 白板'],
    [isNight(lookOf().paper) ? '换回白纸' : '换成夜色', () => setLook({ paper: isNight(lookOf().paper) ? 'white' : 'night' }), '夜间 深色 暗 白天 纸色'],
    ...(S.at === 'read' ? [...(S.reader?.web ? [] : [[S.set.ruler ? '收起阅读尺' : '阅读尺', () => setLook({ ruler: S.set.ruler ? 0 : 3 }), '只亮几行 专注 聚焦 逐行']]), [clock.on ? '收起时间' : '时间', () => clock.toggle(), '计时 倒计时 专注 定时 番茄钟']] : []), ...(S.ex.size ? [['随便翻翻', () => { openCards(); cmd.shuffle(); }, '卡片 一摞 洗牌 转着 散开']] : []),
    ...cats().filter(([v]) => v !== S.set.cat).map(([v, t]) => ['光标换成' + t, () => setLook({ cat: v }), '猫咪 鼠标 指针 cursor cat']),
    ...dawnActs().map(([t, f]) => [t, f, '开场 动画 花海 启动 打开']),
    ['导出所有卡片的文字', async () => { const l = [...S.ex.values()].sort((a, b) => a.created - b.created); if (!l.length) return toast('还没有卡片'); if (await window.api.exportMd(l.map((x) => x.id))) toast('存好了'); }, 'markdown'],
    ...(S.hasKey ? [[S.gather ? '停下收划线' : '收齐划线', () => cmd.gather(), '微信读书 同步 笔记'], ['刷新微信读书书架', () => cmd.wrSync(), '同步']] : []),
    ['微信读书网页版', () => cmd.wrWeb(), 'weread'], ['微信读书密钥', () => wrKey(), 'key 连接 断开'], ['AI 调控台', () => cmd.aiDesk(), 'key deepseek 密钥 模型 接口 讲解 提示词 按钮'],
  ],
});
async function openYear(y, id, m) { leaveBook(); leaveWeread(); show('year'); applyLook(); if (m) y ??= new Date(Date.now() + 288e5).getUTCFullYear(); await yearBook.open(y, id, m); if (S.at === 'year') await reload(); }

// 连微信读书：在应用里扫一次码。拿密钥的页面和看书的网页用同一个登录，所以两样一起办完
async function wrLogin() {
  leaveBook(); leaveWeread(); S.book = null; S.wr = null; S.linking = true; $('#weread').classList.add('linking'); show('weread'); applyLook();
  $('#wrName').textContent = '扫码登录，再点“获取 API Key”和“复制”'; $('#wrMsg').textContent = '正在打开'; $('#wrKeyBtn').hidden = false; wrPaper();
  await window.api.wrLinkStart(wrBounds());
}
window.api.on('weread:linked', () => run((async () => { S.hasKey = true; goShelf(); toast('接上了，正在取书架'); const n = await sync(); toast(`连好了，书架上有 ${n} 本书。以后不用再登录`); setTimeout(() => run(soak()), 4000); })()));
async function wrKey() {
  const k = await ask({ title: '连上你的微信读书', text: '', link: ['扫码登录，自动接上', () => run(wrLogin())], input: { secret: true, hint: 'wrk-' } });
  if (k == null) return;
  await window.api.wrSetKey(k); S.hasKey = !!k.trim();
  if (!S.hasKey) { if (S.at === 'shelf') drawShelf(); return toast('断开了，已经取回的书和卡片还在'); }
  toast('正在取书架');
  const n = await sync(); toast(`书架上有 ${n} 本书`); setTimeout(() => run(soak()), 4000);
  if (S.at === 'shelf') drawShelf(); else if (S.at === 'weread') $('#wrKeyBtn').hidden = true; else if (S.reader?.web) { drawTabs(); watchMarks(); }
}
window.api.on('weread:failed', () => { if (S.reader?.web) return S.reader.fail('微信读书没有打开，检查一下网络'); $('#wrMsg').textContent = '微信读书没有打开，检查一下网络'; wereadCover(true); });
addEventListener('resize', () => { wereadCover(false); drawRail(); });

// ---- 命令 ----
const leadBook = () => S.leadPile ? piles.all.get(S.leadPile)?.cur : S.lead;
const reading = (f) => () => { if (S.at === 'read' && S.reader) f(); };
const cmd = {
  map: reading(() => panes.has('map') ? panes.remove('map') : panes.add('map')), board: reading(() => panes.has('board') ? panes.remove('board') : panes.add('board')), mapOf: () => $('#which').value && openMap($('#which').value), boardOf: () => $('#which').value && openMap($('#which').value, null, 'board'), mapRead: () => { const id = sheets[S.mapAt]?.bookId; return id && openBook(id); },
  note: () => S.at === 'read' ? panes.has('memo') ? panes.remove('memo') : panes.add('memo') : openNote(S.at === 'tome' ? tome.id : S.lead), essays: () => S.at === 'read' ? panes.has('essay') ? panes.remove('essay') : panes.add('essay') : openEssays(), essayNew: () => { const e = essay.create(S.at === 'read' ? S.book.id : ''); return openEssay(e, { focus: true }); }, essayRead: async () => readMds(await pickFile('.md,.markdown,text/markdown,text/plain')),
  duelMore: () => menu($('#duelMore'), [['所有对勘', () => openDuels()], ['变成文章', () => { const l = duel.blocks(); if (!l.length) return toast('还没有句子'); const e = essay.create('', { doc: fromBlocks(titleOfDuel(duel.d), l) }); keepEssay(e); openEssay(e.id); }], null, ['删掉', () => dropDuel()]]),
  tongue: () => setLook({ lang: S.set.lang === 'en' ? 'zh' : 'en' }), aiDesk: () => aiDesk.open(), wrLink: () => wrLogin(), go: () => go.open(), more: () => menu($('#moreBtn'), [[keys('找一切 ⌘K'), () => go.open()], null, ['待办', () => window.api.glassShow()], ...(S.books.size ? [['阅读报告', () => cmd.year()]] : []), ...(S.words.size ? [['生词本', () => openWords()]] : []), ['对勘', () => openDuels()], ['豆瓣', () => openDouban()], ['书友', () => cmd.friends()], ['开场', () => menu($('#moreBtn'), dawnActs())], ['字体', () => pickFace('ui')], null, ...(S.hasKey ? [[S.gather ? '停下' : '收齐划线', () => cmd.gather()], ['刷新微信读书', () => cmd.wrSync()]] : []), ['微信读书网页版', () => cmd.wrWeb()], ['微信读书密钥', () => wrKey()], ['AI 调控台', () => cmd.aiDesk()]]),
  barMore: reading(() => menu($('#barMore'), S.reader.web ? [['这本书的页面', () => cmd.tome()], ...(S.hasKey ? [] : [['微信读书密钥', () => wrKey()]]), null, ['卡片', () => panes.has('cards') ? panes.remove('cards') : panes.add('cards'), panes.has('cards')], ...($('#mapBtn').offsetParent ? [] : [['导图', () => cmd.map(), panes.has('map')]]), ...($('#boardBtn').offsetParent ? [] : [['画布', () => cmd.board(), panes.has('board')]]), ['文章', () => cmd.essays(), panes.has('essay')], null, ['时间', () => clock.toggle(), clock.on], ['待办', () => window.api.glassShow()], ['AI 调控台', () => cmd.aiDesk()], ...($('#cellsBtn').offsetParent ? [] : [['分格', () => cmd.cells()]])] : [['在书里找', () => cmd.find()], ...(piles.on ? [['这本书的页面', () => cmd.tome()]] : []), ['书签', () => cmd.bookmark(), $('#ribbon').getAttribute('aria-pressed') === 'true'], ...(S.book.kind === 'pdf' ? [['当论文读', () => paperOn(!S.book.paper?.on), !!S.book.paper?.on]] : []), null, ...($('#mapBtn').offsetParent ? [] : [['导图', () => cmd.map(), panes.has('map')]]), ...($('#boardBtn').offsetParent ? [] : [['画布', () => cmd.board(), panes.has('board')]]), ['文章', () => cmd.essays(), panes.has('essay')], ...(S.book.en ? [['生词本', () => openWords()]] : []), null, ['时间', () => clock.toggle(), clock.on], ['待办', () => window.api.glassShow()], ['共读', () => cmd.club(), club.shown], ['AI 调控台', () => cmd.aiDesk()], ...($('#cellsBtn').offsetParent ? [] : [['分格', () => cmd.cells()]])])),
  // 正在读就开合那一格，不然先到门厅
  club: () => {
    if (club.on) return club.win ? club.win.focus() : S.at === 'read' && club.together ? club.toggle() : club.back();
    openHall();
  },
  // 顶上那几个字：说的是哪一场，点了就到哪一场
  clubGo: () => { const x = club.on ? null : club.hot; return !x ? cmd.club() : x.r.when ? club.meet(x.r) : club.join(x.r); },
  cardsMore: () => menu($('#cardsMore'), [...($('#which').value ? [['导图', () => cmd.mapOf()], ['画布', () => cmd.boardOf()], null] : []), ['导出文字', () => cmd.export()]]),
  dbMore: () => db.menu($('#dbMore')), words: () => openWords(), wordsOut: async () => { const l = words.list(); if (!l.length) return toast('这里没有词'); if (await window.api.exportWords(l.map((w) => w.k))) toast(`${l.length} 个词存好了，在 Anki 里点“导入文件”`); },
  explainCopied, askBook: () => { if (S.at !== 'read' || !S.book) return; if (talk.open && !talk.s.quote) return document.activeElement === talk.input ? talk.close() : talk.input?.focus(); return wholeBook(); },
  paper: reading(() => openPaper(S.book.id)),
  // 并排：旁边放哪一份，先挑下一张标签；已经并排着，就收起旁边那边
  pair: reading(() => { if (pair.on) return foldHalf(1 - pair.i); if (!piles.on) return S.book.kind === 'pdf' ? cmd.moreOne() : toast('书还是一次读一本，PDF 才能并排'); const l = piles.inside().length > 1 ? piles.inside() : piles.ids(); run(beside(l[(l.indexOf(S.book.id) + 1) % l.length])); }),
  takeOut: reading(() => S.book.kind !== 'pdf' ? toast('PDF 才能单独拿出去') : piles.on ? piles.takeOut(S.book.id) : toast('再开一份，才能把这一份拿出去')),
  sync: reading(() => pair.on ? pair.together(!pair.sync) : 0), otherHalf: reading(() => pair.on ? focusHalf(1 - pair.i) : 0),
  // 有标签的时候，⌘W 先关眼前这一份
  shut: () => S.at === 'read' && piles.on ? piles.shut(S.book.id) : window.api.closeWindow(), tabNext: reading(() => piles.step(1)), tabPrev: reading(() => piles.step(-1)), desk: () => piles.on && S.at === 'read' ? piles.spread() : S.at === 'desk' ? piles.resume() : 0, deskAdd: () => piles.more($('#deskAdd')),
  moreOne: reading(() => S.book.kind === 'pdf' ? piles.more(piles.on ? piles.plus : $('#moreOne')) : toast('书还是一次读一本，PDF 才能几份一起开')),
  shelf: () => piles.now && (S.at === 'read' || S.at === 'desk') ? piles.morph(goShelf) : goShelf(), cards: () => openCards(S.book?.id ?? S.wr?.id), add: async () => addBooks(await window.api.pick()),
  hall: () => openHall(), gather, year: () => openYear(), friends: () => { leaveBook(); leaveWeread(); show('friends'); applyLook(); pals.open(); },
  tome: () => { const id = S.book?.id ?? S.wr?.id ?? (S.at === 'map' ? sheets[S.mapAt]?.bookId : S.at === 'essay' ? essay.bookId : S.at === 'shelf' ? leadBook() : S.at === 'desk' ? piles.now?.cur : null); return id ? openTome(id) : toast('先挑一本书'); }, tomeOfMap: () => cmd.tome(), tomeRead: () => openBook(tome.id), tomeMore: () => menu($('#tomeMore'), [...(exOf(tome.id).length ? [[tome.book.journal?.on ? '换回简约' : '摆成手帐', () => tome.dress(!tome.book.journal?.on)], [tome.book.poem ? '看那首诗' : '拼一首诗', () => verse(tome.book)]] : []), ['在豆瓣看', () => db.see(tome.book)], ...restOf(tome.book)]),
  wrWeb: () => openWeread(null),
  wrSync: async () => { toast('正在取书架'); toast(`书架是最新的，${await sync()} 本`); },
  wrMarks: () => S.hasKey ? takeMarks(false) : wrKey(), wrKey, prev: reading(() => S.reader.prev()), next: reading(() => S.reader.next()),
  toc: reading(() => drawer('toc')), find: reading(() => drawer('find')), closeDrawer,
  look: reading(() => { const l = $('#look'), was = l.classList.contains('cells'); l.classList.remove('cells'); l.hidden = !l.hidden && !was; if (!l.hidden) drawLook(); }), cells: reading(() => { const l = $('#look'), was = l.classList.contains('cells'); l.classList.add('cells'); l.hidden = !l.hidden && was; if (!l.hidden) drawCells(); }),
  leapBack: reading(() => { const b = S.back; S.back = null; $('#backBtn').hidden = true; if (b) run(S.reader.go(b.loc)); }),
  bigger: reading(() => setLook({ size: Math.min(34, lookOf().size + 1) })), smaller: reading(() => setLook({ size: Math.max(13, lookOf().size - 1) })),
  bookmark: reading(async () => { const b = S.book, had = (b.bookmarks ?? []).filter((m) => !sameSpot(m.loc, b.loc)); await patch(b, { bookmarks: had.length < (b.bookmarks ?? []).length ? had : [...had, { loc: b.loc, chapter: b.chapter, fraction: b.fraction }].sort((x, y) => x.fraction - y.fraction) }); S.book = S.books.get(b.id); drawRibbon(); }),
  shuffle: () => { S.order = new Map([...S.ex.keys()].map((k) => [k, Math.random()])); if (S.big) shut(true); drawWall(); $('#wall').scrollTop = 0; const l = wallList(); if (l.length) { $('#wall').inert = true; deck.open(l, S.set.way); } },
  export: async () => { const l = wallList(); if (!l.length) return toast('还没有可以导出的'); if (await window.api.exportMd(l.sort((a, b) => a.created - b.created).map((x) => x.id))) toast('存好了'); },
};
// 微信读书的网页里，和正文有关的这些用不上
for (const k of ['toc', 'find', 'bookmark', 'paper', 'pair', 'takeOut', 'sync', 'otherHalf', 'moreOne', 'leapBack', 'bigger', 'smaller']) { const f = cmd[k]; cmd[k] = (...a) => S.at === 'read' && S.reader?.web ? toast('微信读书的书里用不了这个') : f(...a); }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'), t = e.target.closest('[data-tab]'); if (b) run((async () => cmd[b.dataset.do]())()); if (t && t.getAttribute('aria-pressed') !== 'true') drawer(t.dataset.tab); });
window.api.on('command', (c) => { if (!$('#ask').open && !$('#aiDesk').open && (c === 'go' || !$('#go').open)) run((async () => cmd[c]?.())()); });
function deckKey(e) {
  const d = { ArrowDown: 1, ArrowRight: 1, PageDown: 5, ArrowUp: -1, ArrowLeft: -1, PageUp: -5 }[e.key]; if (d) { e.preventDefault(); deck.step(d); return true; }
  if (e.key === 'Escape') { deck.h.close(); return true; } if (e.key === 'Enter' && !e.target.closest?.('button') && deck.now) { e.preventDefault(); expand(deck.now.id, deck.cardOf(deck.now.id)); return true; } return false;
}
function onKey(e) {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || $('#ask').open || $('#aiDesk').open || $('#go').open || $('#plates').open || $('#choose').open || e.target.closest?.('input, textarea, select')) return;
  if (S.at !== 'read') { if (e.key === 'Escape' && !$('#pop').hidden) return hidePop(); if (e.key === 'Escape' && S.at === 'desk') return void piles.resume(); if (e.key === 'Escape' && S.at === 'words' && S.books.has(S.wordsFrom)) return run(openBook(S.wordsFrom)); if (e.key === 'Escape' && S.at === 'paper') { const g = $('#paper .pbig'); if (g) return g.remove(); if (paper.pick) { paper.pick = null; return paper.draw(); } return paper.h.back(); } if (S.big && !talk.open && ['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); return stepBig(e.key === 'ArrowLeft' ? -1 : 1); } if (e.key === 'Escape' && talk.open) talk.close(); else if (e.key === 'Escape' && S.big) shut(); else if (deck.on && !S.big && !talk.open && deckKey(e)) return; else if (e.key === 'Escape' && S.at === 'duel' && duel.word) { duel.word = ''; duel.light(); $('#toast').hidden = true; } else if (e.key === 'Escape' && S.at === 'essay' && !S.home) openEssays(); else if (e.key === 'Escape' && S.at !== 'shelf') goBack(); return; }
  const k = e.key; if (k === 'Escape' && club.esc()) return;
  if (S.marked && !$('#pop').hidden && $('#pop').contains(S.marked.at) && (k === 'Backspace' || k === 'Delete')) { e.preventDefault(); return void S.marked.del(); }
  if (S.sel && (k === 's' || k === 'Enter')) { e.preventDefault(); run(keepSel()); }
  else if (S.sel && k === 'n') { e.preventDefault(); run(keepSel(true)); }
  else if (S.sel && k === 'j') { e.preventDefault(); run(explainSel()); }
  else if (k === 'Escape') { if (!$('#peek').hidden) $('#peek').hidden = true; else if (!$('#note').hidden) $('#note').hidden = true; else if (S.sel || !$('#pop').hidden) { S.sel = null; S.reader?.clear(); hidePop(); } else if (!$('#look').hidden) $('#look').hidden = true; else if (!$('#drawer').hidden) closeDrawer(); else goBack(); }
  else if (e.shiftKey && k.startsWith('Arrow')) return;
  else if (e.target.closest?.('button') && (k === ' ' || k === 'Enter')) return;
  else if (S.set.ruler && S.set.flow === 'page' && S.book?.kind !== 'pdf' && ['ArrowDown', 'ArrowUp'].includes(k)) { e.preventDefault(); ruler.step(k === 'ArrowDown' ? 1 : -1); }
  else if (['ArrowRight', 'PageDown'].includes(k) || k === ' ' && !e.shiftKey) { e.preventDefault(); cmd.next(); }
  else if (['ArrowLeft', 'PageUp'].includes(k) || k === ' ') { e.preventDefault(); cmd.prev(); }
}
document.addEventListener('keydown', onKey);
$('#q').addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
async function onDrop(e) { document.body.classList.remove('over'); const all = [...e.dataTransfer?.files ?? []], mds = all.filter((f) => /\.(md|markdown)$/i.test(f.name)), files = all.filter((f) => !mds.includes(f)).map((f) => window.api.pathOf(f)).filter(Boolean); if (mds.length) run(readMds(mds)); if (files.length) run(window.api.add(files).then(async (r) => await gotFiles(r) || addBooks(r))); }
document.addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('over'); });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('over'); });
document.addEventListener('drop', (e) => { e.preventDefault(); onDrop(e); });

know(() => [...(pals.v?.peers ?? []).map((p) => p.name), ...(club.room?.people ?? []).map((p) => p.name), ...[...S.books.values()].map((b) => b.title), ...[...S.maps.values()].map((m) => m.title), ...(S.reader?.toc ?? []).map((t) => t.label?.trim())]);
const first = await reload(); prune(first.settings.fonts ?? [], CN, EN, ...HANDS); await missing(); keepOres(first.settings.ore); S.kitty = first.settings.kitty ?? []; S.quiet = first.settings.quiet;
Object.assign(S.set, Object.fromEntries(Object.entries(first.settings).filter(([k]) => k in DEFAULTS))); if (first.settings.cols == null && first.settings.spread === false) S.set.cols = 1; S.set.leading = Math.max(1.6, S.set.leading); if (S.set.cat === 'ink') S.set.cat = false; // 从前叫单页的，和已经去掉的那只猫
panes.set(S.set.panes ?? (S.set.rail === false ? 'book' : null), true); if (panes.has('club')) { panes.old = true; panes.remove('club'); } applyLook(); if (!first.settings.quiet && !first.settings.met) { greet(); $('#dawn').remove(); S.hello.done.then(() => window.api.settings({ met: true })); } else if (S.set.dawn && !first.settings.quiet) playDawn($('#dawn')); else $('#dawn').remove(); show('shelf'); drawShelf(); paintArt($('#frSide'), ARTS.bay); gotFriends(await window.api.frView()); S.seenFr = true; club.set(await window.api.clubView()); await db.load(); freshen();
async function openFiles() { const r = await window.api.opened(); if (!r.length) return; S.dawn?.skip(); S.hello?.skip(); if (await gotFiles(r, true)) return; await addBooks(r); const b = r.findLast((x) => x.book)?.book; if (b) await openBook(b.id); }
window.api.on('files', () => run(openFiles()));
// 从玻璃看板过来：直接翻到那本书、那一句
async function fromGlass() { const h = await window.api.glassWhere(); if (!h) return; S.dawn?.skip(); S.hello?.skip(); for (const d of document.querySelectorAll('dialog[open]')) d.close(); if (h.what === 'book') { if (S.at !== 'read' || S.book?.id !== h.id) await openBook(h.id); return; } const x = S.ex.get(h.id); if (x) await jump(x); }
window.api.on('glass:go', () => run(fromGlass())); window.api.on('glass:book', ({ id, ...p }) => { const b = S.books.get(id); if (b) Object.assign(b, p); if (S.at === 'shelf') drawShelf(); if (b && p.finished && !b.signed && !sign.on) toast(`《${b.title}》读完了`, '签个名', () => signBook(b)); });
run(openFiles().then(fromGlass));
window.app = { duel, openDuel, hello, greet, hall, openHall, S, db, note, openNote, applyLook, openDouban, piles, pair, beside, foldHalf, focusHalf, faces, pdfDesk: desk, setCrop, sameLook, gotFiles, poem, verse, lexis, hints, words, openWords, pencil, setLead, paper, openPaper, paperOn, byColumn, deck, ruler, clock, sign, signBook, playDawn, dawn, cat, tome, openTome, panes, club, canvas, board, essay, openEssay, openEssays, readMds, writeInto, tieTo, openMap, pals, beat, openYear, get talk() { return talk; }, talks, moreAi, growTalk, reload, openBook, addBooks, goShelf, openCards, keepSel, cmd, setLook, drawer, ready: true };
