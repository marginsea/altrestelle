// 玻璃看板的界面：四页——在读、搁着、做完的、句子
import { artOf, artFor, CREDIT } from './arts.js';
import { move } from './motion.js';
import { speak } from './lang.js';
import { stackOf } from './types.js';
const $ = (s) => document.querySelector(s), api = window.api;
const TABS = ['open', 'rest', 'done', 'line'], NONE = { open: '还没有在读的书', rest: '没有搁着的', done: '还没有做完的', line: '还没有划过句子' }, FEW = 3;
let v, c, tab = 'open', to = null, seed = Math.floor(Date.now() / 864e5), busy = false; const just = new Set(), shut = new Set(), wide = new Set(), typed = { do: '', find: '' };
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null && k !== false)); return e; };
const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
const say = (e) => { $('#error').textContent = e?.message ?? ''; };
const run = async (fn) => { try { await fn(); say(); } catch (e) { say(e); } };
const pct = (f) => Math.round((f || 0) * 100);
const when = (t) => { const d = new Date(t), n = new Date(), gap = Math.round((new Date(n).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5); return gap <= 0 ? '今天' : gap === 1 ? '昨天' : gap < 7 ? `${gap} 天前` : `${d.getFullYear() === n.getFullYear() ? '' : `${d.getFullYear()} 年 `}${d.getMonth() + 1} 月 ${d.getDate()} 日`; };
const load = async () => { v = await api.glassView(); speak(v.lang); document.documentElement.style.setProperty('--ui', stackOf(...v.font)); if (tab === 'line') c = await api.glassCards(typed.find, seed); draw(); };
const act = (fn) => () => run(async () => { await fn(); await load(); });
const go = (what, id) => () => run(() => api.glassOpen(what, id));

function row(r) {
  const box = el('input', 'tick'); box.type = 'checkbox'; box.checked = r.done; box.dataset.id = r.id;
  box.onchange = act(() => { if (box.checked) just.add(r.id); else just.delete(r.id); return api.glassMark(r.id, { done: box.checked }); });
  const line = el('div', `row${r.done ? ' done' : ''}`, el('label', '', box, el('span', '', el('u', '', r.text)))); line.dataset.id = r.id;
  if (r.kind === 'ask') { const q = btn('src', r.quote, go('card', r.id)); q.title = '回到书里这一句'; line.append(q); }
  if (tab === 'open' && !r.done) line.append(btn('act', '先放放', act(() => api.glassMark(r.id, { rest: true }))));
  else if (tab === 'rest') line.append(btn('act', '拿回来', act(() => api.glassMark(r.id, { rest: false }))));
  else if (tab === 'done' && r.kind === 'todo') line.append(btn('act', '擦掉', act(() => api.glassDrop(r.id))));
  return line;
}
// 读到哪，纸就撕开到哪，底下露出这本书的画
function strip(b) {
  const s = btn('strip', '', go('book', b.id)), a = artOf(b); s.title = '接着读'; s.style.setProperty('--art', `url(${a.url})`); s.style.setProperty('--at', Math.max(4, Math.min(100, pct(b.fraction))) + '%');
  if (b.fraction != null && b.fraction < .995) s.append(el('i', 'cover'));
  s.append(el('span', 'num', b.fraction == null ? '接着读' : String(pct(b.fraction)), b.fraction == null ? '' : el('small', '', '%'))); if (b.fraction == null || b.fraction > .82) s.classList.add('on-art');
  return s;
}
function group(b, rows, lead) {
  const key = b?.id ?? '', open = !shut.has(key), out = [], name = b?.title ?? '不归哪本书';
  const h = btn('fold', '', () => { if (!shut.delete(key)) shut.add(key); draw(); }); h.innerHTML = '<svg viewBox="0 0 16 16"><path d="M3.5 6L8 10.5 12.5 6"/></svg>'; h.ariaExpanded = String(open); h.ariaLabel = (open ? '收起' : '展开') + name;
  const t = b ? btn('name', b.title, go('book', b.id)) : el('span', 'name', name), acts = el('span', 'acts'); if (b) t.title = '接着读';
  if (b && tab === 'open') { if (b.local) acts.append(btn('', '读完了', act(() => api.glassBook(b.id, { finished: true })))); acts.append(btn('', '搁着', act(() => api.glassBook(b.id, { rest: true })))); }
  if (b?.rest && tab === 'rest') acts.append(btn('', '拿回来', act(() => api.glassBook(b.id, { rest: false }))));
  if (b?.ended && tab === 'done') acts.append(btn('', '还没读完', act(() => api.glassBook(b.id, { finished: false }))));
  const head = el('div', 'head' + (lead ? ' lead' : ''), h, t, acts, b && !lead && tab !== 'done' && b.fraction != null && el('small', 'pc', String(pct(b.fraction)), el('i', '', '%'))); out.push(head);
  if (b) { const bits = tab === 'done' && b.ended ? [`读完，${when(b.ended)}`] : [b.chapter, b.opened && when(b.opened)].filter(Boolean); if (bits.length && (lead || tab !== 'open' || open)) out.push(el('p', 'where', bits.join('，'))); }
  if (lead) out.push(strip(b));
  if (!open) return el('section', '', ...out);
  const cut = tab === 'open' && !wide.has(key) ? rows.slice(0, lead ? FEW + 1 : FEW) : rows; out.push(...cut.map(row));
  if (cut.length < rows.length) out.push(btn('rest', `还有 ${rows.length - cut.length} 条`, () => { wide.add(key); draw(); }));
  return el('section', '', ...out);
}
function shelf() {
  const live = (r) => { const off = v.books.find((b) => b.id === r.bookId)?.rest; return tab === 'open' ? !off && !r.rest && (!r.done || just.has(r.id)) : tab === 'rest' ? !r.done && (r.rest || off) : r.done; };
  const rows = v.rows.filter(live), out = []; if (tab === 'done') rows.sort((a, b) => b.at - a.at); const of = (id) => rows.filter((r) => r.bookId === id);
  const list = v.books.filter((b) => tab === 'open' ? !b.rest && (of(b.id).length || b.now && !b.finished) : tab === 'rest' ? b.rest || of(b.id).length : b.ended || of(b.id).length);
  if (tab === 'done') list.sort((a, b) => Math.max(b.ended, ...of(b.id).map((r) => r.at)) - Math.max(a.ended, ...of(a.id).map((r) => r.at)));
  list.forEach((b, i) => out.push(group(b, of(b.id), tab === 'open' && !i && b.now && !b.finished))); const loose = of(''); if (loose.length) out.push(group(null, loose));
  // 再早翻过的，连着排成一段，像口袋书的目录
  if (tab === 'open' && v.more.length) { const p = el('p', 'run'); for (const b of v.more) { const t = btn('', b.title, go('book', b.id)); if (b.fraction != null) t.append(el('i', '', ` ${pct(b.fraction)}%`)); p.append(t, el('s', '', '/')); } p.lastChild.remove(); out.push(el('section', 'older', el('h2', '', '更早翻过的'), p)); }
  return out;
}
function lines() {
  const out = [];
  if (c?.lead) {
    const x = c.lead, a = artFor(x), pic = el('div', 'pic'); pic.style.backgroundImage = `url(${a.url})`; const cred = (CREDIT[a.id] ?? '').split('\n')[0];
    const q = x.back ? btn('say', x.quote, go('card', x.id)) : el('p', 'say', x.quote); if (x.back) q.title = '回到书里这一句'; if (!/[\u3400-\u9fff]/.test(x.quote)) q.classList.add('latin'); q.style.fontSize = x.quote.length < 24 ? '23px' : x.quote.length < 50 ? '20px' : '17.5px';
    out.push(el('article', 'lead', pic, q, x.note && el('p', 'mine', x.note), el('footer', '', el('span', '', x.title), btn('', '换一句', act(() => { seed = Math.floor(Math.random() * 1e9); }))), cred && el('small', 'cred', cred)));
  }
  for (const x of c?.list ?? []) { const b = el(x.back ? 'button' : 'div', 'slip', el('p', '', x.quote), el('small', '', x.title), el('small', '', when(x.at))); if (x.back) { b.type = 'button'; b.title = '回到书里这一句'; b.onclick = go('card', x.id); } out.push(b); }
  return out;
}
function draw() {
  const list = $('#list'), top = list.scrollTop, held = document.activeElement?.dataset?.id, now = new Date(), min = Math.round(v.secs / 60);
  $('#day').textContent = now.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }); $('#sub').textContent = now.toLocaleDateString('zh-CN', { weekday: 'long' }) + (min ? `，本机的书读了 ${min < 60 ? `${min} 分钟` : `${Math.floor(min / 60)} 小时${min % 60 ? ` ${min % 60} 分` : ''}`}` : '');
  for (const b of document.querySelectorAll('[data-tab]')) { b.ariaSelected = String(b.dataset.tab === tab); b.tabIndex = b.dataset.tab === tab ? 0 : -1; }
  $('#thumb').style.transform = `translateX(${Math.min(2, TABS.indexOf(tab)) * 100}%)`; $('#thumb').style.opacity = tab === 'line' ? 0 : 1;
  const body = tab === 'line' ? lines() : shelf();
  list.replaceChildren(...(body.length ? body : [el('div', 'none', tab === 'line' && typed.find ? '没有找到' : NONE[tab], tab === 'open' && btn('', '打开阅读器', go('')))])); list.scrollTop = top; if (held) list.querySelector(`.tick[data-id="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
  if (to === null || to && !v.pick.some((b) => b.id === to)) to = v.books.find((b) => b.now && !b.rest)?.id ?? '';
  $('#to').replaceChildren(...[...v.pick.map((b) => [b.id, b.title]), ['', '不归哪本书']].map(([id, t]) => new Option(t, id, false, id === to))); $('#who span').textContent = v.pick.find((b) => b.id === to)?.title ?? '不归哪本';
  const find = tab === 'line'; $('#who').hidden = $('.plus').hidden = find; $('#text').placeholder = find ? '找一句话' : '要查的、要想的';
}
async function turn(next) {
  if (next === tab) return; const kind = (t) => t === 'line' ? 'find' : 'do'; typed[kind(tab)] = $('#text').value; $('#text').value = typed[kind(next)]; tab = next; just.clear(); say(); await run(load); $('#list').scrollTop = 0; move($('#list'), [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], 200);
}
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => turn(b.dataset.tab);
$('#to').onchange = () => { to = $('#to').value; draw(); $('#text').focus(); }; $('#main').onclick = go('');
$('#add').onsubmit = async (e) => { e.preventDefault(); const t = $('#text').value.trim(); if (tab === 'line' || busy) return; if (!t) { $('#text').value = ''; return $('#text').focus(); } busy = true; await run(async () => { await api.glassAdd(to, t); $('#text').value = ''; shut.delete(to); if (tab !== 'open') await turn('open'); else await load(); $(`.row`) && [...document.querySelectorAll('.row')].find((r) => r.textContent.startsWith(t))?.scrollIntoView({ block: 'nearest' }); }); busy = false; $('#text').focus(); };
let wait; $('#text').oninput = () => { say(); if (tab !== 'line') return; clearTimeout(wait); wait = setTimeout(() => { typed.find = $('#text').value; run(load); }, 140); };
api.on('glass:show', () => { just.clear(); wide.clear(); run(load); $('#text').focus(); });
addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  if (e.key === 'Escape') return void api.glassHide();
  if ((e.metaKey || e.ctrlKey) && /^[1-4]$/.test(e.key)) { e.preventDefault(); return void turn(TABS[e.key - 1]); }
  if (e.target.role === 'tab' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) turn(TABS[(TABS.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : 3)) % 4]).then(() => $('[aria-selected=true]').focus());
});
await load(); $('#text').focus(); window.ready = true;
