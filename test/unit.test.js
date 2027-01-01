const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Store, toMarkdown } = require('../src/store'), wr = require('../src/weread');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'reader-'));

test('存盘、重开、坏文件用备份救回', () => {
  const d = tmp(), f = path.join(d, 'a.txt'); fs.writeFileSync(f, '你好');
  const s = new Store(d), { book } = s.import(f);
  assert.equal(s.import(f).had, true);
  const x = s.putExcerpt({ bookId: book.id, quote: '你好', loc: { cfi: 'x' } });
  s.flush(); s.patchBook(book.id, { fraction: .5, id: '坏' }); s.flush();
  assert.equal(new Store(d).data.books[book.id].id, book.id);
  fs.writeFileSync(path.join(d, 'library.json'), '{坏了');
  assert.equal(new Store(d).data.excerpts[x.id].quote, '你好');
  assert.throws(() => s.import(__filename), /打不开/);
  assert.throws(() => s.putExcerpt({ bookId: '没有', quote: 'x' }));
});
test('书拿走以后卡片还在，再加回来接得上', () => {
  const d = tmp(), f = path.join(d, 'a.txt'); fs.writeFileSync(f, '你好');
  const s = new Store(d), { book } = s.import(f); s.putExcerpt({ bookId: book.id, quote: '你好' });
  s.patchBook(book.id, { removed: true, fraction: .3 });
  assert.equal(s.bookFile(book.id), null); assert.equal(Object.keys(s.data.excerpts).length, 1);
  const again = s.import(f); assert.equal(again.book.fraction, .3); assert.equal(again.book.removed, false);
});
test('微信读书：划线和想法合成一条，本地批注不被覆盖，两边删除都算数', () => {
  const marks = { chapters: [{ chapterUid: 3, chapterIdx: 2, title: '第二章' }], updated: [{ bookmarkId: 'a', chapterUid: 3, range: '1-5', markText: '一句', createTime: 10 }, { bookmarkId: 'b', chapterUid: 3, range: '8-9', markText: '二句', createTime: 11 }] };
  const reviews = [{ review: { reviewId: 'r1', chapterUid: 3, range: '1-5', content: '我的想法', abstract: '一句' } }, { review: { reviewId: 'r2', content: '整本书评' } }];
  const list = wr.marksToExcerpts('wr1', marks, reviews);
  assert.equal(list.length, 2); assert.equal(list[0].theirs, '我的想法'); assert.equal(list[0].chapter, '第二章');
  const s = new Store(tmp()); s.data.books.wr1 = { id: 'wr1', title: '书', author: '人', source: 'weread' };
  assert.equal(wr.merge(s.data, 'wr1', list).added, 2);
  s.putExcerpt({ ...s.data.excerpts['wr-a'], note: '本地批注' });
  wr.merge(s.data, 'wr1', list); assert.equal(s.data.excerpts['wr-a'].note, '本地批注');
  s.dropExcerpt('wr-b'); wr.merge(s.data, 'wr1', list); assert.equal(s.data.excerpts['wr-b'], undefined);
  assert.equal(wr.merge(s.data, 'wr1', []).gone, 0); assert.ok(s.data.excerpts['wr-a']);
});
test('微信读书：只认官方网址', () => {
  assert.equal(wr.okLink('https://weread.qq.com/web/reader/1'), 'https://weread.qq.com/web/reader/1');
  for (const u of ['weread://x', 'http://weread.qq.com/', 'https://weread.qq.com.evil.com/', 'javascript:1', null]) assert.equal(wr.okLink(u), null);
});
test('导出文字按书和章节分组', () => {
  const md = toMarkdown([{ bookId: 1, title: '甲', author: '人', chapter: '一', quote: 'a\nb', note: '批' }, { bookId: 1, title: '甲', chapter: '一', quote: 'c' }, { bookId: 2, title: '乙', quote: 'd' }]);
  assert.equal(md, '# 甲\n\n人\n\n## 一\n\n> a\n> b\n\n批\n\n> c\n\n\n# 乙\n\n> d\n');
});
test('TXT：编码、分章、长文分段', async () => {
  const { decode, split } = await import('../ui/txt.js');
  assert.equal(decode(new Uint8Array([0xc4, 0xe3, 0xba, 0xc3]).buffer), '你好');
  const p = split('序\n　　甲\n第一章 开头\n乙\n第十二回\n丙', 't');
  assert.deepEqual(p.map((x) => x.title), ['序', '第一章 开头', '第十二回']); assert.equal(p[0].lines[0], '甲');
  assert.equal(split(Array(1500).fill('字').join('\n'), 't').length, 3);
  assert.equal(split('第一章讲的是他后来怎么走到这里来的，这一句其实是正文而不是标题所以很长很长很长很长很长很长很长很长。', 't')[0].title, '');
});

