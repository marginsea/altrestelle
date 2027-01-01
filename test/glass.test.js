const test = require('node:test'), assert = require('node:assert'), g = require('../src/glass');
const now = Date.now(), book = (id, o) => ({ id, title: id, source: 'local', kind: 'book', opened: now - 1000, ...o }), ex = (id, bookId, note, o) => ({ id, bookId, quote: '一句够长的话在这里', title: bookId, note, created: now, ...o });
const data = (o) => ({ books: Object.fromEntries(['a', 'b'].map((i) => [i, book(i)])), excerpts: {}, time: {}, ...o });
test('问句从批注里挑出来，陈述句不算', () => {
  assert.equal(g.asks('这里很妙。他说的“常人”是谁？再看。'), '他说的“常人”是谁？'); assert.equal(g.asks('不是问题。'), ''); assert.equal(g.asks('？'), ''); assert.equal(g.asks('What is it? Fine.'), 'What is it?');
});
test('勾掉问题记得住；批注改了问法，又回到没想明白', () => {
  const d = data({ excerpts: { x: ex('x', 'a', '他是谁？'), f: ex('f', 'a', '', { source: 'friend', theirs: '小林：为什么？' }) } });
  assert.deepEqual(g.view(d, now).rows.map((r) => r.id), ['x']); g.mark(d, 'x', { done: true }); assert.equal(g.view(d, now).rows[0].done, true);
  d.excerpts.x.note = '他到底是谁？'; assert.equal(g.view(d, now).rows[0].done, false); assert.equal(g.mark(d, '没有', { done: true }), null);
});
test('记事：空的不收；书拿走了，事还在', () => {
  const d = data(); assert.throws(() => g.add(d, 'a', '  ')); const t = g.add(d, 'a', '查一下\n原文'); assert.equal(t.text, '查一下 原文'); g.mark(d, t.id, { rest: true }); assert.equal(g.view(d, now).rows[0].rest, true); g.mark(d, t.id, { done: true }); assert.equal(g.view(d, now).rows[0].rest, false);
  d.books.a.removed = true; assert.equal(g.view(d, now).rows[0].bookId, ''); assert.ok(g.drop(d, t.id)); assert.equal(g.view(d, now).rows.length, 0);
});
test('在读最多六本，其余排进更早；读完只对自己的书生效', () => {
  const d = { books: Object.fromEntries(Array.from({ length: 9 }, (_, i) => ['k' + i, book('k' + i, { opened: now - i * 1000 })])), excerpts: {} }; const v = g.view(d, now); assert.equal(v.books.length, 6); assert.equal(v.more.length, 3); assert.equal(v.books[0].id, 'k0');
  g.book(d, 'k0', { finished: true }); assert.equal(g.view(d, now).books.find((b) => b.id === 'k0').finished, true); d.books.w = book('w', { source: 'weread', kind: 'weread', finished: false }); g.book(d, 'w', { finished: true }); assert.equal(d.books.w.finished, false);
});
test('句子：同一天同一句，能搜原文和批注', () => {
  const d = data({ excerpts: Object.fromEntries(Array.from({ length: 5 }, (_, i) => ['e' + i, ex('e' + i, 'a', '批注' + i)])) }); assert.equal(g.cards(d, '', 7).lead.id, g.cards(d, '', 7).lead.id); assert.equal(g.cards(d, '', 7).list.length, 4); assert.equal(g.cards(d, '批注3').list[0].id, 'e3'); assert.equal(g.cards({ books: {}, excerpts: {} }).lead, null);
});
