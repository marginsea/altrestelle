const test = require('node:test'), assert = require('node:assert'), { look, hard, brief, tidy } = require('../src/dict');
const first = async (...a) => (await look(...a)).list[0];

test('变了形的词，查到本词，说得出是哪种变化', async () => {
  const ran = await look('ran'); assert.equal(ran.list[0].w, 'run'); assert.equal(ran.list[0].how, '过去式');
  assert.equal((await first('elegies')).w, 'elegy'); assert.match((await first('Cicero’s')).t[0], /西塞罗/);
  assert.deepEqual((await look('leaves')).list.map((x) => x.w).sort().slice(0, 2), ['leaf', 'leave']);
});
test('一个词两个来历，常用的在前，另一个也给', async () => {
  const l = (await look('found')).list.map((x) => x.w); assert.equal(l[0], 'find'); assert.ok(l.includes('found'));
  assert.equal((await first('interesting')).w, 'interesting');
});
test('书里的写法收拾干净：标点、弯引号、连字、软连字符、断行', async () => {
  assert.equal(tidy('“ubiquitous,”'), 'ubiquitous'); assert.equal((await first('ﬁction')).w, 'fiction'); assert.equal((await first('ubi\u00adquitous')).w, 'ubiquitous');
  assert.equal((await first('organisations')).w.slice(0, 8), 'organisa'.slice(0, 8)); assert.ok((await first('well-known')).t.length);
});
test('大写的专名和小写的词分得开', async () => { assert.ok((await first('mercury')).t.length); assert.ok((await first('March', 'It was in ')).t.length); });
test('词组：带变化的、隔着代词的、one’s 都认，标点那边不够', async () => {
  assert.equal((await look('took', 'The plane ', ' off at noon.')).phrase.w, 'take off'); assert.equal((await look('off', 'He took it ', ' and left.')).phrase.w, 'take off');
  assert.equal((await look('mind', 'She made up her ', ' to go')).phrase.w, "make up one's mind"); assert.equal((await look('terms', 'in ', ' of style')).phrase.w, 'in terms of');
  assert.equal((await look('took', 'What it ', ', off and on')).phrase?.w === 'take off', false); assert.equal((await look('put up with')).list[0].w, 'put up with');
});
test('词根和近义词', async () => {
  const h = await look('homicide'); assert.deepEqual(h.roots.map((r) => r.t), ['人', '切，杀']); assert.ok(h.roots.every((r) => r.ex.length && r.ex.every((x) => x.t)));
  assert.ok((await first('ubiquitous')).d[0].syn.includes('omnipresent'));
});
test('查不到的不乱猜', async () => { const r = await look('zzqxv'); assert.equal(r.list.length, 0); assert.equal(await look('中文'), null); assert.equal(await look(''), null); });
test('短意思跟着词性走，不带括号里的话', async () => { assert.equal(brief(['n. 令人讨厌的人, 孔', 'vt. 使烦扰, 钻孔'], 'v'), '使烦扰'); assert.equal(brief(['vt. 委托(托付), 犯罪']), '委托'); });
test('难词：按水平挑，认识的不注，生词总注', async () => {
  const w = ['the', 'ubiquitous', 'gravitas', 'elegies', 'mood', 'happily', 'table', 'walked', 'drastic'], h = await hard(w, 'cet6'); assert.deepEqual(Object.keys(h).sort(), ['elegies', 'gravitas', 'ubiquitous']); assert.equal(h.elegies.k, 'elegy');
  assert.ok('drastic' in await hard(w, 'gk')); assert.ok(!('ubiquitous' in await hard(w, 'gre'))); assert.ok(!('elegies' in await hard(w, 'cet6', ['elegy']))); assert.ok('table' in await hard(w, 'cet6', [], ['table'])); assert.deepEqual(await hard(w, 0), {});
});
test('一整章也快', async () => { const w = Array.from({ length: 6000 }, (_, i) => ['ubiquitous', 'elegy', 'walked', 'the'][i % 4] + (i > 200 ? String.fromCharCode(97 + i % 26) : '')); const t = Date.now(); await hard(w, 'cet6'); assert.ok(Date.now() - t < 2500); });
test('原句切得准：缩写不断句，两段不串', async () => {
  const { sentenceOf } = await import('../ui/lexis.js');
  assert.deepEqual(sentenceOf('He left. The', 'tone of it, cf. Mr. Hall, was odd. Then'), ['The ', ' tone of it, cf. Mr. Hall, was odd.']); assert.deepEqual(sentenceOf('a', 'schoolbook by Virgil.What survives'), ['a ', ' schoolbook by Virgil.']); assert.deepEqual(sentenceOf('It ended (', ').'), ['It ended (', ').']);
});
test('难词的复数看本词', async () => { assert.equal((await hard(['hexameters'], 'cet6')).hexameters.k, 'hexameter'); });
