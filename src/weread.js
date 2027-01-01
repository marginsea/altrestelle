// 只用微信读书公开的 Skill 接口：书架、划线、想法、热门划线、点评、阅读统计。正文不在接口里，也不去取。
const VERSION = '1.0.7';
const GATE = process.env.READER_GATE || 'https://i.weread.qq.com/api/agent/gateway';

// halt：不是这一本书的问题，再取别的也一样，整批该停
const halt = (m) => Object.assign(new Error(m), { halt: true });
async function call(key, api_name, params = {}) {
  let res;
  try {
    res = await fetch(GATE, {
      method: 'POST', signal: AbortSignal.timeout(20000),
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...params, api_name, skill_version: VERSION }),
    });
  } catch { throw halt('连不上微信读书，检查一下网络'); }
  const body = await res.json().catch(() => null);
  if (res.status === 401 || res.status === 403) throw halt('密钥不对或已经过期，换一把新的');
  if (res.status === 429) throw halt('取得太快，微信读书让歇一会儿再来');
  if (!res.ok || !body) throw halt(`微信读书没有正常回应（${res.status}）`);
  if (body.errcode) throw new Error(body.errmsg || `微信读书返回错误 ${body.errcode}`);
  return body;
}

const okLink = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && x.hostname === 'weread.qq.com' ? x.href : null; } catch { return null; } };

// books 是电子书，albums 是有声书；“文章收藏”只是一个入口，不算书
function shelfToBooks(shelf) {
  const at = (t) => (Number(t) || 0) * 1000;
  const books = (shelf.books ?? []).filter((b) => b.bookId && b.title).map((b) => ({
    id: 'wr' + b.bookId, source: 'weread', kind: 'weread', wrId: String(b.bookId), title: b.title, author: b.author || '', cover: b.cover || '', category: b.category || '',
    link: okLink(b.readerLink), opened: at(b.readUpdateTime), finished: b.finishReading === 1, top: !!b.isTop,
  }));
  const albums = (shelf.albums ?? []).filter((a) => a.albumInfo?.albumId && a.albumInfo.name).map(({ albumInfo: i, albumInfoExtra: e }) => ({
    id: 'wa' + i.albumId, source: 'weread', kind: 'album', wrId: String(i.albumId), title: i.name, author: i.authorName || '', cover: i.cover || '', category: '', tracks: Number(i.trackCount) || 0,
    link: null, opened: at(e?.lectureReadUpdateTime), finished: false, top: !!e?.isTop,
  }));
  return [...books, ...albums];
}

function marksToExcerpts(bookId, marks, reviews) {
  const chapter = new Map((marks.chapters ?? []).map((c) => [c.chapterUid, c]));
  const out = new Map();
  const at = (uid, range) => `${uid}|${range}`;
  for (const m of marks.updated ?? []) {
    if (!m.markText) continue;
    out.set(at(m.chapterUid, m.range), {
      id: 'wr-' + m.bookmarkId, bookId, source: 'weread', quote: m.markText, created: (m.createTime || 0) * 1000,
      chapter: chapter.get(m.chapterUid)?.title || '', loc: { chapter: chapter.get(m.chapterUid)?.chapterIdx ?? 0, range: m.range || '' }, theirs: '',
    });
  }
  for (const { review: r } of reviews ?? []) {
    if (!r?.content) continue;
    const hit = out.get(at(r.chapterUid, r.range));
    if (hit) { hit.theirs = hit.theirs ? `${hit.theirs}\n${r.content}` : r.content; continue; }
    if (!r.abstract) continue;
    out.set('r' + r.reviewId, {
      id: 'wr-r' + r.reviewId, bookId, source: 'weread', quote: r.abstract, theirs: r.content, created: (r.createTime || 0) * 1000,
      chapter: r.chapterName || chapter.get(r.chapterUid)?.title || '', loc: { chapter: r.chapterIdx ?? 0, range: r.range || '' },
    });
  }
  return [...out.values()];
}

