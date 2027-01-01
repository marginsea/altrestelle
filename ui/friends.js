// 书友：左边是人，右边是来往的东西。对方送来的靠左，自己送出的靠右
import { face, plateOf } from './cards.js';
import { ARTS, artFor, artOf } from './arts.js';
import { move } from './motion.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const btn = (t, f, cls = '') => make('button', { textContent: t, className: cls, onclick: f });
const size = (n) => n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
const when = (t) => { const d = new Date(t), n = new Date(), day = `${d.getMonth() + 1} 月 ${d.getDate()} 日`; return d.toDateString() === n.toDateString() ? `今天 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` : d.getFullYear() === n.getFullYear() ? day : `${d.getFullYear()} 年 ${day}`; };

export class Friends {
  // hooks: run, toast, ask, menu, copy, cover(书)，openBook(id)，openCard(卡片)，kept(卡片)，out(链接)，had(书号)
  constructor(side, feed, hooks) { this.side = side; this.feed = feed; this.h = hooks; this.v = { peers: [], items: [], requests: [], name: '', server: '', status: 'off', fresh: 0 }; this.who = null; this.on = false; }
  set(v) { this.v = v; if (this.who && !v.peers.some((p) => p.id === this.who)) this.who = null; if (this.on) this.draw(); }
  open() { this.on = true; this.feed.replaceChildren(); this.feed.scrollTop = 0; this.draw(); }
  draw() { this.people(); this.gifts(); this.seen(); }
  seen() { if (document.hidden) return; const l = this.v.items.filter((i) => i.fresh && (!this.who || i.peer === this.who)).map((i) => i.id); if (l.length) this.h.run(window.api.frRead(l)); }
  people() {
    const { v, h } = this, n = (id) => v.items.filter((i) => i.fresh && i.peer === id).length, list = make('div', { className: 'who' });
    const one = (id, name) => { const e = btn(name, () => { this.who = id; this.feed.scrollTop = 0; this.draw(); }); if (id && n(id)) e.append(make('i', { textContent: n(id) })); e.setAttribute('aria-pressed', this.who === id); return e; };
    if (v.peers.length > 1) list.append(one(null, '所有人')); for (const p of v.peers) list.append(v.peers.length > 1 ? one(p.id, p.name) : make('h1', { textContent: p.name }));
    const asks = v.requests.map((r) => make('div', { className: 'req' }, make('p', {}, make('b', { textContent: r.name }), ' 想和你做书友'), btn('答应', () => h.run(window.api.frAnswer(r.id, true)), 'solid'), btn('不了', () => h.run(window.api.frAnswer(r.id, false)))));
    const p = v.peers.find((x) => x.id === this.who) ?? (v.peers.length === 1 ? v.peers[0] : null), low = make('div', { className: 'low' }), more = btn('更多', () => h.menu(more, [...(p ? [['核对码', () => h.ask({ title: `和${p.name}的核对码`, text: `${p.safety}。和对方那边的一样就对了。`, yes: '知道了' })], ['解除书友', () => this.part(p)]] : []), ['拷贝我的名片', () => this.copyCard()], ['改名片', () => this.setup()], ['换一张名片', () => this.renew()]]));
    if (v.name) low.append(make('small', { textContent: { on: '', joining: '正在连接', off: '没连上，会自己再试' }[v.status] }), make('div', { className: 'acts' }, more, btn('加书友', () => h.run(this.add()), v.peers.length ? '' : 'solid')));
    else low.append(make('div', { className: 'acts' }, btn('加书友', () => h.run(this.add()), 'solid')));
    this.side.replaceChildren(...asks, ...(v.peers.length ? [list] : v.requests.length ? [] : [make('h1', { textContent: '和一个人一起读' })]), low);
  }
  // 我的名片：拷贝了发给谁都行，一直有效
  card() {
    const { v, h } = this; if (!v.name || !v.server) return make('section', { className: 'mycard none' }, make('h2', { textContent: '做一张名片，发给朋友' }), btn('做名片', () => h.run(this.setup()), 'solid'));
    const more = btn('更多', () => h.menu(more, [['改名片', () => this.setup()], ['换一张，旧的作废', () => this.renew()]]));
    const c = make('section', { className: 'mycard' }, make('div', { className: 'art' }), make('div', {}, make('h2', { textContent: v.name }), v.line ? make('p', { textContent: v.line }) : '', make('div', { className: 'acts' }, btn('拷贝名片', () => h.run(this.copyCard()), 'solid'), more)));
    const a = ARTS.lake; for (const k of ['tint', 'deep']) c.style.setProperty('--' + k, a[k]); c.style.setProperty('--art', `url(${a.url})`); return c;
  }
  // room：正在共读时，顺便说一声在读哪本
  async copyCard(room) {
    if ((!this.v.name || !this.v.server) && !await this.setup()) return;
    const c = await window.api.frCard(false, room ? `正在一起读《${room}》，在阅读器里点“加书友”，粘贴这一段就能进来` : ''); this.h.copy(c.text); this.h.toast(c.once ? '拷好了，十分钟内有效，只能用一次' : '拷好了，发给朋友');
  }
  async renew() { if (await this.h.ask({ title: '换一张名片？', text: '以前发出去的就加不了你了，已经是书友的不受影响。', yes: '换掉' })) { await window.api.frCard(true); await this.copyCard(); } }
  gifts() {
    const list = this.v.items.filter((i) => !this.who || i.peer === this.who).slice(0, 200), old = new Map([...this.feed.children].map((e) => [e.dataset.id, e]));
    if (!list.length) { const c = this.card(), k = [this.v.name, this.v.line, this.v.server].join(); if (this.feed.firstChild?.dataset?.card !== k || this.feed.children.length > 1) { c.dataset.card = k; this.feed.replaceChildren(c); } return; }
    const next = list.map((i) => { const k = JSON.stringify({ ...i, fresh: 0 }), e = old.get(i.id); if (e && (e.dataset.k === k || e.contains(document.activeElement) && document.activeElement.matches('input'))) return e; const g = this.gift(i); g.dataset.id = i.id; g.dataset.k = k; if (!e) move(g, [{ opacity: 0, transform: 'translateY(20px)' }, { opacity: 1, transform: 'none' }], 420, { fill: 'backwards' }); return g; });
    if (next.length !== this.feed.children.length || next.some((e, n) => e !== this.feed.children[n])) { const y = this.feed.scrollTop; this.feed.replaceChildren(...next); this.feed.scrollTop = y; }
  }
  gift(i) {
    const { h } = this, mine = i.dir === 'out', b = i.book, acts = make('div', { className: 'do' }), go = (f) => () => h.run(f()), note = (t) => make('span', { textContent: t });
    const thing = i.kind === 'card' ? make('div', { className: 'slip' }, face({ ...i.card, id: i.id, created: i.at })) : make('div', { className: 'gbook' }, h.cover({ id: b.id ?? b.title, title: b.title, art: b.art }));
    if (i.kind === 'card' && !mine) acts.append(i.state === 'done' ? btn('在卡片里看', go(() => h.openCard('fr' + i.id))) : btn('收进卡片', go(async () => { h.kept(await window.api.frKeep(i.id)); h.toast('收进卡片了'); }), 'solid'));
    if (b?.link) acts.append(btn('去微信读书看', () => h.out(b.link), mine ? '' : 'solid'));
    if (b?.size) {
      const how = `${i.got ?? 0}/${i.total}`, have = h.had(b.id);
      if (mine) acts.append(note({ sent: '等对方点收下', going: `正在送 ${how}`, done: '对方收下了', gone: '你这边的书拿走了，没有送成', lost: '没有送到' }[i.state] ?? ''));
      else if (i.state === 'taking') acts.append(note(`正在收 ${how}，对方开着阅读器才会动`));
      else if (have) acts.append(btn('翻开', go(() => h.openBook(b.id)), 'solid'));
      else { if (i.state !== 'offer' && i.state !== 'done') acts.append(note(i.state === 'gone' ? '对方那边没有这本书了' : '没有传好')); acts.append(btn(i.state === 'offer' || i.state === 'done' ? `收下，${size(b.size)}` : '再收一次', go(() => window.api.frWant(i.id)), 'solid')); }
    }
    const say = make('input', { type: 'text', placeholder: '回一句', ariaLabel: '回一句', maxLength: 600, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Escape') say.blur(); if (e.key !== 'Enter' || e.isComposing || !say.value.trim()) return; const t = say.value; say.value = ''; say.blur(); h.run(window.api.frSay(i.id, t).catch((x) => { say.value = t; throw x; })); } });
    acts.append(btn('删掉', go(async () => { if (await h.ask({ title: '删掉这一条来往？', text: `只删你这边的${i.said.length ? '，连同你们说的话' : ''}。`, yes: '删掉' })) await window.api.frForget(i.id); }), 'rm'));
    const text = make('div', { className: 'gtext' }, make('small', { textContent: `${mine ? `送给${i.name}` : `${i.name}送来`}，${when(i.at)}` }));
    if (i.word) text.append(make('p', { className: 'word', textContent: i.word }));
    if (b) text.append(make('p', { textContent: [`《${b.title}》`, b.author].filter(Boolean).join(' ') }));
    if (i.card?.note) text.append(make('p', { className: 'gnote', textContent: i.card.note }));
    for (const s of i.said) text.append(make('p', { className: 'say' }, make('small', { textContent: s.mine ? '你' : i.name }), s.text));
    if (this.v.peers.some((p) => p.id === i.peer)) text.append(say); text.append(acts);
    const el = make('article', { className: 'gift' + (mine ? ' mine' : '') }, thing, text);
    if (b?.size && i.total && ['taking', 'going'].includes(i.state)) { const bar = make('div', { className: 'gbar' }); bar.style.setProperty('--p', (i.got ?? 0) / i.total); thing.append(bar); }
    return el;
  }

  async setup(wrong) {
    let v = { name: this.v.name, line: this.v.line ?? '', server: this.v.server };
    for (;;) {
      const r = await this.h.ask({ title: '我的名片', wrong, text: '', yes: '存下', fields: [{ key: 'name', label: '名字', hint: '书友看到的', value: v.name }, { key: 'line', label: '一句话', hint: '可以不写', value: v.line }, { key: 'server', label: '中转地址', hint: 'wss://', value: v.server }] });
      if (!r) return false; try { await window.api.frSetup(v = r); return true; } catch (e) { wrong = e.message; }
    }
  }
  async add() {
    // 刚拷了别人的名片，就先替人粘好
    const got = await window.api.copied().catch(() => ''), mine = this.v.card && got.includes(this.v.card); let v = { name: this.v.name, text: !mine && /wss?:\/\/[^\s#]+#[0-9A-Za-z]{8,16}/.test(got) ? got.replace(/\s*\n\s*/g, ' ') : '' }, wrong = '';
    for (;;) {
      const r = await this.h.ask({ title: '加书友', wrong, text: '', yes: '加上', extra: ['拷贝我的名片', 'mine'], fields: [...(this.v.name ? [] : [{ key: 'name', label: '你的名字', hint: '书友看到的', value: v.name }]), { key: 'text', label: '对方的名片', hint: '整段粘贴', value: v.text }] });
      if (!r) return; if (r === 'mine') return this.copyCard();
      v = { ...v, ...r }; try { const who = await window.api.frJoin(v); return this.h.toast(`告诉${who}了，等对方答应`); } catch (e) { wrong = e.message; }
    }
  }
  async part(p) { if (await this.h.ask({ title: `和${p.name}解除书友？`, text: '收下的卡片和书都留着。', yes: '解除' })) await window.api.frUnpair(p.id); }
  // 送：挑人，附一句话。只有一个书友就不用挑
  async send({ x, b }) {
    const { v, h } = this; if (!v.peers.length) return this.add();
    const to = new Set(v.peers.length === 1 ? [v.peers[0].id] : []), nodes = []; let note = false;
    if (v.peers.length > 1) nodes.push(make('div', { className: 'pick' }, ...v.peers.map((p) => { const e = make('button', { type: 'button', textContent: p.name, onclick: () => { to.has(p.id) ? to.delete(p.id) : to.add(p.id); e.setAttribute('aria-pressed', to.has(p.id)); } }); e.setAttribute('aria-pressed', false); return e; })));
    const word = make('input', { type: 'text', placeholder: '附一句话', ariaLabel: '附一句话', maxLength: 300, autocomplete: 'off' }); nodes.push(word);
    if (x && (x.note || x.theirs)) { const e = make('button', { type: 'button', textContent: '带上批注', onclick: () => { note = !note; e.setAttribute('aria-pressed', note); } }); e.setAttribute('aria-pressed', false); nodes.push(make('div', { className: 'pick' }, e)); }
    const one = v.peers.length === 1 ? v.peers[0].name : '书友', title = b ? `把《${b.title}》${b.source === 'weread' ? '推荐' : '送'}给${one}` : `把这句送给${one}`;
    if (!await h.ask({ title, text: b ? b.source === 'weread' ? '只送书名和链接。' : '' : x.quote.length > 80 ? x.quote.slice(0, 80) + '…' : x.quote, nodes, yes: b?.source === 'weread' ? '推荐' : '送出' })) return;
    if (!to.size) return h.toast('还没有选书友');
    await window.api.frSend({ to: [...to], excerpt: x?.id, bookId: b?.id, look: x ? { art: artFor(x).id, plate: plateOf(x) } : { art: artOf(b).id }, word: word.value, note }); h.toast(this.v.status === 'on' ? '送出去了' : '记下了，连上就送');
  }
}
