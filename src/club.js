// 共读：几个书友翻同一本书。邀请走书友的信箱，读的时候走“贴一下”中转里的房间：只转手，不存。
// 这里只管三件事：谁在哪一间、加密收发、把别人发来的东西洗干净。翻页、画面、说话都在 ui/club.js
const crypto = require('crypto'), zlib = require('zlib'), { EventEmitter } = require('events');
const { cleanLoc, cleanArt, str, int } = require('./friends');

const PIECE = 2900, MOST = 60, BIG = 600 * 1024; // 中转一次只转 4096 个字，长的切开；拆开后的大小也封顶
const LIFE = 8 * 3600e3, BEAT = 20e3, MAX_PEOPLE = 8;
const LATE = 4 * 3600e3, AHEAD = 10 * 60e3, MEETS = 8; // 约好的：过了点四小时算散场，提前十分钟提醒，自己手里最多约这么几场
const ID = /^[0-9a-f-]{36}$/, WHO = /^[0-9a-f]{32}$/;

const num = (n, a, b) => (Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : null);
// 人停在哪儿：书是一段 cfi，PDF 是第几页、页上多高
function cleanAt(l) {
  if (typeof l?.cfi === 'string') return cleanLoc({ cfi: l.cfi });
  if (!int(l?.page, 1e5)) return null; const y = num(l.y, 0, 1) ?? 0;
  return { page: l.page, y, ...(int(l.c, 9) ? { c: l.c } : {}) };
}
// 一笔画钉在哪个字上（书），或者页上哪一点（PDF），或者第几张白纸的哪一点
function cleanPin(p) {
  if (int(p?.sheet, 20) && p.sheet > 0) { const x = num(p.x, -500, 1500), y = num(p.y, -500, 1500); return x == null || y == null ? null : { sheet: p.sheet, x, y }; }
  if (typeof p?.cfi === 'string') { const c = cleanLoc({ cfi: p.cfi }); return c && { ...c, ...(p.e === 1 || p.e === -1 ? { e: p.e } : {}) }; }
  if (!int(p?.page, 1e5)) return null; const x = num(p.x, -1e4, 1e4), y = num(p.y, -1e4, 1e4); return x == null || y == null ? null : { page: p.page, x, y };
}
const INKS = ['pen', 'mark', 'line', 'arrow', 'box', 'oval', 'text'];
const cleanPts = (l) => (Array.isArray(l) ? l.slice(0, 4000) : []).map((n) => num(n, -2000, 2000)).filter((n) => n != null);
const list = (l, max, f) => (Array.isArray(l) ? l : []).slice(-max).map(f).filter(Boolean);
const CLEAN = {
  here: (m) => ({ sid: str(m.sid, 40), ask: m.ask === true, cam: m.cam === true, mic: m.mic === true, have: m.have === true, done: m.done === true, with: m.with === true, loc: cleanAt(m.loc), frac: num(m.frac, 0, 1), chapter: str(m.chapter, 80), lead: int(m.lead?.n) && (m.lead.id === '' || WHO.test(m.lead.id)) ? { id: m.lead.id, n: m.lead.n } : null }),
  bye: () => ({}),
  need: () => ({}),
  say: (m) => { const text = str(m.text, 600).trim(); return ID.test(m.id) && text ? { id: m.id, text } : null; },
  point: (m) => { const quote = str(m.quote, 800).trim(), loc = cleanLoc(m.loc); return ID.test(m.id) && quote && loc ? { id: m.id, quote, loc, chapter: str(m.chapter, 120) } : null; },
  ink: (m) => { const pin = cleanPin(m.pin), pts = cleanPts(m.pts), kind = INKS.includes(m.kind) ? m.kind : 'pen', text = kind === 'text' ? str(m.text, 300).trim() : ''; return ID.test(m.id) && pin && pts.length >= 2 && int(m.n, 8000) && (kind !== 'text' || text) ? { id: m.id, pin, pts: pts.slice(0, pts.length & ~1), n: m.n, kind, c: /^#[0-9a-f]{6}$/.test(m.c) ? m.c : '', w: int(m.w, 2) ? m.w : 1, ...(text ? { text } : {}) } : null; },
  // 手指到哪了：不留，过一会儿就淡了
  dot: (m) => { const pin = cleanPin(m.pin), x = num(m.x, -2000, 2000), y = num(m.y, -2000, 2000); return pin && x != null && y != null ? { pin, x, y } : null; },
  wipe: (m) => ({ ids: list(m.ids, 500, (i) => ID.test(i) && i) }),
  // 后来的人补看前面的
  past: (m) => (WHO.test(m.to) ? { to: m.to, items: list(m.items, 200, (i) => { const c = (i?.k === 'say' || i?.k === 'point') && WHO.test(i.by) && CLEAN[i.k](i); return c && { ...c, k: i.k, by: i.by, at: num(i.at, 0, 1e14) ?? 0 }; }), inks: list(m.inks, 200, (i) => { const c = WHO.test(i?.by) && CLEAN.ink({ ...i, n: 0 }); return c && { ...c, by: i.by }; }) } : null),
  rtc: (m) => {
    if (!WHO.test(m.to)) return null; const o = { to: m.to, sid: str(m.sid, 40), mine: str(m.mine, 40) };
    if (m.again === true) return { ...o, again: true };
    if ((m.type === 'offer' || m.type === 'answer') && typeof m.sdp === 'string' && m.sdp.length < 2e5) return { ...o, type: m.type, sdp: m.sdp };
    const c = m.ice; return typeof c?.candidate === 'string' ? { ...o, ice: { candidate: str(c.candidate, 1000), sdpMid: c.sdpMid == null ? null : str(c.sdpMid, 20), sdpMLineIndex: int(c.sdpMLineIndex, 20) ? c.sdpMLineIndex : null } } : null;
  },
};
function clean(m) { if (typeof m?.k !== 'string' || !Object.hasOwn(CLEAN, m.k)) return null; const c = CLEAN[m.k](m); return c && { ...c, k: m.k }; }

const aad = (room, from) => Buffer.from(`reader-club|${room}|${from}`);
// 一条消息压小、切开，每一片单独加密。开头八个字节：第几条（六个）、第几片、一共几片
function wrap(key, room, from, seq, m) {
  const z = zlib.deflateRawSync(JSON.stringify(m)), of = Math.max(1, Math.ceil(z.length / PIECE)); if (of > MOST) throw new Error('这一条太长了');
  return Array.from({ length: of }, (_, n) => {
    const head = Buffer.alloc(8); head.writeUIntBE(seq, 0, 6); head[6] = n; head[7] = of;
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', Buffer.from(key, 'base64'), iv); c.setAAD(aad(room, from));
    const data = Buffer.concat([c.update(head), c.update(z.subarray(n * PIECE, (n + 1) * PIECE)), c.final()]); return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
  });
}
function unwrap(key, room, from, body) {
  const b = Buffer.from(body, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(key, 'base64'), b.subarray(0, 12), { authTagLength: 16 }); d.setAAD(aad(room, from)); d.setAuthTag(b.subarray(12, 28));
  const p = Buffer.concat([d.update(b.subarray(28)), d.final()]); return { seq: p.readUIntBE(0, 6), n: p[6], of: p[7], data: p.subarray(8) };
}

const goodWhen = (n) => Number.isInteger(n) && n > 1.7e12 && n < Date.now() + 400 * 864e5;
const alive = (r, now = Date.now()) => (r.when ? now < r.when + LATE : r.at > now - LIFE);
// 每周那种，按日历往后挪七天，夏令时换了也还是那个钟点
const later = (when, now) => { const d = new Date(when); while (d.getTime() + LATE <= now) d.setDate(d.getDate() + 7); return d.getTime(); };
const cleanGo = (g, people) => Object.fromEntries(people.filter((p) => g && Object.hasOwn(g, p.id) && ['yes', 'no'].includes(g[p.id]?.go)).map((p) => [p.id, { go: g[p.id].go, have: g[p.id].have === true }]));
// 给日历看的那张纸条。时间写成“当地几点”，每周重复也不会因夏令时错开
function ics(r) {
  const two = (n) => String(n).padStart(2, '0'), at = (n) => { const d = new Date(n); return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}T${two(d.getHours())}${two(d.getMinutes())}00`; };
  const esc = (s) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), fold = (l) => { let out = '', n = 0; for (const c of l) { const b = Buffer.byteLength(c); if (n + b > 73) { out += '\r\n '; n = 1; } out += c; n += b; } return out; };
  const who = r.people.map((p) => p.name).join('、');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//reader//club//ZH', 'BEGIN:VEVENT', `UID:${r.id}@reader`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `SEQUENCE:${Math.floor((Date.now() - 1.7e12) / 1000)}`, `DTSTART:${at(r.when)}`, `DTEND:${at(r.when + 3600e3)}`, ...(r.weekly ? ['RRULE:FREQ=WEEKLY'] : []),
    `SUMMARY:${esc(`共读《${r.book.title}》`)}`, `DESCRIPTION:${esc([r.word, who].filter(Boolean).join('\n'))}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(`十分钟后一起读《${r.book.title}》`)}`, 'TRIGGER:-PT10M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n');
}

class Club extends EventEmitter {
  constructor(friends) {
    super(); this.f = friends; this.s = friends.s.clubs ??= {}; this.now = null; this.here = null; this.seq = 0; this.parts = {};
    friends.on('beam', (m) => this.heard(m)); friends.on('club', (peer, m) => this.invited(peer, m));
    // 断了又连上：自己开的房间重新报一遍，再问问大家都在哪
    friends.on('on', () => { const r = this.s[this.now]; if (!r) return; if (r.mine) this.tell(r); if (this.here) this.beam({ ...this.here, ask: true }); });
    friends.on('on', () => { for (const r of Object.values(this.s)) if (r.mine && r.when && r.id !== this.now) this.tell(r); });
    this.clock = setInterval(() => this.look(), 15e3); this.clock.unref?.(); setTimeout(() => this.look(), 1500).unref?.();
    friends.on('change', () => { for (const r of Object.values(this.s)) if (r.id !== this.now && !r.mine && !friends.s.peers[r.host]) delete this.s[r.id]; });
  }
  get me() { return this.f.me?.id; }
  view() {
    return { me: this.me ?? '', now: this.now, rooms: Object.values(this.s).filter((r) => r.id === this.now || alive(r)).sort((a, b) => b.at - a.at).map(({ key: _k, ...r }) => r) };
  }
  changed() { this.f.changed(); this.emit('change', this.view()); }
  tell(r, members = r.people.map((p) => p.id).filter((id) => id !== this.me)) { this.f.tx({ t: 'room', id: r.id, members }); }
  send(r, ids) { for (const id of ids) this.f.post(id, { m: { k: 'club', id: r.id, key: r.key, people: r.people, book: r.book, word: r.word, ...(r.when ? { when: r.when, weekly: !!r.weekly, go: r.go } : {}) } }); }
  room(id) { const r = Object.hasOwn(this.s, id) && this.s[id]; if (!r) throw new Error('这次共读已经散了'); return r; }

  async open({ to, book, word, when, weekly }) {
    const none = !to.length; if (when != null) { if (!goodWhen(when) || when < Date.now() - 60e3) throw new Error('这个时间已经过了'); if (Object.values(this.s).filter((r) => r.mine && r.when && alive(r)).length >= MEETS) throw new Error(`最多同时约 ${MEETS} 场，先取消一场`); }
    if (this.now && !when) throw new Error('你已经在共读了，先离开那一边');
    const { peers } = this.f.s; to = [...new Set(to)].filter((id) => peers[id]).slice(0, MAX_PEOPLE - 1); if (!to.length && (when || !none)) throw new Error('还没有选书友'); // 先自己进去，再请人
    await this.f.online();
    // 上次开着没收的，先收掉：中转给每个人的房间数有上限
    if (!when) for (const r of Object.values(this.s)) if (r.mine && !r.when) this.close(r.id);
    const r = this.s[crypto.randomUUID()] = { id: '', mine: true, host: this.me, hostName: this.f.s.name, key: crypto.randomBytes(32).toString('base64'), people: [{ id: this.me, name: this.f.s.name }, ...to.map((id) => ({ id, name: peers[id].name }))], book: cleanClubBook(book), word: str(word, 200).trim(), at: Date.now(), ...(when ? { when, weekly: weekly === true, go: {} } : {}) };
    r.id = Object.keys(this.s).find((k) => this.s[k] === r); if (!r.book) { delete this.s[r.id]; throw new Error('这本书没法一起读'); }
    this.tell(r); this.send(r, to); if (!when) this.now = r.id; this.changed(); return r.id;
  }
  // ---- 约好的 ----
  // 改时间、改话、再添人。时间变了，来不来要重新问
  async alter(id, { when, weekly, word, to = [] }) {
    const r = this.room(id), { peers } = this.f.s; if (!r.mine || !r.when) throw new Error('只有约的人能改'); if (!goodWhen(when) || when < Date.now() - 60e3) throw new Error('这个时间已经过了');
    to = [...new Set(to)].filter((p) => peers[p] && !r.people.some((x) => x.id === p)); if (r.people.length + to.length > MAX_PEOPLE) throw new Error(`一次最多 ${MAX_PEOPLE} 个人`);
    await this.f.online(); if (when !== r.when) { r.go = {}; delete r.told; delete r.been; } Object.assign(r, { when, weekly: weekly === true, word: str(word, 200).trim() }); r.people.push(...to.map((p) => ({ id: p, name: peers[p].name })));
    this.tell(r); this.send(r, r.people.map((p) => p.id).filter((p) => p !== this.me && peers[p])); this.changed();
  }
  // 回一声来不来，顺便说有没有这本书，好让对方先送来
  answer(id, go, have) { const r = this.room(id); if (r.mine || !r.when || r.off || !['yes', 'no'].includes(go)) return; r.go = { ...r.go, [this.me]: { go, have: have === true } }; delete r.fresh; delete r.moved; this.f.post(r.host, { m: { k: 'clubre', id, when: r.when, go, have: have === true } }); this.changed(); }
  replied(peer, m) {
    const r = typeof m.id === 'string' && Object.hasOwn(this.s, m.id) && this.s[m.id]; if (!r || !r.mine || r.when !== m.when || !r.people.some((p) => p.id === peer.id) || !['yes', 'no'].includes(m.go)) return;
    const was = r.go[peer.id]?.go; r.go[peer.id] = { go: m.go, have: m.have === true }; this.send(r, r.people.map((p) => p.id).filter((p) => p !== this.me && p !== peer.id && this.f.s.peers[p])); this.changed(); if (was !== m.go) this.emit('re', { id: r.id, name: peer.name, go: m.go });
  }
  // 隔一会儿看一眼：散场的收掉，每周的挪到下一次，快到点的说一声（一场只说一次）
  look(now = Date.now()) {
    let n = 0; for (const r of Object.values(this.s)) {
      if (!r.when || r.id === this.now) continue;
      if (!alive(r, now)) { n++; if (r.weekly && !r.off) { r.when = later(r.when, now); r.go = Object.fromEntries(Object.entries(r.go).filter(([, g]) => g.go === 'yes')); delete r.told; delete r.been; } else { if (r.mine) this.tell(r, []); delete this.s[r.id]; continue; } }
      if (!r.off && r.told !== r.when && now >= r.when - AHEAD && r.go[this.me]?.go !== 'no') { r.told = r.when; n++; this.emit('soon', this.bare(r)); }
    }
    if (n) this.changed();
  }
  bare({ key: _k, ...r }) { return r; }
  async more(to) {
    const r = this.room(this.now), { peers } = this.f.s; if (!r.mine) throw new Error('只有发起的人能再请人');
    to = [...new Set(to)].filter((id) => peers[id] && !r.people.some((p) => p.id === id)); if (!to.length) return; if (r.people.length + to.length > MAX_PEOPLE) throw new Error(`一次最多 ${MAX_PEOPLE} 个人`);
    await this.f.online(); r.people.push(...to.map((id) => ({ id, name: peers[id].name }))); this.tell(r); this.send(r, r.people.map((p) => p.id).filter((id) => id !== this.me)); this.changed();
  }
  async join(id) { const r = this.room(id); if (this.now && this.now !== id) throw new Error('你已经在共读了，先离开那一边'); await this.f.online(); if (r.off) throw new Error('这一场取消了'); if (r.mine) this.tell(r); if (r.when) r.been = r.told = r.when; delete r.fresh; this.now = id; this.parts = {}; this.changed(); }
  // 别人发来的邀请，或者后来又添了人
  invited(peer, m) {
    const id = m?.id; if (typeof id !== 'string' || !ID.test(id)) return; const old = this.s[id];
    if (m.k === 'cluboff') { if (old && old.host === peer.id && old.when && this.now !== id && old.go[this.me]?.go !== 'no' && alive(old)) { old.off = old.fresh = true; return this.emit('change', this.view()); } if (old && old.host === peer.id) { delete this.s[id]; if (this.now === id) { this.now = null; this.here = null; this.emit('off'); } this.emit('change', this.view()); } return; }
    if (m.k === 'clubre') return this.replied(peer, m);
    if (m.k !== 'club' || (old && old.host !== peer.id)) return;
    const seen = new Set(), people = list(m.people, MAX_PEOPLE, (p) => WHO.test(p?.id) && !seen.has(p.id) && seen.add(p.id) && { id: p.id, name: str(p.name, 30) || '书友' }), book = cleanClubBook(m.book);
    if (!book || !seen.has(peer.id) || !seen.has(this.me) || typeof m.key !== 'string' || Buffer.from(m.key, 'base64').length !== 32) return;
    if (!old) { const all = Object.values(this.s).filter((r) => !r.mine && !r.when && r.id !== this.now).sort((a, b) => a.at - b.at); for (const r of all.slice(0, Math.max(0, all.length - 9))) delete this.s[r.id]; }
    let meet = {}; if (m.when != null) {
      if (!goodWhen(m.when)) return; if (!old && Object.values(this.s).filter((r) => !r.mine && r.when).length >= 40) return;
      const moved = !!old?.when && old.when !== m.when, go = cleanGo(m.go, people), mine = old?.go?.[this.me]; if (moved) delete go[this.me]; else if (mine) go[this.me] = mine; // 我刚回的还在路上，别被旧的盖掉
      meet = { when: m.when, weekly: m.weekly === true, go, ...(moved ? { moved: true } : { ...(old?.moved ? { moved: true } : {}), told: old?.told, been: old?.been }) };
      if (moved) old.fresh = true;
    }
    this.s[id] = { id, mine: false, host: peer.id, hostName: peer.name, key: m.key, people, book, word: str(m.word, 200).trim(), at: old?.at ?? Date.now(), fresh: old ? old.fresh : true, ...meet }; this.emit('change', this.view());
  }
  seen(id) { const r = this.s[id]; if (r?.fresh) { delete r.fresh; this.changed(); } }
  drop(id) { const r = this.s[id]; if (!r || id === this.now) return; if (r.mine) this.close(id); else { if (!r.off) this.f.tx({ t: 'part', id }); delete this.s[id]; } this.changed(); }
  close(id) { const r = this.s[id]; for (const p of r.people) if (p.id !== this.me && this.f.s.peers[p.id]) this.f.post(p.id, { m: { k: 'cluboff', id } }); this.tell(r, []); delete this.s[id]; }
  // 走的时候：我开的、又没别人在了，就散了；还有人在，就留着给他们
  leave(alone) { const r = this.s[this.now]; if (!r) return; this.beam({ k: 'bye' }); clearInterval(this.beat); this.now = null; this.here = null; this.parts = {}; if (r.mine && alone && !r.when) this.close(r.id); this.changed(); }

  // 我在哪、开着什么。变了就说一声，不变也隔一阵说一声，好让别人知道我还在
  state(h, ask) { this.here = { ...h, k: 'here' }; delete this.here.ask; this.beam({ ...this.here, ask: ask === true }); clearInterval(this.beat); this.beat = setInterval(() => this.here && this.beam(this.here), BEAT); this.beat.unref?.(); }
  beam(m) {
    const r = this.s[this.now], c = r && clean(m); if (!c || this.f.status !== 'on') return false;
    this.seq = Math.max(Date.now(), this.seq + 1); for (const body of wrap(r.key, r.id, this.me, this.seq, c)) this.f.tx({ t: 'beam', id: r.id, body }); return true;
  }
  heard({ room, from, body }) {
    const r = this.s[room]; if (!r || room !== this.now || from === this.me || typeof body !== 'string' || !r.people.some((p) => p.id === from)) return;
    try {
      const { seq, n, of, data } = unwrap(r.key, room, from, body), p = this.parts[from] ??= { last: 0 }; if (seq <= p.last || !of || of > MOST) return;
      if (n === 0) { p.seq = seq; p.got = []; } else if (p.seq !== seq || p.got.length !== n) return;
      p.got.push(Buffer.from(data)); if (p.got.length < of) return; p.last = seq;
      const m = clean(JSON.parse(zlib.inflateRawSync(Buffer.concat(p.got), { maxOutputLength: BIG }).toString('utf8'))); p.got = [];
      if (m && (!m.to || m.to === this.me)) this.emit('msg', { ...m, from });
    } catch (e) { console.warn('共读里收到一条看不懂的：', e.message); }
  }
}
function cleanClubBook(b) { const title = str(b?.title, 300).trim(); return title && /^[0-9a-f]{16}$/.test(b.id) ? { id: b.id, title, author: str(b.author, 200), art: cleanArt(b.art), size: int(b.size) ? b.size : 0 } : null; }
module.exports = { Club, clean, wrap, unwrap, ics, LIFE, LATE, MAX_PEOPLE };
