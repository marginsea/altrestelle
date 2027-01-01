// 把一篇论文的 PDF 看明白：分几栏、哪里是题目、小标题、图、表、带编号的公式、参考文献，正文里哪几处提到了它们。
// 全靠字的大小、位置和说法来猜，在本机算，不联网。猜不出就留空，不硬凑。
import '/vendor/foliate-js/vendor/pdfjs/pdf.mjs';
const lib = globalThis.pdfjsLib, DIR = '/vendor/foliate-js/vendor/pdfjs/';
lib.GlobalWorkerOptions.workerSrc = DIR + 'pdf.worker.mjs';
export const load = async (file) => lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), cMapUrl: DIR + 'cmaps/', cMapPacked: true, standardFontDataUrl: DIR + 'standard_fonts/', isEvalSupported: false }).promise;
const CJK = /[\u2e80-\u9fff\uff00-\uffef]/, median = (l) => { l = [...l].sort((a, b) => a - b); return l[l.length >> 1] ?? 0; };
// 一行行接成一段：中文直接接，英文补空格，行尾连字符去掉
export const flow = (ls) => ls.map((s) => s.trim()).filter(Boolean).reduce((a, b) => !a ? b : /[A-Za-z]-$/.test(a) && /^[a-z]/.test(b) ? a.slice(0, -1) + b : CJK.test(a.at(-1)) || CJK.test(b[0]) ? a + b : a + ' ' + b, '');
// 老论文里 fi、ff 这些连写常存成控制字符。先一换一换成连字（位置不变），给人看时再拆开
const LIG = { '\x0b': 'ﬀ', '\x0c': 'ﬁ', '\x0d': 'ﬂ', '\x0e': 'ﬃ', '\x0f': 'ﬄ', '\x1b': 'ﬀ', '\x1c': 'ﬁ', '\x1d': 'ﬂ', '\x1e': 'ﬃ', '\x1f': 'ﬄ', '\x15': '–', '\x16': '—', '\x10': '“', '\x11': '”' }, tie = (s) => s.replace(/[\x0b-\x11\x15\x16\x1b-\x1f]/g, (c) => LIG[c] ?? c).replace(/[\u2e80-\u2fdf\uf900-\ufaff]/g, (c) => { const k = c.normalize('NFKC'); return k.length === 1 ? k : c; }), LOOSE = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl' };
export const untie = (s) => tie(s).replace(/[ﬀﬁﬂﬃﬄ]/g, (c) => LOOSE[c]);
export const plain = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');

// 同一条基线上挨着的字接成一段一段，隔得远的断开
function runsOf(items) {
  const rows = []; for (const i of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) { let r = null; for (let k = rows.length - 1; k >= 0 && k > rows.length - 9; k--) if (Math.abs(rows[k].y - i.y) < Math.max(rows[k].size, i.size) * .38) { r = rows[k]; break; } if (r) { r.l.push(i); if (i.size > r.size) { r.size = i.size; r.y = i.y; } } else rows.push({ y: i.y, size: i.size, l: [i] }); }
  const out = []; for (const r of rows) { let g = null; for (const i of r.l.sort((a, b) => a.x - b.x)) { if (g && i.x - g.x1 < Math.max(g.size, i.size) * .95) { g.l.push(i); g.x1 = Math.max(g.x1, i.x + i.w); g.size = Math.max(g.size, i.size); } else out.push(g = { l: [i], x0: i.x, x1: i.x + i.w, size: i.size, y: r.y }); } }
  return out;
}
const textOf = (l) => l.reduce((s, i, k) => s + (k && i.x - (l[k - 1].x + l[k - 1].w) > i.size * .16 && !/\s$/.test(s) && !(CJK.test(s.at(-1)) && CJK.test(i.s[0])) ? ' ' : '') + untie(i.s), '').replace(/\s+/g, ' ').trim();
function lineOf(runs) { const l = runs.flatMap((r) => r.l).sort((a, b) => a.x - b.x), by = {}; for (const i of l) by[i.size.toFixed(1)] = (by[i.size.toFixed(1)] || 0) + i.s.length; const size = +Object.entries(by).sort((a, b) => b[1] - a[1])[0][0], big = Math.max(...l.map((i) => i.size)); return { l, runs, text: textOf(l), size, x0: Math.min(...l.map((i) => i.x)), x1: Math.max(...l.map((i) => i.x + i.w)), y: median(l.filter((i) => i.size >= size * .95).map((i) => i.y)), top: Math.min(...l.map((i) => i.y - i.size * .8)), bot: Math.max(...l.map((i) => i.y + i.size * .24)), big, bold: l.filter((i) => i.bold).reduce((n, i) => n + i.s.length, 0) > l.reduce((n, i) => n + i.s.length, 0) * .6 }; }
// 两栏之间那道空：左右都有字、中间很少有字跨过去
function gutterOf(runs, w) {
  if (runs.length < 12) return null; const lim = Math.max(1, runs.length * .09), hits = (x) => runs.reduce((n, r) => n + (r.x0 < x && r.x1 > x), 0), between = (a, b) => { const l = runs.filter((r) => r.x0 >= a - 1 && r.x1 <= b + 1); return l.filter((r) => r.x1 - r.x0 > (b - a) * .55).length < 3 ? 0 : l.length; };
  const best = (lo, hi, fit) => { let best = null, from = null; for (let x = Math.round(w * lo); x <= w * hi; x++) { const c = hits(x) <= lim; if (c && from == null) from = x; if ((!c || x + 1 > w * hi) && from != null) { if (x - from >= 6 && (!best || x - from > best[1] - best[0]) && fit((from + x) / 2)) best = [from, x]; from = null; } } return best && (best[0] + best[1]) / 2; };
  const a = best(.26, .42, (x) => between(0, x) >= runs.length * .15), b = a && best(.58, .74, (x) => between(x, w) >= runs.length * .15); if (b && between(a, b) >= runs.length * .15 && median(runs.map((r) => r.x1 - r.x0)) < w * .32) return [a, b];
  const m = best(.33, .67, (x) => between(0, x) >= runs.length * .2 && between(x, w) >= runs.length * .2); return m && [m];
}
// 版心旁边窄窄一条小字（期刊信息、批注栏），跟正文分开
function sideOf(runs, w, body) {
  for (const [lo, hi, left] of [[.16, .37, true], [.63, .84, false]]) for (let x = Math.round(w * lo); x <= w * hi; x += 2) { let bad = 0; const l = []; let chars = 0, all = 0; for (const r of runs) { const n = r.l.reduce((k, i) => k + i.s.length, 0); all += n; if (r.x0 < x + 3 && r.x1 > x - 3) bad++; else if (left ? r.x1 <= x : r.x0 >= x) { l.push(r); chars += n; } } if (bad <= 2 && l.length >= 6 && chars < all * .4 && chars > 60 && median(l.map((r) => r.size)) < body * .97) return new Set(l); }
  return null;
}

async function readPage(pdf, n) {
  const page = await pdf.getPage(n + 1), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent(), names = {};
  const c = new OffscreenCanvas(Math.ceil(vp.width), Math.ceil(vp.height)), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: g, viewport: vp, background: '#fff' }).promise.catch(() => {});
  const px = g.getImageData(0, 0, c.width, c.height).data, ink = new Uint8Array(c.width * c.height); for (let i = 0; i < ink.length; i++) ink[i] = px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11 < 238 ? 1 : 0;
  const bold = (f) => names[f] ??= (() => { try { const o = page.commonObjs.get(f); return /bold|black|heavy|semibold|cmbx|bx\d|[-,]b(d|\b)|medi\b|hei|xbsong|heiti/i.test(o.name ?? '') || o.bold || o.black ? 2 : 1; } catch { return 1; } })() === 2;
  let o = 0, turned = ''; const items = [], str = []; for (const i of tc.items) { const s = tie(i.str ?? ''); str.push(s); if (s.trim() && Math.abs(i.transform[1]) < .01 + Math.abs(i.transform[0]) * .1) { const [x, y] = vp.convertToViewportPoint(i.transform[4], i.transform[5]); items.push({ s, x, y, w: i.width, size: Math.hypot(i.transform[2], i.transform[3]) || i.height || 1, o, bold: bold(i.fontName) }); } else if (s.trim()) turned += s; o += s.length; }
  page.cleanup(); // txt：换行处补一个空格，拿来认说法；at 把位置换回原文
  let txt = ''; const at = []; o = 0; tc.items.forEach((i, k) => { for (let j = 0; j < str[k].length; j++) at.push(o + j); txt += str[k]; o += str[k].length; if (i.hasEOL) { txt += ' '; at.push(o); } }); at.push(o);
  return { n, w: vp.width, h: vp.height, items, all: str.join(''), txt, at, turned, ink, iw: c.width, ih: c.height };
}
const inkBox = (p, x0, y0, x1, y1) => { x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(p.iw, Math.ceil(x1)); y1 = Math.min(p.ih, Math.ceil(y1)); let a = 1e9, b = 1e9, c = -1, d = -1, n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (p.ink[y * p.iw + x]) { n++; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return n ? { x: a, y: b, w: c - a + 1, h: d - b + 1, n } : null; };

const HEAD = /^(abstract|introduction|background|related works?|methods?|materials and methods|results?|discussion|conclusions?|concluding remarks|acknowledge?ments?|(?:list of )?(?:references|works cited)|bibliography|literature cited|appendix.*|summary|notes|endnotes|摘\s*要|引\s*言|[绪緒导導]\s*[论論言]|前\s*言|[结結]\s*[论論语語]|[余餘]\s*[论論]|[讨討]\s*[论論]|[参參]考(文[献獻]|[书書]目)|引用(文[献獻]|[书書]目)|徵引[书書]目|[注註]\s*[释釋解]|致\s*[谢謝]|附\s*[录錄].*)$/i, NUM = /^(\d{1,2}(\.\d{1,2}){0,3}\.?|[IVX]{1,5}\.|[A-Z](?:\.\d{1,2}){1,3}\.?|[A-Z]\.|[A-Z](?=\s{1,3}[A-Z][a-z]{2})|第[一二三四五六七八九十]+[章节節]|[一二三四五六七八九十壹貳贰參叁肆伍陸陆柒捌玖拾]{1,3}、|[（(][一二三四五六七八九十]{1,3}[）)])\s*(?=\S)/;
const CAP = /^(fig(?:ure|\.)?|table|tab\.|图|表)\s*\.?\s*((?:[A-Z]\.?)?\d{1,3}(?:[.\-–]\d{1,2})?|[IVX]{1,5}(?=[.:\s]))(?=\s*[.:：|—–]|\s+\S|\s*$|[\u2e80-\u9fff])/i, REFS = /^(\d+\.?\s*|[IVX]+\.\s*)?((?:list of )?(?:references|works cited)|bibliography|literature cited|(主要)?[参參]\s*考\s*(文\s*[献獻]|[书書]\s*目|[资資]料)|引用(文[献獻]|[书書]目)|徵引[书書]目)\s*[:：]?$/i, NOTES = /^([注註]\s*[释釋解]?|附註|notes?|endnotes)\s*[:：]?$/i, PART = /(部分|部份)$|^(中文|外文|英文|西文|日文|德文|法文|古籍|[专專]著|[论論]文|一手|二手|原典|primary|secondary|books|articles|works by)/i, CNUM = /^([壹貳贰參叁肆伍陸陆柒捌玖拾]{1,2}|[一二三四五六七八九十]{1,2}|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨ])$/;
// 栏：0、1、3 是一二三栏，2 是通栏，三栏时 4 跨前两栏、5 跨后两栏
const over = (p, a, b) => a === b || p.cols[a] && p.cols[b] && p.cols[a][0] < p.cols[b][1] - 4 && p.cols[b][0] < p.cols[a][1] - 4, wide = (c) => c === 2 || c > 3;
const SPACED = (s) => s.replace(/\b([A-Z]) (?=[A-Z]{2,})/g, '$1'); // 小型大写常被拆成 “I NTRODUCTION”

