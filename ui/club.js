// 共读：几个书友翻同一本书。有人领读，别人跟着翻；自己翻开就是自己看，点一下又跟回去。
// 能指一句给大家看、说话、在页上画、一起画一张白纸，也能开摄像头和麦克风。
// 人、谈话、按钮都能从格子里拖出来随处摆（club-free.js），拖出窗口就自己成一个小窗，整块也能拿到单独的窗口去
import { keys } from './os.js';
import { ARTS } from './arts.js';
import { Calls } from './club-rtc.js';
import { Ink, HUES } from './club-ink.js';
import { sayWhen, sayTime, sayDay, weekday, whenRows } from './club-date.js';
import { Rec, HUE, dayName, withWhom, colorIn, linesOf } from './club-log.js';
import { Free, WAYS, mini, topOf } from './club-free.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const btn = (t, f, cls = '', more = {}) => make('button', { textContent: t, className: cls, onclick: f, ...more });
// 每人一个颜色、一幅画，按进来的次序分，几边看到的一样
const LOOK = ['dusk', 'sea', 'lake', 'lily', 'plain', 'coral', 'tide', 'dune'].map((a, i) => [HUE[i], a]);
const GONE = 52e3, ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }];
const list = (l) => l.length > 2 ? `${l.slice(0, 2).join('、')}等 ${l.length} 个人` : l.join('和');

