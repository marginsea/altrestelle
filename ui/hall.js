// 共读的门厅：左边是我的房间，挑本书自己先进去；右边是别人开着的、约好的
import { sayWhen } from './club-date.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const btn = (t, f, cls = '') => make('button', { textContent: t, className: cls, onclick: f });

export class Hall {
  // hooks: books() 能一起读的，最近的在前；cover(书)，paint(格子, 书)，club，run，card() 我的名片，add() 加一本书，pals()
  constructor(side, list, hooks) { this.side = side; this.list = list; this.h = hooks; this.on = false; this.cam = this.mic = false; }
  open(id) { this.on = true; if (id) this.id = id; this.draw(); }
  close() { this.on = false; }
  get book() { const l = this.h.books(); return l.find((b) => b.id === this.id) ?? l[0]; }
  draw() { if (this.on) { this.mine(); this.others(); } }
  mine() {
    const { h } = this, { club } = h, b = club.on ? { ...club.room.book, ...h.books().find((x) => x.id === club.room.book.id) } : this.book, go = (f) => () => h.run(f());
    h.paint(this.side.parentElement, b); if (!b) return this.side.replaceChildren(make('h1', { textContent: '挑一本书一起读' }), make('div', { className: 'low' }, make('div', { className: 'acts' }, btn('加书', () => h.add(), 'solid'))));
    const top = [make('h1', { textContent: b.title }), make('p', { className: 'by', textContent: b.author ?? '' })];
    if (club.on) { const n = club.here().map((p) => p.name); return this.side.replaceChildren(...top, make('p', { className: 'inroom', textContent: n.length ? `你和${n.join('、')}在里面` : '你一个人在里面' }), make('div', { className: 'low' }, make('div', { className: 'acts' }, btn('离开', go(() => club.leave())), btn('回去', () => club.back(), 'solid')))); }
    const pick = make('div', { className: 'hpick', ariaLabel: '换一本' }, ...h.books().slice(0, 8).map((x) => { const e = make('button', { title: x.title, ariaLabel: x.title, onclick: () => { this.id = x.id; this.draw(); } }, h.cover(x)); e.setAttribute('aria-pressed', x.id === b.id); return e; }));
    const sw = (k, t) => { const e = btn(t, () => { this[k] = !this[k]; e.setAttribute('aria-pressed', this[k]); e.textContent = `${t.slice(0, -1)}${this[k] ? '开' : '关'}`; }); e.textContent = `${t.slice(0, -1)}${this[k] ? '开' : '关'}`; e.setAttribute('aria-pressed', this[k]); return e; };
    this.side.replaceChildren(...top, pick, make('div', { className: 'low' }, make('div', { className: 'hsw' }, sw('cam', '摄像头关'), sw('mic', '麦克风关')), make('div', { className: 'acts' }, btn('约个时间', go(() => club.start(b))), btn('进房间', go(() => club.openRoom(b, this)), 'solid'))));
  }
  others() {
    const { h } = this, { club } = h, l = club.invites.toSorted((a, b) => (a.when ?? 0) - (b.when ?? 0));
    this.list.replaceChildren(...l.map((r) => {
      const go = () => h.run(r.when ? club.meet(r) : club.join(r)), n = r.go ? Object.values(r.go).filter((g) => g.go === 'yes').length + 1 : r.people.length;
      return make('article', { className: 'room' }, make('div', { className: 'gbook' }, h.cover({ ...r.book, ...h.books().find((b) => b.id === r.book.id) })), make('div', {}, make('small', { textContent: r.off ? '取消了' : r.when ? sayWhen(r.when) : r.mine ? '你开的，还没散' : `${r.hostName}正在读` }), make('h2', { textContent: r.book.title }), make('p', { textContent: [`${r.mine ? '你' : r.hostName}请的`, `${n} 个人`].join('，') }), r.word && make('p', { className: 'word', textContent: r.word }), btn(r.when ? '看看' : r.mine ? '回去' : '进去', go, 'solid')));
    }), ...(l.length ? [] : [h.card()]));
  }
}
