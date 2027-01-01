// 豆瓣：在它自己的网页里登录一次，把自己标过的书搬过来；以后靠它的订阅自动添新的。
// 只看登录的人自己的三张单子，一页一页慢慢翻。要验证、不让看，就停下来等人，不绕。
const HOME = process.env.READER_DOUBAN; // 测试时换成本机
const at = (host, p) => HOME ? `${HOME}/${host}${p}` : `https://${host}.douban.com${p}`;
const STATES = ['collect', 'do', 'wish'], WORDS = { 想读: 'wish', 在读: 'do', 读过: 'collect' }, STARS = { 力荐: 5, 推荐: 4, 还行: 3, 较差: 2, 很差: 1 }, PAGE = 15;
const own = (u) => { try { const x = new URL(u); return HOME ? u.startsWith(HOME) : x.protocol === 'https:' && /(^|\.)douban\.com$/.test(x.hostname); } catch { return false; } };
const ok = (u) => { if (own(u)) return true; try { return ['open.weixin.qq.com', 'api.weibo.com', 'passport.weibo.com'].includes(new URL(u).hostname); } catch { return false; } };
const meOf = (u) => own(u) ? /\/people\/([\w.-]{1,60})\/?(?:[?#]|$)/.exec(u)?.[1] ?? null : null;
// 封面只认它图床上书的那一类；没有封面的书给的是一张通用图，不要
const picOf = (u) => { try { const x = new URL(u); return /\/view\/subject\/\w+\/public\/s\d+\.\w+$/.test(x.pathname) && (HOME ? x.href.startsWith(HOME) : /(^|\.)doubanio\.com$/.test(x.hostname)) ? x.href : ''; } catch { return ''; } };
const line = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// 在页面里跑：只读条目，不碰别的。版面换过几次，所以从书的链接往外找它那一格
const READ = `(() => {
  const T = (e) => (e?.textContent ?? '').replace(/\\s+/g, ' ').trim(), out = new Map();
  for (const a of document.querySelectorAll('a[href*="/subject/"]')) {
    const sid = /\\/subject\\/(\\d+)/.exec(a.getAttribute('href'))?.[1], box = a.closest('.subject-item, .item, .grid-view > div'); if (!sid || !box) continue;
    const name = T(a); if (!name || out.has(sid)) continue; const d = T(box.querySelector('.date')) || T(box), r = box.querySelector('[class*="rating"]')?.className ?? '';
    out.set(sid, { sid, title: a.getAttribute('title')?.trim() || name, pic: [...box.querySelectorAll('img')].map((i) => i.currentSrc || i.src).find((u) => u.includes('/view/subject/')) ?? '', pub: T(box.querySelector('.pub, .intro')), star: +(/rating(\\d)/.exec(r)?.[1] ?? 0), note: (box.querySelector('.comment')?.textContent ?? '').trim(), tags: T(box.querySelector('.tags')).replace(/^标签[:：]\\s*/, ''), day: /\\d{4}-\\d\\d-\\d\\d/.exec(d)?.[0] ?? '' });
  }
  const n = /\\/\\s*(\\d+)/.exec(T(document.querySelector('.subject-num')))?.[1] ?? /[(（](\\d+)[)）]/.exec(T(document.querySelector('h1')))?.[1];
  return { items: [...out.values()], total: n == null ? null : +n, next: !!document.querySelector('.paginator .next a, link[rel=next]'), page: !!document.querySelector('.subject-num, .paginator, .grid-view, .interest-list, #db-usr-profile'), title: document.title };
})()`;

// 等这一页的封面都显示出来，最多八秒
const SHOWN = `(async () => { const l = [...document.querySelectorAll('img')].filter((i) => (i.dataset.src || i.src).includes('/view/subject/')); for (const i of l) i.loading = 'eager'; await Promise.race([Promise.all(l.map((i) => i.complete || new Promise((r) => { i.onload = i.onerror = r; }))), new Promise((r) => setTimeout(r, 8000))]); })()`;

const plain = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, k) => k[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, k[1] === 'x' ? parseInt(k.slice(2), 16) : +k.slice(1)) || 32) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[k] ?? m).trim();
// 订阅：最近十条，书和影视混在一起，只要书
function feedOf(xml) {
  const all = [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, s]) => {
    const one = (t) => plain(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(s)?.[1] ?? ''), link = one('link'), m = /^(?:最近)?(想读|在读|读过)([\s\S]+)$/.exec(one('title')), when = Date.parse(one('pubDate')) || 0, body = /<description>([\s\S]*?)<\/description>/.exec(s)?.[1] ?? '';
    const p = (k) => plain(new RegExp(`<p>${k}[:：]([\\s\\S]*?)</p>`).exec(body)?.[1] ?? ''), sid = /\/subject\/(\d+)/.exec(link)?.[1];
    return { when, book: m && sid && /book\.douban\.com|\/book\/subject/.test(link) ? { sid, state: WORDS[m[1]], title: m[2].trim(), star: STARS[p('推荐')] ?? 0, note: p('备注'), day: when ? new Date(when + 288e5).toISOString().slice(0, 10) : '' } : null };
  });
  return { when: all.map((x) => x.when).filter(Boolean), books: all.map((x) => x.book).filter(Boolean) };
}

