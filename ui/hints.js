// 难词自动注：比自己水平难的词，下面写一个最短的中文意思。
// 只画在上面一层，书里的字一个不动，所以选字、摘录、批注的位置都不受影响。
// 能重排的书写在词的正下方；PDF 行距是死的，词下面画点线，意思写在页边，挨着那一行
import { wordsIn, guess } from './lexis.js';
const NS = 'http://www.w3.org/2000/svg', FACE = '"LXGW WenKai", "Kaiti SC", serif', GAP = 260;
const el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
const COMMON = /\b(the|of|and|to|in|is|was|that|with|for|as|by|which|from)\b/gi;
// 够像英文才注：常用小词占到一成以上。法文、德文、拉丁文的书不会乱注
export function english(t) { const n = t.match(/[A-Za-zÀ-ɏ]+/g)?.length ?? 0; return n >= 25 && n * 4 > (t.match(/[\u2e80-\u9fff]/g)?.length ?? 0) && (t.match(COMMON)?.length ?? 0) / n > .13; }

export class Hints {
  constructor(h) { this.h = h; this.ver = 0; this.pen = document.createElement('canvas').getContext('2d'); this.known = new Map(); }
  open(r) { this.close(); this.r = r; this.later(); }
  close() { cancelAnimationFrame(this.raf); clearTimeout(this.wait); this.eye?.disconnect(); this.eye = this.doc = this.r = null; this.ver++; }
  // 水平换了、哪个词认识了：重新挑
  fresh() { this.ver++; this.known.clear(); if (this.doc) this.doc.hits = null; this.later(); }
  later() { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.draw().catch((e) => console.warn('难词', e?.message))); }
  async draw() { const r = this.r; if (!r || r.dead) return; r.pages ? await this.#pdf(r) : await this.#book(r); }

  // 问过的词记着，只问没问过的
  async #hard(list) {
    const ver = this.ver, lv = this.h.level(), ask = lv ? [...new Set(list)].filter((w) => !this.known.has(w)) : []; if (!lv) return new Map();
    if (ask.length) { const got = await window.api.hard(ask, lv); if (ver !== this.ver) return null; for (const w of ask) this.known.set(w, got[w] ?? null); } return this.known;
  }
  // 一串词里该注哪些：专名不注；同一个词隔了一段才再注一次
  #pick(words, map) {
    const low = new Set(words.filter((x) => /^[a-zà-ɏ]/.test(x.w)).map((x) => x.w.toLowerCase())), names = new Set(words.filter((x) => !x.first && /^[A-ZÀ-Þ]/.test(x.w)).map((x) => x.w.toLowerCase())), last = new Map(), out = [];
    words.forEach((x, i) => {
      const g = map.get(x.w.toLowerCase()); if (!g || /^[A-ZÀ-Þ]/.test(x.w) && !(low.has(x.w.toLowerCase()) || x.first && !names.has(x.w.toLowerCase())) || /^[A-ZÀ-Þ]{2,}$/.test(x.w)) return; if (i - (last.get(g.k) ?? -1e9) < GAP) return; last.set(g.k, i);
      const a = words[i - 1], b = words[i + 1], p = g.p ?? guess(x.first ? '' : a?.w, x.end ? '' : b?.w, x.w); out.push({ ...x, k: g.k, t: g.s[p] ?? g.s[''] });
    }); return out;
  }

  // ---- 能重排的书 ----
  #scan(doc) {
    const words = [], w = doc.createTreeWalker(doc.body, 4); let n, first = true, block;
    while ((n = w.nextNode())) {
      const p = n.parentElement; if (!/[A-Za-z]/.test(n.data) || p.closest('script, style, h1, h2, h3, h4, code, pre, x-gloss, sup, svg, math')) continue;
      const b = p.closest('p, li, dd, dt, td, blockquote, figcaption, div') ?? p; if (b !== block) { block = b; first = true; }
      for (const m of wordsIn(n.data)) { const s = m.index, e = s + m[0].length, gap = n.data.slice(words.at(-1)?.n === n ? words.at(-1).e : 0, s); if (/[.!?“"]/.test(gap)) { first = true; if (words.length) words.at(-1).end = true; } const cut = e === n.data.length && n.nextSibling?.localName === 'x-gloss' || !s && n.previousSibling?.localName === 'x-gloss'; if (!cut) words.push({ n, s, e, w: m[0], block: b, first, end: /^[,;.:!?)]/.test(n.data.slice(e)) }); first = false; }
    } return words;
  }
  async #book(r) {
    const c = r.view?.renderer?.getContents?.()[0], doc = c?.doc; if (!doc?.body || !c.overlayer || r.fixed) return; let d = this.doc;
    if (d?.doc !== doc) {
      this.eye?.disconnect(); d = this.doc = { doc, en: english(doc.body.textContent.slice(0, 9000)), hits: null, words: null }; if (d.en) { doc.documentElement.lang ||= 'en'; this.h.english(r); }
      this.eye = new MutationObserver(() => { d.words = d.hits = null; this.later(); }); this.eye.observe(doc.body, { childList: true, subtree: true }); doc.fonts?.ready.then(() => this.later());
    }
    const svg = c.overlayer.element; let g = svg.querySelector('g.hints'); if (!d.en || !this.h.level()) return g?.remove();
    if (!d.hits) { d.words ??= this.#scan(doc); const map = await this.#hard(d.words.map((x) => x.w.toLowerCase())); if (!map || this.doc !== d || !d.words) return; d.hits = this.#pick(d.words, map); }
    // 只画眼前这一页和左右各一页
    const f = doc.defaultView?.frameElement?.getBoundingClientRect(), v = r.host.getBoundingClientRect(); if (!f) return; const X = [v.left - v.width - f.x, v.right + v.width - f.x], Y = [v.top - v.height - f.y, v.bottom + v.height - f.y], seen = new Map(), rows = [], drawn = [], fonts = new Map();
    const busy = [...doc.querySelectorAll('x-gloss')].flatMap((e) => { const b = e.getBoundingClientRect(), px = (k) => parseFloat(e.style.getPropertyValue(k)) || 0; return [{ l: b.left + px('--x') - 4, r: b.left + px('--x') + px('--w') + 4, t: b.top - px('--gs') * 1.2, b: b.top + px('--y') + px('--gs') * 1.6 }]; });
    for (const h of d.hits) {
      let on = seen.get(h.block); if (on == null) { const b = h.block.getBoundingClientRect(); seen.set(h.block, on = b.right > X[0] && b.left < X[1] && b.bottom > Y[0] && b.top < Y[1]); } if (!on || !h.n.isConnected) continue;
      const rg = doc.createRange(); rg.setStart(h.n, h.s); rg.setEnd(h.n, h.e); const rs = [...rg.getClientRects()].filter((q) => q.width > 1), q = rs[0]; if (!q || q.right < X[0] || q.left > X[1] || q.bottom < Y[0] || q.top > Y[1]) continue;
      const p = h.n.parentElement; let m = fonts.get(p); if (!m) { const s = doc.defaultView.getComputedStyle(p), fs = parseFloat(s.fontSize); this.pen.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; const k = this.pen.measureText('x'); m = { fs, up: k.fontBoundingBoxAscent / (k.fontBoundingBoxAscent + k.fontBoundingBoxDescent) }; fonts.set(p, m); }
      const hs = Math.max(10.5, Math.round(m.fs * .58 * 2) / 2); this.pen.font = `400 ${hs}px ${FACE}`; const wide = this.pen.measureText(h.t).width, base = q.top + q.height * m.up, it = { t: h.t, hs, w: wide, x: (q.left + q.right) / 2 - wide / 2, y: base + m.fs * .27 + hs * .88 };
      if (busy.some((b) => it.x < b.r && it.x + wide > b.l && it.y > b.t && it.y - hs < b.b)) continue; const row = rows.find((o) => Math.abs(o.y - it.y) < m.fs * .4 && Math.abs(o.x - it.x) < v.width); row ? row.l.push(it) : rows.push({ y: it.y, x: it.x, l: [it] }); drawn.push(rg);
    }
    if (!g) { g = el('g', { class: 'hints' }); svg.prepend(g); } g.replaceChildren(); g.style.cssText = `font: 400 11px ${FACE}; fill: ${this.h.ink()}`;
    for (const { l } of rows) { let end = -1e9; for (const i of l.sort((a, b) => a.x - b.x)) { const x = Math.max(i.x, end + i.hs * .7); if (x - i.x > i.hs * 1.6) continue; const t = el('text', { x: x.toFixed(1), y: i.y.toFixed(1) }); t.style.fontSize = i.hs + 'px'; t.textContent = i.t; g.append(t); end = x + i.w; } }
    this.#still(d, [drawn[0], drawn[drawn.length >> 1], drawn.at(-1)].filter(Boolean));
  }
  // 画完回头看两眼：行距、字体来得晚，词挪了位置就重画。不用尺寸监听，它会和排版的那个互相触发
  #still(d, l) {
    const at = () => l.map((g) => { const q = g.getClientRects()[0]; return q ? `${Math.round(q.left)},${Math.round(q.top)}` : ''; }).join(' '), was = at();
    const look = (t) => { clearTimeout(this.wait); this.wait = setTimeout(() => { if (this.doc !== d) return; if (at() !== was) this.later(); else if (t < 900) look(900); }, t); }; look(180);
  }

  // ---- PDF ----
  #pdfWords(layer) {
    const words = [], w = document.createTreeWalker(layer, 5, { acceptNode: (n) => n.nodeType === 3 || n.localName === 'br' ? 1 : 3 }); let n, first = true, open = null;
    while ((n = w.nextNode())) {
      if (n.nodeType === 1) continue; let from = 0;
      // 行尾断开的词：接上下一行的前半截
      if (open) { const m = n.data.match(/^[a-zà-ɏ]+/); if (m) { open.w = open.w.replace(/-$/, '') + m[0]; from = m[0].length; } open = null; }
      let at = from; for (const m of wordsIn(n.data.slice(from))) { const s = from + m.index, e = s + m[0].length; if (/[.!?“"]/.test(n.data.slice(at, s))) { first = true; if (words.length) words.at(-1).end = true; } const x = { n, s, e, w: m[0], first, end: /^[,;.:!?)]/.test(n.data.slice(e)) }; words.push(x); first = false; at = e; if (n.data.slice(e).trim() === '-' && /[a-z]$/.test(m[0])) open = x; }
      if (/[.!?]["”’)]*\s*$/.test(n.data.slice(at))) first = true;
    } return words;
  }
  async #pdf(r) {
    const lv = this.h.level(), key = [lv, this.ver, r.box.clientWidth].join(); if (r.english == null) { const p = r.pages.find((p) => p.state?.ready && p.el.querySelector('.textLayer').textContent.length > 400); if (p) { r.english = english(p.el.querySelector('.textLayer').textContent.slice(0, 9000)); if (r.english) this.h.english(r); else r.english = r.tries = (r.tries ?? 0) + 1 > 4 ? false : null; } }
    for (const p of r.pages) {
      if (!p.state?.ready || p.state.hint === key) continue; const st = p.state, layer = p.el.querySelector('.textLayer'); let box = p.el.querySelector('.hintbox'); if (!r.english || !lv) { box?.replaceChildren(); continue; }
      const words = this.#pdfWords(layer), map = await this.#hard(words.map((x) => x.w.toLowerCase())); if (!map || this.r !== r) return; if (p.state !== st || st.hint === key) continue; if (key !== [this.h.level(), this.ver, r.box.clientWidth].join()) return this.later(); st.hint = key;
      box = p.el.querySelector('.hintbox'); if (!box) { box = document.createElement('div'); box.className = 'hintbox'; box.setAttribute('aria-hidden', 'true'); p.el.append(box); } box.replaceChildren();
      const o = p.el.getBoundingClientRect(), all = r.box.getBoundingClientRect(), lines = [...layer.querySelectorAll('span')].map((s) => s.getBoundingClientRect()).filter((q) => q.width > o.width * .18 && q.height < 60), nth = (l, k) => l.sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * k))]; if (!lines.length) continue;
      const mid = o.left + o.width / 2, two = lines.length > 12 && lines.filter((q) => q.left < mid - 12 && q.right > mid + 12).length < lines.length * .25, L = Math.min(...lines.map((q) => q.left).filter((x) => x > o.left + 2), nth(lines.map((q) => q.left), .5)), R = Math.max(...lines.map((q) => q.right).filter((x) => x < o.right - 2), nth(lines.map((q) => q.right), .5)), odd = r.two && p.el.dataset.k % 2, room = p.crop ? [0, 0] : [odd ? 0 : L - all.left - 14, r.two && !odd ? 0 : all.right - R - 26], near = { l: [], r: [] };
      for (const h of this.#pick(words, map)) {
        const rg = document.createRange(); rg.setStart(h.n, h.s); rg.setEnd(h.n, h.e); const q = rg.getClientRects()[0]; if (!q || q.width < 2 || p.crop && (q.left < o.left || q.right > o.right + 2 || q.top < o.top || q.bottom > o.bottom)) continue;
        const i = document.createElement('i'); i.style.cssText = `left:${q.left - o.left}px;top:${q.bottom - o.top - 1}px;width:${q.width}px`; box.append(i);
        const want = two && q.right < mid ? 'l' : 'r', side = room[want === 'l' ? 0 : 1] >= 84 ? want : room[want === 'l' ? 1 : 0] >= 84 && !two && !r.two ? (want === 'l' ? 'r' : 'l') : null; if (side) near[side].push({ y: (q.top + q.bottom) / 2 - o.top, h });
      }
      for (const side of ['l', 'r']) { let end = -1e9; for (const { y, h } of near[side].sort((a, b) => a.y - b.y)) { const top = Math.max(y - 8, end + 1); if (top - (y - 8) > 44) continue; end = top + 16; const e = document.createElement('span'), w = Math.min(190, room[side === 'l' ? 0 : 1]); e.className = side; e.append(Object.assign(document.createElement('em'), { textContent: h.w.toLowerCase() }), ' ' + h.t); e.style.cssText = `top:${top}px;max-width:${w}px;${side === 'r' ? `left:${R - o.left + 14}px` : `right:${o.right - L + 12}px`}`; box.append(e); } }
      // 只差一点就越过纸边的，整列往正文挪一点
      const col = [...box.querySelectorAll('span.r')], over = Math.max(0, ...col.map((e) => e.getBoundingClientRect().right)) - o.right + 3; if (over > 0 && over < 40) for (const e of col) e.style.left = `${R - o.left + 14 - Math.min(9, over)}px`;
    }
  }
}