test('微信读书书架：电子书和有声书都算，封面只从腾讯的图床取', () => {
  const { clean, sizes } = require('../src/covers');
  const l = wr.shelfToBooks({ books: [{ bookId: 1, title: '书', readUpdateTime: 5, updateTime: 9, isTop: 1 }, { bookId: 2, title: '新书', updateTime: 9 }], albums: [{ albumInfo: { albumId: 3, name: '听', trackCount: 8 } }], mp: {} });
  assert.deepEqual(l.map((b) => [b.id, b.kind, b.opened, b.top]), [['wr1', 'weread', 5000, true], ['wr2', 'weread', 0, false], ['wa3', 'album', 0, false]]);
  assert.equal(clean('http://wfqqreader-1252317822.image.myqcloud.com/cover/1/s_1.jpg'), 'https://wfqqreader-1252317822.image.myqcloud.com/cover/1/s_1.jpg');
  for (const u of ['https://evil.com/a.jpg', 'https://weread.qq.com.evil.com/a.jpg', 'file:///etc/passwd', 'http://127.0.0.1/a', 'https://cdn.weread.qq.com:8080/a', '', null]) assert.equal(clean(u), null);
  assert.deepEqual(sizes('https://x/s_1.jpg'), ['https://x/t9_1.jpg', 'https://x/s_1.jpg']);
});

test('接自己的 API：地址认得全，密钥不走明文，DeepSeek 的参数不发给别家', () => {
  const ai = require('../src/ai');
  assert.equal(ai.where('').url, 'https://api.deepseek.com/chat/completions');
  assert.equal(ai.where('https://api.moonshot.cn/v1/').url, 'https://api.moonshot.cn/v1/chat/completions');
  assert.equal(ai.where('https://x.cn/v1/chat/completions').url, 'https://x.cn/v1/chat/completions');
  assert.equal(ai.where('http://localhost:11434/v1').local, true);
  for (const u of ['http://api.deepseek.com', 'http://x.cn/v1', 'api.x.cn', 'ftp://x.cn', 'https://a:b@x.cn', 'http://localhost.evil.com']) assert.throws(() => ai.where(u));
  assert.equal(ai.where('https://api.deepseek.com.evil.com').deepseek, false);
  assert.deepEqual(ai.body(ai.where('https://x.cn/v1'), 'm', true), { model: 'm' });
  assert.equal(ai.body(ai.where(''), 'deepseek-flash', true).model, 'deepseek-flash');
  assert.equal(ai.body(ai.where(''), 'deepseek-v4-pro').model, 'deepseek-v4-pro');
});
test('阅读统计按北京时间分日子', () => {
  assert.equal(wr.day(Date.UTC(2026, 2, 3, 16) / 1000), '2026-03-04');
  assert.equal(wr.day(Date.UTC(2026, 2, 4, 15, 59) / 1000), '2026-03-04');
});
test('自己的书读的时间并进日历，同一天不重复数天数', () => {
  const s = new Store(tmp()); s.data.books.a = { id: 'a', title: '我的书', source: 'local' }; s.data.books.wr1 = { id: 'wr1', source: 'weread' };
  for (let i = 0; i < 6; i++) { s.addTime('2026-03-04', 'a', 15); s.addTime('2026-03-05', 'a', 15); }
  s.addTime('2026-03-05', 'wr1', 15); s.addTime('2026-03-05', 'a', 9999); s.addTime('2026-03-05', 'a', -5);
  const base = { ...wr.blank(2026), total: 1000, readDays: 1, had: 2, days: { '2026-03-04': 1000 }, top: [{ title: '那边的', sec: 1000 }] }, r = wr.withLocal(base, s.data.time, s.data.books);
  assert.equal(r.readDays, 2); assert.equal(r.total, 1240); assert.equal(r.days['2026-03-04'], 1090); assert.deepEqual(r.top.map((x) => x.title), ['那边的', '我的书']); assert.equal(base.total, 1000);
  assert.equal(wr.withLocal(wr.blank(2025), s.data.time, s.data.books).total, 0);
  // 月份只算那个月；两边都读过的同一本，时间相加、只算一本；读完的按那天归月
  s.addTime('2026-04-01', 'a', 60); Object.assign(s.data.books.a, { author: '鲁迅', finished: true, ended: Date.UTC(2026, 2, 31, 17) });
  const mar = wr.withLocal({ ...wr.blank(2026, 3), had: 1, top: [{ id: 'wr9', title: '《我的书》', sec: 100 }] }, s.data.time, s.data.books), apr = wr.withLocal(wr.blank(2026, 4), s.data.time, s.data.books);
  assert.equal(mar.total, 240); assert.equal(mar.had, 1); assert.deepEqual(mar.top, [{ id: 'wr9', title: '《我的书》', sec: 340 }]); assert.equal(mar.mine.length, 0);
  assert.equal(apr.total, 60); assert.equal(apr.had, 1); assert.deepEqual(apr.mine.map((x) => x.id), ['a']);
  const own = wr.ownDone(s.data.books.a, s.bookDays('a'), 3); assert.deepEqual([own.start, own.finish, own.sec, own.days, own.notes], ['2026-03-04', '2026-04-01', 300, 3, 3]);
});