class Douban {
  // h：store、tell(状态)、window({可见})→BrowserWindow、session()、quiet、keep(编号, 图)、out(url)、gap 翻一页歇多久
  constructor(h) { this.h = h; this.now = null; }
  get d() { return this.h.store.data.douban ??= { id: '', items: {}, from: {}, full: {}, at: 0, seen: 0 }; }
  view() { const d = this.h.store.data.douban; return { id: d?.id ?? '', at: d?.at ?? 0, late: !!d?.late, shut: !!d?.shut, pics: !!d?.pics, whole: STATES.every((s) => d?.full?.[s]), now: this.now, items: Object.values(d?.items ?? {}) }; }
  say(now) { this.now = now; this.h.tell({ now }); }
  put(x, state) {
    const sid = String(x.sid), title = line(x.title, 200); if (!/^\d{1,12}$/.test(sid) || !title || !STATES.includes(state)) return false; const old = this.d.items[sid];
    const y = { sid, state, title, pic: !!old?.pic, pub: line(x.pub, 240) || old?.pub || '', star: x.star >= 1 && x.star <= 5 ? Math.round(x.star) : 0, note: String(x.note ?? '').trim().slice(0, 2000), tags: line(x.tags, 200) || old?.tags || '', day: /^\d{4}-\d\d-\d\d$/.test(x.day) ? x.day : old?.day ?? '' };
    this.d.items[sid] = y; this.h.store.touch(); return !old || ['state', 'star', 'note', 'day'].some((k) => old[k] !== y[k]);
  }

  // 封面：这一页上已经显示出来的，从浏览器的缓存里存一份。没显示出来的不去要，下次再说
  async faces(items) {
    const s = this.h.session(); let n = 0;
    await Promise.all(items.map(async (x) => { const u = picOf(x.pic), y = this.d.items[x.sid]; if (!u || !y || y.pic) return; try { const r = await s.fetch(u, { cache: 'force-cache', signal: AbortSignal.timeout(9000) }); if (r.ok && this.h.keep(x.sid, Buffer.from(await r.arrayBuffer()))) { y.pic = true; n++; } } catch { /* 印书名 */ } })); if (n) this.h.store.touch(); return n;
  }

