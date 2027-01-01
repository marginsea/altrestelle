// 生词本：查过的词，连同书里那一句。按哪天查的排，大的是日子
import { say } from './lexis.js';
import { move } from './motion.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export class Words {
  constructor(el, h) { this.el = el; this.h = h; this.which = 'new'; this.veil = false; this.book = ''; this.q = ''; }
  list() { const q = this.q.trim().toLowerCase(); return [...this.h.words().values()].filter((w) => (this.which === 'all' || !!w.known === (this.which === 'known')) && (!this.book || w.spots.some((s) => s.bookId === this.book)) && (!q || [w.w, w.t, ...w.spots.map((s) => s.a + s.w + s.b)].join(' ').toLowerCase().includes(q))).sort((a, b) => b.at - a.at); }
  draw(lively) {
    const h = this.h, all = [...h.words().values()], pick = this.el.querySelector('select'), books = new Map(all.flatMap((w) => w.spots.map((s) => [s.bookId, s.title]))); if (!books.has(this.book)) this.book = '';
    pick.replaceChildren(make('option', { value: '', textContent: '所有的书' }), ...[...books].map(([id, t]) => make('option', { value: id, textContent: t }))); pick.value = this.book; pick.hidden = books.size < 2;
    const n = all.filter((w) => !w.known).length, tabs = [['new', `还在记 ${n}`], ['known', `认识了 ${all.length - n}`], ['all', '全部']].map(([k, t]) => { const b = make('button', { textContent: t, onclick: () => { this.which = k; this.draw(true); } }); b.setAttribute('aria-pressed', this.which === k); return b; });
    const veil = make('button', { textContent: '遮住意思', title: '先自己想，点一下词再看', onclick: () => { this.veil = !this.veil; this.draw(); } }); veil.setAttribute('aria-pressed', this.veil);
    this.el.querySelector('.wtabs').replaceChildren(...(all.length ? [...tabs, veil] : [])); const box = this.el.querySelector('#wordList'), list = this.list(), top = box.scrollTop; box.classList.toggle('veiled', this.veil);
    if (!list.length) return box.replaceChildren(make('p', { className: 'hint', textContent: all.length ? this.q || this.book ? '没有找到' : this.which === 'known' ? '还没有标过“认识了”的词' : '都认识了' : '还没有查过的词' }));
    const days = new Map(); for (const w of list) { const d = new Date(w.at), k = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; days.has(k) ? days.get(k).l.push(w) : days.set(k, { d, l: [w] }); }
    box.replaceChildren(...[...days.values()].map(({ d, l }) => make('section', {}, make('header', {}, make('b', { textContent: d.getDate() }), make('i', { textContent: MON[d.getMonth()] }), make('small', { textContent: `${WEEK[d.getDay()]}　${l.length} 个词` })), make('div', { className: 'wall' }, ...l.map((w) => this.#one(w)))))); box.scrollTop = lively ? 0 : top;
    if (lively) [...box.querySelectorAll('.word')].slice(0, 18).forEach((e, i) => move(e, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 300, { delay: i * 18, fill: 'backwards' }));
  }
  #one(w) {
    const h = this.h, s = w.spots[0], e = make('article', { className: 'word' }); e.dataset.k = w.k; const later = () => { e.classList.add('gone'); setTimeout(() => this.draw(), 260); };
    e.append(make('header', {}, make('button', { className: 'w', textContent: w.w, title: '听一遍', onclick: () => { say(w.w, h.quiet()); e.classList.add('open'); } }), w.phon ? make('span', { className: 'phon', textContent: `/${w.phon}/` }) : null), make('p', { className: 'mean', textContent: w.t, onclick: () => e.classList.toggle('open') }));
    if (s) e.append(make('blockquote', {}, s.a, make('mark', { textContent: s.w }), s.b), make('small', { textContent: `《${s.title}》${w.spots.length > 1 ? `　又见过 ${w.spots.length - 1} 次` : ''}` }));
    e.append(make('footer', {}, s && h.has(s.bookId) ? make('button', { textContent: '回到书里', onclick: () => h.go(s) }) : null, make('button', { textContent: w.known ? '还得记' : '认识了', onclick: () => h.run(h.know(w.k, !w.known).then(later)) }), make('button', { textContent: '去掉', onclick: () => h.run(h.drop(w.k).then(later)) }))); return e;
  }
}