// 页眉下面常有一道横线，也跳过去
function headEnd(p, top, has) { if (!has) return top; const row = (y) => { let n = 0; for (let x = 0; x < p.iw; x++) n += p.ink[y * p.iw + x]; return n; }; let y = Math.ceil(top); while (y < top + 16 && !row(y)) y++; if (y >= top + 16) return top; let e = y; while (e < y + 4 && row(e) > p.w * .3) e++; return e > y && e < y + 4 ? e + 1 : top; }
// 最上和最下的几行：页眉、页脚、页码都在这里，版心再小也找得到
function edgeOf(p, runs) { const ys = [...new Set(runs.map((r) => Math.round(r.y)))].sort((a, b) => a - b).filter((y, i, l) => !i || y - l[i - 1] > 3), n = ys.length; return (r) => { const k = ys.findIndex((y) => Math.abs(y - r.y) <= 3), at = Math.min(k, n - 1 - k); return r.y < p.h * .085 || r.y > p.h * .915 ? Math.min(at, 1) : at; }; }
const mask = (r) => textOf(r.l).replace(/\d+/g, '#');
function shape(p, body, junk, force) {
  p.junk = []; const runs0 = runsOf(p.items.filter((i) => i.y > 0 && i.y < p.h)), edge = edgeOf(p, runs0), alone = (r) => !runs0.some((q) => q !== r && Math.abs(q.y - r.y) < 3), far = (r) => !runs0.some((q) => q !== r && Math.abs(q.y - r.y) > 3 && Math.abs(q.y - r.y) < r.size * 1.7);
  let runs = runs0.filter((r) => { const t = textOf(r.l), e = edge(r); if (/^[\s\-–—·.]*(\d{1,4}|[ivxlc]{1,6})[\s\-–—·.]*$/i.test(t) && alone(r) && (r.y < p.h * .085 || r.y > p.h * .915 || !e && far(r)) || e < 3 && junk.has(mask(r)) && (r.y < p.h * .085 || r.y > p.h * .915 || !e && far(r)) && (/\p{L}{2}/u.test(t) || !e && alone(r) && far(r))) { p.junk.push(r); return false; } return true; });
  const headRow = p.junk.filter((r) => edge(r) < 3 && /\p{L}{2}/u.test(textOf(r.l))); runs = runs.filter((r) => { if (/^\d{1,4}$/.test(textOf(r.l)) && headRow.some((q) => Math.abs(q.y - r.y) < 4)) { p.junk.push(r); return false; } return true; });
  const cuts = p.cuts = force ?? gutterOf(runs.filter((r) => Math.abs(r.size - body) < body * .35), p.w), lines = [], side = cuts ? null : sideOf(runs, p.w, body);
  const put = (rs, c, o) => { const by = []; for (const r of rs.sort((a, b) => a.y - b.y)) { const q = by.find((l) => Math.abs(l[0].y - r.y) < Math.min(Math.max(l[0].size, r.size) * .38, 6)); q ? q.push(r) : by.push([r]); } for (const l of by) lines.push({ ...lineOf(l), c, p: p.n, ...o }); };
  if (side) { put([...side], 0, { role: 'side', z: 99 }); runs = runs.filter((r) => !side.has(r)); }
  const three = cuts?.length === 2, ids = !cuts ? [0] : three ? [0, 1, 3] : [0, 1], edges = [-1e9, ...(cuts ?? []), 1e9], put1 = new Map(), hit = (r) => (cuts ?? []).map((x) => r.x0 < x - 3 && r.x1 > x + 3), idOf = (h) => three ? h[0] && h[1] ? 2 : h[0] ? 4 : 5 : 2;
  for (const r of runs) { const h = hit(r); let c; if (h.some(Boolean)) c = idOf(h); else c = ids[edges.findIndex((x, k) => r.x1 <= edges[k + 1] + 3)]; put1.has(c) ? put1.get(c).push(r) : put1.set(c, [r]); }
  for (const c of [2, 4, 5, ...ids]) if (put1.has(c)) put(put1.get(c), c);
  const all = inkBox(p, 0, p.h * .03, p.w, p.h * .97) ?? { x: 0, y: 0, w: p.w, h: p.h }, js = p.junk, heads = js.filter((r) => r.y < p.h / 2), top = headEnd(p, Math.max(all.y, ...heads.map((r) => r.y + r.size * .4)), heads.length), end = Math.min(all.y + all.h, ...js.filter((r) => r.y > p.h / 2).map((r) => r.y - r.size)); p.top = top; p.end = end;
  const main = lines.filter((l) => l.role !== 'side');
  if (!cuts) { const w0 = side ? Math.min(...main.map((l) => l.x0)) - 2 : 0, w1 = side ? Math.max(...main.map((l) => l.x1)) + 2 : p.w, e = inkBox(p, w0, top, w1, end); p.zones = e ? [{ x: e.x, y: top, w: e.w, h: end - top, c: 0 }] : []; p.cols = [main.length ? [Math.min(...main.map((l) => l.x0)), Math.max(...main.map((l) => l.x1))] : [e?.x ?? 0, (e?.x ?? 0) + (e?.w ?? p.w)]]; }
  else {
    const ed = (c, k, f, d) => { const l = main.filter((q) => q.c === c); return l.length ? f(...l.map((q) => q[k])) : d; }, n = ids.length; p.cols = []; ids.forEach((c, k) => { p.cols[c] = [k ? cuts[k - 1] + 3 : ed(c, 'x0', Math.min, p.w * .1), k < n - 1 ? cuts[k] - 3 : ed(c, 'x1', Math.max, p.w * .9)]; });
    const F = p.cols[0][0], L = p.cols[ids[n - 1]][1]; p.cols[2] = [F, L]; if (three) { p.cols[4] = [F, p.cols[1][1]]; p.cols[5] = [p.cols[1][0], L]; }
    // 跨栏的横带：通栏的字，和中缝里有墨的地方（通栏大图）；两边都是整行的字，只是底色连着的不算
    const cross = cuts.map((x, k) => {
      const A = ids[k], B = ids[k + 1], near = main.filter((l) => l.c === A || l.c === B), bands = main.filter((l) => wide(l.c) && l.x0 < x && l.x1 > x).map((l) => [l.top - 2, l.bot + 2]); let from = null; const wideAt = (c, a, b) => near.filter((l) => l.c === c && l.y > a && l.y < b && l.x1 - l.x0 > (p.cols[c][1] - p.cols[c][0]) * .6).length;
      for (let y = top | 0; y <= end; y++) { let hit = 0; for (let i = Math.max(0, (x | 0) - 1); i <= x + 1; i++) hit += p.ink[y * p.iw + i] ?? 0; if (hit && from == null) from = y; if ((!hit || y + 1 > end) && from != null) { if (y - from > body * 1.6 && (wideAt(A, from, y) < 4 || wideAt(B, from, y) < 4)) bands.push([from, y]); from = null; } }
      bands.sort((a, b) => a[0] - b[0]); const gaps = []; for (const b of bands) { const g = gaps.at(-1); if (g && b[0] - g[1] < p.h * .5 && !near.some((l) => l.y > g[1] && l.y < b[0] && l.x1 - l.x0 > p.w * (three ? .13 : .2))) g[1] = Math.max(g[1], b[1]); else gaps.push([...b]); }
      if (gaps[0] && !near.some((l) => l.y > top && l.y < gaps[0][0] && l.x1 - l.x0 > p.w * (three ? .13 : .2))) gaps[0][0] = top;
      // 通栏图注上方的图，左右两张时中缝是空的：往上并到正文为止
      for (const g of gaps) { const up = Math.max(top, ...near.filter((l) => l.bot < g[0] && l.x1 - l.x0 > (p.cols[l.c][1] - p.cols[l.c][0]) * .7).map((l) => l.bot), ...gaps.filter((o) => o !== g && o[1] <= g[0]).map((o) => o[1])); const cap = main.find((l) => wide(l.c) && l.y > g[0] && l.y < g[1] && CAP.test(l.text)); if (cap && g[0] - up > body * 3) g[0] = up + 2; }
      return gaps.map(([a, b]) => ({ a, b, c: three ? k ? 5 : 4 : 2 }));
    });
    const zone = p.rezone = (figs = []) => {
    let bands = cross.flat().map((b) => ({ ...b })); for (const f of figs) { const same = bands.filter((b) => over(p, b.c, f.c) && b.a < f.b && f.a < b.b); for (const b of same) { f.a = Math.min(f.a, b.b - b.a < body * 4 ? f.a : b.a); f.b = Math.max(f.b, b.b - b.a < body * 4 ? f.b : b.b); if (b.c !== f.c) f.c = 2; } bands = bands.filter((b) => !same.includes(b)); bands.push(f); }
    if (three) { const o = []; for (const b of bands.sort((x, y) => x.a - y.a)) { const g = o.find((q) => q.c !== b.c && q.a < b.b && b.a < q.b); if (g) { g.a = Math.min(g.a, b.a); g.b = Math.max(g.b, b.b); g.c = 2; } else o.push(b); } bands = o; }
    // 每一栏被横带切成几段；读的时候一栏一栏来，横带等它上面的都读完
    const cell = {}; for (const c of ids) { cell[c] = []; let y = top; const bs = bands.filter((b) => over(p, b.c, c)).sort((a, b) => a.a - b.a); for (const b of [...bs, null]) { const e0 = b ? b.a : end, e = e0 - y > 4 && inkBox(p, p.cols[c][0], y, p.cols[c][1], e0); if (e && e.h > 4) cell[c].push({ x: p.cols[c][0], y: Math.max(y, e.y - 5), w: p.cols[c][1] - p.cols[c][0], h: Math.min(e0, e.y + e.h + 5) - Math.max(y, e.y - 5), c }); if (b) { cell[c].push(b); y = b.b; } } }
    const zs = [], done = new Set(), emit = (z) => { if (done.has(z)) return; done.add(z); if (z.a != null) { for (const c of ids) { const k = cell[c].indexOf(z); for (let i = 0; i < k; i++) emit(cell[c][i]); } zs.push({ x: p.cols[z.c][0], y: z.a, w: p.cols[z.c][1] - p.cols[z.c][0], h: z.b - z.a, c: z.c }); } else zs.push(z); }; for (const c of ids) for (const z of cell[c]) emit(z); p.zones = zs; }; zone();
  }
  // 读的先后：按横带和左右栏
  const zi = (l) => { const at = (z) => l.y > z.y - 4 && l.y < z.y + z.h + 6; let k = p.zones.findIndex((z) => z.c === l.c && at(z)); if (k < 0) k = p.zones.findIndex((z) => wide(z.c) && over(p, z.c, l.c) && at(z)); return k < 0 ? p.zones.length : k; }; for (const l of lines) l.z ??= zi(l); p.lines = lines.sort((a, b) => a.z - b.z || a.y - b.y || a.x0 - b.x0); return p;
}

