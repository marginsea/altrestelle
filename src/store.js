// 书和摘录都存在本机。每次写盘先写临时文件再换名，旧的一份留作 .bak。
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const KINDS = { epub: 'book', mobi: 'book', azw3: 'book', azw: 'book', fb2: 'book', fbz: 'book', cbz: 'book', txt: 'txt', pdf: 'pdf' };

// 导图的形式、节点的样子、手拖过的位置
const FORMS = new Set(['vine', 'side', 'river', 'star', 'ring', 'paste']), LOOKS = new Set(['line', 'big', 'hand', 'slip', 'old', 'pic', 'card', 'bit']);
const pins = (p, num) => { const o = {}; for (const f of FORMS) if (Array.isArray(p[f]) && p[f].length === 2 && p[f].every(Number.isFinite)) o[f] = p[f].map(num); return Object.keys(o).length ? o : undefined; };
class Store {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(path.join(dir, 'books'), { recursive: true });
    this.data = { books: {}, excerpts: {}, settings: {} };
    this.timer = null;
    this.file = path.join(dir, 'library.json');
    for (const f of [this.file, this.file + '.bak']) {
      if (!fs.existsSync(f)) continue;
      try { this.data = { ...this.data, ...JSON.parse(fs.readFileSync(f, 'utf8')) }; break; }
      catch { fs.copyFileSync(f, `${f}.坏-${Date.now()}`); }
    }
    // 导图和画布原来是一样东西：自己摆的归画布，自动排的归导图
    for (const m of Object.values(this.data.maps ?? {})) if (!m.what) { m.what = m.kind === 'free' ? 'board' : 'map'; if (m.what === 'board') { m.auto = false; for (const n of m.nodes) delete n.fold; } }
  }
  flush() {
    clearTimeout(this.timer); this.timer = null;
    const tmp = this.file + '.tmp', fd = fs.openSync(tmp, 'w');
    fs.writeSync(fd, JSON.stringify(this.data)); fs.fsyncSync(fd); fs.closeSync(fd);
    if (fs.existsSync(this.file)) fs.copyFileSync(this.file, this.file + '.bak');
    fs.renameSync(tmp, this.file);
  }
  touch() { this.timer ??= setTimeout(() => this.flush(), 400); }

  // as：书友送来的，文件名是临时的，书名、作者和格式由书目给
  import(src, as) {
    const ext = as?.ext ?? path.extname(src).slice(1).toLowerCase();
    if (!KINDS[ext]) throw new Error('这种文件还打不开');
    const buf = fs.readFileSync(src);
    if (!buf.length) throw new Error('这个文件是空的');
    const id = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16);
    const old = this.data.books[id];
    if (old && !old.removed) return { book: old, had: true };
    const dir = path.join(this.dir, 'books', id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'book.' + ext), buf);
    const book = this.data.books[id] = {
      title: as?.title ?? path.basename(src, path.extname(src)), author: as?.author ?? '', ...(as ? { parsed: true } : {}), bookmarks: [], added: Date.now(),
      ...old, id, ext, kind: KINDS[ext], source: 'local', opened: Date.now(), removed: false,
    };
    this.touch();
    return { book, had: false };
  }
  bookFile(id) {
    const b = this.data.books[id];
    if (!b || b.source !== 'local' || b.removed) return null;
    return path.join(this.dir, 'books', b.id, 'book.' + b.ext);
  }
  patchBook(id, patch) {
    const b = this.data.books[id];
    if (!b) return null;
    for (const k of ['title', 'author', 'art', 'loc', 'fraction', 'chapter', 'bookmarks', 'opened', 'parsed', 'removed', 'memo', 'glosses', 'journal', 'signed', 'en', 'paper', 'pencil', 'lead', 'leadAt', 'poem', 'isbn', 'look', 'face', 'rest', 'cate'])
      if (k in patch) b[k] = patch[k];
    this.touch();
    return b;
  }
  // 自己的书读了多久：按天、按书记秒数，只存在本机
  addTime(day, id, sec) {
    const b = this.data.books[id]; sec = Math.min(60, Math.max(0, Number(sec) || 0));
    if (!b || b.source !== 'local' || !sec) return;
    const d = ((this.data.time ??= {})[day] ??= {}); d[id] = (d[id] || 0) + sec; const h = ((this.data.hours ??= {})[day] ??= {}), k = new Date().getHours(); h[k] = (h[k] || 0) + sec; this.touch();
  }
  bookDays(id) { const out = {}; for (const [d, m] of Object.entries(this.data.time ?? {})) if (m[id] > 0) out[d] = m[id]; return out; }
  // 生词本：一个词一条，见过的句子最多留六处；known 是标过“认识了”的，难词也不再注
  putWord(x) {
    const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', k = str(x?.k, 60).trim().toLowerCase(), all = this.data.words ??= {}, s = x?.spot; if (!k) throw new Error('这个词不完整');
    const old = all[k], b = s && this.data.books[s.bookId], spot = b && { bookId: b.id, title: b.title, a: str(s.a, 260), w: str(s.w, 60), b: str(s.b, 260), loc: s.loc, chapter: str(s.chapter, 200), at: Date.now() }, same = (o) => JSON.stringify(o.loc) === JSON.stringify(spot.loc) || o.a + o.b === spot.a + spot.b;
    const w = all[k] = { k, w: str(x.w, 60) || old?.w || k, phon: str(x.phon, 80) || old?.phon || '', t: old?.t || str(x.t, 200), at: old?.at ?? Date.now(), known: false, spots: old?.spots ?? [] }; delete this.data.known?.[k]; if (spot && !w.spots.some(same)) w.spots = [...w.spots, spot].slice(0, 6); this.touch(); return w;
  }
  knowWord(k, on) { const w = this.data.words?.[k], l = (this.data.known ??= {}); on ? l[k] = 1 : delete l[k]; if (w) w.known = !!on; this.touch(); return w ?? null; }
  dropWord(k) { const w = this.data.words?.[k]; if (w) { delete this.data.words[k]; this.touch(); } return w ?? null; }
  restoreWord(w) { (this.data.words ??= {})[w.k] = w; this.touch(); return w; }
  putExcerpt(ex) {
    const b = this.data.books[ex.bookId] ?? (this.data.excerpts[ex.id]?.source === 'friend' ? this.data.excerpts[ex.id] : null);
    if (!b || typeof ex.quote !== 'string' || !ex.quote.trim()) throw new Error('这条摘录不完整');
    const id = ex.id || crypto.randomUUID(), old = this.data.excerpts[id];
    const x = this.data.excerpts[id] = { note: '', created: Date.now(), ...old, ...ex, id, title: b.title, author: b.author, updated: Date.now() };
    this.touch();
    return x;
  }
  // 书友送的卡片：有同一份书的，能回到书里那一句；没有的，只留卡片
  keepGift(i) {
    const c = i.card, b = this.data.books[c.bookId], id = 'fr' + i.id, here = b?.source === 'local' && !b.removed;
    const x = this.data.excerpts[id] ??= {
      id, bookId: b ? c.bookId : 'f' + crypto.createHash('sha1').update(c.title + '|' + c.author).digest('hex').slice(0, 16), source: 'friend', from: i.name,
      quote: c.quote, title: c.title, author: c.author, chapter: c.chapter, before: c.before, after: c.after, art: c.art, plate: c.plate, note: '', created: Date.now(), updated: Date.now(),
      theirs: c.note ? `${i.name}：${c.note}` : '', ...(here && c.loc ? { loc: c.loc } : {}),
    };
    this.touch(); return x;
  }
  // 导图和画布：只收认得的字段，坏的线丢掉
  putMap(m) {
    const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', num = (v) => Number.isFinite(v) ? Math.round(Math.max(-1e6, Math.min(1e6, v))) : undefined, maps = this.data.maps ??= {};
    if (!m || !Array.isArray(m.nodes) || !Array.isArray(m.links) || m.nodes.length > 3000 || m.links.length > 9000) throw new Error('这张图不完整');
    const id = /^[\w-]{1,64}$/.test(m.id ?? '') ? m.id : crypto.randomUUID(), old = maps[id], ids = new Set(), board = m.what === 'board';
    const nodes = m.nodes.filter((n) => n && /^[\w-]{1,64}$/.test(n.id) && !ids.has(n.id) && ids.add(n.id)).map((n) => ({ id: n.id, t: str(n.t, 8000), x: num(n.x), y: num(n.y), tone: str(n.tone, 12) || undefined, g: str(n.g, 320) || undefined, fold: n.fold === true || undefined, slim: typeof n.slim === 'boolean' ? n.slim : undefined, as: LOOKS.has(n.as) ? n.as : undefined, pl: /^[a-z]{1,12}$/.test(n.pl ?? '') ? n.pl : undefined, s: Number.isInteger(n.s) && n.s && Math.abs(n.s) < 5 ? n.s : undefined, p: !board && n.p && typeof n.p === 'object' ? pins(n.p, num) : undefined, c: n.ex ? str(n.c, 2400) || undefined : undefined, ...(board && { h: str(n.h, 300) || undefined, hl: Array.isArray(n.hl) ? n.hl.filter((r) => Array.isArray(r) && r.length === 2 && r.every((v) => Number.isInteger(v) && v >= 0 && v <= 8000) && r[1] > r[0]).slice(0, 200) : undefined, k: str(n.k, 8) || undefined, from: str(n.from, 320) || undefined, way: str(n.way, 20) || undefined, a: str(n.a, 20000) || undefined, sig: str(n.sig, 20) || undefined }), ...(n.ex ? { ex: str(n.ex, 80), q: str(n.q, 8000), note: str(n.note, 8000), b: str(n.b, 80), title: str(n.title, 300), author: str(n.author, 300), ch: str(n.ch, 300), loc: n.loc, art: str(n.art, 20), plate: str(n.plate, 12) } : {}) }));
    const links = m.links.filter((l) => l && ids.has(l.a) && ids.has(l.b) && l.a !== l.b).map((l) => ({ id: str(l.id, 64), a: l.a, b: l.b, t: str(l.t, 200) || undefined, i: board && l.i === 1 ? 1 : undefined, sa: board && ['t', 'b', 'l'].includes(l.sa) ? l.sa : undefined, sb: board && ['t', 'r', 'b'].includes(l.sb) ? l.sb : undefined }));
    const used = new Set(), groups = board && Array.isArray(m.groups) ? m.groups.filter((g) => g && Array.isArray(g.ids)).slice(0, 300).map((g) => ({ id: str(g.id, 64), name: str(g.name, 120), tone: str(g.tone, 12) || undefined, ids: g.ids.filter((i) => ids.has(i) && !used.has(i) && used.add(i)) })).filter((g) => g.ids.length) : undefined;
    maps[id] = { id, what: board ? 'board' : 'map', bookId: str(m.bookId, 80), name: str(m.name, 120), form: !board && FORMS.has(m.form) ? m.form : undefined, kind: board && m.kind !== 'flow' ? 'free' : 'flow', dir: m.dir === 'c' ? 'c' : 'r', auto: !board && m.auto === true, slim: m.slim === true, seen: Array.isArray(m.seen) ? m.seen.filter((k) => typeof k === 'string').slice(0, 9000) : [], nodes, links, ...(groups && { groups }), view: m.view && [m.view.x, m.view.y, m.view.z].every(Number.isFinite) ? { x: m.view.x, y: m.view.y, z: m.view.z } : undefined, created: old?.created ?? Date.now(), updated: Date.now() };
    this.touch(); return maps[id];
  }
  // 文章：正文是一棵 JSON，骨架由界面那边管；这里只看大小和外壳
  putEssay(e) {
    const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', ids = (l) => Array.isArray(l) ? [...new Set(l.filter((i) => typeof i === 'string' && i.length <= 80))].slice(0, 5000) : [], all = this.data.essays ??= {};
    if (e?.doc?.type !== 'doc' || !Array.isArray(e.doc.content) || !/^[\w-]{1,64}$/.test(e.id ?? '')) throw new Error('这篇文章不完整');
    if (JSON.stringify(e.doc).length > 8e6) throw new Error('这篇太长了，分成两篇再存');
    const x = all[e.id] = { id: e.id, bookId: str(e.bookId, 80), title: str(e.title, 300), brief: str(e.brief, 200), n: Math.max(0, Math.round(Number(e.n) || 0)), art: str(e.art, 20), doc: e.doc, cards: ids(e.cards), refs: ids(e.refs), ...(e.note === true ? { note: true, gone: ids(e.gone) } : {}), created: all[e.id]?.created ?? (Number(e.created) || Date.now()), updated: Date.now() };
    this.touch(); return x;
  }
  // 对勘：一行两句，标的是第几个字到第几个字
  putDuel(d) {
    const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', all = this.data.duels ??= {}, ok = (i) => typeof i === 'string' && i.length > 0 && i.length <= 80; if (!/^[\w-]{1,64}$/.test(d?.id ?? '') || !Array.isArray(d.rows) || d.rows.length > 500) throw new Error('这份对勘不完整');
    const cell = (c) => c && typeof c === 'object' ? { ...(ok(c.ex) ? { ex: c.ex } : {}), t: str(c.t, 20000), m: (Array.isArray(c.m) ? c.m : []).filter((m) => Array.isArray(m) && Number.isInteger(m[0]) && Number.isInteger(m[1]) && m[0] >= 0 && m[1] > m[0] && ['y', 'u'].includes(m[2])).slice(0, 400).map((m) => m.slice(0, 3)), ...(c.g ? { g: str(c.g, 4000) } : {}), ...(c.hide === true ? { hide: true } : {}), ...(c.re ? { re: str(c.re, 4000) } : {}) } : null;
    const x = all[d.id] = { id: d.id, name: str(d.name, 120), l: str(d.l, 60), r: str(d.r, 60), rows: d.rows.filter((r) => r && /^[\w-]{1,64}$/.test(r.id ?? '')).map((r) => ({ id: r.id, q: str(r.q, 2000), note: str(r.note, 8000), l: cell(r.l), r: cell(r.r) })), created: all[d.id]?.created ?? Date.now(), updated: Number(d.updated) || Date.now() };
    this.touch(); return x;
  }
  dropDuel(id) { const d = this.data.duels?.[id]; if (!d) return null; delete this.data.duels[id]; this.touch(); return d; }
  dropEssay(id) { const e = this.data.essays?.[id]; if (!e) return null; delete this.data.essays[id]; this.touch(); return e; }
  // 文章里的图：按内容起名，同一张只存一份
  addPic(bytes) {
    const b = Buffer.from(bytes), is = (...h) => h.every((v, i) => b[i] === v);
    const ext = is(0x89, 0x50, 0x4e, 0x47) ? 'png' : is(0xff, 0xd8, 0xff) ? 'jpg' : is(0x47, 0x49, 0x46) ? 'gif' : is(0x52, 0x49, 0x46, 0x46) && b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : null;
    if (!ext) throw new Error('只能放 PNG、JPG、GIF、WebP 图片'); if (b.length > 25e6) throw new Error('这张图太大了，最多 25 MB');
    const name = `${crypto.createHash('sha1').update(b).digest('hex').slice(0, 16)}.${ext}`, dir = path.join(this.dir, 'pics'), f = path.join(dir, name);
    fs.mkdirSync(dir, { recursive: true }); if (!fs.existsSync(f)) { fs.writeFileSync(f + '.tmp', b); fs.renameSync(f + '.tmp', f); } return '/pic/' + name;
  }
  picFile(name) { return /^[0-9a-f]{16}\.(png|jpg|gif|webp)$/.test(name) ? path.join(this.dir, 'pics', name) : null; }
  // 一摊：手头一件事要用的几份 PDF。只记是哪几份、停在哪一份，不动文件
  putStack(s) {
    const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', all = this.data.stacks ??= {}, ids = (l) => Array.isArray(l) ? [...new Set(l.filter((i) => /^[0-9a-f]{16}$/.test(i)))].slice(0, 200) : [];
    if (!/^[\w-]{1,64}$/.test(s?.id ?? '') || !ids(s.ids).length) throw new Error('这一摊不完整');
    const old = all[s.id], x = { id: s.id, name: str(s.name, 80), named: s.named === true, art: str(s.art, 20), ids: ids(s.ids), rest: ids(s.rest).slice(0, 20), cur: str(s.cur, 16), folder: old?.folder ?? '', got: old?.got ?? {}, made: old?.made ?? Date.now(), opened: Number(s.opened) || Date.now() };
    // 并排的两份：左、右，可以是同一份
    const v = Array.isArray(s.views) ? s.views.filter((i) => x.ids.includes(i)) : []; Object.assign(x, { views: v.length === 2 ? v : [], ratio: s.ratio >= .26 && s.ratio <= .74 ? s.ratio : .5, sync: s.sync === true });
    // 拿到单独窗口去的几份，窗口在屏幕上哪里、多大。主窗口里总得留一份
    const n = (o, k, a, b) => Number.isFinite(o[k]) && o[k] >= a && o[k] <= b ? { [k]: Math.round(o[k]) } : {}, seen = new Set(); x.out = (Array.isArray(s.out) ? s.out : []).filter((o) => o && x.ids.includes(o.id) && !x.views.includes(o.id) && !seen.has(o.id) && seen.add(o.id)).slice(0, x.ids.length - 1).map((o) => ({ id: o.id, ...n(o, 'x', -2e4, 2e4), ...n(o, 'y', -2e4, 2e4), ...n(o, 'w', 100, 8000), ...n(o, 'h', 100, 8000) }));
    if (!x.ids.includes(x.cur)) x.cur = x.ids[0]; all[x.id] = x; this.touch(); return x;
  }
  dropStack(id) { const s = this.data.stacks?.[id]; if (!s) return null; delete this.data.stacks[id]; this.touch(); return s; }
  restoreStack(s) { const x = this.putStack(s); x.folder = typeof s.folder === 'string' ? s.folder : ''; x.got = s.got && typeof s.got === 'object' ? s.got : {}; return x; }
  tieStack(id, folder) { const s = this.data.stacks?.[id]; if (!s) throw new Error('这一摊不在了'); if (s.folder !== folder) s.got = {}; s.folder = folder; this.touch(); return s; }
  // 文件夹里还没打开过的 PDF，新放进去的在前
  folderOf(id) {
    const s = this.data.stacks?.[id]; if (!s?.folder) return null; let l; try { l = fs.readdirSync(s.folder, { withFileTypes: true }); } catch { return { name: path.basename(s.folder), gone: true, files: [] }; }
    const files = l.filter((f) => f.isFile() && /\.pdf$/i.test(f.name) && !f.name.startsWith('.') && !s.got[f.name]).map((f) => { try { const t = fs.statSync(path.join(s.folder, f.name)); return { file: f.name, at: Math.max(t.mtimeMs, t.birthtimeMs || 0) }; } catch { return null; } }).filter(Boolean).sort((a, b) => b.at - a.at);
    return { name: path.basename(s.folder), gone: false, more: Math.max(0, files.length - 60), files: files.slice(0, 60) };
  }
  // 只认文件夹里头一层的文件名，别处的路径进不来
  fromFolder(id, file) {
    const s = this.data.stacks?.[id], f = String(file); if (!s?.folder || f !== path.basename(f) || !/\.pdf$/i.test(f)) throw new Error('这个文件打不开');
    const r = this.import(path.join(s.folder, f)); s.got[f] = r.book.id; this.touch(); return r;
  }
  // 每份 PDF 停着的那一页存一张小图：标签底下、摊开、书架上的一摞都用它
  putFace(id, face, bytes) {
    const b = this.data.books[id], buf = Buffer.from(bytes ?? []); if (!b || b.kind !== 'pdf' || !(face?.p >= 0) || !(face?.a > .1 && face.a < 10)) throw new Error('这张小图不完整');
    if (buf.toString('latin1', 8, 12) !== 'WEBP' || buf.length > 3e6) throw new Error('这张小图不对');
    const dir = path.join(this.dir, 'faces'), f = path.join(dir, id + '.webp'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f + '.tmp', buf); fs.renameSync(f + '.tmp', f);
    b.face = { p: face.p | 0, a: Math.round(face.a * 1e4) / 1e4, at: Date.now() }; this.touch(); return b;
  }
  faceFile(id) { return path.join(this.dir, 'faces', id + '.webp'); }
  dropMap(id) { const m = this.data.maps?.[id]; if (!m) return null; delete this.data.maps[id]; this.touch(); return m; }
  dropExcerpt(id) {
    const x = this.data.excerpts[id];
    if (!x) return null;
    // 微信读书那边还在的划线，撕掉后记一笔，免得下次同步又回来
    if (x.source === 'weread') (this.data.torn ??= {})[id] = 1;
    delete this.data.excerpts[id];
    this.touch();
    return x;
  }
  restoreExcerpt(x) {
    if (this.data.torn) delete this.data.torn[x.id];
    this.data.excerpts[x.id] = x; this.touch(); return x;
  }
}

