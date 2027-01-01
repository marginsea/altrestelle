// 共读的收发：三个人真的连本机中转，其中两个互相不是书友
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { Friends } = require('../src/friends'), { Club, clean, wrap, unwrap, ics, LATE } = require('../src/club');
const RELAY = process.env.RELAY_DIR ?? path.join(__dirname, '../../便利贴/relay'), skip = !fs.existsSync(path.join(RELAY, 'server.js')) && '没有找到贴一下的中转';
const until = async (f, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 15))) { const v = f(); if (v) return v; } throw new Error('等不到：' + what); };
function person(name, url) { const f = new Friends(fs.mkdtempSync(path.join(os.tmpdir(), 'club-')), { bookFile: () => null, landed() {}, lock: (t) => t, unlock: (t) => t }); f.setup({ name, server: url }); const c = new Club(f), got = []; c.on('msg', (m) => got.push(m)); return { f, c, got }; }
const pair = async (a, b) => { const { text } = await a.f.invite(); await b.f.join(text); await until(() => a.f.s.requests.length, '请求'); await a.f.answer(b.f.me.id, true); await until(() => b.f.s.peers[a.f.me.id], '配对'); };
const book = { id: 'a'.repeat(16), title: '野草', author: '鲁迅', size: 1234 }, here = { sid: 's', cam: false, mic: false, have: true, loc: { page: 3, y: .5 }, frac: .2, chapter: '秋夜', lead: null };