// 中文里常见的译名
const KNOWN = {}; for (const s of 'Heidegger 海德格 海德格尔 海德格爾|Husserl 胡塞尔 胡塞爾|Kant 康德|Hegel 黑格尔 黑格爾|Nietzsche 尼采|Gadamer 伽达默尔 高達美 加达默尔|Lacan 拉康 拉岡|Freud 弗洛伊德 佛洛伊德|Augustine 奥古斯丁 奧古斯丁|Rilke 里尔克 里爾克|Hölderlin 荷尔德林 賀德林|Wittgenstein 维特根斯坦 維根斯坦|Derrida 德里达 德希達|Foucault 福柯 傅柯|Deleuze 德勒兹 德勒茲|Levinas 列维纳斯 列維納斯|Sartre 萨特 沙特|Benjamin 本雅明 班雅明|Adorno 阿多诺 阿多諾|Arendt 阿伦特 鄂蘭|Marx 马克思 馬克思|Plato 柏拉图 柏拉圖|Aristotle 亚里士多德 亞里斯多德|Schelling 谢林 謝林|Kierkegaard 克尔凯郭尔 齊克果|Ricoeur 利科 呂格爾|Habermas 哈贝马斯 哈伯瑪斯|Agamben 阿甘本|Scheler 舍勒 謝勒|Dilthey 狄尔泰 狄爾泰|Spinoza 斯宾诺莎 斯賓諾莎|Descartes 笛卡尔 笛卡兒'.split('|')) { const [w, ...l] = s.split(' '); for (const k of l) KNOWN[k] = w; }
const NAME = "[A-Z][\\p{L}’'\\-]+", AUTH = new RegExp(`((?:${NAME})(?:,? (?:and|&) (?:${NAME})|(?:, ${NAME})+,? (?:and|&) ${NAME}| et al\\.?,?|, )?)[,\\s]*\\(?((?:1[6-9]|20)\\d\\d)[a-z]?`, 'gu');
const sentence = (all, a, b) => { let s = a, e = b; while (s > 0 && a - s < 260 && !/[。！？]|[.!?]\s/.test(all.slice(s - 1, s + 1).replace(/^(.)$/, '$1')) ) s--; while (e < all.length && e - b < 260 && !(/[。！？]/.test(all[e]) || /[.!?]/.test(all[e]) && /^\s|^$/.test(all.slice(e + 1, e + 2)))) e++; return untie(all.slice(s, e + 1).replace(/^[。！？.!?\s]+/, '').replace(/\s+/g, ' ').trim()); };

