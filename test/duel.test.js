const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { Store } = require('../src/store'), ui = import('../ui/duel.js');
test('对勘：标字能并、能换、能去掉', async () => {
  const { mark } = await ui; let m = mark([], 2, 5, 'y'); m = mark(m, 5, 8, 'y'); assert.deepEqual(m, [[2, 8, 'y']]);
  m = mark(m, 4, 6, 'u'); assert.deepEqual(m, [[2, 4, 'y'], [4, 6, 'u'], [6, 8, 'y']]); assert.deepEqual(mark(m, 2, 8, null), []); assert.deepEqual(mark([[2, 8, 'y']], 3, 5, 'y'), [[2, 3, 'y'], [5, 8, 'y']]);
});
test('对勘：找一句来对，少见的词更算数；AI 的编号要认得', async () => {
  const { kin, picks, nameFrom } = await ui, x = (quote, i) => ({ id: i, quote, created: 1 });
  const l = kin('时间是心灵的延伸', [x('我们的房子很大', 'a'), x('时间到了我们走', 'b'), x('心灵的延伸就是记忆', 'c')]); assert.equal(l[0][0].id, 'c'); assert.equal(l.at(-1)[0].id, 'a');
  assert.deepEqual(picks('好的：\n2|都谈延伸\n9|没有\n2|重复\n1. ｜也行', 3), [[1, '都谈延伸'], [0, '也行']]);
  assert.equal(nameFrom({ author: '[德] 海德格尔 著' }), '海德格尔'); assert.equal(nameFrom({ author: '', title: '书' }), '书');
});
test('对勘：存盘只收认得的，关了再开还在', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-')), s = new Store(d);
  s.putDuel({ id: 'd1', name: '时间', l: '甲', r: '', bad: 1, rows: [{ id: 'r1', q: '问', note: '', l: { ex: 'wr:1', t: '一句', m: [[0, 1, 'y'], [3, 2, 'y'], [0, 1, 'x']], hide: true, g: '猜' }, r: null }] }); s.flush();
  const k = new Store(d).data.duels.d1; assert.deepEqual(k.rows[0].l, { ex: 'wr:1', t: '一句', m: [[0, 1, 'y']], g: '猜', hide: true }); assert.equal(k.bad, undefined); assert.throws(() => s.putDuel({ id: '../x', rows: [] }));
  assert.equal(s.dropDuel('d1').name, '时间'); assert.equal(s.dropDuel('d1'), null);
});
