const test = require('node:test'), assert = require('node:assert/strict');
test('界面英文：按钮、数目、日期', async () => {
  const { put } = await import('../ui/lang.js');
  for (const [a, b] of [['书架', 'Shelf'], ['1 本', '1 book'], ['12 本', '12 books'], ['2026 年 12 月 31 日', 'Dec 31, 2026'], ['一共 13 小时 3 分', '13 h 3 min in all'], ['下周四 22:44', 'Next Thu 22:44'], ['第七封信，今天', '第七封信, Today'], ['《野草》读完了', 'Finished 野草'], ['全部 12', 'All 12']]) assert.equal(put(a), b, a);
});
test('书名和自己写的话不会被拆开翻', async () => {
  const { put } = await import('../ui/lang.js');
  for (const t of ['存在与时间', '查里尔克写这封信时在哪', '春天来了', '和平年代', '跟着感觉走', '此在的“本质”在于它的生存。', '我将大笑，我将歌唱']) assert.equal(put(t), null, t);
});
test('书友的名字认得出', async () => {
  const { put, know } = await import('../ui/lang.js'); assert.equal(put('小林来了'), null); know(() => ['小林']); assert.equal(put('小林来了'), '小林 joined'); know(() => []);
});
test('英文表没有空的、没有对不上的空位', async () => {
  const { default: L } = await import('../ui/en.js'), seen = new Set();
  for (const l of L.split('\n').filter(Boolean)) { const i = l.indexOf('=', 1), zh = l.slice(0, i), en = l.slice(i + 1); assert.ok(i > 0 && en, l); assert.ok(!seen.has(zh), '重了 ' + zh); seen.add(zh); for (const m of en.matchAll(/\{(\d)/g)) assert.ok(zh.includes(`{${m[1]}}`), l); }
});