export async function study(pdf, onPage, dead = () => false) {
  const pages = []; for (let n = 0; n < Math.min(pdf.numPages, 400); n++) { if (dead()) return null; pages.push(await readPage(pdf, n)); onPage?.(n + 1, pdf.numPages); await new Promise((r) => setTimeout(r)); }
  const by = {}; for (const p of pages) for (const i of p.items) { const k = i.size.toFixed(1); by[k] = (by[k] || 0) + i.s.length; } const body = +(Object.entries(by).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10), chars = Object.values(by).reduce((a, b) => a + b, 0);
  const seen = {}; for (const p of pages) { const once = new Set(), rs = runsOf(p.items.filter((i) => i.y > 0 && i.y < p.h)), edge = edgeOf(p, rs); for (const r of rs) if (edge(r) < 3) { const t = mask(r); if (!once.has(t)) { once.add(t); (seen[t] ??= []).push(r.y); } } } const junk = new Set(Object.keys(seen).filter((k) => seen[k].some((y, i) => seen[k].some((z, j) => j > i && Math.abs(y - z) < 4)) && !CAP.test(k.replace(/#/g, '1')) && k.length < 160));
  for (const p of pages) shape(p, body, junk);
  // 有的页自己看不出几栏（末页字少，首页摘要通栏），就随其余各页
  const most = [2, 1].find((k) => pages.filter((p) => p.cuts?.length === k).length > pages.length * .4); if (most) { const cs = Array.from({ length: most }, (_, i) => median(pages.filter((p) => p.cuts?.length === most).map((p) => p.cuts[i]))); for (const p of pages) if ((p.cuts?.length ?? 0) < most) { const rs = p.lines.flatMap((l) => l.runs).filter((r) => Math.abs(r.size - body) < body * .35), x = rs.filter((r) => cs.some((c) => r.x0 < c - 3 && r.x1 > c + 3)).length, both = rs.filter((r) => r.x1 <= cs[0] + 3 && r.x1 > cs[0] - body * 3).length; if (rs.length && (x <= rs.length * .1 || x <= rs.length * .45 && both >= 8)) shape(p, body, junk, cs); } }
  const d = { body, pages, scanned: chars < pages.length * 80, heads: [], figs: [], eqs: [], refs: [], notes: [], links: [], title: '', authors: '', year: '', two: pages.filter((p) => p.cuts).length > pages.length / 2 };
  if (d.scanned) { for (const p of pages) { delete p.ink; delete p.rezone; } return d; }

  // 题目：第一页上半边最大的字
  const p0 = pages[0], up = p0.lines.filter((l) => l.y < p0.h * .5), big = Math.max(0, ...up.map((l) => l.size)); let t = big > body * 1.12 ? up.filter((l) => l.size > big * .94).sort((a, b) => a.y - b.y) : []; if (!t.length) { const k = up.filter((l) => l.y < p0.h * .4 && l.size > body * .95).sort((a, b) => a.y - b.y), i = k.findIndex((l) => l.bold && l.text.length > 8 && !HEAD.test(l.text)); if (i >= 0) { let j = i; while (k[j + 1]?.bold && k[j + 1].y - k[j].y < k[j].size * 1.8) j++; t = k.slice(i, j + 1); } else { const f = k.find((l) => l.text.length > 18 && l.y < p0.h * .25 && Math.abs((l.x0 + l.x1) / 2 - p0.w / 2) < p0.w * .05 && !up.some((q) => q !== l && Math.abs(q.y - l.y) < l.size * 3.6 && Math.abs(q.size - l.size) < .6 && q.x1 - q.x0 > p0.w * .5)); if (f) t = [f]; } } t = t.filter((l, i) => !i || l.y - t[i - 1].y < l.size * 2.4); for (const l of t) l.role = 'title'; d.title = flow(t.map((l) => l.text)).replace(/\s*[*＊†‡∗]+$/, '');
  const edges = (l) => { const p = pages[l.p]; return (p.text ??= {})[l.c] ??= (() => { const q = p.lines.filter((k) => k.c === l.c && k.role !== 'side' && Math.abs(k.size - body) < body * .13), at = (k, f) => q.map((o) => o[k]).sort((a, b) => a - b)[Math.floor((q.length - 1) * f)]; return q.length < 6 ? p.cols[l.c] : [at('x0', .15), at('x1', .85)]; })(); }, colW = (l) => { const c = edges(l); return c[1] - c[0]; }, left = (l) => edges(l)[0];
  const lines = pages.flatMap((p) => p.lines);
  // 正文：字号对、占满一栏，或者接在这样的一行后面、从栏边起头
  for (const p of pages) footOf(p, d);
  let last = null; for (const l of lines) { if (l.role) { last = null; continue; } const same = last && last.p === l.p && last.c === l.c, ok = Math.abs(l.size - body) < body * .13 && !l.runs.some((r, k) => k && r.x0 - l.runs[k - 1].x1 > l.size * 1.7), full = l.x1 - l.x0 > colW(l) * .72 && l.text.length * l.size * (CJK.test(l.text) ? 1 : .36) > (l.x1 - l.x0) * .6; l.prose = ok && (full || !!same && last.prose && l.y - last.y < l.size * 1.75 && l.x0 < left(l) + l.size * 2.6); last = l; }
  // 图注、表注
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], m = CAP.exec(l.text); if (!m || l.role || !/^\s*($|[.:：|—–(]|\s{0,3}[A-Z\u2e80-\u9fff])/.test(l.text.slice(m[0].length)) && (l.prose || !l.bold)) continue; const prev = lines[i - 1]; if (prev && prev.p === l.p && prev.c === l.c && prev.prose && l.y - prev.y < l.size * 1.5) continue; // 正文里换行刚好碰上“图 1”
    const g = [l]; for (let k = i + 1; k < lines.length; k++) { const q = lines[k]; if (q.p !== l.p || q.c !== l.c || q.runs.length > 1 || q.y - g.at(-1).y > l.size * 1.5 || Math.abs(q.size - l.size) > .6 || CAP.test(q.text)) break; g.push(q); }
    if (wide(l.c)) for (let more = true; more;) { const e = g.at(-1), q = pages[l.p].lines.find((q) => !g.includes(q) && !q.role && Math.abs(q.x0 - l.x0) < 4 && q.y > e.y && q.y - e.y < l.size * 1.5 && Math.abs(q.size - l.size) < .6 && !pages[l.p].lines.some((o) => o !== q && Math.abs(o.y - q.y) < 3)); more = !!q; if (q) g.push(q); }
    for (const q of g) { q.role = 'cap'; q.prose = false; } d.figs.push({ kind: /^(t|表)/i.test(m[1]) ? 'table' : 'fig', no: m[2], cap: flow(g.map((q) => q.text)), page: l.p, c: l.c, y0: Math.min(...g.map((q) => q.top)), y1: Math.max(...g.map((q) => q.bot)), x0: Math.min(...g.map((q) => q.x0)), x1: Math.max(...g.map((q) => q.x1)) });
  }
  d.figs = d.figs.filter((f, i) => d.figs.findIndex((o) => o.kind === f.kind && o.no === f.no) === i);
  // 小标题
  for (const l of lines) {
    if (l.role || l.text.length > 110 || l.text.length < 2 && !CNUM.test(l.text)) continue; const s = SPACED(l.text), after = d.heads.findLast((h) => REFS.test(h.bare)), mid = Math.abs((l.x0 + l.x1) / 2 - (left(l) + colW(l) / 2)) < l.size * 1.2, nx = () => { for (let k = lines.indexOf(l) + 1, q; (q = lines[k]) && k < lines.indexOf(l) + 5 && q.p === l.p; k++) { if (q.prose) return q.y - l.y < l.size * 5; if (!(q.size > body * 1.07 || q.bold) && (Math.abs(q.size - body) > body * .1 || q.y - l.y > l.size * 3 || q.runs.length > 1)) return false; } return false; }, pv = lines[lines.indexOf(l) - 1], apart = !pv || pv.p !== l.p || pv.c !== l.c || l.y - pv.y > l.size * 1.45 || pv.role === 'head', n = NUM.exec(s), bare = s.replace(NUM, '').replace(/[:：.]$/, '').trim(), known = HEAD.test(bare), loud = l.size > body * 1.07 || l.bold, caps = n && /^[A-Z][A-Z\s\-:,&]{3,}$/.test(bare);
    if (CNUM.test(l.text) && apart && mid) { l.role = 'head'; l.prose = false; d.heads.push({ text: l.text, bare: l.text, page: l.p, c: l.c, y: l.top, end: l.y, size: l.size, deep: 0, i: lines.indexOf(l) }); continue; }
    if (after && !known && l.size < after.size - .3 && !(n && l.bold)) continue;
    const up1 = d.heads.at(-1), cont = up1 && up1.page === l.p && up1.c === l.c && l.y > up1.end && l.y - up1.end < l.size * (pv?.role === 'head' && pv.x1 - pv.x0 > colW(l) * .55 ? 2.6 : 1.7) && !n && !known && loud && Math.abs(up1.size - l.size) < .3; if (!n && !known && (l.runs.length > 1 && l.runs.some((r, k) => k && r.x0 - l.runs[k - 1].x1 > l.size * 2) || s.length > 40 && /[.。]$/.test(s))) continue;
    if (!/\p{L}{2}/u.test(bare) || /[,;，；]$/.test(bare) || l.p === 0 && l.y < (t.at(-1)?.y ?? 0) || l.size < body * .85) continue;
    const shout = apart && /^[A-Z][A-Z\s\-:,&]{5,}$/.test(bare) && l.x1 - l.x0 < colW(l) * .9 && d.heads.length; if (!(shout || known && (loud || caps || l.x1 - l.x0 < colW(l) * .6) || n && (loud && apart || caps || CJK.test(s) && apart && /[、章节節]/.test(n[1]) && l.x1 - l.x0 < colW(l) * .75 && !/[。，,;；]$/.test(s)) || cont || (!after || l.size >= after.size - .3) && loud && !n && nx() && (l.size > body * 1.07 || apart && !/[.。:：]$/.test(s)) && l.x1 - l.x0 < (pages[l.p].cols[l.c][1] - pages[l.p].cols[l.c][0]) * .98 && (d.heads.some((h) => HEAD.test(h.bare)) || lines.slice(0, lines.indexOf(l)).some((q) => q.prose)))) continue; if (l.prose && !loud) continue;
    l.role = 'head'; l.prose = false; const prev = d.heads.at(-1); if (prev && prev.page === l.p && prev.c === l.c && (cont || l.y - prev.end < l.size * 1.7) && !n && !known && Math.abs(prev.size - l.size) < .3) { prev.text = flow([prev.text, s]); prev.end = l.y; continue; }
    d.heads.push({ text: s.replace(NUM, (q) => q.trim() + ' '), bare, page: l.p, c: l.c, y: l.top, end: l.y, size: l.size, deep: n ? Math.max(0, (n[1].replace(/\.$/, '').match(/\./g) ?? []).length) : 0, i: lines.indexOf(l) });
  }
  { const no = d.heads.filter((h) => !NUM.test(h.text) && (h.text.length > 40 && /[^.][.。]$/.test(h.text) || /^(\S+) \1$/.test(h.text))); for (const h of no) delete lines[h.i].role; d.heads = d.heads.filter((h) => !no.includes(h)); }
  // 第一页上，摘要或引言之前的多半是作者
  { const k = d.heads.findIndex((h) => HEAD.test(h.bare)), early = (h) => h.page === 0 && !(NUM.test(h.text) && lines.slice(0, h.i).filter((l) => l.prose).length > 2); if (k > 0) for (const h of d.heads.splice(0, k, ...d.heads.slice(0, k).filter((h) => !early(h)))) if (early(h)) delete lines[h.i].role; }
  // 图和表的范围：图在图注上面，表多半在表注下面；挑有墨、又没有正文的那一边
  const near2 = (f) => { const p = pages[f.page], [a, b] = p.cols[f.c], hi = inkBox(p, a, Math.max(p.top, f.y0 - body * 3), b, f.y0 - 1), lo = inkBox(p, a, f.y1 + 1, b, Math.min(p.end, f.y1 + body * 3)); return [hi ? f.y0 - hi.y - hi.h : 99, lo ? lo.y - f.y1 : 99]; }, vote = { fig: 2.5, table: -1.5 };
  // 这一篇的表注写在表上面还是下面：看它贴着哪一边近
  for (const f of d.figs) { const [h, l] = near2(f); if (Math.abs(h - l) > 2) vote[f.kind] += h < l ? 1 : -1; }
  for (const f of d.figs) {
    const p = pages[f.page], [a, b] = p.cols[f.c], wall = p.lines.filter((l) => l.role !== 'side' && over(p, f.c, l.c) && (l.prose || l.role && l.role !== 'fig' && !(l.role === 'cap' && l.top >= f.y0 - 1 && l.bot <= f.y1 + 1) || !wide(f.c) && wide(l.c)));
    const y0 = Math.max(p.top, ...wall.filter((l) => l.bot <= f.y0 + 2).map((l) => l.bot + 1)), y1 = Math.min(p.end, ...wall.filter((l) => l.top >= f.y1 - 2).map((l) => l.top - 1)), hi = f.y0 - y0 > 14 && inkBox(p, a - 4, y0, b + 4, f.y0 - 1), lo = y1 - f.y1 > 14 && inkBox(p, a - 4, f.y1 + 1, b + 4, y1);
    const pick = vote[f.kind] < 0 ? lo && lo.h > 14 ? lo : hi : hi && hi.h > 14 ? hi : lo; f.box = pick && pick.h > 12 ? (() => { const y = pick === lo ? Math.max(pick.y - 4, f.y1 + 1.5) : pick.y - 4, e = pick === hi ? Math.min(pick.y + pick.h + 4, f.y0 - 1) : pick.y + pick.h + 4; return { x: pick.x - 4, y, w: pick.w + 8, h: e - y }; })() : { x: f.x0 - 4, y: f.y0 - 4, w: f.x1 - f.x0 + 8, h: f.y1 - f.y0 + 8, bare: true };
    for (const l of p.lines) if (!l.role && l.y > f.box.y && l.y < f.box.y + f.box.h && over(p, f.c, l.c)) { l.role = 'fig'; l.prose = false; }
  }
  // 跨栏的图和表连图注算一整块，一栏一栏读时不会被切碎
  for (const p of pages) { const l = d.figs.filter((f) => f.page === p.n && wide(f.c)).map((f) => ({ a: Math.min(f.box.y, f.y0) - 3, b: Math.max(f.box.y + f.box.h, f.y1) + 3, c: f.c })); if (l.length) p.rezone?.(l); delete p.rezone; }
  const rh = [...d.heads].reverse().find((h) => REFS.test(h.text.trim()) || REFS.test(h.bare)), nh = [...d.heads].reverse().find((h) => NOTES.test(h.bare) && h.page > 0); let start0 = -1;
  if (!rh && !nh) for (let i = lines.length - 1; i > 0; i--) if (/^[\[［]\s*1\s*[\]］]/.test(lines[i].text) && lines.slice(i).some((l) => /^[\[［]\s*2\s*[\]］]/.test(l.text))) { start0 = i; break; }
  // 摘要写在一行里的：“Abstract—We …”“摘要：……”
  const from = (h) => lines.slice(h.i + 1, d.heads[d.heads.indexOf(h) + 1]?.i ?? lines.length), at = (re) => d.heads.find((h) => re.test(h.bare)); const ab = at(/^(abstract|summary|摘\s*要)$/i);
  let abs = ab ? from(ab).filter((l) => !l.role) : []; if (!ab) { const i = lines.findIndex((l) => l.p < 2 && /^(abstract\s*[—–.:-]|abstract [A-Z]|[【\[]?\s*摘\s*要\s*[】\]]?\s*[:：]?)/i.test(l.text)); if (i >= 0) for (let k = i; k < lines.length && k < i + 40 && lines[k].role !== 'head' && !/^(key\s?words|index terms|[【\[]?\s*关\s*键\s*词)/i.test(lines[k].text); k++) abs.push(lines[k]); }
  if (!abs.length && t.length) { const i = lines.indexOf(t.at(-1)), f = lines.findIndex((l, k) => k > i && (l.role === 'head' || l.prose && l.c !== t[0].c)), run = lines.slice(i + 1, f < 0 ? i + 1 : f).filter((l) => l.p === 0 && !l.role && l.text.length > 60); if (run.length > 1) abs = lines.slice(lines.indexOf(run[0]), lines.indexOf(run.at(-1)) + 2).filter((l) => !l.role && l.size < body * 1.05 && l.p === 0); }
  // 摘要到关键词、大空档为止，也不会太长
  { let n = 0; const e = abs.findIndex((l, i) => { n += l.text.length; const q = abs[i - 1]; return i && (/^\W{0,2}(key\s?words|index terms|doi\b|[关關]\s*[键鍵]\s*[词詞字])/i.test(l.text) || n > 4200 || q.p === l.p && q.c === l.c && l.y - q.y > l.size * 2.7 || Math.abs(l.size - q.size) > .7 && Math.abs(l.size - abs[0].size) > .7 && l.text.length > 20); }); if (e > 0) abs = abs.slice(0, e); }
  for (const l of abs) l.role ??= 'abs'; d.abstract = flow(abs.map((l) => l.text)).replace(/^(abstract\s*[—–.:-]*|[【\[]?\s*摘\s*要\s*[】\]]?\s*[:：]?)\s*/i, '');
  const con = at(/^(conclusions?|concluding remarks|.*conclusions?|结\s*论|结\s*语|余\s*论|.*[结結][论論]|[结結]\s*[论論语語]|[余餘]\s*[论論])$/i), cl = con ? from(con).filter((l) => !l.role && (start0 < 0 || lines.indexOf(l) < start0)) : []; for (const l of cl) if (l.role !== 'cap') l.role = 'con'; d.conclusion = flow(cl.filter((l) => l.role === 'con').map((l) => l.text));
  { const i = lines.indexOf(t.at(-1)), y1 = Math.min(...lines.filter((l, k) => k > i && l.p === 0 && (l.role === 'head' || l.role === 'abs') && l.y > (t.at(-1)?.y ?? 0)).map((l) => l.top), p0.h * .62), ORG = /@|universit|department|institut|colleg|school|laborator|research|google|microsoft|language|brain|team|group|centre|center|academy|press|collaboration|received|published|accepted|article|essay|open access|学院|學院|大学|大學|研究|基金|摘要|\d{4}/i, who = [];
    const ls = t.length ? p0.lines.filter((l) => l.role !== 'side' && l.role !== 'note' && l.y > t.at(-1).y && l.top < y1) : [], clean = (x) => x.replace(/[*†‡§¶\d∗＊]+/g, ' ').replace(/\s+,/g, ',').replace(/(,\s*)+/g, ', ').replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, ''), one = /^(\p{Lu}[\p{L}.’'-]*\s+){1,4}(\p{Lu}[\p{L}’'-]+|et al\.?)$/u;
    for (const l of ls) for (const r of l.runs) { const x = clean(textOf(r.l)); if (!x || ORG.test(x) || x.length > 200) continue; const parts = x.split(/,\s*(?:and\s+)?|\s+and\s+|\s*&\s*|、|，/).filter(Boolean); if (parts.every((q) => one.test(q.trim()) || /^[\u4e00-\u9fff]{1,4}(\s?[\u4e00-\u9fff]{1,2})?$/.test(q.trim()) && !/^[关關]/.test(q))) who.push(...parts.map((q) => q.trim())); }
    d.authors = [...new Set(who)].slice(0, 12).join(', ').slice(0, 200); }
  const ax = pages.slice(0, 1).map((p) => /arxiv:(\d\d)\d\d\.\d+(?:.*?\b((?:19|20)\d\d)\b)?|arxiv:.*?\b((?:19|20)\d\d)\b/i.exec(p.turned)).find(Boolean);
  d.year = (ax && (ax[2] ?? ax[3] ?? (ax[1] ? '20' + ax[1] : ''))) || (/\b(19[5-9]\d|20[0-4]\d)\b/.exec((p0.junk ?? []).map((r) => textOf(r.l)).join(' ') + ' ' + p0.lines.filter((l) => l.y < p0.h * .3 || l.y > p0.h * .9 || l.role === 'side').filter((l) => l.role !== 'abs' && l.role !== 'title' && l.role !== 'note' && (!l.prose || l.y < (t[0]?.y ?? 0))).map((l) => l.text).join(' '))?.[1] ?? /(?:january|february|march|april|may|june|july|august|september|october|november|december|年)[,\s]*((?:19|20)\d\d)\b/i.exec(p0.lines.map((l) => l.text).join(' '))?.[1] ?? '');

  // 带编号的公式：编号靠在栏的最右边，前面空一截
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], m = /[（(]\s*([A-Z]?\.?\d{1,3}(?:[.\-]\d{1,3})?[a-z]?)\s*[)）]$/.exec(l.text); if (!m || l.role || l.prose) continue; const p = pages[l.p], right = p.cols[l.c][1], r = l.runs.length > 1 && [...l.runs].sort((a, b) => a.x0 - b.x0).at(-1); if (!r || !/^[（(]/.test(textOf(r.l)) || l.x1 < right - colW(l) * .06 && l.x1 < Math.max(...p.lines.filter((q) => q.c === l.c && q.prose).map((q) => q.x1), 0) - 6) continue;
    const near = p.lines.filter((q) => q.role !== 'side' && over(p, q.c, l.c) && q !== l && (q.prose || q.role && q.role !== 'eq' || Math.abs(q.y - l.y) > body && q.x0 < p.cols[l.c][0] + body * 2.6 && Math.abs(q.size - body) < body * .13 && /\p{L}{2,}[ ,.:]|[\u4e00-\u9fff]{2}/u.test(q.text + ' '))), y0 = Math.max(p.top, ...near.filter((q) => q.y < l.y - 2).map((q) => q.bot)), y1 = Math.min(p.end, ...near.filter((q) => q.y > l.y + 2).map((q) => q.top)), x0 = p.cols[l.c][0] - 2, [ya, yb] = (() => { const has = (y) => { for (let x = Math.max(0, x0 | 0); x < r.x0 - 3; x++) if (p.ink[y * p.iw + x]) return true; return false; }; const lo = Math.max(y0, l.y - body * 9) | 0, hi = Math.min(y1, l.y + body * 9); let a = l.y - body * .3 | 0, b = a, g = 0; for (let y = a; y >= lo && g < body * .9; y--) has(y) ? (a = y, g = 0) : g++; g = 0; for (let y = b; y <= hi && g < body * .9; y++) has(y) ? (b = y, g = 0) : g++; return [a, b + 1]; })(), e = inkBox(p, x0, ya, r.x0 - 3, yb); if (!e) continue;
    for (const q of p.lines) if (q.c === l.c && !q.role && !q.prose && q.y > e.y - 2 && q.y < e.y + e.h + body * .6) q.role = 'eq'; const s = lines.filter((q) => q.p === l.p && q.role === 'eq' && q.c === l.c && q.y > e.y - 2 && q.y < e.y + e.h + body * .6); const say = (dir) => { const out = []; for (let k = i + dir; lines[k] && out.join('').length < 700 && Math.abs(k - i) < 14; k += dir) { const q = lines[k]; if (q.role === 'head') break; if (q.prose) out[dir < 0 ? 'unshift' : 'push'](q.text); } return flow(out); };
    d.eqs.push({ no: m[1], page: l.p, y: e.y, c: l.c, box: { x: e.x - 5, y: e.y - 5, w: e.w + 10, h: e.h + 10 }, raw: s.map((q) => q.text).join(' ').replace(m[0], '').trim(), before: say(-1), after: say(1), o: l.l[0].o });
  }
  d.eqs = d.eqs.filter((e, i) => d.eqs.findIndex((o) => o.no === e.no) === i);

  // 参考文献：先看有没有 [1] 或 1. 打头，没有就看悬挂缩进
  let refLines = [];
  if (rh || start0 >= 0) { refLines = lines.slice(rh ? rh.i + 1 : start0); const stop = refLines.findIndex((l) => l.role === 'head' && !REFS.test(l.text) && !PART.test(l.text)); if (stop > 0) refLines = refLines.slice(0, stop); { const z = median(refLines.map((l) => l.size)), big = refLines.findIndex((l, i) => i > 3 && l.size > z * 1.15 && l.text.length > 8 && l.p !== refLines[i - 1].p); if (big > 0) refLines = refLines.slice(0, big); } refLines = refLines.filter((l) => (!l.role || l.role === 'con') && !(PART.test(l.text) && l.text.length < 16)); for (const l of refLines) { l.role = 'ref'; l.prose = false; }
    const A = /^[\[［【]\s*(\d{1,3})\s*[\]］】]\s*/, B = /^(\d{1,3})\s*[.．、]\s*(?=\D)/, C = /^\[([A-Za-z][^\]\[]{0,18})\]\s*(?=\S)/, how = refLines.filter((l) => A.test(l.text)).length > 1 ? A : refLines.filter((l) => C.test(l.text)).length > 2 ? C : refLines.filter((l) => B.test(l.text)).length > 2 ? B : null, out = []; let want = 1;
    const edge = {}; for (const l of refLines) { const k = l.p + '/' + l.c; edge[k] = Math.min(edge[k] ?? 1e9, l.x0); }
    // 悬挂缩进有的只缩一点点，每页单看
    const step = {}; for (const k in edge) { const l = refLines.filter((q) => q.p + '/' + q.c === k); step[k] = l.some((q) => q.x0 > edge[k] + body * .6) ? body * .6 : 2; } const hang = !how && refLines.filter((l) => l.x0 > edge[l.p + '/' + l.c] + step[l.p + '/' + l.c]).length > refLines.length * .15; let was = null, shut = false;
    for (const l of refLines) { const m = how?.exec(l.text), start = how ? m && (how !== B || +m[1] === want) : hang ? l.x0 < edge[l.p + '/' + l.c] + step[l.p + '/' + l.c] : !was || was.p === l.p && was.c === l.c && l.y - was.y > l.size * 1.5 || /^\p{Lu}[\p{L}’'-]+,\s*\p{Lu}\./u.test(l.text); const gone = !start && how && was && out.length && (l.c !== was.c && wide(l.c) || l.p === was.p && l.c === was.c && l.y - was.y > l.size * 2.6); if (gone) shut = true; if (start) shut = false; if (!shut) was = l; else if (!start) { l.role = 'fig'; continue; } if (start) { if (how) want = +m[1] + 1; out.push({ n: how ? m[1] : '', ls: [how ? l.text.slice(m[0].length) : l.text], page: l.p, y: l.top }); } else out.at(-1)?.ls.push(l.text); }
    d.numbered = !!how && how !== C; d.labels = how === C; d.refs = out.map((r, i) => { const text = flow(r.ls).slice(0, 700); return { n: r.n || String(i + 1), text, page: r.page, y: r.y, year: yearOf(text), who: whoOf(text), at: [] }; }).filter((r) => r.text.length > 8); }
  endNotes(d, nh, lines, rh); marksOf(d);
  // 没有单列的参考文献，就从脚注里把文献理出来
  if (!d.refs.length && d.notes.length) fromNotes(d);

  // 正文里提到的地方
  const refN = new Map(d.refs.map((r) => [r.n, r])), eqN = new Map(d.eqs.map((e) => [e.no, e])), figN = new Map(d.figs.map((f) => [f.kind + f.no, f])), alias = { ...KNOWN }; for (const p of pages) for (const m of p.txt.matchAll(/([\u4e00-\u9fff·．]{2,10})\s*[（(]\s*((?:von |van |de )?[\p{Lu}][\p{L}.’'\- ]{2,40})[)）]/gu)) { const w = m[2].trim().split(/\s+/).at(-1); if (d.refs.some((r) => plain(r.who) === plain(w))) for (let k = 2; k <= Math.min(6, m[1].length); k++) alias[m[1].slice(-k)] ??= w; } const cut = rh ? rh.page + rh.y / 1e4 : start0 >= 0 ? lines[start0].p + lines[start0].top / 1e4 : 1e9;
  for (const p of pages) {
    // 行尾没有空格的 PDF，匹配时把换行当空格；位置仍按原文算
    const all = p.txt, spot = (o) => { let y = 0; for (const i of p.items) { if (i.o > o) break; y = i; } return y; }, add = (kind, key, a0, b0, r) => { const a = p.at[a0], b = p.at[b0 - 1] + 1, i = spot(a); if (!i || kind === 'ref' && p.n + i.y / 1e4 > cut && i.y && p.lines.some((l) => l.role === 'ref' && l.l.includes(i))) return; const ln = p.lines.find((l) => l.l.includes(i)); if (ln?.role === 'cap' && kind === 'fig' && CAP.exec(ln.text)?.[2] === r.no && Math.abs(ln.l[0].o - a) < 4 || ln?.role === 'eq') return; d.links.push({ kind, key, page: p.n, start: a, end: b }); const e = kind === 'ref' ? refN.get(key) : r; (e.at ??= []).push({ page: p.n, start: a, end: b, s: sentence(all, a0, b0).slice(0, 420) }); };
    if (d.numbered) for (const m of all.matchAll(/[\[［]\s*(\d{1,3}(?:\s*[,，;–—-]\s*\d{1,3})*)\s*(?:[,，:：]\s*(?:pp?\.|第)?[^\]］]{0,24})?[\]］]/g)) { const list = m[1].split(/[,，;]/).flatMap((s) => { const [a, b] = s.split(/[–—-]/).map(Number); return b > a && b - a < 40 ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a]; }).map(String).filter((n) => refN.has(n)); if (list.length === 1) add('ref', list[0], m.index, m.index + m[0].length); else if (list.length) { let k = m.index; for (const n of list) { const i = m[0].indexOf(n, k - m.index); if (i >= 0) { add('ref', n, m.index + i, m.index + i + n.length); k = m.index + i + n.length; } else add('ref', n, m.index, m.index + m[0].length); } } }
    else if (d.labels) { for (const m of all.matchAll(/\[([^\[\]]{1,60})\]/g)) { let o = 1; for (const q of m[1].split(/[;,]/)) { const k = q.trim().replace(/\s+/g, ' '), a = m.index + o + q.indexOf(q.trim()); if (refN.has(k)) add('ref', k, a, a + q.trim().length); o += q.length + 1; } } }
    else if (d.refs.length && !d.fromNotes) for (const m of all.matchAll(AUTH)) { const first = /^[\p{L}’'-]+/u.exec(m[1])[0], r = d.refs.find((q) => q.year === m[2] && plain(q.who) === plain(first)) ?? d.refs.find((q) => q.year === m[2] && plain(q.text.slice(0, 60)).startsWith(plain(first))); if (r) add('ref', r.n, m.index, m.index + m[0].length); }
    if (d.refs.length && !d.numbered && !d.labels && !d.fromNotes) {
      // 中文里提外国作者：“芬克(1966:viii)”。译名和原名，从文中头一次写作“芬克(Eugen Fink)”的地方认
      for (const m of all.matchAll(/([\u4e00-\u9fff·．]{2,12})\s*[（(,，]\s*((?:1[6-9]|20)\d\d)[a-z]?/g)) for (let k = Math.min(6, m[1].length); k > 1; k--) { const nm = m[1].slice(-k), who = alias[nm] ?? nm, r = d.refs.find((q) => q.year === m[2] && plain(q.who) === plain(who)); if (r) { const a = m.index + m[1].length - k; add('ref', r.n, a, m.index + m[0].length); break; } }
      for (const m of all.matchAll(/\b(GA|KSA|KGW|Hua|SE|SW|WA|MEW|AA|CW)\s*(\d{1,3}(?:\/\d{1,2})?|[IVXL]{1,6}(?:\/[\dIVX]{1,2})?)(?![\dIVX])/g)) { const r = d.refs.find((q) => new RegExp('(?:^|Abk\\.?\\s*)' + m[1] + '\\s*' + m[2].replace('/', '\\/') + '\\b').test(q.text)); if (r) add('ref', r.n, m.index, m.index + m[0].length); }
    }
    for (const m of all.matchAll(/(figures?|figs?\.|tables?|tabs?\.|图|表)\s*((?:[A-Z]\.?)?\d{1,3}(?:[.\-–]\d{1,2})?|[IVX]{1,5}\b)/gi)) { const f = figN.get((/^(t|表)/i.test(m[1]) ? 'table' : 'fig') + m[2]); if (f) add('fig', f.kind + f.no, m.index, m.index + m[0].length, f); }
    for (const m of all.matchAll(/(?:(?:eqs?\.|equations?|公式|式|in|from|by|of|using|and|with)\s*)[（(]\s*([A-Z]?\.?\d{1,3}(?:[.\-]\d{1,3})?[a-z]?)\s*[)）]/gi)) { const e = eqN.get(m[1]); if (e) add('eq', e.no, m.index, m.index + m[0].length, e); }
  }
  // 上标数字当引文号：前面都没找到才试
  if (d.numbered && !d.links.some((k) => k.kind === 'ref')) for (const p of pages) for (const i of p.items) { if (i.used || i.size > body * .8 || !/^\d{1,3}([,–-]\d{1,3})*$/.test(i.s.trim())) continue; const ln = p.lines.find((l) => l.l.includes(i)); if (!ln?.prose || i.y > ln.y - body * .15) continue; for (const n of i.s.trim().split(/[,–-]/)) if (refN.has(n)) { d.links.push({ kind: 'ref', key: n, page: p.n, start: i.o, end: i.o + i.s.length }); refN.get(n).at.push({ page: p.n, start: i.o, end: i.o + i.s.length, s: sentence(p.txt, p.at.indexOf(i.o), p.at.indexOf(i.o) + i.s.length).slice(0, 420) }); } }
  // 引用处的句子若紧跟在小标题后面，把标题去掉；行尾断开的词接回去
  const hs = d.heads.map((h) => plain(h.text)).sort((a, b) => b.length - a.length), neat = (s) => { s = s.replace(/([a-z])- (?=[a-z])/g, '$1'); const f = plain(s), h = hs.find((h) => h.length > 1 && f.startsWith(h) && f.length > h.length + 8); if (h) { let i = 0, n = 0; while (i < s.length && n < h.length) n += plain(s[i++]).length; s = s.slice(i).trim(); } return s; };
  for (const x of [...d.refs, ...d.figs, ...d.eqs]) for (const a of x.at ?? []) a.s = neat(a.s);
  for (const l of lines) l.text = l.text.slice(0, 2000);
  d.words = lines.filter((l) => l.prose || l.role === 'abs' || l.role === 'con').reduce((n, l) => n + (CJK.test(l.text) ? l.text.length / 400 : l.text.split(' ').length / 230), 0);
  d.text = lines.filter((l) => l.prose || ['abs', 'con', 'head', 'eq'].includes(l.role)).map((l) => ({ p: l.p, h: l.role === 'head', t: l.text }));
  for (const p of pages) { delete p.ink; delete p.txt; delete p.at; } return d;
}
const yearOf = (t) => { const s = t.replace(/arxiv:?\s*[\w./-]+|abs\/[\d.]+|https?:\S+|doi:?\s*\S+/gi, ' ').replace(/(\d+)\s*[–-]\s*(\d+)/g, (m, a, b) => /^(1[6-9]|20)\d\d$/.test(a) && (b.length < 3 || +b - +a < 6 && b.length === 4) ? a : ' '), y = '((?:1[5-9]|20)\\d\\d)'; return (new RegExp(`[（(][^()（）]*?\\b${y}[a-z]?[)）]`).exec(s) ?? new RegExp(`\\.\\s${y}[a-z]?\\.\\s`).exec(s) ?? [...s.matchAll(new RegExp(`(?<![\\d.:])${y}(?=[a-z]?(?![\\d]))`, 'g'))].at(-1))?.[1] ?? ''; };

// ---- 注 ----
// 注的开头：[1]、1、①、*。号得接着往下数，才算新的一条
const RING = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳', MARK = /^(?:[\[［〔(（]\s*(\d{1,3})\s*[\]］〕)）]|(\d{1,3})(?![\d:：-]|[.．]\d)[.．、]?|([①-⑳])|([*＊∗†‡§¶]{1,3}))\s*/;
const markOf = (t) => { const m = /^\d+(st|nd|rd|th)\b/.test(t) ? null : MARK.exec(t); if (!m) return null; const ring = m[3] ? RING.indexOf(m[3]) + 1 : 0; return { n: m[3] ?? m[4] ?? m[1] ?? m[2], v: ring || +(m[1] ?? m[2]) || 0, dull: t.length > m[0].length && !/^[\p{L}\p{N}“"‘'(（《〈「『\[<―—-]/u.test(t.slice(m[0].length)), len: m[0].length, ring: !!ring }; };
// 一页底下的脚注：栏底那道短横线以下，或者明显小一号、又带着注号的几行
function footOf(p, d) {
  const prev = d.notes.at(-1); for (const c of [0, 1, 3, 2]) {
    if (!p.cols[c]) continue; const [a, b] = p.cols[c], w = b - a, all = p.lines.filter((l) => l.c === c && !l.role).sort((x, y) => x.y - y.y); if (!all.length) continue; let ls = []; const small = (l) => l.l[0].size < l.size * .87 || l.text.length < 3, listy = (l) => l.filter((q) => /^\[\d+\]/.test(q.text)).length > 7;
    const inkRun = (y) => { let x = Math.max(0, a - 6 | 0), from = -1, n = 0; const e = Math.min(p.iw, b + 6); for (; x < e; x++) if (p.ink[y * p.iw + x]) { if (from < 0) from = x; n++; } return from >= 0 && from < a + w * .1 && n > w * .1 && n < w * .6 && (() => { for (let k = from; k < from + n; k++) if (!p.ink[y * p.iw + k]) return false; return true; })(); }, blank = (y0, y1) => !inkBox(p, a, y0, b, y1);
    for (let y = Math.floor(p.end) - 4; y > p.top + (p.end - p.top) * .2; y--) if (inkRun(y)) { let u = y; while (inkRun(u - 1) && y - u < 3) u--; if (y - u < 3 && blank(u - 4, u) && blank(y + 1, y + 3)) { const below = all.filter((l) => l.y > y); if (below.length && below.every((l) => l.size < d.body * 1.03) && (median(below.map((l) => l.size)) < d.body * .97 || small(below[0])) && !listy(below) && (markOf(below[0].text)?.dull === false || prev && below[0].size < d.body * .96) && !below.some((l) => CAP.test(l.text))) ls = below; break; } y = u; }
    if (!ls.length) { let k = all.length; while (k > 0 && all[k - 1].size < d.body * .93 && !CAP.test(all[k - 1].text) && (k === all.length || all[k].y - all[k - 1].y < all[k].size * 2.4)) k--; const low = all.slice(k), f = low.findIndex((l) => markOf(l.text)?.dull === false); if (f >= 0 && k > 0 && low[f].y > p.h * .4 && !listy(low)) ls = low.slice(f); }
    if (!ls.length) continue; const top = Math.min(...ls.map((l) => l.top)); let cur = null, v = null; const sizes = median(ls.map((l) => l.size));
    for (const l of ls) { const m = markOf(l.text)?.dull ? null : markOf(l.text), last = v ?? d.notes.findLast((n) => n.v && n.page < p.n)?.v ?? null; const fresh = m && (!m.v || last == null && (m.v < 4 || small(l)) || m.v === last + 1 || m.v === 1 && v == null || v == null && m.v > last && m.v - last < 4); l.role = 'note'; if (fresh) { if (m.v) v = m.v; d.notes.push(cur = { n: m.n, v: m.v, page: p.n, c, y: l.top, top, ls: [l.text.slice(m.len)], at: null }); } else (cur ?? prev)?.ls.push(l.text); }
  }
}
// 文末的注释
function endNotes(d, nh, lines, rh) {
  if (nh) { let ls = lines.slice(nh.i + 1); const e = ls.findIndex((l) => l.role === 'head' && (REFS.test(l.text) || HEAD.test(l.text) || l.size >= nh.size - .3)); if (e >= 0) ls = ls.slice(0, e); let cur = null, v = 0; const got = []; for (const l of ls) { if (l.role && l.role !== 'con') continue; const m = markOf(l.text); if (m?.v && m.v === v + 1) { v = m.v; got.push(cur = { n: m.n, v, page: l.p, c: l.c, y: l.top, top: l.top, end: true, ls: [l.text.slice(m.len)], at: null }); } else cur?.ls.push(l.text); l.role = 'note'; l.prose = false; } if (got.length > 1) d.notes.push(...got); }
  for (const n of d.notes) { n.text = flow(n.ls).slice(0, 3000); delete n.ls; } d.notes = d.notes.filter((n) => n.text.length > 1);
}
// 正文里的注号：小一号的数字，或者带圈的、带方括号的；一条接一条往后找
function marksOf(d) {
  let from = { p: 0, o: -1 }; d.notes.forEach((n, k) => { n.key = String(k); const pages = n.end ? d.pages.slice(from.p, n.page + 1) : [d.pages[n.page], d.pages[n.page - 1]].filter(Boolean), esc = n.n.replace(/[*]/g, '\\*');
    for (const p of pages) { let hit = null; for (const i of p.items) { if (i.used || p.n === from.p && i.o <= from.o && n.v || !n.end && p.n === n.page && i.y > n.top - 2) continue; const t = i.s.trim(); if ((i.size < d.body * .82 || !n.v) && new RegExp(`^[\\[［〔(（]?${esc}[\\]］〕)）]?[,，.。;；]?$`).test(t) || n.end && t === `[${n.n}]`) { if (p.lines.find((l) => l.l.includes(i))?.role === 'note') continue; hit = [i, i.o, i.o + i.s.length]; break; } const at = /[①-⑳]/.test(n.n) ? i.s.indexOf(n.n) : -1; if (at >= 0 && p.lines.find((l) => l.l.includes(i))?.role !== 'note') { hit = [i, i.o + at, i.o + at + 1]; break; } }
      if (!hit) continue; const [i, a, b] = hit; if (n.v) from = { p: p.n, o: a }; if (b - a === i.s.length) i.used = true; const x = p.at.indexOf(a), y = p.at.indexOf(b - 1); n.at = { page: p.n, start: a, end: b, s: sentence(p.txt, Math.max(0, x), Math.max(0, y) + 1).slice(0, 420) }; d.links.push({ kind: 'note', key: n.key, page: p.n, start: a, end: b }); break; } });
}
// 从注里理出文献：同一本书只算一条，“同上”算到上一条
function fromNotes(d) {
  const SEE = /^(?:另?[请請]?[参參](?:[见見阅閱看考]|閱)?|另?[见見]|[详詳][见見]|[转轉]引自|引自|例如|[关關][於于][^，,：:]{0,16}[，,]|see(?: also)?|cf\.?|e\.g\.,?|compare|quoted in|cited in)[\s:：,，]*/i, out = []; let was = null;
  for (const n of d.notes) for (let q of n.text.split(/[;；]|(?<=[页頁])[。．]|。(?=[^。]{0,40}《)|(?<=\d)\.\s+(?=(?:See|Cf|Also|For)\b)/)) {
    for (let k = 0; k < 3; k++) q = q.trim().replace(SEE, ''); q = q.replace(/^[\[（(［〔][\u4e00-\u9fff]{1,3}[\]）)］〕]\s*/, ''); const at = n.at && { ...n.at };
    if (/^(同上|同前|仝上|ibid|idem|a\.\s?a\.\s?O|ebd)/i.test(q)) { if (was && at) was.at.push(at); continue; }
    const book = /《([^》]{2,60})》/.exec(q)?.[1], pg = /第\s*[\d一二三四五六七八九十百]+(?:\s*[-–—、,，~]\s*\d+)*\s*[页頁期卷章节節]|[页頁]\s*\d+|\bpp?\.\s*\d+|\bS\.\s*\d+|\d+\s*ff?\./.test(q), year = yearOf(q), ed = /出版|[书書]局|[书書][馆館店]|印[书書]|学报|學報|Press|Verlag|University|trans\.|ed\.|eds\.|vol\.|Journal/i.test(q), latin = /^((?:\p{Lu}[\p{L}.’'-]*\s+){0,4}\p{Lu}[\p{L}’'-]+),\s+[“"]?(\p{Lu}[^,“”"(]{3,120})/u.exec(q);
    if (!(book && (pg || year && ed) || latin && (year && (pg || ed) || pg))) continue; const title = (book ?? latin[2]).trim().replace(/[.,]$/, ''), who = book ? (/([\u4e00-\u9fff·．\p{L}\s.]{2,24}?)(?:等)?(?:主?[编編]|著)?[：:，,]?\s*(?:[“「〈][^《]{2,60})?《/u.exec(q)?.[1] ?? '').trim().replace(/^.*[為为在的閱阅見见於于篇].*$/, '') : latin[1].split(/\s+/).at(-1), key = plain(title), old = out.find((r) => r.key === key || !book && plain(r.who) === plain(who) && key.length > 5 && (r.key.startsWith(key) || key.startsWith(r.key)));
    if (old) { was = old; if (at) old.at.push(at); if (q.length > old.text.length && year && !old.year) { old.text = q.slice(0, 700); old.year = year; } } else out.push(was = { n: String(out.length + 1), text: q.slice(0, 700).trim(), title, who, year, page: n.page, y: n.y, key, at: at ? [at] : [] });
  }
  if (out.length) { d.refs = out; d.fromNotes = true; d.numbered = false; }
}
function whoOf(t) { const s = t.replace(/^[\[\d\].\s]+/, ''), g = /^(GA|KSA|KGW|Hua|SE|MEW)\s*[\dIVXL/]+/.exec(s); if (g) return g[0]; if (CJK.test(s.slice(0, 4))) return /^[\u2e80-\u9fff·]{2,12}?(?=[,，.．、:：;；\s（(]|等)/.exec(s)?.[0].replace(/(?<=.{2})(主[编編]|[编編]?著|[编編]|[译譯])$/, '') ?? s.slice(0, 4); const m = /^(\p{Lu}[\p{L}’'-]+),/u.exec(s); if (m) return m[1]; const z = /^(?:\p{Lu}\.[\s-]*)+(?:(?:von|van|de|der|den|di|la) )*(\p{Lu}[\p{L}’'-]+)/u.exec(s); if (z) return z[1]; const y = /^(\p{Lu}[\p{L}’'-]+)(?: \p{Lu}{1,3})+(?=[.,]| et| and| \()/u.exec(s); if (y) return y[1]; const head = s.split(/,| and | & |\. (?=\p{Lu}\p{Ll}{3})/u)[0].trim().split(/\s+/); return (head.filter((w) => /^\p{Lu}[\p{L}’'-]{1,}$/u.test(w)).at(-1) ?? head.at(-1) ?? '').replace(/[.,]$/, ''); }

// 在正文里找一句话，忽略空格和标点；找不到返回 null
export function locate(d, quote) {
  const q = plain(quote); if (q.length < 6) return null;
  for (const p of d.pages) { p.flat ??= (() => { let s = ''; const m = []; for (let i = 0; i < p.all.length; i++) { const c = plain(p.all[i]); for (const k of c) { s += k; m.push(i); } } return { s, m }; })(); const i = p.flat.s.indexOf(q); if (i >= 0) return { page: p.n, start: p.flat.m[i], end: p.flat.m[i + q.length - 1] + 1 }; }
  // 行尾断词的连字符、跨页，找不全时用前一截
  return q.length > 40 ? locate(d, q.slice(0, 32)) : null;
}
// 书架上有没有这一篇：题目的字几乎都出现在那条文献里
export function onShelf(ref, books) { const r = plain(ref.text); return books.find((b) => { const t = plain(b.paper?.known?.title || b.title || ''); return t.length > 7 && r.includes(t) || t.length > 24 && r.includes(t.slice(0, Math.floor(t.length * .7))); }) ?? null; }
// 从“where D is the density”“其中 D 是密度”里先认出符号
export function symbolsOf(e) {
  const out = [], s = e.after.slice(0, 520), put = (k, v) => { k = k.trim(); v = v.trim().replace(/[,，;；.。]$/, ''); if (k && v && v.length < 90 && !out.some((o) => o.s === k)) out.push({ s: k, m: v, q: v }); }, zh = /^\s*(其中|式中|这里)/.test(s) || /(其中|式中)/.test(s.slice(0, 40)), en = /^\s*(where|here|with)\b/i.test(s) || /\bwhere\b/i.test(s.slice(0, 60)); if (!zh && !en) return out;
  const S = '([A-Za-zα-ωΑ-Ωϵϕℓ∂][A-Za-z0-9α-ω_\\u2032]{0,3}(?: ?[0-9a-z])?)', one = s.split(zh ? /。/ : /\.\s+(?=[A-Z])/)[0];
  if (zh) for (const m of one.matchAll(new RegExp(S + '\\s*(?:是|为|表示|代表|指)\\s*([^，,；;。]+)', 'g'))) put(m[1], m[2]); else for (const m of one.matchAll(new RegExp('(?:where|here|and|,|;)\\s+' + S + '\\s+(?:is|are|denotes?|represents?|stands for)\\s+([\\s\\S]+?)(?=,? and [A-Za-zα-ωΑ-Ω][A-Za-z0-9]{0,2} (?:is|are|denotes?|represents?)|[,;] (?:and )?[A-Za-zα-ωΑ-Ω][A-Za-z0-9]{0,2} (?:is|are|denotes?|represents?)|[;.]|$)', 'gi'))) put(m[1], m[2]); return out;
}
// 从版面上裁一块下来
export async function crop(pdf, page, box, width) {
  const pg = await pdf.getPage(page + 1), scale = Math.min(6, width / box.w), vp = pg.getViewport({ scale, offsetX: -box.x * scale, offsetY: -box.y * scale }), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(box.w * scale)); c.height = Math.max(1, Math.round(box.h * scale)); await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; return c;
}
