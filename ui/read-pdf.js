// PDF：直接用 PDF.js。版面固定，能换的是纸色和大小。
// 论文可以“一栏一栏”读：每一栏裁成一条，按读的先后接起来。所以 pages 里装的是“一块”，n 是它在第几页，平时一页就是一块
import { Sweep, rows, pieces } from './sweep.js';
import { lineOf, rowAt, seek } from './read-book.js';
import { stroke } from './pens.js';
import { untie } from './paper-doc.js';
import { wordAt } from './lexis.js';
import '/vendor/foliate-js/vendor/pdfjs/pdf.mjs';
const lib = globalThis.pdfjsLib, DIR = '/vendor/foliate-js/vendor/pdfjs/';
lib.GlobalWorkerOptions.workerSrc = DIR + 'pdf.worker.mjs';

const CJK = /[　-鿿豈-﫿＀-￯]/;
// PDF 每行都是断开的：中文直接接上，英文补空格，行尾连字符去掉
export function rejoin(s) {
  return s.replace(/\s*\n\s*/g, '\n').trim().replace(/(.)\n(.)/gsu, (_m, a, b) => CJK.test(a) || CJK.test(b) ? a + b : a === '-' && /[a-z]/.test(b) ? '\u0001' + b : `${a} ${b}`).replace(/\u0001/g, '');
}

// 整行选中时，字的框和它外面那层的框会一起给出来，只留矮的那个
const tidy = (l) => l.filter((r, i) => r.width >= 1 && !l.some((o, j) => j !== i && o.width >= 1 && Math.abs(o.left - r.left) < 3 && Math.abs(o.right - r.right) < 3 && Math.min(o.bottom, r.bottom) - Math.max(o.top, r.top) > Math.min(o.height, r.height) * .6 && (o.height < r.height - .1 || Math.abs(o.height - r.height) <= .1 && j < i)));

// 开着的几份留在手边，换标签时不用从头读。要留哪些由外面说了算，最多留六份，久没看的先放下
const shut = (id) => { const p = desk.live.get(id); desk.live.delete(id); p?.loadingTask.destroy(); };
const around = (a, b) => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };
export const desk = { live: new Map(), want: () => false,
  async pdf(id, get) {
    const had = this.live.get(id); if (had) { this.live.delete(id); this.live.set(id, had); return had; }
    const data = new Uint8Array(await (await get()).arrayBuffer()), pdf = await lib.getDocument({ data, cMapUrl: DIR + 'cmaps/', cMapPacked: true, standardFontDataUrl: DIR + 'standard_fonts/', isEvalSupported: false }).promise;
    const twin = this.live.get(id); if (twin) { pdf.loadingTask.destroy(); return twin; } this.live.set(id, pdf); return pdf;
  },
  now: () => [],
  // 用完了：不留的放下；留着的超过六份，先放下最久没看的，正在读的不动
  rest() { for (const k of [...this.live.keys()]) if (!this.want(k)) shut(k); for (const k of [...this.live.keys()]) if (this.live.size > 6 && !this.now().includes(k)) shut(k); },
  has(id) { return this.live.has(id); },
};

export class PdfReader {
  constructor(host, hooks) { this.host = host; this.hooks = hooks; this.marks = new Map(); this.glosses = new Map(); this.pages = []; this.fraction = 0; this.inks = new Map(); }