  // ---- 搬 ----
  open(url) {
    const w = this.h.window(), wc = w.webContents; wc.setUserAgent(wc.getUserAgent().replace(/\s(Electron|reader|阅读器)\/\S+/g, ''));
    wc.on('will-navigate', (e) => { if (!ok(e.url)) { e.preventDefault(); this.h.out(e.url); } }); wc.setWindowOpenHandler(({ url: u }) => { ok(u) ? wc.loadURL(u).catch(() => {}) : this.h.out(u); return { action: 'deny' }; });
    wc.on('page-title-updated', (e) => e.preventDefault()); if (url) wc.loadURL(url).catch(() => {}); return w;
  }
  async start() {
    if (this.w) { if (!this.h.quiet) this.w.focus(); return; } const w = this.w = this.open(), wc = w.webContents; let gone = false, code = 0, wake = () => {}; const before = Object.keys(this.d.items).length;
    w.on('closed', () => { gone = true; this.w = null; wake(); }); wc.on('did-navigate', (_e, _u, c) => { code = c; }); wc.on('did-stop-loading', () => wake());
    const quit = () => { if (gone) throw Object.assign(new Error('停下了'), { quit: true }); }, sleep = async (ms) => { await new Promise((r) => { const t = setTimeout(r, ms); w.once('closed', () => { clearTimeout(t); r(); }); }); quit(); };
    const stop = (ms = 6e5) => new Promise((r) => { const t = setTimeout(r, ms); wake = () => { clearTimeout(t); r(); }; }), go = async (u) => { code = 0; const p = stop(3e4); wc.loadURL(u).catch(() => {}); await p; quit(); }, title = (t) => { if (!gone) w.setTitle(t); };
    try {
      // 登录：它自己的页面。登没登、是谁，看它登录后留下的那条记号：前半截是用户编号，后半截不碰。认不出再去“我的主页”看地址
      this.say({ step: 'login' }); title('登录豆瓣，登好了自己开始搬'); let id = await this.h.who(); if (id == null) await go(at('accounts', '/passport/login?source=book'));
      while (id == null) { await stop(HOME ? 200 : 1500); quit(); id = await this.h.who(); if (id != null) { await sleep(HOME ? 300 : 1500); for (let i = 0; i < 40 && wc.isLoading(); i++) await sleep(250); } } if (!id) { await go(at('www', '/mine/')); id = meOf(wc.getURL()); if (!id) throw new Error('登录了，但认不出是哪个账号，过一会儿再试'); }
      if (this.d.id && this.d.id !== id) Object.assign(this.d, { items: {}, from: {}, full: {}, at: 0, seen: 0, pics: false }); this.d.id = id; this.h.store.touch();
      const sums = {}, done = {};
      for (const s of STATES) {
        const redo = !!this.d.full[s]; let from = redo ? 0 : this.d.from[s] ?? 0, tries = 0;
        for (;;) {
          await go(at('book', `/people/${id}/${s}?start=${from}&sort=time&rating=all&filter=all&mode=grid`)); let r = await wc.executeJavaScriptInIsolatedWorld(7, [{ code: READ }]).catch(() => null); quit();
          if (code >= 400 || !r?.page || !new RegExp(`/people/${id.replace(/[.]/g, '\\.')}/${s}`).test(wc.getURL())) {
            // 不让看：可能要登录、要验证。留在这一页等人弄好，它离开这一页了再接着
            if (++tries > 3) throw new Error('豆瓣现在不让看，过几个小时再搬。已经搬到的都在'); const u = wc.getURL(); this.say({ step: 'wall' }); title('豆瓣要你点一下，弄好了自己接着搬'); if (!this.h.quiet) w.focus();
            for (const t = Date.now(); Date.now() - t < 6e5;) { await stop(2000); quit(); if (wc.getURL() !== u && own(wc.getURL()) && !wc.isLoading()) break; } await sleep(this.h.gap); continue;
          }
          tries = 0; if (r.total > from && !r.items.length) throw new Error('豆瓣的页面换了样子，读不出来了'); let fresh = 0; for (const x of r.items) if (this.put(x, s)) fresh++; await wc.executeJavaScriptInIsolatedWorld(7, [{ code: SHOWN }]).catch(() => {}); quit(); const got = await this.faces(r.items); quit();
          done[s] = from + r.items.length; sums[s] = r.total ?? done[s]; const n = STATES.reduce((a, k) => a + (done[k] ?? 0), 0); this.say({ step: 'move', state: s, n, of: sums[s], i: done[s] }); title(`正在搬${{ collect: '读过', do: '在读', wish: '想读' }[s]}的，${done[s]} / ${sums[s]}`);
          if (!r.items.length || (r.total != null ? done[s] >= r.total : !r.next) || redo && !fresh && !got && this.d.pics) break; from += r.items.length < PAGE && r.next ? PAGE : r.items.length; if (!redo) this.d.from[s] = from; await sleep(this.h.gap * (1 + Math.random() * .6));
        }
        this.d.full[s] = true; delete this.d.from[s]; await sleep(this.h.gap);
      }
      Object.assign(this.d, { at: Date.now(), seen: Date.now(), late: false, pics: true }); this.h.store.touch(); this.now = null; const all = Object.keys(this.d.items).length; this.h.tell({ done: all, fresh: all - before });
    } catch (e) { this.now = null; this.h.tell(e.quit ? { stopped: Object.keys(this.d.items).length } : { failed: e.message }); }
    finally { if (!gone) w.destroy(); this.w = null; }
  }
  stop() { this.w?.close(); }

  // ---- 自己添新的 ----
  async fresh() {
    const d = this.h.store.data.douban; if (!d?.id || this.w || this.busy) return 0; this.busy = true;
    try {
      const r = await this.h.session().fetch(at('www', `/feed/people/${d.id}/interests`), { signal: AbortSignal.timeout(20000) }); d.shut = r.status === 403 || r.status === 404; if (!r.ok) return 0;
      const f = feedOf(await r.text()), top = Math.max(0, ...f.when); let n = 0;
      // 十条全是没见过的，中间多半漏了
      if (f.when.length >= 10 && d.seen && Math.min(...f.when) > d.seen) d.late = true;
      for (const x of f.books.reverse()) { const old = d.items[x.sid]; if (old && (old.day > x.day || old.day === x.day && old.state === x.state && old.star === x.star && old.note === x.note)) continue; if (this.put({ ...x, title: old?.title ?? x.title }, x.state)) n++; }
      if (top > (d.seen || 0)) d.seen = top; this.h.store.touch(); if (n) this.h.tell({ fresh: n, auto: true }); return n;
    } catch { return 0; } finally { this.busy = false; }
  }
  see({ sid, isbn, q } = {}) {
    const u = /^\d{1,12}$/.test(sid ?? '') ? at('book', `/subject/${sid}/`) : /^97[89]\d{10}$/.test(isbn ?? '') ? at('book', `/isbn/${isbn}/`) : at('search', `/book/subject_search?search_text=${encodeURIComponent(line(q, 80))}`);
    if (this.page && !this.page.isDestroyed()) { this.page.webContents.loadURL(u).catch(() => {}); if (!this.h.quiet) this.page.focus(); } else { this.page = this.open(u); this.page.setTitle('豆瓣'); this.page.on('closed', () => { this.page = null; }); } return u;
  }
  // 断开：退出登录，不再自动添；搬来的留着
  async off() { this.w?.destroy(); this.page?.destroy(); await this.h.session().clearStorageData(); this.d.id = ''; this.h.store.touch(); }
}
module.exports = { Douban, feedOf, picOf, READ, meOf, own };
