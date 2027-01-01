// 共读的记录：一场一个文件，书目里只留一行
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { Store } = require('../src/store'), { Logs } = require('../src/club-log');
test('存下、翻开、丢掉再找回；认不得的不存，坏了的说一声', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'log-')), store = new Store(dir), logs = new Logs(store), me = 'a'.repeat(32), pal = 'b'.repeat(32), id = crypto.randomUUID();
  const r = { id, room: 'r', bookId: 'c'.repeat(16), title: '野草', me, start: 1, end: 2, people: [{ id: me, name: '阿树' }, { id: pal, name: '小林' }, { id: 'd'.repeat(32), name: '没来的' }], met: [pal], items: [{ k: 'say', id: 'x', by: pal, at: 1, text: '好' }, { k: 'point', id: 'y', by: me, at: 2, quote: '句' }], inks: [], stops: {} };
  const l = logs.keep(r); assert.deepEqual([l.names, l.said, l.points, l.strokes], [['小林'], 1, 1, 0]); store.flush(); assert.equal(Object.keys(new Store(dir).data.clubs).length, 1); assert.equal(logs.read(id).items.length, 2);
  const back = logs.toss(id); assert.ok(!fs.existsSync(path.join(dir, 'clubs', id + '.json'))); assert.throws(() => logs.read(id), /不见了/); logs.keep(back); assert.equal(logs.read(id).items[0].text, '好');
  assert.throws(() => logs.keep({ ...r, id: '../../library' }), /没有这份记录/); assert.throws(() => logs.keep({ ...r, bookId: '..' }), /没有存下来/);
  fs.writeFileSync(path.join(dir, 'clubs', id + '.json'), '{坏'); assert.throws(() => logs.read(id), /打不开/); store.flush(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows 不让删还开着的，留给系统清 */ }
});