test('流程画布：结论排在所有前提后面，兄弟不重叠，绕圈的线不卡住', async () => {
  const { place, tree, outline } = await import('../ui/flow.js');
  const n = (...ids) => ids.map((id) => ({ id, t: id })), l = (...ps) => ps.map(([a, b, t], i) => ({ id: 'l' + i, a, b, t })), sz = (ns) => new Map(ns.map((x, i) => [x.id, { w: 120 + i * 13, h: 40 + i * 9 }]));
  const ns = n('p1', 'p2', 'c', 'k1', 'k2', 'k3'), ls = l(['p1', 'c', '所以'], ['p2', 'c'], ['c', 'k1'], ['c', 'k2'], ['c', 'k3'], ['k3', 'p1']);
  for (const dir of ['r', 'c']) {
    const s = sz(ns), p = place(ns, ls, s, dir), m = dir === 'r' ? 'x' : 'y', w = dir === 'r' ? 'w' : 'h';
    assert.ok(p.get('c')[m] >= Math.max(p.get('p1')[m] + s.get('p1')[w], p.get('p2')[m] + s.get('p2')[w]));
    for (const a of ns) for (const b of ns) if (a !== b) { const A = p.get(a.id), B = p.get(b.id), x = s.get(a.id), y = s.get(b.id); assert.ok(A.x + x.w <= B.x || B.x + y.w <= A.x || A.y + x.h <= B.y || B.y + y.h <= A.y, `${dir} ${a.id} ${b.id}`); }
  }
  assert.ok(!('_back' in ls[0])); assert.equal(tree(n('a', 'b'), l(['a', 'b'], ['b', 'a'])).roots.length, 1);
  const long = Array.from({ length: 2500 }, (_, i) => ({ id: 'n' + i, t: '' })); assert.equal(place(long, l(...long.slice(1).map((x, i) => ['n' + i, x.id])), new Map(long.map((x) => [x.id, { w: 9, h: 9 }]))).size, 2500);
  assert.match(outline({ name: '论证', nodes: ns, links: ls }), /- p1\n {2}- （所以）c\n {4}- k1/); assert.match(outline({ nodes: ns, links: ls }), /另外连着的：[\s\S]*p2 → c/);
});
test('导图存得下，坏的线和多余的字段不收', () => {
  const s = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'rm-'))), m = s.putMap({ bookId: 'b', kind: 'flow', evil: 1, nodes: [{ id: 'a', t: '甲', x: 1.4, y: NaN, evil: 1 }, { id: 'a', t: '重' }, { id: 'q', ex: 'e', q: '句', note: '想', loc: { cfi: 'x' }, b: 'b' }], links: [{ id: 'l', a: 'a', b: 'q' }, { id: 'z', a: 'a', b: '没有' }] });
  assert.equal(m.nodes.length, 2); assert.equal(m.links.length, 1); assert.ok(!('evil' in m) && !('evil' in m.nodes[0])); assert.equal(m.nodes[0].x, 1); assert.equal(m.nodes[1].loc.cfi, 'x');
  s.flush(); const again = new Store(s.dir); assert.equal(again.data.maps[m.id].nodes[0].t, '甲'); assert.throws(() => s.putMap({ nodes: 1 })); assert.equal(s.dropMap(m.id).id, m.id); assert.equal(s.dropMap(m.id), null);
});
test('摘录自己长进导图：按章节先后，删掉的不回来，撕掉的跟着走', async () => {
  const { grow, tree } = await import('../ui/flow.js'); let k = 0; const uid = () => 'u' + ++k, x = (id, chapter) => ({ id, chapter }), m = { nodes: [], links: [] }, all = [x('a', '一'), x('b', '一'), x('c', '二')], has = (l) => (id) => l.some((e) => e.id === id);
  assert.equal(grow(m, [all[0], all[2]], '书', has(all), uid), true); const kids = (g) => { const n = m.nodes.find((e) => e.g === g); return tree(m.nodes, m.links).kids.get(n.id).map((i) => { const e = m.nodes.find((o) => o.id === i); return e.ex ?? e.g; }); };
  assert.deepEqual(kids('book'), ['ch:一', 'ch:二']); grow(m, [x('z', '零'), ...all], '书', () => true, uid); assert.deepEqual(kids('book'), ['ch:零', 'ch:一', 'ch:二']); assert.deepEqual(kids('ch:一'), ['a', 'b']);
  assert.equal(grow(m, all, '书', () => true, uid), false); const b = m.nodes.find((n) => n.ex === 'b'); m.nodes = m.nodes.filter((n) => n !== b); m.links = m.links.filter((l) => l.b !== b.id); assert.equal(grow(m, all, '书', () => true, uid), false);
  assert.equal(grow(m, [all[0], all[1]], '书', has(all.slice(0, 2)), uid), true); assert.ok(!m.nodes.some((n) => n.ex === 'c')); grow(m, all, '书', has(all), uid); assert.ok(m.nodes.some((n) => n.ex === 'c'));
});