// 合并进本地：本地写的批注、选的样子都不动；那边删掉、这边又没动过的，跟着删
function merge(data, bookId, incoming) {
  const torn = data.torn ?? {}, seen = new Set(), book = data.books[bookId];
  let added = 0, gone = 0;
  for (const x of incoming) {
    seen.add(x.id);
    if (torn[x.id]) continue;
    const old = data.excerpts[x.id];
    if (!old) added++;
    data.excerpts[x.id] = { note: '', ...old, ...x, title: book.title, author: book.author, updated: old?.updated ?? Date.now() };
  }
  for (const x of Object.values(data.excerpts))
    if (x.bookId === bookId && x.source === 'weread' && !seen.has(x.id) && !x.note && !x.plate && !x.art && !x.talk && !x.links?.length) { delete data.excerpts[x.id]; gone++; }
  return { added, gone };
}

async function shelf(key) { return shelfToBooks(await call(key, '/shelf/sync')); }
async function excerpts(key, book) {
  const reviews = async () => {
    const all = []; let synckey = 0;
    for (let i = 0; i < 50; i++) {
      const r = await call(key, '/review/list/mine', { bookid: book.wrId, count: 100, synckey });
      all.push(...(r.reviews ?? []));
      if (!r.hasMore || r.synckey === synckey || r.synckey == null) break;
      synckey = r.synckey;
    }
    return all;
  };
  const [m, r] = await Promise.all([call(key, '/book/bookmarklist', { bookId: book.wrId }), reviews()]);
  return marksToExcerpts(book.id, m, r);
}

async function progress(key, book) {
  const r = await call(key, '/book/getprogress', { bookId: book.wrId });
  return Math.min(100, Math.max(0, Number(r.book?.progress) || 0)) / 100;
}

// ---- 一次收齐所有划线 ----
async function notebooks(key, signal) {
  const all = new Map(); let last;
  for (let i = 0; i < 300 && !signal?.aborted; i++) {
    const r = await call(key, '/user/notebooks', { count: 100, ...(last != null && { lastSort: last }) }), l = r.books ?? [];
    for (const n of l) if (n.bookId) all.set(String(n.bookId), n);
    const next = l.at(-1)?.sort;
    if (!r.hasMore || next == null || next === last) break;
    last = next;
  }
  return [...all.values()];
}
const nap = (ms, signal) => new Promise((r) => { if (signal?.aborted) return r(); const t = setTimeout(r, ms); signal?.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); });
// 一本一本慢慢取。取完一本在书上记一个戳，停了再来、下次再点，都只取有变化的
async function gather(key, data, { signal, on, saved, gap = 350 }) {
  const stamp = (n) => [n.sort, n.reviewCount, n.noteCount].join('|');
  const list = (await notebooks(key, signal)).filter((n) => (n.reviewCount || 0) + (n.noteCount || 0) > 0);
  const jobs = list.filter((n) => data.books['wr' + n.bookId]?.noted !== stamp(n));
  const r = { books: list.length, total: jobs.length, done: 0, added: 0, failed: [], stopped: false, error: '' }; let row = 0;
  for (const n of jobs) {
    if (signal?.aborted) { r.stopped = true; break; }
    const id = 'wr' + n.bookId, title = data.books[id]?.title || n.book?.title || '没有书名';
    on?.({ done: r.done, total: r.total, title });
    try {
      // 已经移出书架的书，划线也收，只是不摆上书架
      data.books[id] ??= { id, source: 'weread', kind: 'weread', wrId: String(n.bookId), title, author: n.book?.author || '', cover: n.book?.cover || '', category: '', link: okLink(n.book?.readerLink), bookmarks: [], added: Date.now(), opened: 0, removed: true };
      const got = await excerpts(key, data.books[id]);
      if (n.noteCount > 0 && !got.length) throw new Error('有划线，却没取到内容'); // 宁可下次再取，也不当成都删了
      r.added += merge(data, id, got).added; data.books[id].noted = stamp(n); row = 0;
    } catch (e) {
      r.failed.push(title);
      if (e.halt || ++row >= 3) { r.error = e.message; break; }
    }
    r.done++; if (r.done % 10 === 0) saved?.();
    await nap(gap, signal);
  }
  if (signal?.aborted && r.done < r.total) r.stopped = true;
  saved?.();
  return r;
}

