// 共读的记录：一场一个文件，放在资料夹的 clubs 里（笔迹多，不和书目挤在一起）；书目里只记一行：哪天、和谁、几句
const fs = require('fs'), path = require('path');
const ID = /^[0-9a-f-]{36}$/, WHO = /^[0-9a-f]{32}$/, MOST = 2e7;
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', num = (v) => Number.isFinite(v) ? v : 0, list = (v, n) => (Array.isArray(v) ? v : []).slice(0, n).filter((x) => x && typeof x === 'object');

class Logs {
  constructor(store) { this.store = store; this.dir = path.join(store.dir, 'clubs'); }
  get all() { return this.store.data.clubs ??= {}; }
  file(id) { if (!ID.test(id)) throw new Error('没有这份记录'); return path.join(this.dir, id + '.json'); }
  keep(r) {
    const f = this.file(r?.id); if (!/^[0-9a-f]{16}$/.test(r.bookId)) throw new Error('这份记录没有存下来');
    const people = list(r.people, 8).map((p) => ({ id: str(p.id, 32), name: str(p.name, 30) || '书友' })).filter((p) => WHO.test(p.id)), items = list(r.items, 5000), inks = list(r.inks, 2000), met = (Array.isArray(r.met) ? r.met : []).filter((i) => WHO.test(i));
    const full = { id: r.id, room: str(r.room, 40), bookId: r.bookId, title: str(r.title, 300), me: str(r.me, 32), start: num(r.start), end: num(r.end), people, met, items, inks, stops: r.stops && typeof r.stops === 'object' ? r.stops : {} }, text = JSON.stringify(full); if (text.length > MOST) throw new Error('这份记录太大，没有存下来');
    // 先写临时文件再换名，写到一半断了，旧的还在
    fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(f + '.tmp', text); fs.renameSync(f + '.tmp', f);
    const n = (k) => items.filter((i) => i.k === k).length, line = { id: r.id, room: full.room, bookId: r.bookId, title: full.title, start: full.start, end: full.end, names: people.filter((p) => p.id !== full.me && met.includes(p.id)).map((p) => p.name), said: n('say'), points: n('point'), strokes: inks.length };
    this.all[r.id] = line; this.store.touch(); return line;
  }
  read(id) { const f = this.file(id); if (!this.all[id] || !fs.existsSync(f)) throw new Error('这份记录的文件不见了'); try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { throw new Error('这份记录打不开了'); } }
  // 丢掉时把内容交回去，好让人反悔
  toss(id) { let r = null; try { r = this.read(id); } catch { /* 文件早没了 */ } fs.rmSync(this.file(id), { force: true }); delete this.all[id]; this.store.touch(); return r; }
}
module.exports = { Logs };
