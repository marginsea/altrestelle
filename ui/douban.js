// 豆瓣的书单：想读、在读、读过，连同自己当年写的那句话。对得上的，也回到书的页面里
import { move } from './motion.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
export const SAY = ['', '很差', '较差', '还行', '推荐', '力荐'], NAMES = { wish: '想读', do: '在读', collect: '读过' };
const bare = (s) => String(s ?? '').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, ''), head = (s) => bare(String(s ?? '').split(/[:：（(【[|]|——| - /)[0]);
const people = (s) => String(s ?? '').toLowerCase().replace(/[[（(【〔][^\]）)】〕]*[\]）)】〕]/g, ' ').split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 1);
// 书名一样，作者又不打架，才算同一本；副标题各写各的，只比前半截
export function matchOf(b, items) {
  const full = bare(b.title), top = head(b.title), who = people(b.author); if (!full) return null; let best = null, score = 0;
  for (const x of items) {
    const n = bare(x.title) === full ? 3 : top.length > 1 && head(x.title) === top ? 2 : 0; if (!n) continue; const pub = people((x.pub ?? '').split('/')[0]), all = bare(x.pub), same = who.some((w) => all.includes(w)); if (who.length && pub.length && !same) continue;
    const s = n * 4 + (same ? 2 : 0) + (x.state === 'collect' ? 1 : 0); if (s > score) { best = x; score = s; }
  } return best;
}
const when = (d) => { const [y, m, dd] = d.split('-'); return `${y} 年 ${+m} 月 ${+dd} 日`; };