test('邀请、进来、互相听见，不是书友的两个人也听得见；长的切开送，散了大家都知道', { skip, timeout: 30000 }, async () => {
  const relay = await require(path.join(RELAY, 'server.js')).createRelay({ port: 0, host: '127.0.0.1' }), url = `ws://127.0.0.1:${relay.port}`, a = person('甲', url), b = person('乙', url), c = person('丙', url), all = [a, b, c];
  try {
    await pair(a, b); await pair(a, c); const B = b.f.me.id, C = c.f.me.id;
    await assert.rejects(a.c.open({ to: ['f'.repeat(32)], book }), /没有选书友/); await assert.rejects(a.c.open({ to: [], book, when: Date.now() + 36e5 }), /没有选书友/);
    { const solo = await a.c.open({ to: [], book }); assert.equal(a.c.now, solo, '先自己进去'); await a.c.more([b.f.me.id]); await until(() => b.c.view().rooms.length === 1, '再请人'); a.c.leave(true); await until(() => !b.c.view().rooms.length, '散了'); }
    const id = await a.c.open({ to: [B, C], book, word: '今晚读第二章' }); const inv = await until(() => b.c.view().rooms[0], '邀请'); await until(() => c.c.view().rooms[0], '邀请');
    assert.equal(inv.hostName, '甲'); assert.equal(inv.word, '今晚读第二章'); assert.equal(inv.key, undefined, '钥匙不给界面'); assert.equal(inv.people.length, 3); assert.equal(inv.fresh, true);
    a.c.state(here, true); await new Promise((r) => setTimeout(r, 80)); assert.equal(b.got.length, 0, '没进来的听不见');
    await b.c.join(id); await c.c.join(id); b.c.state(here, true); await until(() => a.got.some((m) => m.k === 'here' && m.from === B && m.ask), '甲听见乙'); assert.deepEqual(a.got[0].loc, { page: 3, y: .5 }); await until(() => c.got.some((m) => m.from === B), '丙听见乙');
    const sdp = crypto.randomBytes(9000).toString('hex'); b.c.beam({ k: 'rtc', to: C, sid: 'x', mine: 's', type: 'offer', sdp }); b.c.beam({ k: 'say', id: crypto.randomUUID(), text: '后面的话' });
    assert.equal((await until(() => c.got.find((m) => m.k === 'rtc'), '长的')).sdp, sdp); await until(() => a.got.some((m) => m.text === '后面的话'), '次序没乱'); assert.ok(!a.got.some((m) => m.k === 'rtc'), '不是给我的不管');
    // 中转断了又连上，接着听得见
    b.f.connect(); await until(() => b.f.status === 'on', '又连上'); await until(() => a.got.filter((m) => m.k === 'here' && m.from === B && m.ask).length >= 2, '又问了一遍');
    a.c.leave(false); await until(() => b.got.some((m) => m.k === 'bye'), '走了'); b.c.beam({ k: 'say', id: crypto.randomUUID(), text: '主人走了也能接着说' }); await until(() => c.got.some((m) => m.text === '主人走了也能接着说'), '还能说');
    await a.c.join(id); let off = 0; b.c.on('off', () => { off++; }); a.c.leave(true); await until(() => off && !c.c.view().rooms.length, '散了'); assert.equal(relay.db.prepare('SELECT count(*) n FROM rooms').get().n, 0, '中转上不留');
    await assert.rejects(b.c.join(id), /散了/);
  } finally { for (const p of all) p.f.quit(); await relay.close(); }
});
test('别人发来的洗干净；改过的、重放的、冒名的都不认', () => {
  const id = crypto.randomUUID(); assert.equal(clean({ k: 'constructor' }), null); assert.equal(clean({ k: 'say', id, text: '  ' }), null); assert.equal(clean({ k: 'point', id, quote: 'x', loc: { cfi: 'javascript:1' } }), null);
  assert.deepEqual(clean({ k: 'ink', id, pin: { page: 1, x: 5, y: 9 }, pts: [0, 0, 1, NaN, 2], n: 0 }).pts, [0, 0, 1, 2]); assert.equal(clean({ k: 'here', lead: { id: '<b>', n: 1 } }).lead, null); assert.equal(clean({ k: 'rtc', to: 'x', type: 'offer', sdp: '' }), null);
  const key = crypto.randomBytes(32).toString('base64'), [body] = wrap(key, 'r', 'p', 5, { k: 'bye' }); assert.equal(unwrap(key, 'r', 'p', body).seq, 5); assert.throws(() => unwrap(key, 'r', 'q', body)); assert.throws(() => unwrap(key, 'r2', 'p', body));
  const { EventEmitter } = require('events'), f = Object.assign(new EventEmitter(), { s: { clubs: { r: { id: 'r', key, people: [{ id: 'p' }] } }, peers: {} }, me: { id: 'me' } }), c = new Club(f); let n = 0; c.now = 'r'; c.on('msg', () => n++);
  c.heard({ room: 'r', from: 'p', body }); c.heard({ room: 'r', from: 'p', body }); c.heard({ room: 'r', from: 'z', body }); assert.equal(n, 1);
});
test('约时间：回来不来、改期重新问、取消、谁先到都能进、每周往后挪、快到点说一次', { skip, timeout: 30000 }, async () => {
  const relay = await require(path.join(RELAY, 'server.js')).createRelay({ port: 0, host: '127.0.0.1' }), url = `ws://127.0.0.1:${relay.port}`, a = person('甲', url), b = person('乙', url), c = person('丙', url), all = [a, b, c], H = 3600e3;
  try {
    await pair(a, b); await pair(a, c); const B = b.f.me.id, C = c.f.me.id, soon = Date.now() + 26 * H, re = []; a.c.on('re', (m) => re.push(m));
    await assert.rejects(a.c.open({ to: [B], book, when: Date.now() - H }), /已经过了/);
    const id = await a.c.open({ to: [B, C], book, word: '第三章', when: soon, weekly: true }), of = (p) => p.c.view().rooms.find((r) => r.id === id); assert.equal(a.c.now, null, '约了不等于进去'); await until(() => of(b) && of(c), '收到'); assert.equal(of(b).when, soon); assert.equal(of(b).weekly, true);
    b.c.answer(id, 'yes', false); await until(() => of(a).go[B]?.go === 'yes', '乙来'); assert.equal(of(a).go[B].have, false); await until(() => of(c).go[B]?.go === 'yes', '丙也知道乙来'); c.c.answer(id, 'no', true); await until(() => of(b).go[C]?.go === 'no', '乙知道丙不来'); assert.deepEqual(re.map((x) => x.name + x.go), ['乙yes', '丙no']);
    // 当场开一场别的，约好的不受影响
    const now = await a.c.open({ to: [B], book }); assert.ok(of(a)); a.c.leave(true); await until(() => !b.c.view().rooms.some((r) => r.id === now), '那场散了'); assert.ok(of(b));
    // 甲不在，乙和丙也能先进去
    a.f.close(); await b.c.join(id); await c.c.join(id); b.c.state(here, true); await until(() => c.got.some((m) => m.k === 'here' && m.from === B), '甲不在也听得见'); b.c.leave(true); c.c.leave(true); a.f.connect(); await until(() => a.f.status === 'on', '甲回来'); assert.ok(of(b) && of(a), '走了也不会散');
    const when2 = soon + 2 * H; await a.c.alter(id, { when: when2, weekly: true, word: '第四章' }); await until(() => of(b).when === when2 && of(c).when === when2, '改期'); assert.equal(of(b).go[B], undefined); assert.equal(of(b).moved, true); assert.equal(of(b).fresh, true); b.c.answer(id, 'yes', true); c.c.answer(id, 'no', true); await until(() => of(a).go[B] && of(a).go[C] && of(c).go[B] && of(b).go[C], '重新回');
    // 十分钟前说一次；说了不来的不吵；散场后挪到下周同一个钟点，说来的还算来
    const hits = { a: 0, b: 0, c: 0 }; for (const k of ['a', 'b', 'c']) ({ a, b, c })[k].c.on('soon', () => hits[k]++); for (const p of all) { p.c.look(when2 - 11 * 60e3); p.c.look(when2 - 9 * 60e3); p.c.look(when2 - 8 * 60e3); } assert.deepEqual(hits, { a: 1, b: 1, c: 0 });
    for (const p of all) p.c.look(when2 + LATE + 1); for (const p of all) { const d = new Date(p.c.s[id].when), o = new Date(when2); assert.equal(d.getDay(), o.getDay()); assert.equal(d.getHours(), o.getHours()); assert.ok(d > o); assert.equal(p.c.s[id].go[B]?.go, 'yes'); assert.equal(p.c.s[id].go[C], undefined); }
    a.c.drop(id); await until(() => of(b)?.off, '取消了，乙看得见'); await assert.rejects(b.c.join(id), /取消/); b.c.drop(id); assert.equal(of(b), undefined); assert.equal(relay.db.prepare('SELECT count(*) n FROM rooms').get().n, 0, '中转上不留');
  } finally { for (const p of all) p.f.quit(); await relay.close(); }
});
test('日历纸条：时间、每周、特殊字符、长行都对', () => {
  const when = new Date(2027, 0, 6, 20, 0).getTime(), t = ics({ id: 'x', when, weekly: true, word: '读第三章, 带问题; 别忘了\n第二行', people: [{ name: '甲' }, { name: '乙' }], book: { title: '长'.repeat(60) } });
  assert.match(t, /DTSTART:20270106T200000\r\n/); assert.match(t, /RRULE:FREQ=WEEKLY/); assert.match(t, /TRIGGER:-PT10M/); assert.ok(t.replace(/\r\n /g, '').includes('读第三章\\, 带问题\\; 别忘了\\n第二行\\n甲、乙')); assert.ok(t.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
});
