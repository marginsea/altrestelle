// 书友：两边都是真的收发代码，中转用“贴一下”那一份，只连本机
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { Friends, cleanCard, cleanBook, parseServer, PART } = require('../src/friends'), { Store } = require('../src/store');
const RELAY = process.env.RELAY_DIR ?? path.join(__dirname, '../../便利贴/relay'), skip = !fs.existsSync(path.join(RELAY, 'server.js')) && '没有找到贴一下的中转';
const until = async (f, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await new Promise((r) => setTimeout(r, 15))) { const v = f(); if (v) return v; } throw new Error('等不到：' + what); };
function person(name, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pal-'))) {
  const store = new Store(dir), f = new Friends(dir, { bookFile: (id) => store.bookFile(id), landed: (file, b) => { store.import(file, b); store.flush(); }, lock: (t) => 'x' + t, unlock: (t) => t.slice(1) });
  return { name, dir, store, f, items: () => Object.values(f.s.items) };
}
async function pair(url) {
  const a = person('甲'), b = person('乙'); a.f.setup({ name: '甲', server: url }); b.f.setup({ name: '乙', server: url });
  const { text } = await a.f.invite(); assert.equal(await b.f.join(text), '甲'); await until(() => a.f.s.requests.length, '请求'); await a.f.answer(a.f.s.requests[0].id, true);
  await until(() => Object.keys(b.f.s.peers).length && Object.keys(a.f.s.peers).length, '配对'); return [a, b, b.f.me.id, a.f.me.id];
}
test('配对、送卡片、回话、大书分块、断线接着传、解除', { skip, timeout: 40000 }, async () => {
  const { createRelay } = require(path.join(RELAY, 'server.js')), relay = await createRelay({ port: 0, host: '127.0.0.1' }), url = `ws://127.0.0.1:${relay.port}`;
  const [a, b, B, A] = await pair(url);
  try {
    assert.equal(a.f.view().peers[0].safety, b.f.view().peers[0].safety);
    a.f.send([B], { word: '读到这句想起你', card: { quote: '一株是枣树', note: '', title: '野草', author: '鲁迅', art: 'bay', plate: 'pic', talk: ['不该出去'] } });
    const got = await until(() => b.items()[0], '卡片'); assert.equal(got.word, '读到这句想起你'); assert.ok(!JSON.stringify(got).includes('不该出去'));
    const x = b.store.keepGift(got); assert.equal(x.source, 'friend'); assert.equal(b.store.keepGift(got), x); assert.equal(b.store.putExcerpt({ id: x.id, bookId: x.bookId, quote: x.quote, note: '我也喜欢' }).title, '野草');
    b.f.say(got.id, '我也是'); await until(() => a.items()[0].said.length, '回话'); assert.equal(a.items()[0].said[0].mine, false);

    const src = path.join(a.dir, '大书.pdf'), raw = crypto.randomBytes(PART * 9 + 777); fs.writeFileSync(src, raw); const { book } = a.store.import(src);
    a.f.send([B], { word: '', book: { id: book.id, ext: 'pdf', title: '大书', author: '某人' } });
    const g = await until(() => b.items().find((i) => i.kind === 'book'), '书目'); await new Promise((r) => setTimeout(r, 150)); assert.equal(g.state, 'offer'); assert.equal(a.f.s.outbox.length, 0, '没点收下就不传');
    b.f.want(g.id); await until(() => g.got >= 3, '传了几块'); a.f.quit(); await new Promise((r) => setTimeout(r, 200)); assert.equal(g.state, 'taking');
    // 送的那边退出重开，从存盘的地方接着传
    const a2 = person('甲', a.dir); a2.f.connect(); await until(() => g.state === 'done', '收齐', 15000);
    assert.ok(raw.equals(fs.readFileSync(b.store.bookFile(book.id)))); assert.equal(b.store.data.books[book.id].title, '大书'); assert.equal(fs.readdirSync(path.join(b.dir, 'incoming')).length, 0);
    await until(() => a2.f.s.items[g.id].state === 'done', '对方收下了');
    // 中转上只有密文
    a2.f.send([B], { word: '暗号落在这里', card: { quote: 'x', title: 'y' } }); await until(() => b.items().some((i) => i.word === '暗号落在这里'), '到了');
    // 书拿走了：说清楚，不卡住
    const s2 = path.join(a.dir, '小.txt'); fs.writeFileSync(s2, '很短的一本'); const small = a2.store.import(s2).book; a2.f.send([B], { word: '', book: { id: small.id, ext: 'txt', title: '小', author: '' } });
    const g2 = await until(() => b.items().find((i) => i.book?.title === '小'), '小书'); a2.store.patchBook(small.id, { removed: true }); b.f.want(g2.id); await until(() => g2.state === 'gone', '没有了');
    await a2.f.unpair(B); await until(() => !Object.keys(b.f.s.peers).length, '解除'); assert.throws(() => b.f.say(got.id, '还在吗'), /不是书友/); a2.f.quit();
  } finally { a.f.quit(); b.f.quit(); await relay.close(); }
});
test('传来的东西坏了不放上书架；乱七八糟的字段丢掉', () => {
  const p = person('丙'), peer = { id: 'q', name: '丁' }, id = crypto.randomUUID(); p.f.s.peers.q = peer;
  const data = Buffer.from('真的内容'), b = { id: 'a'.repeat(16), ext: 'txt', title: '书', size: data.length, sha: 'b'.repeat(64) };
  p.f.take(peer, { k: 'book', id, book: b }); p.f.take(peer, { k: 'part', id, n: 0, data: data.toString('base64') }); assert.equal(p.f.s.items[id].state, 'offer', '没要的不收');
  p.f.want(id); p.f.take({ id: 'z' }, { k: 'part', id, n: 0, data: '' }); p.f.take(peer, { k: 'part', id, n: 0, data: data.toString('base64') });
  assert.equal(p.f.s.items[id].state, 'lost'); assert.equal(Object.keys(p.store.data.books).length, 0);
  p.f.take(peer, { k: 'card', id: '../../x', card: { quote: 'x' } }); assert.equal(Object.keys(p.f.s.items).length, 1);
  assert.equal(cleanBook({ ...b, ext: 'app' }), null); assert.equal(cleanBook({ ...b, id: '../..' }), null); assert.equal(cleanBook({ title: 'x', link: 'https://evil.test/' }), null); assert.equal(cleanBook({ title: 'x', link: 'javascript:1' }), null);
  assert.equal(cleanCard({ quote: ' ' }), null); assert.equal(cleanCard({ quote: 'x', art: 'constructor' }).art, undefined); assert.equal(cleanCard({ quote: 'x', loc: { page: 1, start: 0, end: 3, to: { page: 1e9, end: 1 } } }).loc.to, undefined);
  assert.throws(() => parseServer('file:///etc')); assert.throws(() => Friends.invitation('你好')); assert.equal(parseServer('https://a.test/'), 'wss://a.test'); p.f.quit();
});
test('名片一直有效、能给很多人，换了旧的就作废；中转不认名片就退回一次性的', { skip, timeout: 20000 }, async () => {
  const { createRelay } = require(path.join(RELAY, 'server.js')), relay = await createRelay({ port: 0, host: '127.0.0.1' }), url = `ws://127.0.0.1:${relay.port}`, [a, b, c] = ['甲', '乙', '丙'].map((n) => { const p = person(n); p.f.setup({ name: n, server: url, line: '在读鲁迅' }); return p; });
  try {
    const one = await a.f.card(); assert.equal(one.once, false); assert.match(one.text, /^甲的名片，在读鲁迅\n/); assert.equal((await a.f.card()).text, one.text, '再拷还是同一张');
    assert.match((await a.f.card(false, '正在一起读《野草》')).text, /\n正在一起读《野草》\n/); await assert.rejects(a.f.join(one.text), /自己的/);
    for (const p of [b, c]) { assert.equal(await p.f.join(one.text.replace(/\n/g, ' ')), '甲'); await until(() => a.f.s.requests.some((r) => r.name === p.name), p.name + '来了'); await a.f.answer(a.f.s.requests[0].id, true); await until(() => Object.keys(p.f.s.peers).length, p.name + '加上了'); }
    const two = await a.f.card(true); assert.notEqual(two.text, one.text); const d = person('丁'); d.f.setup({ name: '丁', server: url }); await assert.rejects(d.f.join(one.text), /不对|过期/); assert.equal(await d.f.join(two.text), '甲');
    delete a.f.s.card; const tx = a.f.tx.bind(a.f); a.f.tx = (m) => m.t === 'card' ? true : tx(m); const old = await a.f.card(); assert.equal(old.once, true); assert.match(old.text, /#[0-9A-Z]{8}$/); d.f.quit();
  } finally { for (const p of [a, b, c]) p.f.quit(); await relay.close(); }
});
