// EPUB、MOBI、AZW3、FB2、TXT：排版交给 foliate-js，这里管样式、选字、画线和定位
import { headCss, paraCss } from './themes.js';
import { stroke } from './pens.js';
import { makeBook } from '/vendor/foliate-js/view.js';
import * as CFI from '/vendor/foliate-js/epubcfi.js';
import { FootnoteHandler } from '/vendor/foliate-js/footnotes.js';
import { makeTxt } from './txt.js';
import { wordAt } from './lexis.js';
import { stackOf } from './types.js';

const NS = 'http://www.w3.org/2000/svg';

export const joinText = (s) => s.replace(/[ \t ]*\n\s*/g, '\n').replace(/\n{2,}/g, '\n').trim();
const text = (x) => typeof x === 'string' ? x : x && typeof x === 'object' ? (x['zh-CN'] ?? x.zh ?? Object.values(x)[0] ?? '') : '';
const people = (a) => (Array.isArray(a) ? a : a ? [a] : []).map((p) => typeof p === 'string' ? p : text(p?.name)).filter(Boolean).join('、');

export class BookReader {
  constructor(host, hooks) { this.host = host; this.hooks = hooks; this.marks = new Map(); this.glosses = new Map(); this.wheelAt = 0; }

  async open(book, file) {
    const src = book.ext === 'txt' ? await makeTxt(file, book.title) : await makeBook(new File([file], 'book.' + book.ext));
    const v = this.view = document.createElement('foliate-view');
    this.host.replaceChildren(v);
    await v.open(src);
    v.renderer.addEventListener('relocate', (e) => { this.why = e.detail.reason; }, true);
    v.addEventListener('load', (e) => { this.#wire(e.detail.doc); for (const g of this.glosses.values()) if (this.#index(g) === e.detail.index) this.#putGloss(e.detail.doc, g); });
    v.addEventListener('relocate', (e) => this.#moved(e.detail));
    v.addEventListener('create-overlay', (e) => { for (const x of this.marks.values()) if (this.#index(x) === e.detail.index) this.#paint(x); for (const g of this.glosses.values()) if (this.loose(e.detail.doc) && this.#index(g) === e.detail.index) this.#paint(g); });
    v.addEventListener('draw-annotation', (e) => { const x = this.marks.get(e.detail.annotation.value), g = [...this.glosses.values()].find((g) => g.loc.cfi === e.detail.annotation.value); if (!x && g) return e.detail.draw(drawDots); e.detail.draw(drawMark, { ex: x, vertical: this.#vertical(e.detail.doc) }); });
    v.addEventListener('show-annotation', (e) => { const x = this.marks.get(e.detail.value), g = [...this.glosses.values()].find((g) => g.loc.cfi === e.detail.value); if (!x && !g || !e.detail.range.startContainer.ownerDocument.getSelection().isCollapsed) return; this.hit = performance.now(); setTimeout(() => { if (x) this.hooks.mark(x, this.#rect(e.detail.range)); else this.hooks.gloss?.(g.id, this.#rect(e.detail.range)); }, 20); }); // 等松手那次“没选中字”过去了再弹，不然刚出来就被收走
    v.addEventListener('external-link', (e) => { e.preventDefault(); this.hooks.link(e.detail.href_); });
    // 注释就地看：把注释那一段的字取出来，不翻走
    v.addEventListener('link', (e) => {
      const { a, href } = e.detail, at = a.getBoundingClientRect(), f = a.ownerDocument.defaultView.frameElement.getBoundingClientRect(), go = () => { this.hooks.leap(); return v.goTo(href); }, h = new FootnoteHandler(); let sub;
      const end = () => { try { sub?.close(); } catch { /* 还没打开 */ } sub?.remove(); };
      h.addEventListener('before-render', (x) => { sub = x.detail.view; sub.style.cssText = 'position:fixed;left:-3000px;width:600px;height:600px'; document.body.append(sub); });
      h.addEventListener('render', (x) => { const t = joinText(x.detail.view.renderer.getContents()[0]?.doc.body.textContent ?? ''); setTimeout(end); t && t.length < 3000 ? this.hooks.note(t, { left: at.left + f.x, right: at.right + f.x, top: at.top + f.y, bottom: at.bottom + f.y }, go) : go(); });
      const p = h.handle(src, e); if (p) p.catch(() => { end(); go(); }); else this.hooks.leap();
    });
    const m = src.metadata ?? {};
    this.meta = { title: text(m.title) || book.title, author: people(m.author), ...isbnOf(m) };
    this.toc = src.toc ?? [];
    this.fixed = v.isFixedLayout;
  }
  async start(loc) {
    this.style(this.settings);
    await this.view.init({ lastLocation: loc?.cfi, showTextStart: false });
  }
  close() { try { this.view?.close(); this.view?.book?.destroy?.(); } catch (e) { console.warn(e); } this.view?.remove(); this.marks.clear(); }

  style(s) {
    this.settings = s;
    const r = this.view?.renderer;
    if (!r) return;
    this.view.style.marginInline = s.rim ? s.rim + 'px' : '';
    // 会常变的字号、行距和颜色单独一小份，只改它；大的那份带着字体，没变就不重装，重装一次整章要从头算
    const css = [`html { --size: ${s.size}px; --lead: ${s.leading}; --ink: ${s.ink}; --sel: ${s.sel}; --line: ${s.line ?? s.ink}; }`, this.#css(s)], fresh = css.join() !== this.sheet; if (fresh) { this.sheet = css.join(); r.setStyles?.(css); }
    if (!this.fixed) {
      let any = fresh, laid = false; const set = (k, v) => { if (r.getAttribute(k) === v) return; any = true; if (k === 'flow' || k === 'max-inline-size') laid = true; r.setAttribute(k, v); };
      set('flow', s.flow === 'scroll' ? 'scrolled' : 'paginated');
      set('margin', s.leaf ? '118px' : s.frame ? '104px' : '64px'); set('gap', s.leaf || s.frame ? '11%' : s.cols > 2 ? '5%' : '7%');
      set('max-block-size', '1600px');
      set('max-column-count', String(s.cols ?? 2));
      set('max-inline-size', `${s.line1 ?? Math.round(s.size * s.width)}px`); // 放最后：只有它和 flow 会叫引擎重排
      if (any && !laid) r.render?.();
      r.toggleAttribute('animated', (s.turn ?? 'slide') === 'slide' && !matchMedia('(prefers-reduced-motion: reduce)').matches);
    }
    this.#layLater(); setTimeout(() => this.#margins());
  }
  // 书页版式：左页外角是书名和作者，右页外角是章名，页码落在下面的外角。页码按眼前的字号估，同一章里连着数
  #margins() {
    const r = this.view?.renderer, { heads, feet } = r ?? {}; if (!heads?.length || !this.here || !r.getContents().length) return; // 书已经合上就不量了
    const on = this.settings.leaf, k = heads.length, sec = this.sec ?? 0, part = this.view.getSectionFractions(), own = (part[sec + 1] ?? 1) - (part[sec] ?? 0), here = (r.pages - 2) * k, key = [this.settings.size, this.settings.width, this.settings.leading, this.settings.font, k, r.clientWidth, r.clientHeight].join();
    if (on && own > .02 && here > 0 && this.count?.key !== key) this.count = { key, n: Math.max(1, Math.round(here / own)) };
    const n = this.count?.n ?? 0, first = Math.floor((part[sec] ?? 0) * n / k) * k + 1 + (Math.max(1, r.page) - 1) * k, { title, author } = this.meta ?? {};
    heads.forEach((h, i) => {
      const right = k > 1 && i === k - 1, side = right ? 'right' : 'left', f = feet[i], put = (e, big, small) => { const s = document.createElement('span'); s.textContent = small; s.style.cssText = 'font-size:.78em;letter-spacing:.08em;margin-inline-start:.5em'; e.replaceChildren(big, ...(small ? [s] : [])); };
      h.parentElement.style.alignItems = on ? 'end' : ''; if (!on) { h.textContent = f.textContent = ''; return; }
      for (const e of [h, f]) e.style.cssText = `font: 400 13.5px/1.6 Huiwen, "Noto Serif SC", serif; text-align: ${side}; opacity: .82; letter-spacing: .04em; padding: ${e === f ? '0 1.6em' : '0 0 24px'}`;
      right ? put(h, '◆' + (this.chapter || title), '') : put(h, title, (k > 1 ? author : this.chapter) ? '▶' + (k > 1 ? author : this.chapter) : ''); f.textContent = n ? first + i : '';
    });
  }
  #css({ font, fontEn, en, night, leaf, head, para }) {
    const face = font === 'book' ? null : stackOf(font, fontEn, en);
    return `@import url("${location.origin}/ui/fonts.css");
@import url("${location.origin}/ui/cat.css");
@namespace epub "http://www.idpf.org/2007/ops";
html { color-scheme: ${night ? 'dark' : 'light'} !important; font-size: var(--size) !important; color: var(--ink) !important; background: none !important; text-autospace: normal; text-spacing-trim: trim-start; line-break: strict; hanging-punctuation: none; }
body { background: none !important; color: inherit !important; ${face ? `font-family: ${face} !important;` : ''} }
${face ? `p, div, span, li, blockquote, dd, dt, td, h1, h2, h3, h4, h5, h6, a, em, strong, b, i { font-family: inherit !important; }` : ''}
* { color: inherit !important; background-color: transparent !important; }
p, li, blockquote, dd { line-height: var(--lead) !important; text-align: justify; widows: 1; orphans: 1; }
:is(p, li, blockquote, dd):lang(en) { hyphens: auto; hyphenate-limit-chars: 7 3 3; }
h1, h2, h3, h4 { text-wrap: balance; line-height: 1.45; }
img, svg { max-width: 100%; }
p, li, blockquote, dd, td, h1, h2, h3, h4 { cursor: text; } a:any-link { cursor: var(--hand); }
${leaf ? `h1, h2, h3 { text-align: center !important; font-weight: 400 !important; letter-spacing: .04em; } h1, h2 { font-size: 1.85em !important; margin: 1.1em 0 1.5em !important; } h3 { font-size: 1.3em !important; margin: 1.6em 0 1.2em !important; }` : headCss(head)}
${paraCss(para)}
a:any-link { text-decoration-color: currentColor; text-underline-offset: .3em; }
a[epub|type~="noteref"] { text-decoration: none; }
x-gloss { position: relative; padding-right: .02px; /* 老 MOBI 是怪异模式，全空的标记撑不开行 */ font-size: 0 !important; text-indent: 0; user-select: none; cursor: var(--hand); }
x-gloss::before { content: ""; position: absolute; left: var(--l); top: var(--u); width: var(--ww); border-top: 1px dotted var(--line); }
x-gloss::after { content: attr(data-t); position: absolute; left: var(--x); top: var(--y); width: var(--w); font: 400 var(--gs)/1.32 "LXGW WenKai", "Kaiti SC", serif; color: color-mix(in srgb, var(--line) 62%, var(--ink)); text-align: left; text-indent: 0; letter-spacing: 0; white-space: normal; overflow-wrap: anywhere; }
x-gloss[data-wait]::after { opacity: .5; }
x-gloss[data-wide]::before, x-gloss[data-wide]::after { left: var(--x); width: var(--w); box-sizing: border-box; white-space: pre-line; text-align: left; border: 0; }
x-gloss[data-wide]::before { content: attr(data-m); top: calc(var(--y) + var(--pad)); font: 400 calc(var(--gs) * .84)/var(--ll) "LXGW WenKai", "Kaiti SC", serif; color: var(--ink); opacity: .9; }
x-gloss[data-wide]::after { top: var(--y); height: var(--h); margin: 0 -10px; width: calc(var(--w) + 20px); padding: calc(var(--pad) + var(--mh)) 10px 0; font: 400 var(--gs)/var(--ll) Longcang, "LXGW WenKai", "Kaiti SC", serif; color: color-mix(in srgb, var(--ink) 74%, transparent); background: linear-gradient(${paper === 'night' ? '#0008' : '#3a2a1a24'}, #0000 8px, #0000 calc(100% - 8px), ${paper === 'night' ? '#0005' : '#3a2a1a16'}) !important; overflow: hidden; }
::selection { background: var(--sel) !important; }
body.txt h2 { font-weight: 900; font-size: 1.55em; margin: 2.4em 0 2em; }
body.txt p { margin: 0; text-indent: 2em; }`;
  }

  #wire(doc) {
    let down = null;
    const pick = () => setTimeout(() => {
      const s = doc.getSelection();
      if (!s?.rangeCount || s.isCollapsed || !s.toString().trim()) return this.hooks.select(null);
      const range = s.getRangeAt(0), index = this.view.renderer.getContents()[0]?.index;
      this.range = range;
      const quote = joinText(s.toString());
      this.hooks.select({ quote, ...around(range), near: nearby(range), loc: { cfi: this.view.getCFI(index, range) }, chapter: this.chapter }, this.#rect(range));
    });
    doc.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; this.hooks.before?.(); this.hooks.select(null); this.hooks.press?.(); });
    doc.addEventListener('pointerup', pick);
    doc.addEventListener('click', (e) => { const g = e.target.closest?.('x-gloss'); if (g && doc.getSelection().isCollapsed) setTimeout(() => this.hooks.gloss?.(g.dataset.id, this.glossSpot(g.dataset.id)), 20); else if (!g && !e.defaultPrevented && !e.target.closest?.('a, img, svg') && doc.getSelection().isCollapsed) { const f = doc.defaultView.frameElement.getBoundingClientRect(); setTimeout(() => { if (!(performance.now() - this.hit < 200)) this.hooks.tap?.(e.clientX + f.x, e.clientY + f.y); }); } }); // 点在划线上就不查词
    doc.fonts?.ready.then(() => this.#layLater());
    doc.addEventListener('keyup', (e) => { if (e.shiftKey || e.key === 'Shift') pick(); });
    doc.addEventListener('keydown', (e) => this.hooks.key(e));
    doc.addEventListener('mousemove', (e) => { const f = doc.defaultView.frameElement.getBoundingClientRect(); this.hooks.move(e.clientX + f.x, e.clientY + f.y); });
    doc.addEventListener('dragover', (e) => e.preventDefault());
    doc.addEventListener('drop', (e) => { e.preventDefault(); this.hooks.drop?.(e); });
    doc.addEventListener('wheel', (e) => {
      if (this.settings.flow === 'scroll' || e.ctrlKey) return;
      e.preventDefault();
      this.wheel(e);
    }, { passive: false });
  }
  // 触控板一次滑动会连发很多次，停下来之前只翻一页
  wheel(e) {
    const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX, now = performance.now();
    if (Math.abs(d) < 6) return;
    if (now - this.wheelAt > 160) d > 0 ? this.next() : this.prev();
    this.wheelAt = now;
  }
  #moved(d) {
    this.chapter = d.tocItem?.label?.trim() ?? '';
    this.here = d.cfi; this.seen = d.range; this.sec = this.view.renderer.getContents()[0]?.index ?? 0; this.#layLater(); this.#margins();
    this.hooks.moved({ loc: { cfi: d.cfi }, fraction: d.fraction ?? 0, chapter: this.chapter, tocId: d.tocItem?.id, reflow: this.why === 'anchor' });
  }
  // 点到的词：选中它，后面和自己选中一样。skip 是刚收起来的那个
  pickWord(x, y, skip) {
    for (const { doc, index } of this.view?.renderer.getContents() ?? []) {
      const f = doc?.defaultView?.frameElement?.getBoundingClientRect(), r = f && wordAt(doc, x - f.x, y - f.y); if (!r) continue; if (skip === JSON.stringify({ cfi: this.view.getCFI(index, r) })) return true;
      const s = doc.getSelection(); s.removeAllRanges(); s.addRange(r); doc.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); return true;
    } return false;
  }
  // 重排以后，选中的字挪到了哪里
  picked() { return this.range?.startContainer.isConnected ? this.#rect(this.range) : null; }
  #index(x) { try { return this.view.resolveCFI(x.loc.cfi).index; } catch { return -1; } }
  #vertical(doc) { return doc?.body && doc.defaultView?.getComputedStyle(doc.body).writingMode?.startsWith('vertical'); }
  #rect(range) {
    const f = range.startContainer.ownerDocument.defaultView.frameElement.getBoundingClientRect(), list = [...range.getClientRects()].filter((r) => r.width);
    const a = list[0] ?? range.getBoundingClientRect(), b = list.at(-1) ?? a;
    const left = Math.min(...list.map((r) => r.left), a.left), right = Math.max(...list.map((r) => r.right), a.right);
    return { left: left + f.x, right: right + f.x, top: a.top + f.y, bottom: b.bottom + f.y };
  }
  #paint(x) { return this.view.addAnnotation({ value: x.loc.cfi }).catch(() => {}); }
  mark(x) { this.marks.set(x.loc.cfi, x); return this.#paint(x); }
  unmark(x) { this.marks.delete(x.loc.cfi); return this.view.deleteAnnotation({ value: x.loc.cfi }).catch(() => {}); }
  // ---- 行间批注 ----
  // 词的最后一个字前面插一个没有字的标记（放在词后面，词在行尾时会被挤到下一行），只把那一行撑开；字用伪元素画，选字、复制、查找都碰不到它。
  // 直排和固定版面的书撑不开，画一条点线，点了再浮出来
  loose(doc = this.view?.renderer.getContents()[0]?.doc) { return !!this.fixed || !!this.#vertical(doc); }
  #range(doc, g) { try { const r = this.view.resolveCFI(g.loc.cfi).anchor(doc); return r?.getClientRects ? r : null; } catch { return null; } }
  #putGloss(doc, g) {
    if (this.loose(doc)) return;
    let e = doc.querySelector(`x-gloss[data-id="${g.id}"]`);
    if (!e) { const r = this.#range(doc, g)?.cloneRange(); if (!r) return; r.collapse(false); const n = r.endContainer, o = r.endOffset; if (n.nodeType === 3 && o) { r.setStart(n, o > 1 && /[\udc00-\udfff]/.test(n.data[o - 1]) ? o - 2 : o - 1); r.collapse(true); } e = doc.createElement('x-gloss'); e.dataset.id = g.id; e.setAttribute('aria-hidden', 'true'); r.insertNode(e); }
    e.dataset.t = g.t || (g.wide ? g.hold || g.m ? '' : '……' : '……'); e.toggleAttribute('data-wait', !g.t); if (g.wide) { e.dataset.wide = ''; e.dataset.m = g.m ?? ''; } this.#layLater();
  }
  gloss(g) { this.glosses.set(g.id, g); const c = this.view?.renderer.getContents()[0]; if (!c || this.#index(g) !== c.index) return; this.loose(c.doc) ? this.#paint(g) : this.#putGloss(c.doc, g); }
  ungloss(id) { const g = this.glosses.get(id), doc = this.view?.renderer.getContents()[0]?.doc; this.glosses.delete(id); if (!g) return; if (this.loose(doc)) { if (!this.marks.has(g.loc.cfi)) this.view.deleteAnnotation({ value: g.loc.cfi }).catch(() => {}); return; } const e = doc?.querySelector(`x-gloss[data-id="${id}"]`), p = e?.parentNode; e?.remove(); p?.normalize(); this.#layLater(); }
  glossSpot(id) { const g = this.glosses.get(id), doc = this.view?.renderer.getContents()[0]?.doc, r = g && doc && this.#range(doc, g); if (!r) return null; const q = this.#rect(r), e = doc.querySelector(`x-gloss[data-id="${id}"]`); if (e) q.bottom += Math.max(0, parseFloat(e.style.lineHeight) - parseFloat(e.style.getPropertyValue('--gs')) * .6 || 0); return q; }
  #layLater() { cancelAnimationFrame(this.lr); this.lr = requestAnimationFrame(() => { const d = this.view?.renderer?.getContents()[0]?.doc; if (d?.body && this.#layGloss(d)) this.view.renderer.render?.(); }); }
  // 注摆在词的正下方，不出栏；同一行有好几个，挤得下就并排，挤不下往下错一层
  #layGloss(doc) {
    const all = [...doc.querySelectorAll('x-gloss')]; let moved = false; if (!all.length || !doc.defaultView) return moved; const ctx = this.pen ??= document.createElement('canvas').getContext('2d'), rows = [];
    for (const e of all) {
      const g = this.glosses.get(e.dataset.id), rs = g && [...(this.#range(doc, g)?.getClientRects() ?? [])].filter((r) => r.width > .5), end = rs?.at(-1); if (!end) continue;
      const same = rs.filter((r) => Math.abs(r.top - end.top) < end.height * .5 && Math.abs(r.left - end.left) < 2000), l = Math.min(...same.map((r) => r.left)), rr = Math.max(...same.map((r) => r.right)), word = { left: l, right: rr, width: rr - l, top: end.top, bottom: end.bottom }; // 标记把词分成了两截，合起来算
      const box = e.parentElement.closest('p, li, dd, dt, td, blockquote, h1, h2, h3, h4, h5, h6, div') ?? e.parentElement, st = doc.defaultView.getComputedStyle(box), cx = (word.left + word.right) / 2, frag = [...box.getClientRects()].find((r) => cx >= r.left && cx <= r.right && word.top >= r.top - 9 && word.top <= r.bottom + 9) ?? box.getBoundingClientRect(), left = frag.left + parseFloat(st.paddingLeft), right = frag.right - parseFloat(st.paddingRight);
      const fs = parseFloat(doc.defaultView.getComputedStyle(e.parentElement).fontSize), gs = Math.max(11, Math.round(fs * .7)); ctx.font = `400 ${gs}px "LXGW WenKai", "Kaiti SC", serif`;
      const long = ctx.measureText(e.dataset.t).width + 3, wide = Math.max(60, right - left), w = Math.min(long, wide), n = long <= wide ? 1 : Math.ceil(long / wide * 1.05), x = Math.max(left, Math.min(cx - w / 2, right - w)), it = { e, word, fs, gs, w, n, x, h: n * gs * 1.32 }; if (g.wide) this.#wideGloss(doc, g, it, { left, wide, st, ctx });
      const row = rows.find((r) => Math.abs(r.top - word.top) < fs * .5 && Math.abs(r.left - left) < 9); row ? row.items.push(it) : rows.push({ top: word.top, left, items: [it] });
    }
    const set = (e, k, v) => { if (e.style.getPropertyValue(k) === v) return; e.style.setProperty(k, v); if (k === 'line-height') moved = true; };
    for (const { items } of rows) {
      items.sort((a, b) => !!a.wide - !!b.wide || a.x - b.x); const levels = [];
      for (const i of items) { let k = i.wide ? -1 : levels.findIndex((l) => l.end + i.gs * .9 <= i.x); if (k < 0) k = levels.push({ h: 0 }) - 1; levels[k].end = i.x + i.w; levels[k].h = Math.max(levels[k].h, i.h); i.k = k; }
      const fs = Math.max(...items.map((i) => i.fs)), wide = items.find((i) => i.wide); let room = fs * .62 + levels.reduce((s, l) => s + l.h, 0);
      // 掰开的地方撑整数行，后面的字还落在原来的格子上
      if (wide) { const under = wide.under; room = wide.hold != null ? under + wide.hold : under + Math.ceil((room - under) / wide.pitch - .05) * wide.pitch; wide.h = Math.max(0, room - (levels.reduce((s, l) => s + l.h, 0) - wide.h) - under * .7); }
      for (const i of items) { const y = fs * .5 + levels.slice(0, i.k).reduce((s, l) => s + l.h, 0) - room / 2, px = (v) => v.toFixed(1) + 'px'; set(i.e, 'line-height', px(room)); set(i.e, 'vertical-align', px(-room / 2)); set(i.e, '--gs', i.gs + 'px'); set(i.e, '--w', px(i.w)); set(i.e, '--ww', px(i.word.width)); const from = i.e.getBoundingClientRect().left; set(i.e, '--x', px(i.x - from)); set(i.e, '--l', px(i.word.left - from)); set(i.e, '--y', px(y)); set(i.e, '--u', px(fs * .42 - room / 2)); if (i.wide) { set(i.e, '--h', px(i.h)); set(i.e, '--ll', px(i.ll)); set(i.e, '--mh', px(i.mh)); set(i.e, '--pad', px(Math.max(4, (i.h - i.body) / 2))); } }
    }
    return moved;
  }
  // 掰开两行：占满一栏，铅笔写在行间
  #wideGloss(doc, g, it, { left, wide, st, ctx }) {
    const pitch = parseFloat(st.lineHeight) || it.fs * 1.9, gs = Math.round(it.fs * 1.08 * (this.settings.lead ?? 100) / 100 * 10) / 10, ll = Math.round(Math.max(gs * 1.36, pitch * .86) * 10) / 10, high = (t, font) => { if (!t) return 0; ctx.font = font; return t.split('\n').reduce((n, l) => { let x = 0, k = 1; for (const c of l) { const w = ctx.measureText(c).width; if (x + w > wide - 1) { k++; x = 0; } x += w; } return n + k; }, 0); };
    const mh = high(g.m, `400 ${gs * .84}px "LXGW WenKai", serif`) * ll, body = mh + high(g.full ?? g.t ?? '', `400 ${gs}px Longcang, "LXGW WenKai", serif`) * ll || ll; ctx.font = `400 ${it.fs}px ${st.fontFamily}`; const f = ctx.measureText('字'), a = f.fontBoundingBoxAscent, d = f.fontBoundingBoxDescent;
    Object.assign(it, { wide: true, gs, ll, mh, body, x: left, w: wide, pitch, hold: g.hold, h: body + ll * .5, under: d + (pitch - a - d) / 2 });
  }
  // 拖着的时候只把那一行撑开，不整页重排
  stretch(id, hold) { const g = this.glosses.get(id), d = this.view?.renderer.getContents()[0]?.doc; if (g && d) { g.hold = hold; this.#layGloss(d); } }
  type(id, t) { const e = this.view?.renderer.getContents()[0]?.doc?.querySelector(`x-gloss[data-id="${id}"]`); if (e) e.dataset.t = t; }
  // 眼前每一栏的正文从哪到哪
  edges() {
    const c = this.view?.renderer.getContents()[0], f = c?.doc?.defaultView?.frameElement?.getBoundingClientRect(), v = this.view?.getBoundingClientRect(); if (!f || !this.seen || this.loose(c.doc)) return [];
    const k = this.settings.flow === 'scroll' ? 1 : this.view.renderer.heads?.length || 1, out = Array.from({ length: k }, () => null); let rs; try { rs = [...this.seen.getClientRects()]; } catch { return []; }
    for (const r of rs) { const l = r.left + f.x, e = r.right + f.x, i = Math.floor((l + 1 - v.left) / (v.width / k)); if (r.width < 60 || r.height < 6 || i < 0 || i >= k || e > v.left + (i + 1) * v.width / k + 2) continue; const o = out[i] ??= { left: l, right: e }; o.left = Math.min(o.left, l); o.right = Math.max(o.right, e); }
    return out.map((o, i) => o && { ...o, i, k }).filter(Boolean);
  }
  // 这个高度上的那一行：{ loc, quote, near, rect, col }
  row(x, y, cols = this.edges()) {
    const c = this.view?.renderer.getContents()[0], f = c?.doc?.defaultView?.frameElement?.getBoundingClientRect(), col = cols.find((c) => x >= c.left - 170 && x <= c.right + 170 && (c.k < 2 || (c.i ? x >= c.left - 60 : x <= c.right + 30))) ?? null; if (!f || !col) return null;
    for (const p of [.03, .12, .3, .5]) {
      const at = rowAt(c.doc, null, Math.max(col.left + 2, col.left + (col.right - col.left) * p) - f.x, y - f.y); if (!at || at.parentGloss) continue; const r = at.range, q = this.#rect(r); if (q.left < col.left - 6 || q.right > col.right + 20) continue;
      return { col, rect: q, pitch: at.pitch, quote: at.said, ...around(r), near: nearby(r), loc: { cfi: this.view.getCFI(c.index, r) }, chapter: this.chapter };
    }
    return null;
  }
  // 眼前这一页的字、前面读过的一段，和从里面找原句的办法
  page() {
    const c = this.view?.renderer.getContents()[0], r = this.seen; if (!c?.doc?.body || !r || !c.doc.body.contains(r.startContainer)) return null; const a = c.doc.createRange(); a.setStart(c.doc.body, 0); a.setEnd(r.startContainer, r.startOffset); const all = plain(a), now = plain(r);
    return { key: String(c.index), from: all.length, to: all.length + now.length, text: joinText(now), before: joinText(all.slice(-3200)), chapter: this.chapter, find: (q) => { const g = seek(c.doc, r, q); return g && { loc: { cfi: this.view.getCFI(c.index, g) }, quote: joinText(g.toString()) }; } };
  }
  // 眼前这一章的全文
  // 这几句各自所在的那一整段
  async around(xs) {
    const out = new Map(), docs = new Map(); for (const x of xs.slice(0, 300)) try {
      const r = this.view.resolveCFI(x.loc.cfi); let d = docs.get(r.index); if (!d) { d = await this.view.book.sections[r.index].createDocument(); docs.set(r.index, d); } const g = r.anchor(d), e = (g.startContainer ?? g).parentElement ?? g, p = e.closest?.('p, li, blockquote, dd, h1, h2, h3, h4, div') ?? e, t = joinText(p.textContent).replace(/\n/g, ''); if (t.length <= 2400) out.set(x.id, t);
    } catch { /* 这一句找不到原来的地方 */ } return out;
  }
  async section() { const d = this.view?.renderer.getContents()[0]?.doc; if (!d?.body) return null; const r = d.createRange(); r.selectNodeContents(d.body); return { text: joinText(plain(r)), chapter: this.chapter }; }
  // 阅读尺用：这一点上是哪一行，一栏从哪到哪
  columns() { const r = this.host.getBoundingClientRect(), k = this.settings?.flow === 'scroll' ? 1 : this.view?.renderer.heads?.length || 1, w = r.width / k; return Array.from({ length: k }, (_, i) => ({ left: r.left + i * w + w * .035, right: r.left + (i + 1) * w - w * .035 })); }
  lineAt(x, y) {
    for (const { doc } of this.view?.renderer.getContents() ?? []) {
      const f = doc?.defaultView?.frameElement?.getBoundingClientRect(); if (!f || this.fixed || this.#vertical(doc)) continue; const c = this.columns().find((c) => x >= c.left - 60 && x <= c.right + 60); if (!c) return null;
      const l = lineOf(doc, x - f.x, y - f.y); if (l && l.x + f.x >= c.left - 4 && l.x + f.x <= c.right + 4 && Math.abs(l.mid + f.y - y) <= l.pitch * 1.1) return { mid: l.mid + f.y, pitch: l.pitch, ...c };
    }
    return null;
  }
  // 现在看得见的摘录，连同它在屏幕上的高度
  visible(list) {
    const c = this.view?.renderer.getContents()[0];
    if (!c || !this.here) return [];
    const from = CFI.collapse(this.here), to = CFI.collapse(this.here, true), out = [];
    for (const x of list) {
      try {
        if (CFI.compare(CFI.collapse(x.loc.cfi, true), from) < 0 || CFI.compare(CFI.collapse(x.loc.cfi), to) > 0) continue;
        const r = this.view.resolveCFI(x.loc.cfi);
        if (r.index === c.index) { const q = this.#rect(r.anchor(c.doc)); out.push({ x, top: q.top, rect: q }); }
      } catch { /* 定位不到的不放页边，仍在卡片墙里 */ }
    }
    return out;
  }
  // 书签的起点在不在眼前这一页：换了字号、行距也认得
  holds(loc) {
    try { const at = CFI.collapse(loc.cfi); return CFI.compare(at, CFI.collapse(this.here)) >= 0 && CFI.compare(at, CFI.collapse(this.here, true)) < 0; } catch { return false; }
  }
  async go(loc) { return !!(await this.view.goTo(loc.cfi ?? loc.href ?? loc)); }
  goFraction(f) { return this.view.goToFraction(f); }
  goToc(t) { return this.view.goTo(t.href); }
  next() { return this.#turn(1); }
  prev() { return this.#turn(-1); }
  // 换过去了就说一声，不等它收尾：上面盖着的那张好马上动起来
  #turn(d) {
    const flip = () => d > 0 ? this.view.goRight() : this.view.goLeft(), way = this.settings.turn; if (this.settings.flow === 'scroll' || !['cover', 'curl'].includes(way) || !this.hooks.turn) return flip();
    return this.hooks.turn(way, d, () => new Promise((res) => { const at = this.here; let end = false; Promise.resolve(flip()).finally(() => { end = true; }); const look = () => this.here !== at ? res(true) : end ? res(false) : setTimeout(look, 12); look(); }));
  }
  clear() { this.view?.deselect(); }
  back() { this.view.history.back(); }
  async *find(q) {
    for await (const r of this.view.search({ query: q, draw: drawFound })) {
      if (r === 'done' || !r.subitems) continue;
      for (const s of r.subitems) yield { label: r.label, loc: { cfi: s.cfi }, pre: s.excerpt.pre, match: s.excerpt.match, post: s.excerpt.post };
    }
  }
  endFind() { this.view?.clearSearch(); }
}

// 书号：在标识或来源里，十位的换成十三位
function isbnOf(m) {
  const all = [m.identifier, m.altIdentifier, m.source].flat(3).map((x) => typeof x === 'string' ? x : x?.value ?? x?.identifier ?? ''); for (const t of all) { const s = String(t).replace(/^(urn:)?isbn:/i, '').replace(/[-\s]/g, ''); if (/^97[89]\d{10}$/.test(s)) return { isbn: s }; if (/^\d{9}[\dX]$/i.test(s) && [...s].reduce((a, c, i) => a + (/x/i.test(c) ? 10 : +c) * (10 - i), 0) % 11 === 0) { const b = '978' + s.slice(0, 9); return { isbn: b + (10 - [...b].reduce((a, c, i) => a + +c * (i % 2 ? 3 : 1), 0) % 10) % 10 }; } } return {};
}
// 一点上的那行字：中线在哪，行距多少
export function lineOf(doc, x, y) {
  const p = doc.caretPositionFromPoint(x, y), n = p?.offsetNode; if (n?.nodeType !== 3 || !n.data.trim()) return null; const r = doc.createRange(), i = Math.min(p.offset, n.data.length - 1); r.setStart(n, i); r.setEnd(n, i + 1);
  const b = [...r.getClientRects()].find((b) => b.height) ?? r.getBoundingClientRect(); if (!b.height) return null; const s = doc.defaultView.getComputedStyle(n.parentElement); return { x: b.left, mid: b.top + b.height / 2, pitch: Math.max(b.height, parseFloat(s.lineHeight) || b.height * 1.35) };
}
// 一点所在的那一整行：从这个字往两头挪，直到换行；said 是把两头补成整句
export function rowAt(doc, root, x, y) {
  const p = doc.caretPositionFromPoint(x, y), n = p?.offsetNode; if (n?.nodeType !== 3 || !n.data.trim()) return null; root ??= n.parentElement.closest('p, li, blockquote, dd, dt, td, h1, h2, h3, h4, h5, h6, div') ?? n.parentElement;
  const ns = [], w = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT); for (let t; (t = w.nextNode());) if (!t.parentElement.closest('x-gloss, script, style')) ns.push(t); let k = ns.indexOf(n); if (k < 0) return null; const r = doc.createRange(), box = (k, i) => { r.setStart(ns[k], i); r.setEnd(ns[k], i + 1); return [...r.getClientRects()].findLast((b) => b.width > .1) ?? null; };
  let i = Math.min(p.offset, n.data.length - 1), b = box(k, i); while (!b && i > 0) b = box(k, --i); if (!b || Math.abs(b.top + b.height / 2 - y) > b.height * 1.6) return null;
  const go = (d) => { let kk = k, ii = i, last = b, end = [k, i]; for (let s = 0; s < 400; s++) { ii += d; if (ii < 0 || ii >= ns[kk].data.length) { kk += d; if (!ns[kk]) break; ii = d > 0 ? 0 : ns[kk].data.length - 1; if (ii < 0) continue; } const q = box(kk, ii); if (!q) continue; if (Math.abs(q.top + q.height / 2 - last.top - last.height / 2) > b.height * .6 || (d > 0 ? q.left - last.right > b.height * 2.6 || q.left < last.left - 2 : last.left - q.right > b.height * 2.6 || q.left > last.left + 2)) break; last = q; end = [kk, ii]; } return end; };
  const s = go(-1), e = go(1), range = doc.createRange(); range.setStart(ns[s[0]], s[1]); range.setEnd(ns[e[0]], e[1] + 1); if (!range.toString().trim()) return null;
  const a = ns.slice(0, s[0]).map((t) => t.data).join('') + ns[s[0]].data.slice(0, s[1]), z = ns[e[0]].data.slice(e[1] + 1) + ns.slice(e[0] + 1).map((t) => t.data).join('').slice(0, 400), said = (/[^。！？.!?]{0,160}$/.exec(a)?.[0] ?? '') + range.toString() + (/[。！？.!?][”’」』"]?\s*$/.test(range.toString()) ? '' : /^[^。！？.!?]{0,160}[。！？.!?]?/.exec(z)?.[0] ?? '');
  return { range, said: joinText(said).replace(/\n/g, ''), pitch: Math.max(b.height, parseFloat(doc.defaultView.getComputedStyle(n.parentElement).lineHeight) || b.height * 1.35) };
}
// 一段里的字，书自带的样式不算
function plain(r) { const f = r.cloneContents(); for (const e of f.querySelectorAll('style, script, x-gloss')) e.remove(); for (const e of f.querySelectorAll('p, div, li, h1, h2, h3, h4, blockquote')) e.append('\n'); return f.textContent; }
// 在一段里找一句原话，不计较空白
export function seek(doc, within, q) {
  q = String(q ?? '').replace(/\s+/g, ''); if (q.length < 2) return null; const root = within.commonAncestorContainer, w = doc.createTreeWalker(root.nodeType === 3 ? root.parentElement : root, NodeFilter.SHOW_TEXT), at = []; let s = '';
  for (let n; (n = w.nextNode());) { if (!within.intersectsNode(n) || n.parentElement.closest('x-gloss, script, style')) continue; const a = n === within.startContainer ? within.startOffset : 0, b = n === within.endContainer ? within.endOffset : n.data.length; for (let i = a; i < b; i++) if (!/\s/.test(n.data[i])) { s += n.data[i]; at.push([n, i]); } }
  const i = s.indexOf(q); if (i < 0) return null; const r = doc.createRange(), a = at[i], b = at[i + q.length - 1]; r.setStart(...a); r.setEnd(b[0], b[1] + 1); return r;
}
// 选中的字前后几百字，只给讲解用，不存
function nearby(range) {
  const doc = range.startContainer.ownerDocument, a = doc.createRange(), b = doc.createRange();
  a.setStart(doc.body, 0); a.setEnd(range.startContainer, range.startOffset); b.selectNodeContents(doc.body); b.setStart(range.endContainer, range.endOffset);
  return { before: joinText(a.toString().slice(-1000)).slice(-800), after: joinText(b.toString().slice(0, 700)).slice(0, 500) };
}
function around(range) {
  const el = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  const box = el.closest('p,li,blockquote,div,h1,h2,h3,td') ?? el, doc = box.ownerDocument;
  const a = doc.createRange(), b = doc.createRange();
  a.setStart(box, 0); a.setEnd(range.startContainer, range.startOffset);
  b.selectNodeContents(box);
  try { b.setStart(range.endContainer, range.endOffset); } catch { b.collapse(false); }
  return { before: a.toString().slice(-120), after: b.toString().slice(0, 120) };
}
const el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
const drawMark = (rects, { ex, vertical }) => stroke(rects, { pen: ex?.pen, ink: ex?.ink, id: ex?.id, say: (ex?.quote ?? '').replace(/\s/g, ''), lit: ex?.lit, noted: !!(ex?.note || ex?.theirs), vertical });
function drawDots(rects) {
  const g = el('g', { stroke: 'currentColor', 'stroke-dasharray': '1.5 3', 'stroke-width': 1.5 });
  for (const r of rects) g.append(r.height > r.width * 1.6 ? el('line', { x1: r.right + 2, x2: r.right + 2, y1: r.top, y2: r.bottom }) : el('line', { x1: r.left, x2: r.right, y1: r.bottom + 1, y2: r.bottom + 1 }));
  return g;
}
function drawFound(rects) {
  const g = el('g', { fill: '#d9a93f', opacity: .35 });
  for (const r of rects) g.append(el('rect', { x: r.left - 1, y: r.top, width: r.width + 2, height: r.height }));
  return g;
}
