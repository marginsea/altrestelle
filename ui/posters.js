// 三张海报：一年的、一个月的、一本书读完的纪念页。尺寸都按自身宽度算，屏幕上和存出来的图一样
import { ARTS } from './arts.js';
import { say } from './lang.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
export const long = (s) => { const m = Math.round(s / 60), h = Math.floor(m / 60); return h >= 100 ? `${Math.round(m / 60)} 小时` : h ? `${h} 小时${m % 60 ? ` ${m % 60} 分` : ''}` : `${m} 分钟`; };
const cn = (d) => { const [, m, x] = d.split('-'); return `${+m} 月 ${+x} 日`; };
const shell = (cls, art) => { const a = ARTS[art] ?? ARTS.sea, e = make('div', { className: 'poster ' + cls }); e.style.cssText = `--tint:${a.tint};--deep:${a.deep};--line:${a.line};--art:url(${a.url})`; return e; };

function yearPoster(d) {
  const el = shell('year', d.art), grid = make('div', { className: 'months' });
  for (let m = 0; m < 12; m++) {
    const days = make('div', { className: 'days' }), first = (new Date(Date.UTC(d.year, m, 1)).getUTCDay() + 6) % 7, n = new Date(Date.UTC(d.year, m + 1, 0)).getUTCDate();
    for (let i = 1; i <= n; i++) {
      const k = `${d.year}-${String(m + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`, s = d.days[k] || 0;
      const c = make('i', { textContent: i, className: s >= 3600 ? 'much' : s >= 60 ? 'some' : '', title: s ? `${cn(k)}，${long(s)}` : '' });
      if (i === 1) c.style.gridColumnStart = first + 1;
      days.append(c);
    }
    grid.append(make('section', {}, make('h3', { textContent: MONTHS[m] }), days));
  }
  el.append(make('div', { className: 'face' }, make('div', { className: 'art' }), make('b', { className: 'big', textContent: d.year }), grid,
    make('p', { className: 'sum' }, make('span', { className: 'say', textContent: say(`读了 ${d.readDays} 天，${long(d.total)}`) }))));
  return el;
}

function monthPoster(d) {
  const el = shell('month', d.art), grid = make('div', { className: 'days' }), first = (new Date(Date.UTC(d.year, d.month - 1, 1)).getUTCDay() + 6) % 7, n = new Date(Date.UTC(d.year, d.month, 0)).getUTCDate();
  for (let i = 1; i <= n; i++) {
    const k = `${d.year}-${String(d.month).padStart(2, '0')}-${String(i).padStart(2, '0')}`, s = d.days[k] || 0, m = Math.round(s / 60);
    const c = make('i', { className: s >= 3600 ? 'much' : s >= 60 ? 'some' : '', title: s ? `${cn(k)}，${long(s)}` : '' }, make('b', { textContent: i }), s >= 60 && make('small', { textContent: m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : m }) || '');
    if (i === 1) c.style.gridColumnStart = first + 1;
    grid.append(c);
  }
  const books = (d.top ?? []).filter((x) => x.sec >= 60);
  el.append(make('div', { className: 'face' }, make('div', { className: 'art' }), make('header', {}, make('b', { className: 'big', textContent: d.month }), make('h3', {}, MONTHS[d.month - 1], make('em', { textContent: d.year }))),
    make('div', { className: 'week' }, ...'一二三四五六日'.split('').map((t) => make('span', { textContent: t }))), grid, ...(books.length ? [make('div', { className: 'reads' }, ...books.map((x) => make('p', {}, make('span', { textContent: x.title }), make('em', { textContent: long(x.sec) }))))] : []),
    make('p', { className: 'sum' }, make('span', { className: 'say', textContent: say(`读了 ${d.readDays} 天，${long(d.total)}`) }))));
  return el;
}

function donePoster(d) {
  const el = shell('done', d.art), side = make('div', { className: 'when2' });
  const date = (k, t) => { const [y, m, x] = k.split('-'); return make('div', {}, make('small', { textContent: t }), make('b', { textContent: `${+m}.${+x}` }), make('em', { textContent: y })); };
  if (d.start) side.append(date(d.start, '翻开')); if (d.finish) side.append(date(d.finish, '读完'));
  const facts = [d.days && d.sec ? `读了 ${d.days} 天，一共 ${long(d.sec)}` : d.sec ? `一共读了 ${long(d.sec)}` : '', d.longDay && d.longSec >= 600 ? `最久的一天是 ${cn(d.longDay)}，${long(d.longSec)}` : '', d.notes ? `划了 ${d.notes} 句` : ''].filter(Boolean).map(say);
  const body = make('div', { className: 'body' }, make('h2', { textContent: d.title, className: d.title.length > 14 ? 'long' : '' }), make('p', { className: 'by', textContent: d.author }));
  if (side.children.length) body.append(side);
  if (d.quote) body.append(make('q', { textContent: d.quote }));
  body.append(make('p', { className: 'facts' }, ...facts.map((t) => make('span', { textContent: t }))));
  const cover = make('img', { className: 'jacket', alt: '', src: '/cover/' + d.id, onerror: () => cover.remove() });
  el.append(make('div', { className: 'face' }, make('div', { className: 'art' }), cover, body));
  return el;
}
export const posterOf = (d) => d.id ? donePoster(d) : d.month ? monthPoster(d) : yearPoster(d);