export class Douban {
  // h：api、books()、open(b)、cover(b)、toast、run、ask、menu、sync 别的页面跟着变
  constructor(el, h) { this.el = el; this.h = h; this.v = { items: [], id: '' }; this.which = 'wish'; this.q = ''; this.map = null; }
  get on() { return !!this.v.id || this.v.items.length > 0; }
  async load() { this.v = await this.h.api.dbState(); this.map = null; }
  of(b) { return this.v.items.length ? matchOf(b, this.v.items) : null; }
  // 单子里哪些在书架上
  held() { if (this.map) return this.map; const m = this.map = new Map(); for (const b of this.h.books()) { const x = this.of(b); if (x && !m.has(x.sid)) m.set(x.sid, b); } return m; }
  see(b) { const x = this.of(b); return this.h.run(this.h.api.dbSee(x ? { sid: x.sid } : { isbn: b.isbn, q: `${b.title} ${b.author ?? ''}` })); }
  // 书的页面旁边那一小段
  aside(b) { const x = this.of(b); if (!x) return ''; return make('section', { className: 'dbside' }, make('h2', { textContent: '豆瓣' }), make('button', { title: '在豆瓣看这本书', onclick: () => this.see(b) }, make('b', { textContent: SAY[x.star] || NAMES[x.state] }), make('small', { textContent: [SAY[x.star] && NAMES[x.state], x.day && when(x.day)].filter(Boolean).join('，') })), x.note && make('p', { textContent: x.note })); }
  news(m) {
    if (m.now) { this.v.now = m.now; if (this.shown) this.bar(); return; } this.v.now = null;
    this.h.run(this.load().then(() => { if (m.done != null) { this.which = this.v.items.some((x) => x.state === 'wish') ? 'wish' : 'collect'; this.h.toast(`搬好了，一共 ${m.done} 本。以后新标的自己会来`); } else if (m.failed) this.h.toast(m.failed); else if (m.stopped != null) this.h.toast(m.stopped ? `停在这里，搬到了 ${m.stopped} 本，下次接着搬` : '没有登录，什么也没动'); this.h.sync(); if (this.shown) this.draw(true); }));
  }
  get shown() { return !this.el.hidden; }
  bar() {
    const n = this.v.now, b = this.el.querySelector('.dbnow'); if (!b) return; const bare_ = this.v.items.length && !this.v.pics; b.hidden = !n && !this.v.late && !this.v.shut && !bare_ || !this.v.id && !n; if (b.hidden) return;
    b.replaceChildren(...(n ? [make('span', { textContent: n.step === 'login' ? '在旁边那个豆瓣窗口里登录，登好了自己开始搬' : n.step === 'wall' ? '豆瓣要你在那个窗口里点一下，弄好了自己接着搬' : `正在搬${NAMES[n.state]}的，${n.i} / ${n.of}` }), make('button', { textContent: '停下', onclick: () => this.h.run(this.h.api.dbStop()) })] : bare_ ? [make('span', { textContent: '封面还没有搬过来' }), make('button', { textContent: '搬封面', onclick: () => this.go() })] : [make('span', { textContent: this.v.late ? '有一阵没打开，中间可能漏了几本' : '你的豆瓣主页没有公开，新标的不会自己来' }), make('button', { textContent: '再搬一次', onclick: () => this.go() })]));
  }
  go() { return this.h.run(this.h.api.dbStart()); }
  menu(at) { this.h.menu(at, [...(this.v.id ? [['再搬一次', () => this.go()]] : [['登录豆瓣', () => this.go()]]), ...(this.v.id ? [['断开', () => this.h.run(this.h.api.dbOff().then(() => this.load()).then(() => { this.draw(); this.h.toast('断开了，搬来的书单还在'); }))]] : [])]); }
  draw(lively) {
    const box = this.el.querySelector('#dbList'), tabs = this.el.querySelector('.wtabs'), all = this.v.items; this.el.classList.toggle('none', !all.length); this.el.querySelector('input').hidden = !all.length; this.el.querySelector('[data-do=dbMore]').hidden = !this.on; this.bar();
    if (!all.length) { tabs.replaceChildren(); return box.replaceChildren(make('div', { className: 'dbhi' }, make('h1', { textContent: '把豆瓣上的书搬过来' }), make('button', { className: 'solid', textContent: '登录豆瓣', disabled: !!this.v.now, onclick: () => this.go() }))); }
    tabs.replaceChildren(...Object.entries(NAMES).map(([k, t]) => { const b = make('button', { textContent: `${t} ${all.filter((x) => x.state === k).length}`, onclick: () => { this.which = k; this.draw(true); box.scrollTop = 0; } }); b.setAttribute('aria-pressed', this.which === k); return b; }));
    const q = this.q.trim().toLowerCase(), held = this.held(), list = all.filter((x) => (q || x.state === this.which) && (!q || `${x.title}${x.pub}${x.note}${x.tags}`.toLowerCase().includes(q))).sort((a, b) => a.day < b.day ? 1 : -1), years = new Map(); for (const x of list) { const y = x.day.slice(0, 4) || '早先'; years.has(y) ? years.get(y).push(x) : years.set(y, [x]); }
    if (!list.length) return box.replaceChildren(make('p', { className: 'hint', textContent: q ? '没有找到' : '这一栏是空的' }));
    box.replaceChildren(...[...years].map(([y, l]) => make('section', {}, make('header', {}, make('b', { textContent: y }), make('small', { textContent: `${l.length} 本` })), make('div', {}, ...l.map((x) => {
      const b = held.get(x.sid), by = x.pub.split('/')[0].trim(), go = make('button', { className: 'dbt', title: b ? '翻开' : '在豆瓣看', onclick: () => b ? this.h.open(b) : this.h.run(this.h.api.dbSee({ sid: x.sid })) }, this.h.cover({ id: 'db' + x.sid, title: x.title, author: by, cover: x.pic }), make('strong', { textContent: x.title }), make('span', { textContent: by }));
      const e = make('article', { className: x.note ? 'said' : '' }, go, make('small', { className: 'dbs', textContent: [SAY[x.star], q && NAMES[x.state], b && '在书架上'].filter(Boolean).join('　') }), x.note && make('p', { textContent: x.note })); if (b) e.append(make('button', { className: 'dbsee', textContent: '在豆瓣看', onclick: () => this.h.run(this.h.api.dbSee({ sid: x.sid })) })); return e;
    })))));
    if (lively) [...box.querySelectorAll('article')].slice(0, 16).forEach((e, i) => move(e, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 300, { delay: i * 18, fill: 'backwards' }));
  }
}