// ---- 这本书的资料：别人划的、别人说的 ----
const text = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const info = async (key, b) => { const r = await call(key, '/book/info', { bookId: b.wrId }); return { title: text(r.title, 200), author: text(r.author, 200), cover: r.cover || '', link: okLink(r.readerLink), intro: text(r.intro, 800), publisher: text(r.publisher, 80) }; };
const chapters = async (key, b) => ((await call(key, '/book/chapterinfo', { bookId: b.wrId })).chapters ?? []).filter((c) => c.title).map((c) => ({ uid: c.chapterUid, title: text(c.title, 80), level: Number(c.level) || 1 }));
async function hot(key, b, uid = 0) {
  const r = await call(key, '/book/bestbookmarks', { bookId: b.wrId, chapterUid: Number(uid) || 0 }), at = new Map((r.chapters ?? []).map((c) => [c.chapterUid, c.title]));
  return (r.items ?? []).filter((m) => m.markText).map((m) => ({ quote: m.markText, count: Number(m.totalCount) || 0, chapter: text(at.get(m.chapterUid), 80) }));
}
// 点评只留内容和星级，不留写的人是谁
async function reviews(key, b, type = 0, from = 0, synckey = 0) {
  const r = await call(key, '/review/list', { bookId: b.wrId, reviewListType: Number(type) || 0, count: 20, maxIdx: Number(from) || 0, synckey: Number(synckey) || 0 }), l = r.reviews ?? [];
  return { list: l.map((x) => x.review?.review).filter((x) => x?.content).map((x) => ({ text: String(x.content).trim(), star: x.star > 0 ? Math.round(x.star / 20) : 0 })), next: r.reviewsHasMore && l.length ? { from: l.at(-1).idx, synckey: r.synckey } : null };
}
async function around(key, b) {
  const all = await Promise.allSettled([info(key, b), chapters(key, b), hot(key, b), reviews(key, b)]);
  if (all.every((p) => p.status === 'rejected')) throw all[0].reason;
  const [i, c, h, r] = all.map((p) => p.value);
  return { intro: i?.intro ?? '', chapters: c ?? [], hot: h ?? [], reviews: r?.list ?? [] };
}