  async open(book, file) {
    this.id = book.id; this.pdf = await desk.pdf(book.id, async () => file);
    const { info } = await this.pdf.getMetadata().catch(() => ({}));
    const t = info?.Title?.trim();
    this.meta = { title: t && !/^(untitled|microsoft|无标题)|\.(docx?|pdf|tex|dvi|indd)$/i.test(t) ? t : book.title, author: info?.Author?.trim() ?? '' };
    const tree = (list) => list?.map((o) => ({ label: o.title, dest: o.dest, subitems: tree(o.items) })) ?? [];
    this.toc = tree(await this.pdf.getOutline().catch(() => null));
    const first = this.first = (await this.pdf.getPage(1)).getViewport({ scale: 1 }); this.titled = !!t && this.meta.title === t;
    const box = this.box = document.createElement('div');
    box.className = 'pdf'; box.tabIndex = 0;
    this.#build();
    if (this.stale?.()) return; this.beside ? this.host.append(box) : this.host.replaceChildren(box); // 并排时，旁边那一份留着
    this.seen = new IntersectionObserver((es) => { for (const e of es) { const p = this.pages[e.target.dataset.k]; if (p?.el !== e.target) continue; p.near = e.isIntersecting; p.near ? this.#draw(p) : this.#drop(p); } }, { root: box, rootMargin: '900px 0px' });
    box.addEventListener('scroll', () => { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.#moved()); });
    box.addEventListener('wheel', (e) => { if (!this.flip || e.ctrlKey || !this.pages.every((p) => this.#whole(p))) return; e.preventDefault(); this.wheel(e); }, { passive: false });
    box.addEventListener('mousemove', (e) => this.hooks.move(e.clientX, e.clientY));
    box.addEventListener('pointerdown', () => { this.hooks.before?.(); this.hooks.select(null); this.hooks.press?.(); });
    box.addEventListener('pointerup', (e) => setTimeout(() => this.#pick(e))); this.sweep = new Sweep(box);
    this.resize = new ResizeObserver(() => { if (this.box.clientWidth === this.wide && (!this.flip || this.box.clientHeight === this.tall)) return; // 宽没变就不重画
      this.rt ||= setTimeout(() => { this.rt = 0; this.layout(); }, 80); });
    this.resize.observe(box);
  }
  #build() {
    for (const p of this.pages) { this.seen?.unobserve(p.el); this.#drop(p); } const parts = this.strips ? this.strips.flatMap((z, n) => z.map((c) => ({ n, crop: c, c: c.c, w: c.w, h: c.h }))) : Array.from({ length: this.pdf.numPages }, (_, n) => { const full = { w: this.first.width, h: this.first.height }, f = this.frame; return f ? { n, trim: true, crop: f, w: f.w, h: f.h, full } : { n, w: full.w, h: full.h }; });
    this.pages = parts.map((p, k) => { const el = document.createElement('div'); el.className = p.trim ? 'page trim' : p.crop ? 'page strip' : 'page'; el.dataset.n = p.n; el.dataset.k = k; el.innerHTML = '<div class="ink"></div><div class="textLayer"></div><div class="marks"></div><div class="sweep"></div>'; if (p.crop && !p.trim && parts[k - 1]?.n !== p.n) el.classList.add('fresh'); return { ...p, el, state: 0 }; });
    this.box.replaceChildren(...this.pages.map((p) => p.el));
  }
  // 换成一栏一栏，或者换回整页；sizes 是各页的大小，zones 是各页分成的几块
  split(zones, sizes) { const at = this.#where(); this.strips = zones; this.sizes = sizes; this.#build(); this.layout(at); for (const p of this.pages) this.seen.observe(p.el); this.#moved(); }
  // 裁白边：先看几页的字落在哪，整份用同一个框，一页一页才不会忽宽忽窄。哪一页的字比框还大，画到那一页时放宽，不裁掉字
  async trim(on, frame = null) {
    if (on && !frame) {
      const n = this.pdf.numPages, k = Math.min(8, n), seen = [], { width: w, height: h } = this.first; let f = null;
      for (let i = 0; i < k; i++) seen.push(await this.#inked(Math.round(i * (n - 1) / Math.max(1, k - 1))));
      if (this.dead) return null; for (const b of seen) if (b?.same) f = f ? around(f, b) : b; if (!f || f.w > w * .94 && f.h > h * .94) return null;
      frame = { x: f.x, y: f.y, w: f.w, h: f.h };
    }
    const at = this.on && this.#where(); this.frame = on ? frame : null; this.#build(); if (at) { this.layout(at); for (const p of this.pages) this.seen.observe(p.el); this.#moved(); } return this.frame;
  }
  // 这一页上有字有图的那一块，四边各留一点气口
  async #inked(n) {
    if (this.inks.has(n)) return this.inks.get(n);
    const page = await this.pdf.getPage(n + 1), base = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 170 / base.width }), c = document.createElement('canvas'); c.width = 170; c.height = Math.round(vp.height); const g = c.getContext('2d', { willReadFrequently: true });
    await page.render({ canvasContext: g, viewport: vp }).promise; const { data: d } = g.getImageData(0, 0, c.width, c.height), lum = (x, y) => { const i = (y * c.width + x) * 4; return d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; }, ground = [lum(1, 1), lum(c.width - 2, 1), lum(1, c.height - 2), lum(c.width - 2, c.height - 2)].sort((a, b) => a - b)[2];
    let x0 = c.width, x1 = -1, y0 = c.height, y1 = -1; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (Math.abs(lum(x, y) - ground) > 22) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const k = base.width / 170, pad = base.width * .024, x = Math.max(0, x0 * k - pad), y = Math.max(0, y0 * k - pad), same = Math.abs(base.width - this.first.width) < 2 && Math.abs(base.height - this.first.height) < 2;
    const box = x1 < 0 ? null : { x, y, w: Math.min(base.width, (x1 + 1) * k + pad) - x, h: Math.min(base.height, (y1 + 1) * k + pad) - y, same }; this.inks.set(n, box); return box;
  }
  #of(n) { return this.pages.filter((p) => p.n === n); }
  #high(p) { return this.sizes?.[p.n]?.h ?? p.full?.h ?? p.h; }
  // 论文里能点的地方：[3]、图 2、式 (1)
  cites(links) { this.links = links; for (const p of this.pages) if (p.state?.ready) this.#marks(p); }
  async start(loc, quiet) { this.on = true; this.style(this.settings); this.layout(); for (const p of this.pages) this.seen.observe(p.el); if (loc) this.#scroll(loc); this.put = this.box.scrollTop; if (!quiet) this.box.focus({ preventScroll: true }); this.#moved(); }
  close() { this.dead = true; this.sweep?.close(); this.seen?.disconnect(); this.resize?.disconnect(); for (const p of this.pages) this.#drop(p); this.box?.remove(); desk.rest(); }

  style(s) { const z = this.settings; this.settings = s; if ((z?.size !== s.size || !!z?.twin !== !!s.twin || (z?.pturn ?? 'scroll') !== (s.pturn ?? 'scroll')) && this.box) this.layout(); }
  layout(keep) {
    if (!this.settings) return; // 还没给设置，等 start 那一次再排
    if (this.dead || !this.box.clientWidth) return;
    this.wide = this.box.clientWidth; const at = keep ?? this.#where(), two = this.two = !!this.settings.twin && !this.strips && !this.box.classList.contains('half') && this.wide > 760 && this.pages.length > 1, wide = Math.min(two ? (this.wide - 68) / 2 : this.wide - 48, 860), zoom = this.settings.size / 19; this.box.classList.toggle('twin', two); const flip = this.flip = !!this.settings.pturn && this.settings.pturn !== 'scroll' && !this.strips && !this.box.classList.contains('half'); this.tall = this.box.clientHeight; this.zoom = zoom; this.lid = Math.max(0, 52 - this.box.getBoundingClientRect().top); /* 顶栏盖住多少 */ this.goal = null; this.box.classList.toggle('flip', flip); // 双页：两页并着；窄了就还是一页
    for (const p of this.pages) { const room = p.crop && p.c !== 2 && p.c < 4 ? Math.min(wide, 600) : wide; p.scale = this.#fit(p, p.crop && !p.trim ? Math.min(room / p.w * zoom, wide / p.w) : room / p.w * zoom); this.#size(p); if (p.state) { this.#drop(p); if (p.near) this.#draw(p); } }
    this.#scroll(at); this.put = this.box.scrollTop;
  }
  // 一页一页翻时，整页正好放进这一格；放大了就照放大的
  #fit(p, k) { return this.flip ? Math.min(k, (this.tall - this.lid - 72) / p.h * this.zoom) : k; }
  #whole(p) { return p.h * p.scale + this.lid + 70 <= this.tall; }
  // 这一页摆正时，卷到哪
  #rest(p) { return p.el.offsetTop - (p.top ?? 0); }
  #size(p) { const h = p.h * p.scale; p.top = this.flip ? this.lid + Math.max(10, (this.tall - this.lid - 52 - h) / 2) : 0; p.el.style.cssText = `${this.flip ? `margin-block:${p.top}px ${Math.max(68, this.tall - p.top - h)}px;` : ''}width:${p.w * p.scale}px;height:${p.h * p.scale}px;--scale-factor:${p.scale};--user-unit:1;--total-scale-factor:${p.scale}`; }
  // 位置记成第几页、页上多高；一栏一栏时再记是哪一栏
  #where() { const y = this.box.scrollTop, p = this.pages.find((q) => q.el.offsetTop + q.el.offsetHeight > y + 1) ?? this.pages.at(-1), f = Math.max(0, (y - p.el.offsetTop) / (p.el.offsetHeight || 1)); return p.crop ? { page: p.n, y: (p.crop.y + f * p.h) / this.#high(p), ...(p.trim ? {} : { c: p.c }) } : { page: p.n, y: f }; }
  #scroll(loc) { this.box.scrollTop = this.#topOf(loc); }
  // 那一处现在露在眼前没有
  sees(loc) { const d = this.#topOf(loc) - this.box.scrollTop; return d > -40 && d < this.box.clientHeight - 40; }
  #topOf({ page, y = 0, c }) {
    page = Math.min(Math.max(0, page | 0), this.pages.at(-1).n); const l = this.#of(page), v = y * this.#high(l[0] ?? this.pages[0]), into = (q) => v >= q.crop.y - 6 && v <= q.crop.y + q.h + 6, p = (l[0]?.crop && (l.find((q) => q.c === c && into(q)) ?? l.find(into))) || l[0] || this.pages.find((q) => q.n >= page) || this.pages.at(-1);
    if (this.flip && (!y || this.#whole(p))) return this.#rest(p);
    return p.el.offsetTop + (p.crop ? Math.max(0, v - p.crop.y) * p.scale : y * p.el.offsetHeight) - (y ? 0 : 24);
  }

  async #draw(p) {
    if (p.state) return;
    const run = p.state = {};
    const live = () => p.state === run && !this.dead;
    try {
      const page = await this.pdf.getPage(p.n + 1), base = page.getViewport({ scale: 1 });
      if (!live()) return;
      if (!p.crop && (Math.abs(base.width - p.w) > 1 || Math.abs(base.height - p.h) > 1)) { const room = p.w * p.scale; p.w = base.width; p.h = base.height; p.scale = this.#fit(p, room / p.w); this.#size(p); }
      if (p.trim && !p.fit) {
        const b = await this.#inked(p.n); if (!live()) return; p.fit = true; const full = { w: base.width, h: base.height }, c = !b ? p.crop : b.same ? around(p.crop, b) : b, was = p.crop;
        if (c.x !== was.x || c.y !== was.y || c.w !== was.w || c.h !== was.h) { const room = p.w * p.scale; p.crop = c; p.w = c.w; p.h = c.h; p.full = full; p.scale = this.#fit(p, room / p.w); this.#size(p); }
      }
      const dpr = Math.min(devicePixelRatio || 1, 2), z = p.crop, vp = page.getViewport({ scale: p.scale * dpr, ...(z && { offsetX: -z.x * p.scale * dpr, offsetY: -z.y * p.scale * dpr }) }), c = document.createElement('canvas');
      c.width = z ? z.w * p.scale * dpr : vp.width; c.height = z ? z.h * p.scale * dpr : vp.height;
      run.task = page.render({ canvasContext: c.getContext('2d'), viewport: vp });
      await run.task.promise;
      if (!live()) return;
      p.el.querySelector('.ink').replaceChildren(c);
      const layer = p.el.querySelector('.textLayer');
      layer.replaceChildren();
      const tl = run.text = new lib.TextLayer({ textContentSource: page.streamTextContent(), container: layer, viewport: page.getViewport({ scale: p.scale }) });
      await tl.render(); if (z) layer.style.cssText += `;inset:auto;left:${-z.x * p.scale}px;top:${-z.y * p.scale}px;width:${base.width * p.scale}px;height:${base.height * p.scale}px`;
      if (!live()) return;
      run.ready = true;
      this.#marks(p);
      this.hooks.drawn?.();
    } catch (e) { if (e?.name !== 'RenderingCancelledException' && live()) { p.state = 0; console.warn(e); } }
  }
  #drop(p) { p.state?.task?.cancel?.(); p.state?.text?.cancel?.(); p.state = 0; for (const k of p.el.children) k.replaceChildren(); }

  #offset(layer, node, off) { const r = document.createRange(); r.selectNodeContents(layer); r.setEnd(node, off); return r.toString().length; }
  #range(p, s, e) {
    const layer = p.el.querySelector('.textLayer'), w = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT), r = document.createRange();
    e = Math.min(e, layer.textContent.length);
    let at = 0, n, open = false;
    while ((n = w.nextNode())) {
      if (!open && s < at + n.length) { r.setStart(n, s - at); open = true; }
      if (open && e <= at + n.length) { r.setEnd(n, e - at); return r; }
      at += n.length;
    }
    return null;
  }
  // 选中的字按行断开取出来；裁成一条条时，看不见的那几栏不算
  #text(r) { const f = r.cloneContents(); for (const b of f.querySelectorAll('br')) b.replaceWith('\n'); return f.textContent; }
  #pick(e) {
    const s = getSelection(), q = s.rangeCount && !s.isCollapsed ? rejoin(untie(s.toString())) : '';
    const a = s.rangeCount && s.getRangeAt(0), page = a && (a.startContainer.nodeType === 1 ? a.startContainer : a.startContainer.parentElement).closest?.('.page');
    if (!q || !page || !this.box.contains(page)) {
      const hit = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.closest?.('.page')), box = hit?.closest('.page');
      const over = (i) => { const r = i.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }, u = box && this.hooks.cite && [...box.querySelectorAll('.marks u')].find(over); if (u) { this.hooks.select(null); return this.hooks.cite(this.links[u.dataset.k], u.getBoundingClientRect()); }
      const m = box && [...box.querySelectorAll('.marks i')].find((i) => { const r = i.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
      const g = box && [...box.querySelectorAll('.marks b')].find((i) => { const r = i.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom + 3; }); if (g) return this.hooks.gloss?.(g.dataset.id, g.getBoundingClientRect());
      const x = m && this.marks.get(m.dataset.id);
      if (x) return this.hooks.mark(x, m.getBoundingClientRect()); this.hooks.select(null); return this.hooks.tap?.(e.clientX, e.clientY);
    }
    const layer = page.querySelector('.textLayer'), all = layer.textContent, last = (a.endContainer.nodeType === 1 ? a.endContainer : a.endContainer.parentElement).closest('.page');
    const start = this.#offset(layer, a.startContainer, a.startOffset);
    const same = last && last !== page && last.dataset.n === page.dataset.n, cross = last && last !== page && !same, tail = cross || same ? last.querySelector('.textLayer') : null;
    const end = same ? this.#offset(tail, a.endContainer, a.endOffset) : !cross && layer.contains(a.endContainer) ? this.#offset(layer, a.endContainer, a.endOffset) : all.length;
    if (end <= start) return this.hooks.select(null);
    const r = a.getBoundingClientRect(), pg = this.pages[page.dataset.k], cut = (l) => { const x = document.createRange(); x.selectNodeContents(l); return x; }, quote = same ? this.#text(this.#range(pg, start, end)) : cross && this.strips ? this.#text(this.#range(pg, start, end)) + '\n' + (() => { const x = cut(tail); x.setEnd(a.endContainer, a.endOffset); return this.#text(x); })() : null, near = (a, b) => { const x = b > a && this.#range(pg, a, b); return x ? rejoin(untie(this.#text(x))) : ''; };
    this.hooks.select({ quote: quote == null ? q : rejoin(untie(quote)), before: near(Math.max(0, start - 120), start), after: cross ? '' : near(end, Math.min(all.length, end + 120)), near: { before: near(Math.max(0, start - 800), start), after: cross ? '' : near(end, Math.min(all.length, end + 500)) }, loc: { page: +page.dataset.n, start, end, ...(cross && tail?.contains(a.endContainer) ? { to: { page: +last.dataset.n, end: this.#offset(tail, a.endContainer, a.endOffset) } } : {}) }, chapter: `第 ${+page.dataset.n + 1} 页` }, r);
  }
  // 点到的词：选中它，后面和自己选中一样。skip 是刚收起来的那个
  pickWord(x, y, skip) {
    const r = wordAt(document, x, y, true), layer = r?.startContainer.parentElement.closest('.textLayer'); if (!layer || !this.box.contains(layer) || layer !== r.endContainer.parentElement.closest('.textLayer')) return false; const start = this.#offset(layer, r.startContainer, r.startOffset);
    if (skip && ((k) => k.page === +layer.closest('.page').dataset.n && k.start === start)(JSON.parse(skip))) return true; const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.#pick({ clientX: x, clientY: y }); return true;
  }
  // 一条摘录在某一页上的起止；跨页的，中间各页整页都算
  #span({ page, start, end, to }, n) {
    if (n === page) return [start, end];
    return !to || n < page || n > to.page ? null : [0, n === to.page ? to.end : Infinity];
  }
  #repaint(x) { for (const p of this.pages) if (p.n >= x.loc.page && p.n <= (x.loc.to?.page ?? x.loc.page)) this.#marks(p); }
  #marks(p) {
    const box = p.el.querySelector('.marks'), o = p.el.getBoundingClientRect();
    box.replaceChildren(); this.sweep?.later();
    if (!p.state?.ready) return;
    for (const x of this.marks.values()) {
      const span = this.#span(x.loc, p.n);
      if (!span || span[1] <= span[0]) continue;
      const r = this.#range(p, ...span);
      const size = (c) => ({ ...c, width: c.right - c.left, height: c.bottom - c.top }), rs = r ? rows(tidy(pieces(r).map(size))).map(size) : [], fancy = x.pen && x.pen !== 'line';
      if (fancy) { const v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); v.setAttribute('class', 'pen'); v.append(stroke(rs.map((c) => ({ left: c.left - o.left, right: c.right - o.left, top: c.top - o.top, bottom: c.bottom - o.top, width: c.width, height: c.height })), { pen: x.pen, ink: x.ink, id: x.id, say: (x.quote ?? '').replace(/\s/g, ''), lit: x.lit, noted: !!x.note })); box.append(v); }
      for (const c of rs) {
        if (c.width < 1) continue;
        const i = document.createElement('i');
        i.dataset.id = x.id; if (fancy) i.className = 'bare'; else i.className = (x.note ? 'noted' : '') + (x.lit ? ' lit' : '');
        i.style.cssText = `left:${c.left - o.left}px;top:${c.top - o.top}px;width:${c.width}px;height:${c.height + 2}px;--c:${x.ink ?? '#b05a50'}`;
        box.append(i);
      }
    }
    for (const g of this.glosses.values()) { const span = this.#span(g.loc, p.n); for (const c of (span && this.#range(p, ...span)?.getClientRects()) || []) { if (c.width < 1) continue; const b = document.createElement('b'); b.dataset.id = g.id; b.style.cssText = `left:${c.left - o.left}px;top:${c.top - o.top}px;width:${c.width}px;height:${c.height + 3}px`; box.append(b); } }
    (this.links ?? []).forEach((k, i) => { if (k.page !== p.n) return; for (const c of this.#range(p, k.start, k.end)?.getClientRects() ?? []) { if (c.width < 1) continue; const u = document.createElement('u'); u.dataset.k = i; u.style.cssText = `left:${c.left - o.left - 1}px;top:${c.top - o.top}px;width:${c.width + 2}px;height:${c.height + 1}px`; box.append(u); } });
  }
  // 版面固定，撑不开行：画一条点线，点了再浮出来
  loose() { return true; }
  // 同一份开在两边：这边画的线、写的字，那边也有
  gloss(g, far) { this.glosses.set(g.id, g); this.#repaint(g); if (!far) this.echo?.gloss(g, true); }
  ungloss(id, far) { const g = this.glosses.get(id); this.glosses.delete(id); if (g) this.#repaint(g); if (!far) this.echo?.ungloss(id, true); }
  glossSpot(id) { return this.box.querySelector(`.marks b[data-id="${id}"]`)?.getBoundingClientRect() ?? null; }
  mark(x, far) { this.marks.set(x.id, x); this.#repaint(x); if (!far) this.echo?.mark(x, true); }
  unmark(x, far) { this.marks.delete(x.id); this.#repaint(x); if (!far) this.echo?.unmark(x, true); }
  columns() { const r = this.box.getBoundingClientRect(); return [{ left: r.left, right: r.right }]; }
  // 眼前这几页从哪到哪
  edges() { const b = this.box.getBoundingClientRect(); return this.pages.map((p) => ({ p, r: p.el.getBoundingClientRect() })).filter(({ p, r }) => p.state?.ready && r.bottom > b.top && r.top < b.bottom).map(({ p, r }) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, i: this.two ? p.el.dataset.k % 2 : 0, k: this.two ? 2 : 1, p })); }
  row(x, y, cols = this.edges()) {
    const far = (c) => Math.max(c.left - x, x - c.right, 0), c = cols.filter((c) => y >= c.top && y <= c.bottom).sort((a, b) => far(a) - far(b))[0], layer = c?.p.el.querySelector('.textLayer'); if (!layer) return null;
    for (const p of [Math.min(.9, Math.max(.06, (x - c.left) / (c.right - c.left))), .16, .3, .5, .7]) { const at = rowAt(document, layer, c.left + (c.right - c.left) * p, y); if (!at || !layer.contains(at.range.startContainer)) continue; const r = at.range, q = r.getBoundingClientRect(), start = this.#offset(layer, r.startContainer, r.startOffset), end = this.#offset(layer, r.endContainer, r.endOffset), all = layer.textContent, near = (a, b) => { const x = b > a && this.#range(c.p, a, b); return x ? rejoin(untie(this.#text(x))) : ''; }; return { col: c, rect: q, pitch: at.pitch, quote: rejoin(untie(r.toString())), before: near(Math.max(0, start - 120), start), after: near(end, end + 120), near: { before: near(Math.max(0, start - 800), start), after: near(end, Math.min(all.length, end + 500)) }, loc: { page: c.p.n, start, end }, chapter: `第 ${c.p.n + 1} 页` }; }
    return null;
  }
  page() {
    const b = this.box.getBoundingClientRect(), mid = b.top + b.height / 2, c = this.edges().sort((a, b) => Math.abs((a.top + a.bottom) / 2 - mid) - Math.abs((b.top + b.bottom) / 2 - mid))[0], layer = c?.p.el.querySelector('.textLayer'); if (!layer) return null;
    const r = document.createRange(); r.selectNodeContents(layer); const text = rejoin(untie(this.#text(r))), was = this.pages.find((p) => p.n === c.p.n - 1 && p.state?.ready), w = was && this.#range(was, 0, Infinity);
    return { key: 'p' + c.p.n, from: 0, to: text.length, text, before: w ? rejoin(untie(this.#text(w))).slice(-3000) : '', chapter: `第 ${c.p.n + 1} 页`, find: (q) => { const g = seek(document, r, q); return g && { loc: { page: c.p.n, start: this.#offset(layer, g.startContainer, g.startOffset), end: this.#offset(layer, g.endContainer, g.endOffset) }, quote: rejoin(untie(g.toString())) }; } };
  }
  lineAt(x, y) { const l = lineOf(document, x, y), pg = l && document.elementFromPoint(x, y)?.closest('.page')?.getBoundingClientRect(); return pg && Math.abs(l.mid - y) <= l.pitch * 1.6 ? { mid: l.mid, pitch: l.pitch * 1.12, left: pg.left, right: pg.right } : null; }
  // 这一句在这一块里露出来的那部分；裁掉的不算
  #seenRect(p, loc) { const span = this.#span(loc, p.n), rs = [...(span && this.#range(p, ...span)?.getClientRects()) ?? []], e = p.el.getBoundingClientRect(), l = p.crop ? rs.filter((r) => { const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2; return r.width && x > e.left && x < e.right && y > e.top && y < e.bottom; }) : rs; return l.length ? { top: Math.min(...l.map((r) => r.top)), bottom: Math.max(...l.map((r) => r.bottom)) } : null; }
  visible(list) {
    const b = this.box.getBoundingClientRect(), out = [];
    for (const x of list) {
      for (const p of this.pages) {
        if (p.n < x.loc.page || p.n > (x.loc.to?.page ?? x.loc.page)) continue; const r = p.state?.ready && this.#seenRect(p, x.loc);
        if (r && r.bottom > b.top && r.top < b.bottom) { out.push({ x, top: Math.max(r.top, b.top), rect: { ...p.el.getBoundingClientRect().toJSON(), ...r } }); break; }
      }
    }
    return out;
  }
  #moved() {
    if (this.dead) return;
    const loc = this.#where(), max = this.box.scrollHeight - this.box.clientHeight;
    this.fraction = max > 0 ? Math.min(1, this.box.scrollTop / max) : 1;
    // 还停在排版时放好的地方，就是版面自己在动，人没翻
    const reflow = this.put != null && Math.abs(this.box.scrollTop - this.put) < 2; if (!reflow) this.put = null;
    this.hooks.moved({ loc, reflow, fraction: this.fraction, chapter: `第 ${loc.page + 1} 页，共 ${this.pdf.numPages} 页` });
  }
  async go(loc) {
    if (loc.start == null) { this.#scroll(loc); return true; }
    this.#scroll({ page: loc.page }); let r = null, p;
    for (p of this.#of(loc.page)) { const near = p.near; this.#draw(p); for (let i = 0; i < 60 && !p.state?.ready && !this.dead; i++) await new Promise((r) => setTimeout(r, 50)); r = p.state?.ready && this.#seenRect(p, { ...loc, to: null }); if (r) break; if (!near && !p.near) this.#drop(p); }
    if (r && this.flip && this.#whole(p)) this.box.scrollTop = this.#rest(p); else if (r) this.box.scrollTop += r.top - this.box.getBoundingClientRect().top - this.box.clientHeight * .3;
    return !!r;
  }
  goFraction(f) { if (this.flip) { const n = this.two ? 2 : 1, k = Math.round(f * (Math.ceil(this.pages.length / n) - 1)) * n; this.box.scrollTop = this.#rest(this.pages[k]); return; } this.box.scrollTop = f * (this.box.scrollHeight - this.box.clientHeight); }
  async goToc(t) {
    if (t.loc) return this.#scroll({ ...t.loc, y: Math.max(.001, t.loc.y - .02) });
    const d = typeof t.dest === 'string' ? await this.pdf.getDestination(t.dest) : t.dest;
    if (d?.[0] != null) this.#scroll({ page: typeof d[0] === 'number' ? d[0] : await this.pdf.getPageIndex(d[0]) });
  }
  next() { return this.#turn(1); }
  prev() { return this.#turn(-1); }
  // 滚着读就往下滚一屏；一页一页时，放大到一屏装不下的，先把这一页看完再翻
  #turn(d) {
    const b = this.box, H = b.clientHeight, way = this.settings.pturn, slow = matchMedia('(prefers-reduced-motion: reduce)').matches || way === 'none' ? 'instant' : 'smooth'; if (!this.flip) return b.scrollBy({ top: d * H * .9, behavior: 'smooth' });
    const n = this.two ? 2 : 1, y = b.scrollTop, late = this.goal && performance.now() - this.goal.at < 420, k = late ? this.goal.k : Math.floor(Math.max(0, this.pages.findIndex((q) => q.el.offsetTop + q.el.offsetHeight > y + 1)) / n) * n, p = this.pages[k], foot = p.el.offsetTop + p.h * p.scale + 68 - H;
    if (!late && !this.#whole(p)) { if (d > 0 && y < foot - 4) return b.scrollTo({ top: Math.min(foot, y + H * .8), behavior: slow }); if (d < 0 && y > this.#rest(p) + 4) return b.scrollTo({ top: Math.max(this.#rest(p), y - H * .8), behavior: slow }); }
    const q = this.pages[k + d * n]; if (!q) return; const to = d < 0 && !this.#whole(q) ? q.el.offsetTop + q.h * q.scale + 68 - H : this.#rest(q); this.goal = { k: k + d * n, at: performance.now() };
    if (way === 'slide') return b.scrollTo({ top: to, behavior: slow }); const go = async () => { b.scrollTop = to; return true; }; return way !== 'none' && this.hooks.turn ? this.hooks.turn(way, d, go) : go();
  }
  // 触控板一次滑动会连发很多次，停下来之前只翻一页
  wheel(e) { const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX, now = performance.now(); if (Math.abs(d) < 6) return; if (now - (this.wheelAt ?? 0) > 160) d > 0 ? this.next() : this.prev(); this.wheelAt = now; }
  clear() { getSelection().removeAllRanges(); }
  async *find(q) {
    const want = q.toLowerCase(), run = this.finding = {};
    for (let n = 0; n < this.pdf.numPages; n++) {
      if (this.finding !== run || this.dead) return;
      const { items } = await (await this.pdf.getPage(n + 1)).getTextContent();
      const all = items.map((i) => i.str ?? '').join(''), low = all.toLowerCase();
      if (low.length !== all.length) continue;
      for (let i = low.indexOf(want), k = 0; i >= 0 && k < 50; i = low.indexOf(want, i + want.length), k++)
        yield { label: `第 ${n + 1} 页`, loc: { page: n, start: i, end: i + q.length }, pre: all.slice(Math.max(0, i - 18), i), match: all.slice(i, i + q.length), post: all.slice(i + q.length, i + q.length + 24) };
    }
  }
  endFind() { this.finding = null; }
  // 这几句前后各几句，凑成一段
  async around(xs) {
    const out = new Map(), pages = new Map(), tight = (s) => String(s).replace(/\s+/g, ' ').trim(); for (const x of xs.slice(0, 300)) { const k = x.loc?.page; if (!(k >= 0)) continue; try {
      if (!pages.has(k)) pages.set(k, tight(rejoin(untie((await (await this.pdf.getPage(k + 1)).getTextContent()).items.map((i) => (i.str ?? '') + (i.hasEOL ? '\n' : '')).join(''))))); const t = pages.get(k), q = tight(x.quote), i = t.indexOf(q); if (i < 0) continue;
      const ends = /[。！？.!?；;]["”’」』）)]*/g, cuts = [0]; for (let m; (m = ends.exec(t));) cuts.push(m.index + m[0].length); cuts.push(t.length); const a = cuts.filter((c) => c <= i && c >= i - 260)[0] ?? i, b = cuts.filter((c) => c >= i + q.length && c <= i + q.length + 260).at(-1) ?? i + q.length; out.set(x.id, t.slice(a, b).trim());
    } catch { /* 这一页读不出字 */ } } return out;
  }
  // 眼前这一章的全文：目录说得清就照目录，说不清就取前后各十页
  async section(loc) {
    const now = Math.max(0, (this.page()?.key.slice(1) ?? loc?.page ?? 0) | 0), n = this.pdf.numPages, flat = (l) => (l ?? []).flatMap((t) => [t, ...flat(t.subitems ?? t.kids ?? [])]), marks = [];
    for (const t of flat(this.toc).slice(0, 200)) { try { const d = typeof t.dest === 'string' ? await this.pdf.getDestination(t.dest) : t.dest, p = t.loc?.page ?? (d?.[0] == null ? null : typeof d[0] === 'number' ? d[0] : await this.pdf.getPageIndex(d[0])); if (p != null) marks.push([p, t.label ?? t.title ?? '']); } catch { /* 这一条指不到哪 */ } }
    marks.sort((a, b) => a[0] - b[0]); const i = marks.findLastIndex(([p]) => p <= now), from = i >= 0 ? marks[i][0] : Math.max(0, now - 10), to = Math.min(n - 1, i >= 0 ? Math.max(from, (marks.find(([p]) => p > now)?.[0] ?? n) - 1) : now + 10, from + 60); let text = '';
    for (let k = from; k <= to; k++) text += (await (await this.pdf.getPage(k + 1)).getTextContent()).items.map((x) => (x.str ?? '') + (x.hasEOL ? '\n' : '')).join('') + '\n'; return { text: rejoin(untie(text)), chapter: i >= 0 ? marks[i][1] : `第 ${from + 1} 到 ${to + 1} 页` };
  }
}