export class Club {
  // hooks: run toast ask，book() 开着的书，reader()，books(id)，open(id) 翻开，leap，pane(要不要这一格, 横在下面)，picture(图) 存图片，paned() 这一格在不在，peers() 书友，invite() 加书友，
  // mark(x) unmark(x) had(loc) keep(句子) 摘下来，write(题目, 段落)，bring(书友, 书) 送书，logs{all, read, put} 记录存哪，look2(一份记录) 去看，nav() 顶上的字要重画，look(文档) 纸色，hush() 收起提示，set 存下的设置，quiet
  constructor(host, canvas, layer, hooks) {
    this.host = host; this.faces = new Map(); this.els = new Map(); this.h = hooks; this.v = { me: '', now: null, rooms: [] }; this.reset(); this.box = make('section', { className: 'club' }); host.append(this.box);
    this.ink = new Ink(canvas, document.querySelector('#page'), { reader: () => (this.together || this.old && hooks.book()?.id === this.old.bookId) && hooks.reader(), color: (id) => this.old ? colorIn(this.old, id) : this.color(id), send: (m) => { window.api.clubBeam(m); if (m.k === 'wipe') this.rec?.wiped(m.ids); else if (m.k === 'ink') this.inked(m.id, this.me); }, name: (id) => this.name(id), me: () => this.v.me, stuck: () => hooks.toast('这一页还没排好，等一下再画'), changed: () => this.drawPens(), came: (from, pin) => { if (pin.sheet) this.sheeted(from); } });
    this.free = new Free(layer, { tools: (k) => this.handles(k), changed: () => { this.keepLay(); this.arrange(); }, moved: () => this.ink?.draw(), tap: (k) => { const p = this.who.get(k.slice(5)); if (p && p.id !== this.me) this.goTo(p); }, home: () => (this.win || !hooks.paned() ? null : host.getBoundingClientRect()), back: (k) => this.home(k), out: (k, x, y) => this.popFace(k.slice(5), x, y) });
    addEventListener('keydown', (e) => { if (this.ink.tool && (e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey && !e.target.closest?.('input, textarea')) { e.preventDefault(); e.stopPropagation(); this.ink.back(); } }, true);
    window.api.on('club', (v) => this.set(v)); window.api.on('club:msg', (m) => this.heard(m)); window.api.on('club:re', (m) => { const r = this.v.rooms.find((x) => x.id === m.id); if (r) hooks.heard?.(`${m.name}${m.go === 'yes' ? '来' : '来不了'}，${sayWhen(r.when)}《${r.book.title}》`, r); });
    window.api.on('club:go', (id) => { const r = this.v.rooms.find((x) => x.id === id); if (r && !this.on && !document.querySelector('#ask').open) hooks.run(this.meet(r)); });
    window.api.on('club:off', () => { hooks.toast('共读散了'); this.end(); });
    setInterval(() => { if (this.calls) { this.tidy(); this.save().catch((e) => console.warn('记录没存下来：', e.message)); } }, 5000); addEventListener('pagehide', () => this.save().catch(() => {}));
  }
  reset() { this.who = new Map(); this.items = []; this.lead = { id: '', n: 0 }; this.follow = true; this.done = false; this.seen = new Set(); this.want = null; this.steering = 0; this.guests = null; this.asked = false; this.early = false; this.met = new Set(); this.veil = false; this.paperTold = false; }
  get on() { return !!this.v.now; } get room() { return this.v.rooms.find((r) => r.id === this.v.now); } get me() { return this.v.me; }
  get together() { return this.on && this.room && this.h.book()?.id === this.room.book.id && !!this.h.reader(); }
  get invites() { return this.v.rooms.filter((r) => r.id !== this.v.now); }
  color(id) { const n = this.room?.people.findIndex((p) => p.id === id) ?? 0; return LOOK[Math.max(0, n) % LOOK.length][0]; }
  name(id) { return id === this.me ? '你' : this.room?.people.find((p) => p.id === id)?.name ?? '书友'; }
  here() { return [...this.who.values()].filter((p) => Date.now() - p.seen < GONE); }

  // ---- 自己留记录 ----
  // 每隔几秒把新的存一次，突然断了也只丢最后几秒
  save() { const { rec, room } = this; if (!rec || !room) return Promise.resolve(null); const s = this.together ? this.h.book() : null; if (s) rec.stop(this.me, { loc: s.loc, chapter: s.chapter, frac: s.fraction }); return rec.save(room, [...this.ink.all.values()].filter((x) => x.pts.length)); }
  inked(id, by) { const s = this.ink.all.get(id); if (s) s.chapter ??= (by === this.me ? this.h.book()?.chapter : this.who.get(by)?.chapter) ?? ''; this.rec?.touch(); }
  // 回书里看以前那一场留下的：指过的亮着，画过的在原处。先停在点的那一条，再一处一处往下看
  async recall(r, i) {
    const { h, ink } = this; if (this.on) return h.toast('正在共读，离开以后再看以前的'); this.forget(); if (h.book()?.id !== r.bookId || !h.reader()) await h.open(r.bookId); const at = h.reader(); if (!at || h.book()?.id !== r.bookId) return;
    this.old = r; for (const s of r.inks) if (!s.pin.sheet) ink.all.set(s.id, { ...s, doc: null }); this.oldMarks = r.items.filter((x) => x.k === 'point' && !h.had(x.loc)).map((x) => ({ id: 'club-' + x.id, bookId: r.bookId, quote: x.quote, loc: x.loc, chapter: x.chapter, pen: 'quill', ink: colorIn(r, x.by), club: x.id }));
    for (const m of this.oldMarks) h.mark(m); ink.hook(at); this.spots = linesOf({ ...r, items: r.items.filter((x) => x.k === 'point'), inks: r.inks.filter((s) => !s.pin.sheet) }); await this.visit(Math.max(0, this.spots.findIndex((x) => x.id === i.id)));
  }
  async visit(n) { const s = this.spots[n], r = this.h.reader(); if (!s || !r || !this.old) return; this.spot = n; await (s.k === 'point' ? r.go(s.loc) : this.ink.goto(s)); if (this.old) this.oldBar(); }
  oldBar() {
    const { old: r, spots, spot: n } = this, day = `${dayName(r.start)}，${withWhom({ names: r.people.filter((p) => p.id !== r.me && r.met.includes(p.id)).map((p) => p.name) })}`, b = this.oldEl ??= make('div', { id: 'clubOld', role: 'status' });
    const step = (t, d) => { const e = btn(t, () => this.h.run(this.visit(n + d))); e.disabled = !spots[n + d]; return e; }; b.replaceChildren(make('span', { textContent: day }), ...(spots.length > 1 ? [step('上一处', -1), make('span', { className: 'no', textContent: `${n + 1} / ${spots.length}` }), step('下一处', 1)] : []), btn('看记录', () => { this.forget(); this.h.look2(r); }), btn('收起', () => this.forget())); if (!b.isConnected) document.querySelector('#read').append(b);
  }
  forget() { if (!this.old) return; for (const m of this.oldMarks) this.h.unmark(m); this.old = null; this.oldMarks = []; this.ink.clear(); this.oldEl?.remove(); }

  // ---- 进和出 ----
  set(v) { const was = this.v.now; this.v = v; if (this.on && was === v.now) { this.draw(); } this.h.nav(); }
  async start(b, next) {
    const { h } = this; if (!b) return h.toast('先挑一本书'); if (this.on && !next) { h.toast(`正在共读《${this.room.book.title}》`); return this.back(); } if (b.source !== 'local') return h.toast('微信读书的书没法一起翻，换一本自己的书');
    const peers = h.peers(); if (!peers.length) { h.toast('先加一个书友'); return h.invite(); }
    const last = new Set(next ? this.room.people.map((p) => p.id) : h.set().clubWith ?? []), to = new Set(peers.length === 1 ? [peers[0].id] : peers.filter((p) => last.has(p.id)).map((p) => p.id));
    const pick = make('div', { className: 'pick' }, ...peers.map((p) => { const e = make('button', { type: 'button', textContent: p.name, onclick: () => { to.has(p.id) ? to.delete(p.id) : to.add(p.id); e.setAttribute('aria-pressed', to.has(p.id)); } }); e.setAttribute('aria-pressed', to.has(p.id)); return e; }));
    const word = make('input', { type: 'text', placeholder: '附一句话', ariaLabel: '附一句话', maxLength: 200, autocomplete: 'off' });
    const wk = () => { const d = new Date(this.room.when ?? Date.now()); if (!this.room.when) d.setHours(20, 0, 0, 0); d.setDate(d.getDate() + 7); return +d; }, t = whenRows(next ? { at: wk() } : { now: true }); if (!await h.ask({ title: next ? `下一次，接着读《${b.title}》` : `一起读《${b.title}》`, text: next ? '' : '', nodes: [pick, ...t.nodes, word], yes: next ? '约好' : '开始' })) return;
    if (!to.size) return h.toast('还没有选书友'); h.keepSet({ clubWith: [...to] }); const { when, weekly } = t.get();
    if (when) { const id = await window.api.clubOpen({ to: [...to], bookId: b.id, art: h.art(b), word: word.value, when, weekly }); return h.toast(`约好了，${sayWhen(when)}`, '加到日历', () => h.run(window.api.clubCal(id))); }
    await window.api.clubOpen({ to: [...to], bookId: b.id, art: h.art(b), word: word.value }); this.begin(await window.api.clubView()); this.lead = { id: this.me, n: 1 }; await this.arrive();
  }
  // 自己先进去，再请人
  async openRoom(b, { cam, mic } = {}) {
    const { h } = this; if (this.on) return this.back(); if (!await h.ready()) return;
    await window.api.clubOpen({ to: [], bookId: b.id, art: h.art(b), word: '' }); this.begin(await window.api.clubView()); this.lead = { id: this.me, n: 1 }; await this.arrive(); this.knocks();
    if (cam) await this.media('cam', true); if (mic) await this.media('mic', true);
  }
  // 拿着名片来的人：在房间里就能答应，成了书友马上请进来
  knocks() {
    if (!this.on || !this.room?.mine) return; const { requests, peers } = this.h.friends();
    for (const r of requests) if (!this.items.some((i) => i.knock === r.id && !i.done)) this.note(`${r.name}想进来`, { knock: r.id });
    for (const p of peers) if (this.guests?.delete(p.id) && !this.room.people.some((x) => x.id === p.id)) this.h.run(window.api.clubMore([p.id]));
  }
  // ---- 约好的那一场 ----
  // 现在能进去吗：提前半小时开门
  due(r) { return !!r.when && !r.off && Date.now() > r.when - 30 * 60e3; }
  // 最该让人看见的那一件：开始了的、当场请的、取消的、还没回的、最近的一场
  get hot() {
    const l = this.invites, me = (r) => r.go?.[this.me]?.go, near = (r) => !r.off && Date.now() > r.when - 10 * 60e3 && me(r) !== 'no' && r.been !== r.when, meets = l.filter((r) => r.when).sort((a, b) => a.when - b.when), pick = (kind, r, text) => r && { kind, r, text };
    const a = meets.find(near), b = l.find((r) => !r.when && !r.mine), c = meets.find((r) => r.off), d = meets.find((r) => !r.mine && !r.off && !me(r)), e = meets.find((r) => !r.off && me(r) !== 'no' && !(r.been === r.when && Date.now() > r.when));
    return pick('now', a, a && (Date.now() < a.when ? `${sayTime(a.when)} 共读` : '共读开始了')) || pick('call', b, b && `${b.hostName}请你共读`) || pick('off', c, c && `${c.hostName}取消了一场共读`) || pick('new', d, d && (d.moved ? `${d.hostName}改了共读时间` : `${d.hostName}约你共读`)) || pick('next', e, e && `${sayWhen(e.when)} 共读`) || null;
  }
  // 点开看：谁来、谁来不了，在这儿回话、改时间、进去
  async meet(r) {
    const { h } = this, me = r.go?.[this.me]?.go, due = this.due(r), title = `《${r.book.title}》`, day = sayDay(r.when), at = `${r.weekly ? `每${weekday(r.when)}` : day}${!r.weekly && /日$/.test(day) ? ` ${weekday(r.when)}` : ''} ${sayTime(r.when)}`; if (r.fresh) window.api.clubSeen(r.id);
    if (r.off) { await h.ask({ title: `${r.hostName}取消了这一场`, text: `原来约的是${sayWhen(r.when)}，读${title}。`, yes: '知道了' }); return window.api.clubDrop(r.id); }
    const who = make('div', { className: 'clwho' }, ...r.people.map((p) => {
      const g = r.go?.[p.id], host = p.id === (r.mine ? this.me : r.host), has = host || g?.have, sent = r.mine && h.sent(p.id, r.book.id), row = make('p', {}, make('b', { textContent: p.id === this.me ? '你' : p.name }), make('span', { textContent: host ? '约的人' : g?.go === 'yes' ? '来' : g?.go === 'no' ? '来不了' : '还没回' }));
      if (r.mine && g?.go === 'yes' && !has) row.append(sent ? make('span', { textContent: '书送过去了' }) : btn('还没有书，先送去', (e) => { const b = e.target; b.disabled = true; h.run(h.bring(p.id, r.book.id).then(() => b.replaceWith(make('span', { textContent: '书送过去了' })), (x) => { b.disabled = false; throw x; })); }, '', { type: 'button' })); return row;
    })), cal = me !== 'no' && make('p', { className: 'clcal' }, btn('加到日历', () => { document.querySelector('#ask').close(''); h.run(window.api.clubCal(r.id)); }, '', { type: 'button' }));
    const text = [r.word && `“${r.word}”`, r.weekly && `下一次是${sayWhen(r.when)}。`, !r.mine && !h.books(r.book.id) && ('你还没有这本书。')].filter(Boolean).join(' '), o = { title: r.mine || me ? `${at}，一起读${title}` : `${r.hostName}${r.moved ? '改到' : '约你'}${at}，一起读${title}`, text, nodes: [who, ...(cal ? [cal] : [])] };
    if (r.mine) { const a = await h.ask({ ...o, yes: due ? '进去' : '改时间', extra: [r.weekly ? '以后不办了' : '取消这一场', 'no'] }); if (a === 'no') { if (await h.ask({ title: r.weekly ? '以后都不办了？' : '取消这一场？', text: '会告诉请过的人。', yes: r.weekly ? '不办了' : '取消它' })) await window.api.clubDrop(r.id); return; } if (a) return due ? this.enter(r) : this.alter(r); return; }
    const a = await h.ask({ ...o, yes: due ? '进去' : me === 'yes' ? '知道了' : '来', ...(me === 'no' ? {} : { extra: ['来不了', 'no'] }) }); if (!a) return;
    if (a === 'no') { await window.api.clubAnswer(r.id, 'no'); return h.toast(`告诉${r.hostName}了`); }
    if (me !== 'yes') { await window.api.clubAnswer(r.id, 'yes'); if (!due) return h.toast(`告诉${r.hostName}你来`, '加到日历', () => h.run(window.api.clubCal(r.id))); } if (due) return this.enter(r);
  }
  async alter(r) {
    const { h } = this, t = whenRows({ at: r.when, weekly: r.weekly }), to = new Set(), left = h.peers().filter((p) => !r.people.some((x) => x.id === p.id)), word = make('input', { type: 'text', value: r.word, placeholder: '附一句话', ariaLabel: '附一句话', maxLength: 200, autocomplete: 'off' });
    const pick = left.length && make('div', { className: 'pick' }, make('span', { textContent: '再请' }), ...left.map((p) => { const e = btn(p.name, () => { to.has(p.id) ? to.delete(p.id) : to.add(p.id); e.setAttribute('aria-pressed', to.has(p.id)); }, '', { type: 'button' }); e.setAttribute('aria-pressed', false); return e; }));
    if (!await h.ask({ title: `《${r.book.title}》改到什么时候？`, text: '', nodes: [...t.nodes, ...(pick ? [pick] : []), word], yes: '改好了' })) return; const { when, weekly } = t.get();
    await window.api.clubAlter(r.id, { when, weekly, word: word.value, to: [...to] }); h.toast(when === r.when ? '改好了' : `改到${sayWhen(when)}了`, '加到日历', () => h.run(window.api.clubCal(r.id)));
  }
  async enter(r) {
    if (this.on) return this.h.toast('你已经在共读了，先离开那一边'); await window.api.clubJoin(r.id); this.h.hush(); this.begin(await window.api.clubView()); await this.arrive();
    // 约的人来了，还没有人领读，就由约的人领
    if (r.when && r.mine) setTimeout(() => { if (this.on && this.room?.id === r.id && !this.lead.id) this.take(this.me); }, 1200);
  }
  async join(r) {
    const { h } = this, had = h.books(r.book.id); window.api.clubSeen(r.id);
    const mb = r.book.size ? `（${r.book.size > 1048576 ? (r.book.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(r.book.size / 1024)) + ' KB'}）` : '', text = [r.word && `“${r.word}”`, had ? '' : `会向${r.hostName}要这本书${mb}`].filter(Boolean).join(' ');
    const a = await h.ask({ title: r.mine ? `回到《${r.book.title}》的共读？` : `${r.hostName}请你一起读《${r.book.title}》`, text, yes: had ? '进去' : '进去，要一份书', extra: [r.mine ? '散了吧' : '这次不去', 'no'] });
    if (a === 'no') return window.api.clubDrop(r.id); if (a) return this.enter(r);
  }
  begin(v) {
    this.forget(); this.reset(); this.v = v; this.rec = new Rec(this.room, this.me, this.h.logs); this.fresh = performance.now(); this.calls = new Calls({ send: (to, m) => window.api.clubBeam({ k: 'rtc', to, ...m }), changed: () => { this.tell(); this.draw(); }, ice: () => this.h.quiet() ? [] : ICE }); this.calls.me = this.me; const l = this.h.set().clubLay ?? {}; this.free.set(l.at); delete this.free.at.sheet; this.off = new Set((l.off ?? []).filter((k) => k === 'talk' || k === 'ctl')); this.low2 = !!l.low; this.els.clear();
    this.ears = setInterval(() => this.listen(), 250); this.tell(true); this.h.nav();
  }
  // 人进来了：有书就翻开，面板摆在旁边；没有书就先在小窗里见面
  async arrive() { const { book } = this.room; if (this.h.books(book.id)) { if (this.h.book()?.id !== book.id || !this.h.reader()) await this.h.open(book.id); else this.opened(); if (this.early) { this.early = false; this.unpop(true); } this.veil = false; if (!this.win) this.arrange(true); } else { this.early = true; this.pop(); if (!this.asked && !this.room.mine && this.h.claim(this.room.host, book.id)) { this.asked = true; this.note('书先前就送来了，正在收，收好自己翻开'); } } this.draw(true); }
  back() { return this.win ? this.win.focus() : this.h.run(this.arrive()); }
  async leave() {
    if (!this.on) return; const { room, h } = this, kept = this.save(); await window.api.clubLeave(!this.here().length); this.end();
    const r = await kept.catch((e) => { console.warn(e); h.toast('离开了，可是记录没有存下来：' + e.message); return e; }); if (r instanceof Error) return; if (r && h.books(room.book.id)) h.toast('离开共读了，记录留好了', '看看', () => h.look2(r)); else h.toast('离开共读了');
  }
  end() {
    this.save().catch((e) => console.warn(e)); this.rec = null;
    clearInterval(this.ears); clearTimeout(this.later); this.later = null; this.calls?.close(); this.calls = null; for (const i of this.items) if (i.mark) this.h.unmark(i.mark); this.ink.clear(); this.closeSheet(); for (const id of [...this.faces.keys()]) this.unface(id); this.unpop(true); for (const k of [...this.free.on.keys()]) this.free.hide(k); this.free.el.replaceChildren(); this.els.clear(); this.v = { ...this.v, now: null }; this.reset(); this.box.replaceChildren(); this.h.pane(false); this.h.nav();
  }

  // ---- 我在哪 ----
  state() {
    const b = this.together ? this.h.book() : null; return { sid: this.calls.sid, cam: this.calls.cam, mic: this.calls.mic, have: !!this.h.books(this.room.book.id), done: this.done, with: this.follow && this.lead.id !== this.me && !!this.lead.id, loc: b?.loc ?? null, frac: b?.fraction ?? null, chapter: b?.chapter ?? '', lead: this.lead };
  }
  tell(ask) { if (!this.calls) return; if (ask) { clearTimeout(this.later); this.later = null; return void window.api.clubState(this.state(), true); } this.later ??= setTimeout(() => { this.later = null; if (this.calls) window.api.clubState(this.state()); }, 180); }
  // 书翻开了：别人指过的、画过的重新摆上，再跟到领读的人那里
  opened() { if (this.old && !this.on) { if (this.h.book()?.id !== this.old.bookId) this.forget(); else this.ink.hook(this.h.reader()); return; } if (!this.together) return; this.at = this.h.reader(); this.ink.hook(this.at); for (const i of this.items) if (i.k === 'point') this.mark(i); this.tell(); this.draw(); if (this.follow) this.chase(); }
  moved({ reflow }) {
    if (this.old) return this.ink.draw();
    if (!this.together) return; this.ink.draw(); if (this.at !== this.h.reader()) return; // 还在排第一页
    if (!reflow) { if (!this.steering && this.follow && this.lead.id && this.lead.id !== this.me && !this.beside()) this.follow = false; if (this.done) this.done = false; } this.tell(); this.draw();
  }
  // 领读的人那一处还在眼前，就不算自己翻走了（滚动的消息有时到得晚，不能掐时间）
  beside() { const l = this.who.get(this.lead.id)?.loc, r = this.h.reader(); return !!l && !!(r.sees ? r.sees(l) : r.holds?.(l)); }
  // 跟着领读的人翻。一次只翻一步，路上又翻了就接着赶
  async chase() {
    if (this.steering || !this.together || !this.follow) return; const p = this.who.get(this.lead.id), r = this.h.reader(); if (!p?.loc || this.lead.id === this.me || r !== this.at) return;
    const key = JSON.stringify(p.loc); if (key === this.want) return; this.want = key; if (r.holds?.(p.loc)) return;
    this.steering++; try { await r.go(p.loc); await new Promise((f) => setTimeout(f, 320)); } catch (e) { console.warn(e); } finally { this.steering--; } this.chase();
  }
  take(id) { this.lead = { id, n: this.lead.n + 1 }; this.follow = true; this.want = null; this.tell(); this.draw(); }
  rejoin() { this.follow = true; this.want = null; this.h.leap(); this.tell(); this.draw(); this.chase(); }
  goTo(p) { if (!this.together || !p.loc) return; this.follow = p.id === this.lead.id; this.h.leap(); this.steering++; this.h.run(Promise.resolve(this.h.reader().go(p.loc)).finally(() => setTimeout(() => { this.steering--; }, 320))); this.tell(); this.draw(); }

  // ---- 别人说的 ----
  heard(m) {
    if (!this.on || !this.calls) return; const { from } = m;
    if (m.k === 'here') {
      const old = this.who.get(from), back = old && Date.now() - old.seen < GONE; this.rec?.stop(from, m); this.who.set(from, { ...m, id: from, name: this.name(from), seen: Date.now(), loud: old?.loud });
      if (!back) { this.note(`${this.name(from)}${this.met.has(from) ? '回来了' : '来了'}`); this.met.add(from); this.rec?.came(from); }
      // 领读的人已经走了，别人还没听说，就别再认回来
      if (m.lead && (!m.lead.id || m.lead.id === this.me || this.who.has(m.lead.id)) && (m.lead.n > this.lead.n || m.lead.n === this.lead.n && m.lead.id > this.lead.id)) { const was = this.lead.id; this.lead = m.lead; if (was !== m.lead.id) { this.follow = true; this.want = null; if (was && this.met.size) this.note(m.lead.id ? `${this.name(m.lead.id)}来领读` : '现在各翻各的'); } }
      if (m.ask) { this.tell(); // 新来的人，由在场号最小的那一个把前面的给他补上
        if (![...this.here()].some((p) => p.id !== from && p.id < this.me)) { const items = this.items.filter((i) => i.k !== 'note').slice(-80).map(({ k, id, by, at, text, quote, loc, chapter }) => ({ k, id, by, at, text, quote, loc, chapter })), inks = this.ink.past(); if (items.length) window.api.clubBeam({ k: 'past', to: from, items, inks: [] }); if (inks.length) window.api.clubBeam({ k: 'past', to: from, items: [], inks }); } }
      if (from === this.room.host && !this.h.books(this.room.book.id) && !this.asked) { this.asked = true; window.api.clubBeam({ k: 'need' }); this.note(`向${this.name(from)}要书了，送到了会自己翻开`); }
      this.calls.sync(this.here()); if (from === this.lead.id) this.chase(); this.draw(); if (!back) this.h.nav();
    } else if (m.k === 'bye') this.lost([from], '走了');
    else if (m.k === 'say' || m.k === 'point') { this.add({ ...m, by: from, at: Date.now() }); if (m.k === 'say') this.bubble(from, m.text); }
    else if (m.k === 'ink') { this.ink.heard(from, m); this.inked(m.id, from); } else if (m.k === 'wipe') { const ids = m.ids.filter((i) => this.ink.all.get(i)?.by === from); this.ink.wiped(from, m.ids); if (ids.length) this.rec?.wiped(ids); } else if (m.k === 'dot') this.ink.pointed(from, m); else if (m.k === 'rtc') this.calls.heard(from, m);
    // 补看只在刚进来那一会儿认
    else if (m.k === 'past') { if (performance.now() - this.fresh > 15e3) return; const rest = this.items.filter((i) => i.k === 'note'); for (const i of m.items) this.add(i, true); this.items = [...this.items.filter((i) => i.k !== 'note'), ...rest]; for (const i of m.inks) { this.ink.heard(i.by, i); this.inked(i.id, i.by); } this.drawTalk(); }
    else if (m.k === 'need' && this.room.mine) { if (!this.items.some((i) => i.need === from)) this.note(`${this.name(from)}还没有这本书`, { need: from }); }
  }
  lost(ids, how) { for (const id of ids) { if (this.who.delete(id)) this.note(this.name(id) + how); if (this.lead.id === id) this.lead = { id: '', n: this.lead.n }; } this.calls.sync(this.here()); this.draw(); this.h.nav(); }
  tidy() { const l = [...this.who.values()].filter((p) => Date.now() - p.seen >= GONE).map((p) => p.id); if (l.length) this.lost(l, '断开了'); }
  async listen() { if (!this.calls?.links.size) return; const l = await this.calls.loud(); for (const e of this.els.values()) e.classList.toggle('loud', l.has(e.dataset.id)); }

  // ---- 指和说 ----
  note(text, more = {}) { this.items.push({ k: 'note', id: crypto.randomUUID(), text, at: Date.now(), ...more }); this.drawTalk(); }
  add(i, quiet) { if (this.seen.has(i.id)) return; this.seen.add(i.id); this.rec?.add(i, i.by === this.me ? this.together ? this.h.book().chapter : '' : this.who.get(i.by)?.chapter); if (this.items.length > 600) this.items.splice(0, 100); this.items.push(i); if (i.k === 'point') this.mark(i); if (!quiet) { this.drawTalk(); this.h.nav(); } }
  mark(i) { if (!this.together || this.h.had(i.loc)) return; i.mark = { id: 'club-' + i.id, bookId: this.room.book.id, quote: i.quote, loc: i.loc, chapter: i.chapter, pen: 'quill', ink: this.color(i.by), club: i.id }; this.h.mark(i.mark); }
  point(sel) { const { near: _n, ...s } = sel, m = { k: 'point', id: crypto.randomUUID(), quote: s.quote.slice(0, 800), loc: s.loc, chapter: s.chapter }; window.api.clubBeam(m); this.add({ ...m, sel: s, by: this.me, at: Date.now() }); }
  say(text) { text = text.trim(); if (!text) return; const m = { k: 'say', id: crypto.randomUUID(), text: text.slice(0, 600) }; window.api.clubBeam(m); this.low = true; this.add({ ...m, by: this.me, at: Date.now() }); }
  item(id) { return this.items.find((i) => i.id === id); }
  keep(i) { return this.h.keep({ quote: i.quote, loc: i.loc, chapter: i.chapter, before: i.sel?.before ?? '', after: i.sel?.after ?? '' }); }
  // items 是说的和指的；写在页上的字也算一句
  write(items, room, when = Date.now()) {
    const d = new Date(when), out = [{ k: 'p', text: `${d.getMonth() + 1} 月 ${d.getDate()} 日，和${room.people.filter((p) => p.id !== this.me).map((p) => p.name).join('、')}一起读。` }]; let ch = null;
    for (const i of items) { if (i.k === 'point') { if (i.chapter && i.chapter !== ch) out.push({ k: 'h', text: ch = i.chapter }); out.push({ k: 'q', text: i.quote }, { k: 'p', text: `${this.nameIn(room, i.by)}指的` }); } else if (i.k === 'say' || i.k === 'word') out.push({ k: 'p', text: `${this.nameIn(room, i.by)}${i.k === 'word' ? '写在页上' : ''}：${i.text}` }); }
    this.h.write(room.book.id, `共读《${room.book.title}》`, out);
  }
  nameIn(room, id) { return id === this.me ? '我' : room.people.find((p) => p.id === id)?.name ?? '书友'; }

  // ---- 画面 ----
  async media(kind, on, id) {
    if (this.busy) return; this.busy = true;
    try { if (on) await window.api.clubMedia(kind); await this.calls?.turn(kind, on, id); }
    catch (e) { const n = kind === 'cam' ? '摄像头' : '麦克风'; this.h.toast(e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? `没有找到${n}` : e.name === 'NotReadableError' ? `${n}正被别的软件占着` : e.name === 'NotAllowedError' ? `没有拿到${n}的许可` : e.message); }
    finally { this.busy = false; this.draw(); this.h.nav(); }
  }
  async devices() { const l = await navigator.mediaDevices.enumerateDevices(), of = (k) => l.filter((d) => d.kind === k && d.deviceId && d.label && !['default', 'communications'].includes(d.deviceId)); return { cam: of('videoinput'), mic: of('audioinput') }; }

  // ---- 新窗口 ----
  pop() {
    if (this.win && !this.win.closed) return this.win.focus(); const w = this.win = window.open('/ui/club.html', 'club', 'width=340,height=640'); if (!w) return void (this.win = null);
    // 这一块原样搬过去，还是同一个，画面和声音不断
    const put = () => { if (this.win !== w || w.document.querySelector('.club')) return; for (const k of [...this.free.on.keys()]) if (k !== 'pens' && k !== 'sheet') this.free.hide(k); this.h.pane(false); w.document.body.append(w.document.adoptNode(this.box)); this.h.look(w.document); w.document.title = `共读《${this.room?.book.title ?? ''}》`; w.addEventListener('pagehide', () => this.unpop()); w.addEventListener('resize', () => this.sink()); w.document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.ink.tool) this.draws(null); }); this.draw(true); this.h.nav(); };
    w.addEventListener('load', put);
  }
  unpop(shut) { const w = this.win; if (!w) return; this.win = null; this.host.append(document.adoptNode(this.box)); try { w.close(); } catch { /* 已经关了 */ } if (!shut && this.on) { this.draw(true); if (this.together) this.arrange(true); this.h.nav(); } }
  // 一张脸单独一个小窗：哪都能放，别的软件上面也行
  popFace(id, x, y) {
    if (this.faces.has(id)) return this.faces.get(id).focus(); const e = this.els.get(id), r = this.free.rect('seat:' + id) ?? { w: 200, h: 150 }; if (!e) return;
    const w = window.open('/ui/club.html', 'clubface-' + id, `width=${Math.round(r.w)},height=${Math.round(r.h)}${x == null ? '' : `,left=${Math.round(x)},top=${Math.round(y)}`}`); if (!w) return; this.faces.set(id, w);
    w.addEventListener('load', () => { if (this.faces.get(id) !== w) return; this.free.hide('seat:' + id); w.document.documentElement.classList.add('face'); this.h.look(w.document); w.document.title = this.name(id); w.document.body.append(w.document.adoptNode(e)); w.addEventListener('pagehide', () => this.unface(id)); this.draw(); this.arrange(); });
  }
  unface(id) { const w = this.faces.get(id), e = this.els.get(id); if (!w) return; this.faces.delete(id); if (e) document.adoptNode(e); try { w.close(); } catch { /* 已经关了 */ } if (this.on) { this.drawSeats(); this.arrange(); } }

  // ---- 随处摆 ----
  floats(k) { return !this.win && this.free.has(k); }
  get talks() { return !!this.win || !this.veil && document.body.dataset.at === 'read' && !this.off.has('talk') && (this.free.has('talk') || this.h.paned()); }
  keepLay() { const at = { ...this.free.at }; delete at.sheet; this.h.keepSet({ clubLay: { at, off: [...this.off], low: this.low2 } }); }
  // 每一块回到该在的地方：框里、格子里，或者先不摆。全拿出去了，格子就让给书
  arrange(open) {
    if (!this.on || !this.ctl) return; const { free, box } = this, here = !this.veil;
    for (const [k, e] of [['ctl', this.ctl], ['talk', this.words]]) { if (this.off.has(k) && !this.win) { free.hide(k); e.remove(); } else if (this.floats(k)) free.mount(k, e); else { if (e.parentElement !== box) box.append(e); free.hide(k); } }
    if (this.words.parentElement === box) box.append(this.words); this.drawSeats(); this.sink(); box.classList.toggle('short', !this.words.isConnected || this.words.parentElement !== box);
    if (!this.win) { const any = here && box.childElementCount > 1 || here && this.seats.childElementCount > 0; if (!any) this.h.pane(false); else if (open || this.had !== any) this.h.pane(true, this.low2); this.had = any; }
    free.el.classList.toggle('veil', this.veil); if (this.talks) for (const b of free.el.querySelectorAll('.cfbub')) b.remove(); this.drawPens();
  }
  home(k) { if (k === 'sheet') return this.closeSheet(); if (k.startsWith('seat:') && this.faces.has(k.slice(5))) this.unface(k.slice(5)); this.free.drop(k); this.off.delete(k); this.keepLay(); this.arrange(true); }
  toggle() { if (this.win) return this.win.focus(); if (!this.veil && this.off.has('ctl')) { this.off.delete('ctl'); this.free.put('ctl', this.free.spot(300, 96)); this.keepLay(); return this.arrange(); } if (!this.veil && this.box.childElementCount > 0 && !this.h.paned() && this.docked) return this.arrange(true); this.veil = !this.veil; this.arrange(true); this.h.nav(); }
  get docked() { return this.ctl?.parentElement === this.box || this.words?.parentElement === this.box || !!this.seats?.childElementCount; }
  get shown() { return !!this.win || !this.veil && document.body.dataset.at === 'read' && (this.h.paned() || this.free.on.size > 0); }
  way(w) {
    const ids = [this.me, ...this.here().map((p) => p.id)], saved = typeof w !== 'function', o = saved ? w : w(ids, innerWidth, innerHeight), { off = [], low = false } = o, had = this.free.has('sheet'); if (this.win) this.unpop(true); for (const id of [...this.faces.keys()]) this.unface(id);
    this.free.el.classList.add('glide'); setTimeout(() => this.free.el.classList.remove('glide'), 500); this.off = new Set(off); this.low2 = low; const keep = had && this.free.at.sheet; this.free.at = {}; if (keep) this.free.at.sheet = keep;
    if (saved) this.free.set({ ...o.at, ...(keep ? { sheet: keep } : {}) }); else for (const [k, r] of Object.entries(o)) if (r?.w && k !== 'sheet') this.free.put(k, r, r.round ? { round: true } : {});
    this.veil = false; this.h.pane(false); this.keepLay(); this.arrange(true); if (!saved && o.sheet) this.openSheet(o.sheet);
  }
  handles(k) {
    if (k === 'pens' || k === 'sheet') return []; const id = k.slice(5), f = this.free;
    return k.startsWith('seat:') ? [btn(f.at[k]?.round ? '方的' : '圆的', () => { f.turn(k); this.arrange(); }), btn('单独开窗', () => this.popFace(id)), btn('收回', () => this.home(k))] : [...(k === 'talk' ? [btn('先不看', () => { f.drop('talk'); this.off.add('talk'); this.keepLay(); this.arrange(); })] : []), btn('收回', () => this.home(k))];
  }
  // 谈话没摆出来的时候，话在说的人旁边冒一下
  bubble(id, text, act) {
    if (this.talks || this.veil || document.body.dataset.at !== 'read' || this.win) return; const s = this.els.get(id)?.getBoundingClientRect(), e = make(act ? 'button' : 'div', { className: 'cfbub', textContent: act ? text : `${this.name(id)}：${text}`.slice(0, 160), onclick: act ?? null }); e.style.setProperty('--c', this.color(id)); this.free.el.append(e); const r = e.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    const x = s?.width ? s.left + s.width / 2 - r.width / 2 : W / 2 - r.width / 2, y = s?.width ? s.top - r.height - 10 > topOf() + 8 ? s.top - r.height - 10 : s.bottom + 10 : H - r.height - 70; let q = Math.max(54, Math.min(H - r.height - 12, y)); for (const o of this.free.el.querySelectorAll('.cfbub')) if (o !== e) { const b = o.getBoundingClientRect(); if (Math.abs(b.left - x) < r.width && q < b.bottom + 6 && q + r.height > b.top - 6) q = b.top - r.height - 8; }
    e.style.left = Math.max(12, Math.min(W - r.width - 12, x)) + 'px'; e.style.top = Math.max(topOf() + 8, q) + 'px'; setTimeout(() => { e.classList.add('gone'); setTimeout(() => e.remove(), 400); }, act ? 12e3 : 3500 + text.length * 90);
  }

  // ---- 白纸 ----
  openSheet(at) {
    if (!this.on) return; const { free, ink } = this; if (!this.sheetEl) {
      const c = make('canvas'), no = make('span'), step = (d) => () => { ink.typed?.(); ink.sheet = Math.max(1, Math.min(ink.sheets, ink.sheet + d)); this.drawSheet(); };
      this.sheetEl = make('div', { className: 'clsheet' }, make('div', { className: 'clhead' }, make('b', { textContent: '白纸' }), btn('上一张', step(-1)), no, btn('下一张', step(1)), btn('加一张', () => { ink.typed?.(); ink.sheet = Math.min(20, ink.sheets + 1); this.drawSheet(); if (!ink.tool) this.draws('pen'); }), btn('存成图片', () => this.h.run(this.h.picture(`共读《${this.room.book.title}》白纸 ${ink.sheet}`, ink.picture()))), btn('收起', () => this.closeSheet())), c); Object.assign(this.sheetEl, { _c: c, _no: no });
    }
    if (!free.has('sheet')) { const w = Math.min(640, innerWidth * .5); free.put('sheet', at ?? { x: (innerWidth - w) / 2, y: 80, w, h: w * .75 + 36 }); } this.veil = false; free.mount('sheet', this.sheetEl); ink.lay(this.sheetEl._c); this.drawSheet(); if (!ink.tool) this.draws('pen'); this.arrange();
  }
  drawSheet() { const { ink } = this, n = Math.max(ink.sheets, ink.sheet), [, a,, b] = this.sheetEl.firstChild.children; this.sheetEl._no.textContent = `${ink.sheet} / ${n}`; a.disabled = ink.sheet <= 1; b.disabled = ink.sheet >= ink.sheets; ink.draw(); }
  closeSheet() { if (!this.free.has('sheet')) return; this.ink.typed?.(); this.ink.lay(null); this.free.drop('sheet'); this.drawTools(); this.h.nav(); }
  // 别人在白纸上画了，我还没铺开
  sheeted(from) { if (this.free.has('sheet')) return void setTimeout(() => this.free.has('sheet') && this.drawSheet()); if (this.paperTold) return; this.paperTold = true; this.note(`${this.name(from)}在白纸上画`, { sheet: true }); this.bubble(from, `${this.name(from)}在白纸上画，点这里铺开`, () => this.openSheet()); }

  // ---- 笔 ----
  draws(t) { this.ink.use(t); if (t && t !== 'hand') this.pen = t; this.drawTools(); this.drawPens(); this.h.nav(); }
  drawPens() {
    const { ink, free } = this; if (!ink.tool || !this.on || document.body.dataset.at !== 'read') return free.hide('pens'); const p = this.pens ??= make('div', { className: 'clpens' }), on = (b, v) => { b.setAttribute('aria-pressed', v); return b; }, set = (f) => () => { f(); if (['rub', 'move', 'hand'].includes(ink.tool)) this.draws(this.pen && !['rub', 'move'].includes(this.pen) ? this.pen : 'pen'); else this.drawPens(); }, gap = () => make('i', { className: 'gap' });
    const k = [ink.tool, ink.hue, ink.w, ink.mine().length > 0, this.color(this.me)].join(); if (p.dataset.k !== k) {
      p.dataset.k = k; const kind = (t, name, tip = '') => on(btn(name, () => this.draws(t), '', { title: tip }), ink.tool === t);
      p.replaceChildren(kind('pen', '笔'), kind('mark', '荧光'), kind('line', '直线', keys('按住 ⇧ 走正')), kind('arrow', '箭头', keys('按住 ⇧ 走正')), kind('box', '框', keys('按住 ⇧ 是正方')), kind('oval', '圈', keys('按住 ⇧ 是正圆')), kind('text', '写字', '点哪写哪，再点写过的就能改'), gap(), kind('move', '挪', '拖自己画的'), kind('rub', '橡皮', '只擦自己画的'), kind('hand', '手指', '不留痕，大家看得见你指着哪'), gap(),
        ...HUES.map((c) => { const b = on(btn('', set(() => { ink.hue = c; }), 'hue', { title: c ? '' : '我的颜色' }), ink.hue === c); b.style.setProperty('--h', c === '#26222a' ? 'var(--ink)' : c || this.color(this.me)); b.setAttribute('aria-label', c ? '颜色' : '我的颜色'); return b; }), gap(), ...['细', '中', '粗'].map((t, i) => on(btn(t, set(() => { ink.w = i; })), ink.w === i)), gap(), ...(ink.mine().length ? [btn('退一笔', () => ink.back()), btn('全擦掉', () => ink.drop(ink.mine()))] : []), btn('画好了', () => this.draws(null), 'main'));
    }
    if (!free.has('pens')) free.at.pens = { x: .5, y: .975, w: 660, h: 46 }; if (p.parentElement !== free.on.get('pens') || !p.isConnected) free.mount('pens', p);
  }
  esc() { if (!this.ink.tool) return false; this.draws(null); return true; }

  // ---- 画出来 ----
  // 位子、按钮、谈话各画各的：正在打的字、正在放的画面都不能被重画打断
  draw(all) {
    if (!this.on || !this.room || !this.calls) return; if (all || !this.box.firstChild) this.frame(); this.raf ??= setTimeout(() => { this.raf = null; if (!this.on || !this.calls) return; this.drawSeats(); this.drawLead(); this.drawTools(); }, 16);
    if (all) this.drawTalk();
  }
  frame() {
    const old = this.input?.value ?? ''; this.seats = make('div', { className: 'seats' }); this.leadBox = make('div', { className: 'leading', title: '按住拖到书上' }); this.tools = make('div', { className: 'ctl' }); this.more = make('div', { className: 'clmore', hidden: true }); this.talk = make('div', { className: 'lines', role: 'log' }); this.talk.addEventListener('scroll', (e) => { const t = e.target; if (t === this.talk && t.clientHeight === this.tall) this.low = t.scrollHeight - t.scrollTop - t.clientHeight < 60; });
    this.input = make('input', { type: 'text', placeholder: '说一句', ariaLabel: '说一句', maxLength: 600, value: old, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Escape') this.input.blur(); if (e.key === 'Enter' && !e.isComposing) { this.say(this.input.value); this.input.value = ''; } } });
    const top = make('div', { className: 'clhead', title: '按住拖到书上' }, make('span', { textContent: '说的话' })); this.ctl = make('div', { className: 'clctl' }, this.leadBox, this.tools, this.more); this.words = make('div', { className: 'clsay' }, top, this.talk, this.input);
    const grab = (k, e, only) => { e.addEventListener('pointerdown', (d) => { if (!this.win && !this.free.has(k) && d.target.closest(only) && !d.target.closest('button')) this.free.pull(d, k, e); }); }; grab('talk', this.words, '.clhead'); grab('ctl', this.ctl, '.leading, .ctl');
    this.box.replaceChildren(this.seats, this.ctl, this.words); this.arrange();
  }
  seat(id) {
    const e = make('button', { className: 'seat' }), v = make('video', { muted: true, playsInline: true, autoplay: true }); e.dataset.id = id; const [c, art] = LOOK[Math.max(0, this.room.people.findIndex((p) => p.id === id)) % LOOK.length]; e.style.setProperty('--c', c); e.style.setProperty('--art', `url(${ARTS[art].url})`);
    e._v = v; e.append(v, make('span', { className: 'nm' }), make('small')); if (id === this.me) e.classList.add('me'); e.onclick = (d) => { if (id === this.me || this.faces.has(id) || this.free.has('seat:' + id) && !d.target.closest('.nm')) return; const p = this.who.get(id); if (p) this.goTo(p); }; e.addEventListener('pointerdown', (d) => { if (!this.win && !this.free.has('seat:' + id) && !this.faces.has(id)) this.free.pull(d, 'seat:' + id, e); }); return e;
  }
  drawSeats() {
    if (!this.seats) return; const here = this.here(), ids = [this.me, ...here.map((p) => p.id)], sofar = this.room.people.filter((p) => !ids.includes(p.id) && !this.met.has(p.id) && this.room.go?.[p.id]?.go !== 'no');
    const known = new Set(this.els.keys()), seats = ids.map((id) => {
      const e = this.els.get(id) ?? this.seat(id), me = id === this.me, p = me ? { ...this.state(), id } : this.who.get(id), l = me ? null : this.calls.links.get(id), s = me ? this.calls.self : p.cam ? l?.video : null, v = e._v; this.els.set(id, e);
      if (v.srcObject !== (s ?? null)) v.srcObject = s ?? null; if (s && v.paused) v.play().catch(() => {}); e.classList.toggle('live', !!s);
      e.querySelector('.nm').textContent = me ? '你' : p.name; const bad = l && l.state === 'failed' && (p.cam || p.mic || this.calls.cam || this.calls.mic), wait = !me && p.cam && l?.state !== 'connected' && !bad;
      e.querySelector('small').textContent = [id === this.lead.id && '领读', p.done && '读完这页了', bad ? '画面连不上，还能一起翻' : wait ? '画面正在过来' : '', !me && !p.have && '还没有书', !me && p.have && p.id !== this.lead.id && !p.with && !p.done && this.place(p), p.mic && '麦克风开着'].filter(Boolean).join('，'); if (!me) e.title = p.loc && this.together ? `翻到${p.name}那里` : ''; return e;
    });
    // 走了的收掉；在外面的装进各自的框，其余的留在格子里
    for (const id of [...this.els.keys()]) if (!ids.includes(id)) { this.unface(id); this.free.hide('seat:' + id); this.els.delete(id); }
    const out = !this.win && ids.some((id) => this.free.has('seat:' + id)) && (this.off.has('ctl') || this.free.has('ctl')) && (this.off.has('talk') || this.free.has('talk')), inside = [];
    for (const [i, id] of ids.entries()) { const k = 'seat:' + id; if (this.faces.has(id)) continue; if (out && !known.has(id) && !this.free.has(k)) { const o = this.free.at[Object.keys(this.free.at).find((x) => x.startsWith('seat:'))]; this.free.put(k, this.free.spot(o.w, o.h), o.round ? { round: true } : {}); } if (this.floats(k)) { if (seats[i].parentElement !== this.free.on.get(k) || !seats[i].isConnected) this.free.mount(k, seats[i]); } else { this.free.hide(k); inside.push(seats[i]); } }
    if (inside.length !== this.seats.children.length || inside.some((e, i) => e !== this.seats.children[i])) this.seats.replaceChildren(...inside); this.seats.dataset.n = inside.length; this.seats.hidden = !inside.length;
    const t = sofar.length ? `请了${list(sofar.map((p) => p.name))}，还没到` : ''; if (this.wait?.textContent !== t || !this.wait?.isConnected) { this.wait?.remove(); this.wait = t ? make('p', { className: 'yet', textContent: t }) : null; if (t) this.ctl.prepend(this.wait); }
  }
  place(p) { return p.chapter ? (p.chapter.match(/^第 \d+ 页/)?.[0] ?? p.chapter.slice(0, 12)) : p.frac != null ? `${Math.round(p.frac * 100)}%` : ''; }
  drawLead() {
    const { lead, me } = this, here = this.here(), box = this.leadBox, p = this.who.get(lead.id), say = (t, ...b) => { const k = t + b.map((x) => x.textContent + x.className).join('|'); if (box.dataset.k === k) return; box.dataset.k = k; box.replaceChildren(make('span', { textContent: t }), ...b); };
    if (!this.together) return say(this.h.books(this.room.book.id) ? `在读《${this.room.book.title}》` : `等《${this.room.book.title}》送到`, ...(this.h.books(this.room.book.id) ? [btn('翻开', () => this.h.run(this.arrive()), 'main')] : []));
    if (lead.id === me) { const w = here.filter((x) => x.with), d = here.filter((x) => x.done); return say(!here.length ? '你在领读，等人来' : d.length && d.length === here.length ? '大家都读完这页了' : d.length ? `${list(d.map((x) => x.name))}读完这页了` : w.length ? `你在领读，${list(w.map((x) => x.name))}跟着` : '你在领读，还没有人跟着', btn('各翻各的', () => this.take(''))); }
    if (!p) return say('各翻各的', btn('我来领读', () => this.take(me), 'main'));
    if (this.follow) return say(this.done ? `告诉${p.name}你读完了` : `跟着${p.name}翻`, btn(this.done ? '还没读完' : '读完这页了', () => { this.done = !this.done; this.tell(); this.draw(); }, this.done ? '' : 'main'));
    return say(`${p.name}在${this.place(p) || '别处'}`, btn(`跟着${p.name}`, () => this.rejoin(), 'main'));
  }
  drawTools() {
    if (!this.tools || !this.calls) return; const { cam, mic } = this.calls, t = !!this.ink.tool, sheet = this.free.has('sheet'), k = [cam, mic, t, sheet, this.together, this.off.has('talk')].join(); if (this.tools.dataset.k === k) return; this.tools.dataset.k = k;
    const on = (b, v) => { b.setAttribute('aria-pressed', v); return b; };
    this.tools.replaceChildren(...(this.room.mine ? [btn('邀请', () => this.openInvite(), 'main')] : []), on(btn(cam ? '关摄像头' : '开摄像头', () => this.media('cam', !this.calls.cam)), cam), on(btn(mic ? '关麦克风' : '开麦克风', () => this.media('mic', !this.calls.mic)), mic), ...(this.together ? [on(btn('画', () => this.draws(this.ink.tool ? null : 'pen')), t)] : []), on(btn('白纸', () => this.free.has('sheet') ? this.closeSheet() : this.openSheet()), sheet), ...(this.off.has('talk') ? [btn('说话', () => { this.off.delete('talk'); this.free.put('talk', this.free.spot(280, 260)); this.keepLay(); this.arrange(); this.drawTools(); this.input.focus(); })] : []), btn('摆法', () => this.openWays()), btn('更多', () => this.h.run(this.openMore())));
  }
  openInvite() {
    const { more: m, room } = this; if (!m.hidden && m.dataset.k === 'invite') return void (m.hidden = true); m.dataset.k = 'invite'; const left = this.h.peers().filter((p) => !room.people.some((x) => x.id === p.id)), go = (f) => () => { m.hidden = true; this.h.run(f()); };
    m.replaceChildren(...left.map((p) => btn(`请${p.name}来`, go(async () => { await window.api.clubMore([p.id]); this.note(`请了${p.name}`); }))), btn('拷贝邀请，发给别人', go(() => this.h.copyInvite(room.book.title)))); m.hidden = false; this.sink();
  }
  // 现成的摆法，和自己存下的
  openWays() {
    const { more: m } = this; if (!m.hidden && m.dataset.k === 'ways') return void (m.hidden = true); m.dataset.k = 'ways'; const saved = this.h.set().clubLays ?? [], one = (name, pic, f, more) => make('div', { className: 'clway' }, make('button', { title: name, ariaLabel: name, onclick: f }, pic, make('span', { textContent: name })), more);
    m.replaceChildren(make('div', { className: 'clways' }, ...Object.entries(WAYS).map(([n, w]) => one(n, mini(w), () => { m.hidden = true; this.way(w); })), ...saved.map((l, i) => one(l.name, mini({ ...l.at, ...(l.low ? { low: true } : {}) }), () => { m.hidden = true; this.way(l); }, btn('去掉', () => { this.h.keepSet({ clubLays: saved.filter((_, n) => n !== i) }); m.hidden = true; this.openWays(); }, 'no')))),
      btn('存下现在的摆法', () => this.h.run((async () => { const at = { ...this.free.at }; delete at.sheet; const t = make('input', { type: 'text', value: `我的摆法 ${saved.length + 1}`, ariaLabel: '名字', maxLength: 12, autocomplete: 'off' }); if (!await this.h.ask({ title: '存下现在的摆法', nodes: [t], yes: '存下' })) return; this.h.keepSet({ clubLays: [...saved, { name: t.value.trim() || '我的摆法', at, off: [...this.off], low: this.low2 }].slice(-9) }); m.hidden = true; this.openWays(); })())));
    m.hidden = false; this.sink();
  }
  async openMore() {
    const { more: m, room } = this; if (!m.hidden && m.dataset.k === 'more') return void (m.hidden = true); m.dataset.k = 'more'; const d = await this.devices().catch(() => ({ cam: [], mic: [] })), said = this.items.filter((i) => i.k !== 'note'), go = (f) => () => { m.hidden = true; this.h.run(f()); };
    const pick = (kind, t) => d[kind].length > 1 ? d[kind].map((x) => btn(`${t}：${x.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/, '')}`, go(() => this.media(kind, true, x.deviceId)))) : [];
    m.replaceChildren(btn(this.win ? '放回书旁边' : '放到新窗口', go(async () => this.win ? this.unpop() : this.pop())), ...(this.lead.id !== this.me && this.together ? [btn('我来领读', go(async () => this.take(this.me)))] : []), ...(this.together ? [btn('约下一次', go(() => this.start(this.h.book(), true)))] : []), ...(said.length ? [btn('把记录写成文章', go(async () => this.write(said, room)))] : []), ...pick('cam', '摄像头'), ...pick('mic', '麦克风'), btn('离开共读', go(() => this.leave()), 'bye')); m.hidden = false; this.sink();
  }
  // 停在最新一句；自己往上翻着看的时候不拽。格子高矮变了（展开更多、换窗口）也守着
  sink(must) { const t = this.talk; if (!t) return; if (must) this.low = true; if (this.low !== false) t.scrollTop = t.scrollHeight; this.tall = t.clientHeight; }
  drawTalk() {
    if (!this.on || !this.talk) return; const box = this.talk, old = new Map([...box.children].map((e) => [e.dataset.id, e])), rows = this.items.map((i) => old.get(i.id) ?? this.row(i));
    if (!rows.length) return box.replaceChildren(make('p', { className: 'hint', textContent: '还没有人说话' })); if (rows.length !== box.children.length || rows.some((e, n) => e !== box.children[n])) box.replaceChildren(...rows); this.sink();
  }
  row(i) {
    const e = make('div', { className: 'cline ' + i.k }); e.dataset.id = i.id;
    if (i.k === 'note') { e.append(make('span', { textContent: i.text })); if (i.sheet) e.append(btn('铺开', () => this.openSheet(), 'main')); if (i.knock && !i.done) { const say = (yes) => () => this.h.run((async () => { if (yes) (this.guests ??= new Set()).add(i.knock); await window.api.frAnswer(i.knock, yes); i.done = true; e.querySelectorAll('button').forEach((x) => x.remove()); e.append(make('span', { textContent: yes ? '，让进来了' : '，没让进' })); })()); e.append(btn('让进来', say(true), 'main'), btn('不了', say(false))); } if (i.sent) e.append(make('span', { textContent: '，送出去了' })); else if (i.need) { const b = btn('送过去', () => this.h.run((async () => { b.disabled = true; try { await this.h.bring(i.need, this.room.book.id); i.sent = true; b.replaceWith(make('span', { textContent: '，送出去了' })); } catch (x) { b.disabled = false; throw x; } })()), 'main'); e.append(b); } return e; }
    e.style.setProperty('--c', this.color(i.by)); e.append(make('small', { textContent: this.name(i.by) + (i.k === 'point' ? '指着' : '') })); if (i.k === 'say') { e.append(make('p', { textContent: i.text })); return e; }
    e.append(btn(i.quote, () => { if (!this.together) return; this.h.leap(); if (this.lead.id !== this.me) this.follow = false; this.h.run(this.h.reader().go(i.loc)); }, 'qt', { title: '翻到这一句' }), btn('摘下来', () => this.h.run(this.keep(i)), 'kp')); return e;
  }
}