// ---- 阅读统计 ----
// 那边按北京时间分日子，这里也按北京时间认
const day = (t) => new Date((Number(t) + 28800) * 1000).toISOString().slice(0, 10);
const noon = (y, m = 1, d = 2) => Date.UTC(y, m - 1, d, 4) / 1000;
async function year(key, y) {
  const now = day(Date.now() / 1000), r = await call(key, '/readdata/detail', { mode: 'annually', baseTime: noon(y) });
  let days = r.dailyReadTimes;
  // 年度里不一定给每天的，没有就一个月一个月取
  if (!days || !Object.keys(days).length) {
    days = {}; const ms = Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => `${y}-${String(m).padStart(2, '0')}` <= now.slice(0, 7));
    if (r.totalReadTime > 0) for (let i = 0; i < ms.length; i += 3) for (const x of await Promise.all(ms.slice(i, i + 3).map((m) => call(key, '/readdata/detail', { mode: 'monthly', baseTime: noon(y, m) })))) Object.assign(days, x.readTimes);
  }
  return { year: y, ...stat(r, days, y + '-') };
}
// 一个月：那边自己就有月度的总数、每天、读得最久的和读完的
async function month(key, ym) {
  const [y, m] = ym.split('-').map(Number), r = await call(key, '/readdata/detail', { mode: 'monthly', baseTime: noon(y, m) });
  return { year: y, month: m, ...stat(r, r.readTimes ?? {}, ym + '-') };
}
function stat(r, days, pre) {
  const by = {}, share = r.shareInfo ?? {}; for (const [t, s] of Object.entries(days)) { const d = day(t); if (s > 0 && d.startsWith(pre)) by[d] = Number(s); }
  return {
    today: day(Date.now() / 1000), since: r.registTime ? +day(r.registTime).slice(0, 4) : null, total: Number(r.totalReadTime) || 0, readDays: Number(r.readDays) || 0, days: by,
    had: Number(share.hadReadingCount) || 0, finished: Number(share.finishReadingCount) || 0, doneIds: (share.finishReadingBookIds ?? []).map(String),
    top: (r.readLongest ?? []).map((x) => ({ id: x.book?.bookId ? 'wr' + x.book.bookId : null, title: text(x.book?.title ?? x.albumInfo?.name, 80), sec: Number(x.readTime) || 0 })).filter((x) => x.title).slice(0, 10),
    authors: (r.preferAuthor ?? []).map((a) => ({ name: text(a.name, 40), count: Number(a.count) || 0 })).filter((a) => a.name),
    cates: (r.preferCategory ?? []).filter((c) => c.readingTime > 0).map((c) => ({ title: text(c.categoryTitle, 20), sec: Number(c.readingTime) })).slice(0, 5),
    word: text(r.preferTimeWord, 40),
  };
}
// 没连微信读书时，报告也能用
const blank = (y, m) => ({ year: y, ...(m ? { month: m } : {}), ...stat({}, {}, '') });
// 把在这里读自己的书的时间、读完的书并进来。同一本书两边都读过，时间加在一起，本数只算一次
const same = (a, b) => a.replace(/[\s《》]/g, '') === b.replace(/[\s《》]/g, '');
function withLocal(r, time, books) {
  const pre = r.month ? `${r.year}-${String(r.month).padStart(2, '0')}-` : r.year + '-', days = { ...r.days }, by = {}, top = r.top.map((x) => ({ ...x })), authors = r.authors.map((x) => ({ ...x })); let { total, readDays, had } = r;
  for (const [d, m] of Object.entries(time ?? {})) {
    if (!d.startsWith(pre)) continue;
    const s = Object.values(m).reduce((a, b) => a + b, 0), was = days[d] || 0;
    for (const [id, x] of Object.entries(m)) by[id] = (by[id] || 0) + x;
    days[d] = was + s; total += s; if (was < 60 && days[d] >= 60) readDays++;
  }
  for (const [id, sec] of Object.entries(by)) {
    if (sec < 60) continue; const title = books[id]?.title || '拿走的书', author = books[id]?.author, old = books[id] && top.find((x) => same(x.title, title));
    if (old) { old.sec += sec; continue; }
    had++; top.push({ id: books[id] ? id : null, title, sec }); if (author) { const a = authors.find((x) => same(x.name, author)); if (a) a.count++; else authors.push({ name: author, count: 1 }); }
  }
  const mine = Object.values(books ?? {}).filter((b) => b.source === 'local' && b.finished && b.ended && day(b.ended / 1000).startsWith(pre)).sort((a, b) => b.ended - a.ended).map((b) => ({ id: b.id, title: b.title, author: b.author }));
  const first = Object.keys(time ?? {}).sort()[0]?.slice(0, 4);
  return { ...r, days, total, readDays, had, mine, top: top.sort((a, b) => b.sec - a.sec).slice(0, 10), authors: authors.filter((a) => a.count > 1).sort((a, b) => b.count - a.count).slice(0, 5), since: Math.min(r.since ?? 9999, first ?? 9999, +r.today.slice(0, 4)) };
}
// 自己的一本书读完：和那边的纪念页一样的几样
function ownDone(b, time, notes) {
  const l = Object.entries(time).filter(([, s]) => s >= 60).sort(([a], [c]) => a < c ? -1 : 1), max = l.reduce((a, x) => !a || x[1] > a[1] ? x : a, null);
  return { start: l[0]?.[0] ?? null, finish: b.finished && b.ended ? day(b.ended / 1000) : null, sec: Object.values(time).reduce((a, x) => a + x, 0), days: l.length, longDay: max?.[0] ?? null, longSec: max?.[1] ?? 0, notes };
}
async function readinfo(key, b) {
  const r = await call(key, '/book/readinfo', { bookId: b.wrId }), d = r.readDetail ?? {}, on = (t) => t > 0 ? day(t) : null;
  return { start: on(r.readingBookDate || d.beginReadingDate), finish: on(r.finishedDate), sec: Number(r.readingTime || d.totalReadingTime) || 0, days: Number(d.totalReadDay) || 0, longDay: on(d.longestReadingDate), longSec: Number(d.longestReadingTime) || 0, notes: Number(r.underlineCount) || 0,
    by: Object.fromEntries((Array.isArray(d.data) ? d.data : []).filter((x) => x?.readDate > 0 && x.readTime > 0).map((x) => [day(x.readDate), Number(x.readTime)])) };
}

module.exports = { blank, withLocal, month, ownDone, gather, info, chapters, hot, reviews, around, year, readinfo, day, progress, shelf, excerpts, merge, shelfToBooks, marksToExcerpts, okLink };