const clean = (s) => String(s ?? '').replace(/\s*\n\s*/g, '\n').trim();
function toMarkdown(list) {
  const by = new Map();
  for (const x of list) { const k = x.bookId; by.has(k) ? by.get(k).push(x) : by.set(k, [x]); }
  return [...by.values()].map((xs) => {
    let ch = null;
    const head = `# ${xs[0].title}\n${xs[0].author ? `\n${xs[0].author}\n` : ''}`;
    return head + xs.map((x) => {
      const t = x.chapter && x.chapter !== ch ? `\n## ${ch = x.chapter}\n` : '';
      const q = clean(x.quote).split('\n').map((l) => '> ' + l).join('\n');
      const notes = [x.theirs, x.note].map(clean).filter(Boolean).join('\n\n');
      const said = (x.talk ?? []).map((k) => `\n**问 AI：${clean(k.name || k.q)}**\n\n${clean(k.a).replace(/\n/g, '\n\n')}\n`).join('');
      return `${t}\n${q}\n${notes ? `\n${notes}\n` : ''}${said}`;
    }).join('');
  }).join('\n\n');
}

// Anki 能直接读进去的文字：一行一张，制表符隔开
function toAnki(words) {
  const safe = (s) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\s+/g, ' ');
  return ['#separator:tab', '#html:true', '#columns:单词\t音标\t意思\t原句\t出处', ...words.map((w) => { const s = w.spots?.[0]; return [safe(w.w), w.phon ? `/${safe(w.phon)}/` : '', safe(w.t), s ? `${s.a && safe(s.a)}${/\s$/.test(s.a) ? ' ' : ''}<b>${safe(s.w)}</b>${/^\s/.test(s.b) ? ' ' : ''}${safe(s.b)}` : '', s ? safe(s.title) : ''].join('\t'); })].join('\n') + '\n';
}

module.exports = { Store, toMarkdown, toAnki, KINDS };
