// 书友：互送卡片和整本书。走“贴一下”的中转，内容端到端加密。
// 送书先送一张“书目”，对方点了收下才切块传，一次只放几块在路上；断了，下次连上接着传。
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { EventEmitter } = require('events');
const box = require('./seal');

const PART = 384 * 1024, AHEAD = 4, MAX_BOOK = 120 * 1024 * 1024, KEEP = 3000;
const ITEM = /^[0-9a-f-]{36}$/, BOOK = /^[0-9a-f]{16}$/, EXT = ['epub', 'mobi', 'azw3', 'azw', 'fb2', 'fbz', 'cbz', 'txt', 'pdf'];
const str = (s, max) => (typeof s === 'string' ? s.replace(/\u0000/g, '').slice(0, max) : '');
const int = (n, max = 1e9) => Number.isInteger(n) && n >= 0 && n <= max;
// 对方发来的都当外人的东西看：只认得的字段才留，长度都封顶
function cleanLoc(l) {
  if (typeof l?.cfi === 'string') return /^epubcfi\(\S{1,800}\)$/.test(l.cfi) ? { cfi: l.cfi } : null;
  if (!int(l?.page, 1e5) || !int(l.start) || !int(l.end)) return null;
  const to = l.to && int(l.to.page, 1e5) && int(l.to.end) && l.to.page >= l.page && l.to.page - l.page < 20 ? { page: l.to.page, ...(int(l.to.start) ? { start: l.to.start } : {}), end: l.to.end } : null;
  return { page: l.page, start: l.start, end: l.end, ...(to ? { to } : {}) };
}
const cleanArt = (a) => (/^[a-z]{2,12}$/.test(a) && !(a in {}) ? a : undefined);
const weLink = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && x.hostname === 'weread.qq.com' ? x.href.slice(0, 500) : ''; } catch { return ''; } };
function cleanCard(c) {
  const quote = str(c?.quote, 6000).trim(); if (!quote) return null;
  const bookId = typeof c.bookId === 'string' && /^([0-9a-f]{16}|wr[\w-]{1,60})$/.test(c.bookId) ? c.bookId : '';
  return { quote, note: str(c.note, 6000).trim(), title: str(c.title, 300) || '没有书名', author: str(c.author, 200), chapter: str(c.chapter, 300), bookId, loc: cleanLoc(c.loc), before: str(c.before, 160), after: str(c.after, 160), art: cleanArt(c.art), plate: /^[a-z]{3,6}$/.test(c.plate) ? c.plate : undefined };
}
function cleanBook(b) {
  const title = str(b?.title, 300).trim(); if (!title) return null;
  const base = { title, author: str(b.author, 200), art: cleanArt(b.art) };
  if (b.link) { const link = weLink(b.link); return link ? { ...base, link } : null; }
  if (!BOOK.test(b.id) || !EXT.includes(b.ext) || !int(b.size, MAX_BOOK) || !b.size || !/^[0-9a-f]{64}$/.test(b.sha)) return null;
  return { ...base, id: b.id, ext: b.ext, size: b.size, sha: b.sha };
}
function parseServer(s) {
  s = String(s ?? '').trim(); if (!s) throw new Error('还没有填中转地址');
  if (!/^[a-z]+:\/\//i.test(s)) s = 'wss://' + s;
  let u; try { u = new URL(s.replace(/^http/i, 'ws')); } catch { throw new Error('中转地址的格式不对'); }
  if (!['ws:', 'wss:'].includes(u.protocol) || !u.hostname) throw new Error('中转地址要以 wss:// 开头');
  return `${u.protocol}//${u.host}${u.pathname.replace(/\/$/, '')}`;
}
const parts = (size) => Math.ceil(size / PART);

class Friends extends EventEmitter {
  // hooks: bookFile(id) → 本机文件路径；landed(文件, 书目) → 收齐后放上书架；lock/unlock 加密身份
  constructor(dir, hooks) {
    super(); this.dir = dir; this.h = hooks; this.file = path.join(dir, 'friends.json'); this.status = 'off'; this.retry = 0; this.acks = []; this.stuck = {}; this.waits = {};
    fs.mkdirSync(path.join(dir, 'incoming'), { recursive: true });
    let saved; for (const f of [this.file, this.file + '.bak']) { try { saved = JSON.parse(fs.readFileSync(f, 'utf8')); break; } catch { if (fs.existsSync(f)) fs.copyFileSync(f, `${f}.坏-${Date.now()}`); } }
    this.s = { me: null, name: '', server: '', peers: {}, requests: [], items: {}, outbox: [], seen: [], ...saved };
    if (this.s.me) try { this.me = JSON.parse(this.h.unlock(this.s.me)); } catch { this.lost = true; }
  }
  save() { const t = this.file + '.tmp', fd = fs.openSync(t, 'w', 0o600); fs.writeSync(fd, JSON.stringify(this.s)); fs.fsyncSync(fd); fs.closeSync(fd); if (fs.existsSync(this.file)) fs.copyFileSync(this.file, this.file + '.bak'); fs.renameSync(t, this.file); }
  // 先存盘，再告诉中转“收到了”，断电也不丢
  changed() { clearTimeout(this.later); this.later = null; this.save(); for (const a of this.acks.splice(0)) this.tx(a); this.emit('change'); }
  soon() { this.later ??= setTimeout(() => this.changed(), 40); }
  view() {
    const items = Object.values(this.s.items).sort((a, b) => b.at - a.at);
    return { name: this.s.name, line: this.s.line ?? '', card: this.s.card ?? '', server: this.s.server, status: this.status, requests: this.s.requests, peers: Object.values(this.s.peers).map((p) => ({ id: p.id, name: p.name, safety: this.me ? box.safety(this.me, p) : '' })).sort((a, b) => a.name.localeCompare(b.name, 'zh')), items: items.map(({ next: _n, ...i }) => ({ ...i, total: i.book?.size ? parts(i.book.size) : 0 })), fresh: items.filter((i) => i.fresh).length + this.s.requests.length };
  }

  // ---- 连接 ----
  setup({ name, server, line }) {
    name = str(name, 30).trim(); if (!name) throw new Error('还没有写你的名字');
    server = parseServer(server);
    if (server !== this.s.server && Object.keys(this.s.peers).length) throw new Error('你的书友都在原来的中转上，换了就找不到他们。要换，先和他们解除');
    if (this.lost) throw new Error('这台电脑解不开原来的身份，书友要重新加。先把资料夹里的 friends.json 移走');
    if (!this.me) { this.me = box.newIdentity(); this.s.me = this.h.lock(JSON.stringify(this.me)); }
    const same = this.s.name === name && this.s.server === server; if (this.s.server !== server) delete this.s.card; Object.assign(this.s, { name, server, ...(line === undefined ? {} : { line: str(line, 60).trim() }) }); this.changed();
    if (!same || this.status !== 'on') this.connect();
  }
  connect() {
    this.close(); const { server, name } = this.s; if (!server || !name || !this.me) return;
    this.set('joining'); let ws; try { ws = new WebSocket(server); } catch { return this.set('off'); }
    this.ws = ws; const live = () => { clearTimeout(this.dead); this.dead = setTimeout(gone, 70e3); };
    const gone = (code) => {
      if (ws !== this.ws) return; this.ws = null; this.inflight = null; clearTimeout(this.dead); clearInterval(this.beat); try { ws.close(); } catch { /* 已经断了 */ }
      this.set('off'); if (code === 4001) return; // 别处用同一个身份连上了
      this.again = setTimeout(() => this.connect(), Math.min(60e3, 1000 * 2 ** this.retry++) * (.7 + Math.random() * .6));
    };
    live(); this.beat = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 25e3);
    ws.onmessage = (e) => { if (ws !== this.ws) return; live(); let m; try { m = JSON.parse(e.data); } catch { return; } this.on1(m); };
    ws.onerror = () => {}; ws.onclose = (e) => gone(e.code);
  }
  close() { clearTimeout(this.again); clearTimeout(this.dead); clearTimeout(this.wake); clearInterval(this.beat); const ws = this.ws; this.ws = null; this.inflight = null; if (ws) try { ws.close(); } catch { /* 还没连上 */ } this.set('off'); }
  quit() { this.close(); if (this.later) { clearTimeout(this.later); this.later = null; this.save(); } }
  set(s) { if (this.status !== s) { this.status = s; this.emit('change'); } }
  tx(m) { if (this.ws?.readyState !== 1) return false; this.ws.send(JSON.stringify(m)); return true; }
  async online(ms = 9000) {
    if (!this.s.server || !this.s.name) throw new Error('先写好名字和中转地址');
    if (this.status !== 'on' && !this.ws) { this.retry = 0; this.connect(); }
    for (const t = Date.now(); this.status !== 'on'; await new Promise((r) => setTimeout(r, 50))) if (Date.now() - t > ms) throw new Error('没有连上中转，看看地址对不对，网络通不通');
  }
  // 问中转一句，等它回那一种消息
  wait(kind, send, ms = 10e3) { return new Promise((ok, no) => { const t = setTimeout(() => { delete this.waits[kind]; no(new Error('中转没有回应，再试一次')); }, ms); this.waits[kind] = (m) => { clearTimeout(t); delete this.waits[kind]; ok(m); }; this.tx(send); }); }
  on1(m) {
    const { s } = this;
    switch (m?.t) {
      case 'challenge': return void this.tx({ t: 'hello', signPub: this.me.signPub, pub: this.me.pub, name: s.name, hide: true, sig: box.signHello(this.me, m.nonce) });
      case 'welcome': this.retry = 0; this.set('on'); this.flush(); this.emit('on'); return;
      case 'beam': return void this.emit('beam', m); // 共读的房间
      case 'peers': {
        const next = {}; for (const p of m.peers) next[p.id] = { id: p.id, name: str(p.name, 30), pub: s.peers[p.id]?.pub ?? p.pub };
        s.outbox = s.outbox.filter((e) => next[e.to]); s.peers = next;
        for (const i of Object.values(s.items)) if (!next[i.peer] && ['taking', 'going'].includes(i.state)) { if (i.dir === 'in') this.drop1(i); i.state = 'lost'; } return this.changed();
      }
      case 'requests': s.requests = m.requests.map((r) => ({ id: r.id, name: str(r.name, 30) })); return this.changed();
      case 'card': if (/^[0-9A-Z]{12}$/.test(m.code)) { s.card = m.code; this.changed(); } return this.waits.card?.(m);
      case 'invite': case 'joined': return this.waits[m.t]?.(m);
      case 'queued': case 'rejected': {
        const at = s.outbox.findIndex((e) => e.mid === m.mid); this.inflight = null;
        if (at >= 0) { const e = s.outbox[at]; if (m.t === 'rejected' && m.reason === 'full') this.stuck[e.to] = Date.now() + 60e3; else { s.outbox.splice(at, 1); if (m.t === 'rejected') this.lostOne(e); } this.soon(); }
        return this.flush();
      }
      case 'msg': {
        const key = `${m.from}:${m.mid}`, peer = s.peers[m.from];
        if (peer && !s.seen.includes(key)) {
          try { this.take(peer, box.open(this.me, peer, m.mid, m.body)); } catch (e) { console.warn('收到一条看不懂的：', e.message); }
          s.seen.push(key); if (s.seen.length > 4000) s.seen.splice(0, 1500);
        }
        this.acks.push({ t: 'ack', from: m.from, mid: m.mid }); this.soon();
      }
    }
  }
  lostOne(e) { const i = this.s.items[e.m?.id ?? e.part?.[0]]; if (i) i.state = 'lost'; }
  post(to, m) { this.s.outbox.push({ to, mid: crypto.randomUUID(), ...m }); this.soon(); this.flush(); }
  flush() {
    if (this.status !== 'on' || this.inflight) return; const now = Date.now();
    const e = this.s.outbox.find((x) => !(this.stuck[x.to] > now)); clearTimeout(this.wake);
    if (!e) { if (this.s.outbox.length) this.wake = setTimeout(() => this.flush(), 61e3); return; }
    const peer = this.s.peers[e.to]; let m = e.m;
    if (e.part) { try { m = this.cut(...e.part); } catch { m = { k: 'gone', id: e.part[0] }; const i = this.s.items[e.part[0]]; if (i) i.state = 'gone'; } }
    if (!peer || !m) { this.s.outbox.splice(this.s.outbox.indexOf(e), 1); return this.flush(); }
    if (this.tx({ t: 'send', to: e.to, mid: e.mid, body: box.seal(this.me, peer, e.mid, m) })) this.inflight = e.mid;
  }

  // ---- 配对 ----
  // 名片：一段能发给很多人的字，一直有效。中转还是旧的、不认名片，就退回十分钟的邀请
  async card(fresh, more = '') {
    let once = false, code = this.s.card;
    if (!code || fresh) { await this.online(); try { code = (await this.wait('card', { t: 'card', fresh: fresh === true }, 4e3)).code; } catch { if (fresh) throw new Error('中转要先更新，才能换名片'); code = (await this.wait('invite', { t: 'invite' })).code; once = true; } }
    return { once, text: `${this.s.name}的名片${this.s.line ? `，${this.s.line}` : ''}\n${str(more, 200) || '在阅读器里点“加书友”，粘贴这一段'}\n书友 ${this.s.server}#${code}` };
  }
  async invite() { await this.online(); const m = await this.wait('invite', { t: 'invite' }); return { text: `书友 ${this.s.server}#${m.code}`, expires: m.expires }; }
  static invitation(text) { const m = String(text ?? '').match(/(wss?:\/\/[^\s#]+)#([0-9A-Za-z]{8,16})/); if (!m) throw new Error('这不是书友的名片，要整段粘贴'); return { server: parseServer(m[1]), code: m[2] }; }
  async join(text) {
    const { code } = Friends.invitation(text); await this.online();
    const m = await this.wait('joined', { t: 'join', code }); if (m.error) throw new Error(str(m.error, 80)); return str(m.name, 30);
  }
  async answer(id, yes) { await this.online(); this.tx({ t: yes ? 'accept' : 'decline', id }); this.s.requests = this.s.requests.filter((r) => r.id !== id); this.changed(); }
  async unpair(id) {
    await this.online(); this.tx({ t: 'unpair', id });
    for (const i of Object.values(this.s.items)) if (i.peer === id && ['offer', 'taking', 'sent', 'going'].includes(i.state)) { if (i.dir === 'in') this.drop1(i); i.state = 'lost'; }
    this.s.outbox = this.s.outbox.filter((e) => e.to !== id); delete this.s.peers[id]; this.changed();
  }

  // ---- 送和收 ----
  add(i) { this.s.items[i.id] = i; const all = Object.values(this.s.items); if (all.length > KEEP) for (const o of all.filter((x) => !x.fresh && !['offer', 'taking', 'going'].includes(x.state)).sort((a, b) => a.at - b.at).slice(0, 200)) delete this.s.items[o.id]; return i; }
  send(to, { card, book, word }) {
    word = str(word, 300).trim(); to = [...new Set(to)].filter((id) => this.s.peers[id]); if (!to.length) throw new Error('还没有选书友');
    if (card && !(card = cleanCard(card))) throw new Error('这张卡片是空的');
    if (book && !book.link) {
      const f = this.h.bookFile(book.id), size = f && fs.existsSync(f) ? fs.statSync(f).size : 0;
      if (!size) throw new Error('这本书的文件不见了'); if (size > MAX_BOOK) throw new Error('这本书超过 120 MB，送不过去');
      book = { ...book, size, sha: crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') };
    }
    if (book && !(book = cleanBook(book))) throw new Error('这本书送不了');
    for (const p of to) {
      const id = crypto.randomUUID(), kind = card ? 'card' : 'book', it = { id, peer: p, name: this.s.peers[p].name, dir: 'out', kind, word, at: Date.now(), state: 'sent', said: [], ...(card ? { card } : { book }) };
      this.add(it); this.post(p, { m: { k: kind, id, word, ...(card ? { card } : { book }) } });
    }
    this.changed();
  }
  say(id, text) {
    const i = this.s.items[id]; text = str(text, 600).trim(); if (!i || !text) return; if (!this.s.peers[i.peer]) throw new Error('你们已经不是书友了');
    i.said.push({ mine: true, text, at: Date.now() }); this.post(i.peer, { m: { k: 'say', id, text } }); this.changed();
  }
  read(ids) { let n = 0; for (const id of ids) if (this.s.items[id]?.fresh) { delete this.s.items[id].fresh; n++; } if (n) this.changed(); }
  forget(id) { const i = this.s.items[id]; if (!i) return; if (i.state === 'taking') this.drop1(i); if (i.dir === 'out' && i.kind === 'book') this.s.outbox = this.s.outbox.filter((e) => e.part?.[0] !== id); delete this.s.items[id]; this.changed(); }
  kept(id) { const i = this.s.items[id]; if (i) { i.state = 'done'; this.changed(); } }
  temp(id) { return path.join(this.dir, 'incoming', id + '.part'); }
  drop1(i) { fs.rmSync(this.temp(i.id), { force: true }); }
  want(id) {
    const i = this.s.items[id]; if (i?.dir !== 'in' || !i.book?.size || !['offer', 'gone', 'lost'].includes(i.state)) return; if (!this.s.peers[i.peer]) throw new Error('你们已经不是书友了');
    this.drop1(i); Object.assign(i, { state: 'taking', got: 0 }); this.post(i.peer, { m: { k: 'want', id, got: 0 } }); this.changed();
  }
  cut(id, n) {
    const i = this.s.items[id], f = i && this.h.bookFile(i.book.id); if (!f) throw new Error('没有了');
    const fd = fs.openSync(f, 'r'), size = Math.min(PART, i.book.size - n * PART), b = Buffer.alloc(size); try { if (fs.readSync(fd, b, 0, size, n * PART) !== size) throw new Error('文件变了'); } finally { fs.closeSync(fd); }
    return { k: 'part', id, n, data: b.toString('base64') };
  }
  feed(i, got) { const all = parts(i.book.size); i.got = got; while (i.next < Math.min(all, got + AHEAD)) this.s.outbox.push({ to: i.peer, mid: crypto.randomUUID(), part: [i.id, i.next++] }); this.soon(); this.flush(); }

  take(peer, m) {
    if (m?.k === 'club' || m?.k === 'cluboff' || m?.k === 'clubre') return void this.emit('club', peer, m);
    const id = m?.id; if (typeof id !== 'string' || !ITEM.test(id)) return; const { items } = this.s, i = items[id];
    if (m.k === 'card' || m.k === 'book') {
      if (i) return; const v = m.k === 'card' ? cleanCard(m.card) : cleanBook(m.book); if (!v) return;
      return void this.add({ id, peer: peer.id, name: peer.name, dir: 'in', kind: m.k, [m.k]: v, word: str(m.word, 300).trim(), at: Date.now(), state: 'offer', said: [], fresh: true });
    }
    if (!i || i.peer !== peer.id) return;
    if (m.k === 'say') { const text = str(m.text, 600).trim(); if (text) { i.said.push({ mine: false, text, at: Date.now() }); if (i.said.length > 200) i.said.shift(); i.fresh = true; } return; }
    if (i.kind !== 'book' || !i.book.size) return;
    const all = parts(i.book.size);
    if (i.dir === 'out') {
      if (m.k === 'want') { this.s.outbox = this.s.outbox.filter((e) => e.part?.[0] !== id); i.state = 'going'; i.next = 0; this.feed(i, 0); }
      else if (m.k === 'got' && i.state === 'going' && int(m.got, all) && m.got >= (i.got ?? 0)) this.feed(i, m.got);
      else if (m.k === 'done') { i.state = 'done'; i.got = all; }
      return;
    }
    if (i.state !== 'taking') return;
    if (m.k === 'gone') { i.state = 'gone'; i.fresh = true; return this.drop1(i); }
    if (m.k !== 'part' || m.n !== i.got) return;
    const b = Buffer.from(str(m.data, PART * 2), 'base64'), size = Math.min(PART, i.book.size - i.got * PART); if (b.length !== size) return this.bad(i);
    const fd = fs.openSync(this.temp(id), i.got ? 'r+' : 'w', 0o600); try { fs.writeSync(fd, b, 0, size, i.got * PART); } finally { fs.closeSync(fd); }
    if (++i.got < all) return this.post(peer.id, { m: { k: 'got', id, got: i.got } });
    if (crypto.createHash('sha256').update(fs.readFileSync(this.temp(id))).digest('hex') !== i.book.sha) return this.bad(i);
    try { this.h.landed(this.temp(id), i.book); } catch (e) { console.warn(e); return this.bad(i); }
    i.state = 'done'; i.fresh = true; this.drop1(i); this.post(peer.id, { m: { k: 'done', id } }); this.emit('book', i.book.id);
  }
  // 传坏了就从头再要一次由人来点，不自动反复传
  bad(i) { i.state = 'lost'; i.fresh = true; this.drop1(i); }
}
module.exports = { Friends, cleanCard, cleanBook, cleanLoc, cleanArt, str, int, parseServer, PART };