test('画布：材料顺着线走，改了前面后面就变', async () => {
  const { feed, blocks, article, material, reaches, ready, READY, kOf } = await import('../ui/wire.js'); const ex = { a: { id: 'a', quote: '甲句', note: '批', title: '书', chapter: '一' }, b: { id: 'b', quote: '乙句', title: '书', chapter: '二' } }, xs = Object.values(ex), run = (m) => feed(m, (n) => ex[n.ex], xs);
  const m = { nodes: [{ id: '1', ex: 'a' }, { id: '2', k: 'ex', ex: 'b' }, { id: 'g', k: 'arg', t: '结论' }, { id: 'o', k: 'out' }], links: [{ id: 'x', a: '1', b: 'g' }, { id: 'y', a: '2', b: 'g', i: 1 }, { id: 'z', a: 'g', b: 'o' }, { id: 'w', a: '1', b: 'o' }] };
  const v = run(m); assert.deepEqual(v.get('g').ins.map((i) => i.length), [1, 1]); assert.deepEqual(blocks(v.get('o').ins[0]).map((b) => (b.rel ?? '') + b.text), ['结论', '甲句', '批', '反驳乙句']); // 两路过来的甲句只写一次
  assert.equal(article('题', v.get('o').ins[0]), '# 题\n\n结论\n\n> 甲句\n>\n> —— 《书》 一\n\n批\n\n（反驳）\n\n> 乙句\n>\n> —— 《书》 二\n');
  m.nodes[2].t = ''; assert.deepEqual(blocks(run(m).get('o').ins[0]).map((b) => b.text), ['甲句', '批', '乙句']); // 还没写结论，依据照样过去
  assert.match(material(v.get('o').ins[0]).text, /读者写的：结论[\s\S]*原文“甲句”（《书》 一）；读者批注：批/); assert.equal(material(v.get('o').ins[0], 20).left > 0, true);
  assert.equal(reaches(m.links, '1', 'o'), true); assert.equal(reaches(m.links, 'o', '1'), false);
  const ring = run({ nodes: [{ id: 'p', t: '一' }, { id: 'q', t: '二' }], links: [{ id: 'l', a: 'p', b: 'q' }, { id: 'k', a: 'q', b: 'p' }] }); assert.equal(ring.size, 2); assert.equal(kOf({ ex: 'a' }), 'ex'); assert.equal(kOf({ k: 'constructor' }), 'note');
  let k = 0; for (const [name] of READY) { const r = ready(name, xs, () => 'u' + ++k); assert.ok(r.nodes.length > 3 && r.links.length >= r.nodes.length - 1 && r.nodes.filter((n) => n.k === 'out').length === (name === '一张概念图' ? 0 : 1)); }
});
test('标亮跟着字走；标题和标亮传到成文和 AI', async () => {
  const { feed, article, material, moveLit, flipLit, cutLit } = await import('../ui/wire.js');
  const lit = (t, hl) => cutLit(t, hl).filter((x) => x[1]).map((x) => x[0]), t = '有限的游戏为了赢'; let hl = flipLit(undefined, 6, 8, t.length); assert.deepEqual(lit(t, hl), ['了赢']);
  hl = flipLit(undefined, 0, 2, t.length); let u = '那些' + t; hl = moveLit(hl, t, u); assert.deepEqual(lit(u, hl), ['有限']); let v = u.replace('有限', '有局限'); assert.deepEqual(lit(v, moveLit(hl, u, v)), ['有局限']); assert.equal(moveLit(hl, u, u.replace('有限', '')), undefined); assert.equal(moveLit(hl, u, ''), undefined);
  assert.deepEqual(flipLit([[0, 6]], 2, 4, 8), [[0, 2], [4, 6]]); assert.deepEqual(flipLit([[0, 2], [4, 6]], 1, 5, 8), [[0, 6]]); assert.equal(flipLit([[2, 4]], 2, 4, 8), undefined);
  const m = { nodes: [{ id: 'a', k: 'note', h: '有限的游戏', t: ' 有限的游戏为了赢', hl: [[7, 9]] }, { id: 'b', k: 'note', h: '只有标题', t: '' }, { id: 'o', k: 'out' }], links: [{ id: 'x', a: 'a', b: 'o', t: '所以' }, { id: 'y', a: 'b', b: 'o' }] }, items = feed(m, () => null, []).get('o').ins[0];
  assert.equal(article('', items), '## （所以）有限的游戏\n\n有限的游戏为**了赢**\n\n## 只有标题\n'); assert.match(material(items).text, /〔所以〕读者写的：【有限的游戏】有限的游戏为了赢（其中标亮：了赢）\n2\. 读者写的：【只有标题】/);
});
test('画布存下标题、标亮、四边和分组，不认的丢掉', () => {
  const s = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'rg-'))), p = s.putMap({ what: 'board', kind: 'free', nodes: [{ id: 'a', k: 'note', h: '题', t: '一二三', hl: [[0, 2], [3, 1], 'x', [0, 1.5]] }, { id: 'b', k: 'note', t: '' }], links: [{ id: 'l', a: 'a', b: 'b', sa: 'b', sb: 't' }, { id: 'k', a: 'b', b: 'a', sa: 'r', sb: 'tr' }], groups: [{ id: 'g', name: '组', tone: 'mist', ids: ['a', 'zz'] }, { id: 'h', name: '重', ids: ['a'] }] });
  assert.deepEqual([p.nodes[0].h, p.nodes[0].hl, p.links.map((l) => [l.sa, l.sb]), p.groups], ['题', [[0, 2]], [['b', 't'], [undefined, undefined]], [{ id: 'g', name: '组', tone: 'mist', ids: ['a'] }]]); assert.equal(s.putMap({ nodes: [], links: [], groups: [{ id: 'g', ids: [] }] }).groups, undefined);
});
test('旧的自由画布归画布，自动排的归导图，节点和线都在', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rm-')), n = [{ id: 'a', t: '甲', x: 5, y: 6, fold: true }, { id: 'b', ex: 'e', q: '句' }], l = [{ id: 'l', a: 'a', b: 'b', t: '反驳' }];
  fs.writeFileSync(path.join(dir, 'library.json'), JSON.stringify({ books: {}, excerpts: {}, settings: {}, maps: { f: { id: 'f', bookId: 'k', kind: 'free', auto: true, nodes: n, links: l }, t: { id: 't', bookId: 'k', kind: 'flow', auto: true, nodes: n, links: l } } }));
  const s = new Store(dir), { f, t } = s.data.maps; assert.deepEqual([f.what, f.auto, f.nodes[0].fold, f.nodes[0].x, f.links[0].t, t.what, t.auto, t.nodes[0].fold], ['board', false, undefined, 5, '反驳', 'map', true, true]);
  const p = s.putMap({ what: 'board', kind: 'flow', nodes: [{ id: 'a', k: 'ask', way: '挑矛盾', a: '答', sig: 'z', evil: 1 }, { id: 'b', k: 'arg' }], links: [{ id: 'l', a: 'a', b: 'b', i: 1 }] }); assert.deepEqual([p.what, p.nodes[0].k, p.nodes[0].a, p.nodes[0].evil, p.links[0].i], ['board', 'ask', '答', undefined, 1]);
});
