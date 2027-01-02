// 划线的笔：细线、马克笔、铅笔、波浪、圈。边是手抖出来的，同一句每次抖得一样
import { flow, outline, loop, threads, dust, HAIR } from './quill.js';
const NS = 'http://www.w3.org/2000/svg';
export const PENS = { line: '细线', marker: '马克笔', pencil: '铅笔', wave: '波浪', ring: '圈起来', dots: '着重号' };
export const HUES = { '': ['跟着书', null], apricot: ['杏', '#e2b45c'], lotus: ['藕', '#d18f92'], sage: ['苔', '#93a868'], teal: ['青', '#6fa3a0'], sky: ['灰蓝', '#7f9cc4'], iris: ['藤', '#a48ec0'] };
export const hueOf = (x) => HUES[x?.hue]?.[1] ?? null;
const seedOf = (s) => { let h = 11; for (const c of String(s)) h = (h * 33 + c.codePointAt(0)) >>> 0; return () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; }; };
const svg = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
const f = (n) => n.toFixed(1);
// 一行里被拆成几段的，先并成一条
export function lines(rects, vertical) {
  const out = [];
  for (const r of rects) {
    if (r.width < 1 || r.height < 1) continue; const l = out.at(-1), q = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    const same = l && (vertical ? Math.min(l.right, q.right) - Math.max(l.left, q.left) > (q.right - q.left) * .5 && q.top - l.bottom < 14 && l.top - q.bottom < 14 : Math.min(l.bottom, q.bottom) - Math.max(l.top, q.top) > (q.bottom - q.top) * .5 && q.left - l.right < 14 && l.left - q.right < 14);
    if (same) { l.left = Math.min(l.left, q.left); l.top = Math.min(l.top, q.top); l.right = Math.max(l.right, q.right); l.bottom = Math.max(l.bottom, q.bottom); } else out.push(q);
  }
  return out;
}
// 扁头笔划过去的一条：上下两边各自慢慢起伏，越走越薄一点，两头略斜、不带尖角
function band(a, b, t, u, rnd, turn) {
  const n = Math.max(3, Math.round((b - a) / 46)), p = rnd() * 6, q = rnd() * 6, h = u - t, tilt = h * .16, c = h * .22, up = [], down = [], P = (v) => { const [x, y] = turn(v); return `${f(x)} ${f(y)}`; };
  for (let i = 0; i <= n; i++) { const k = i / n, x = a + (b - a) * k; up.push([x + (i ? 0 : tilt + c * .4) - (i === n ? c * .3 : 0), t + Math.sin(k * n * .7 + p) * .6 + h * .08 * k * k]); down.push([x - (i === n ? tilt : 0), u + Math.sin(k * n * .6 + q) * .6]); }
  const side = (l) => { let d = P(l[0]); for (let i = 1; i < l.length - 1; i++) d += `Q${P(l[i])} ${P([(l[i][0] + l[i + 1][0]) / 2, (l[i][1] + l[i + 1][1]) / 2])}`; return `${d}L${P(l.at(-1))}`; }, e = down.at(-1);
  return `M${side(up)}Q${P([b + 1.5, t + h * .3])} ${P([e[0] + 1, e[1] - c * .4])}L${side(down.reverse())}Q${P([a - 2, u - h * .35])} ${P(up[0])}Z`;
}
export function stroke(rects, { pen = 'line', ink = '#b05a50', id = '', say = '', n = [...say].length, vertical = false, lit = false, noted = false }) {
  const g = svg('g', { fill: ink, 'data-pen': pen }), rnd = seedOf(id), rows = lines(rects, vertical); if (pen === 'marker') g.style.mixBlendMode = 'var(--pen-blend, multiply)'; // 墨在字底下，字不发灰
  // 竖排时，横坐标是沿着字走的方向，右边当下边
  const turn = vertical ? ([x, y]) => [y, x] : (p) => p;
  // 排好一笔；再画成带干笔细丝的样子
  const S = 640, laid = (l, weight) => flow(l.map(([x, y, w]) => [...turn([x, y]).map((v) => v / S), w]), { weight });
  const brushed = (line) => g.append(svg('path', { d: outline(line, S), opacity: .64 }), svg('path', { d: threads(line).map((t) => 'M' + t.map((p) => p.map((v) => f(v * S)).join(' ')).join('L')).join(''), fill: 'none', stroke: ink, 'stroke-width': HAIR * S, 'stroke-linecap': 'round', opacity: .7 }));
  const long = rows.reduce((s, r) => s + (vertical ? r.bottom - r.top : r.right - r.left), 0), chars = [...say]; let nth = 0;
  rows.forEach((r, i) => {
    const [a, b, top, foot] = vertical ? [r.top, r.bottom, r.left, r.right] : [r.left, r.right, r.top, r.bottom], h = foot - top, first = !i, last = i === rows.length - 1;
    if (lit || noted && pen !== 'marker') g.append(svg('rect', { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top, opacity: lit ? .3 : .13 }));
    if (pen === 'quill') {
      // 一起读时指着的：一笔划过去，中间略弓，收笔轻
      const len = b - a + 5, n = Math.max(4, Math.round(len / 13)), bow = (rnd() - .5) * Math.min(3, len * .012), tilt = (rnd() - .5) * Math.min(2, len * .008), y = foot + h * .03 + 1.5; const p = Array.from({ length: n + 1 }, (_, k) => { const t = k / n; return turn([a - 2 + len * t, y + Math.sin(Math.PI * t) * bow + (t - .5) * tilt + (rnd() - .5) * .35]).map((v) => v / S).concat(56 + 18 * Math.cos(t * 2.4) + rnd() * 6); });
      g.append(svg('path', { d: outline(flow(p, { weight: Math.min(1, .48 + len / 420) }), S), opacity: .88 }));
    } else if (pen === 'marker') {
      // 荧光笔：只托在字的下半截，字不糊
      g.append(svg('path', { d: band(a - 2, b + 3, top + h * .5, foot - h * .02, rnd, turn), opacity: noted ? .58 : .46 }));
    } else if (pen === 'pencil') {
      // 铅笔：一道轻轻的线，铅粉一颗颗落在纸纹上
      const len = b - a + 5, n = Math.max(4, Math.round(len / 12)), bow = (rnd() - .5) * Math.min(3.4, len * .014), tilt = (rnd() - .5) * Math.min(1.6, len * .007), p = rnd() * 6;
      const line = laid(Array.from({ length: n + 1 }, (_, k) => { const t = k / n; return [a - 2 + len * t, foot + .8 + Math.sin(Math.PI * t) * bow + (t - .5) * tilt + Math.sin(t * len * .05 + p) * .28, 52 + 15 * Math.cos(t * 2.6) + (rnd() - .5) * 8]; }), .66);
      g.append(svg('path', { d: outline(line, S), opacity: .3 }), svg('path', { d: dust(line, rnd).map(([x, y, u, v]) => `M${f(x * S)} ${f(y * S)}l${(u * S).toFixed(2)} ${(v * S + .05).toFixed(2)}`).join(''), fill: 'none', stroke: ink, 'stroke-width': .55, 'stroke-linecap': 'round', opacity: .8 }));
    } else if (pen === 'wave') {
      // 波浪：一口气拉过去，浪有大有小
      const n = Math.max(2, Math.round((b - a) / 14)), w = (b - a + 3) / n, p = []; let x = a - 1; for (let i = 0; i < n; i++) { const s = w * (1 + (rnd() - .5) * .22), k = 2.3 * (.8 + rnd() * .45); for (let q = 0; q < 6; q++) p.push([x + s * q / 6, foot + 2 - Math.sin(q / 3 * Math.PI) * k, 50 - 24 * Math.cos(q / 3 * Math.PI)]); x += s; } p.push([x, foot + 2, 40]);
      brushed(laid(p, .66));
    } else if (pen === 'dots') {
      // 着重号：一个字底下一点。英文字母太密，就按字高匀着点
      const w = b - a; let k = Math.max(1, Math.round(n * w / long)); if (!n || w / k < h * .5) k = Math.max(1, Math.round(w / (h * .8)));
      for (let j = 0; j < k; j++) { if (/\p{P}/u.test(chars[nth++] ?? '')) continue; const [x, y] = turn([a + w * (j + .5) / k, foot + 2]); g.append(svg('circle', { cx: f(x), cy: f(y), r: f(Math.max(1.5, Math.min(2.6, h * .075))) })); }
    } else if (pen === 'ring') {
      // 跨行的圈：中间断开，头尾各包一头
      const part = first && last ? 'all' : first ? 'first' : last ? 'last' : 'mid';
      for (const l of loop(a - (first ? 5 : 0), top - 2, b + (last ? 5 : 0), foot + 2, rnd, part)) brushed(laid(l, .72));
    } else g.append(vertical ? svg('rect', { x: r.right + 1, y: r.top, width: 2, height: r.bottom - r.top }) : svg('rect', { x: r.left, y: r.bottom - 1, width: r.right - r.left, height: 2 }));
  });
  return g;
}
// 按钮上的小样：就是那支笔划在一个字上
export function sample(pen, ink) { const s = svg('svg', { viewBox: '0 0 46 28', width: 46, height: 28, 'aria-hidden': 'true' }), t = svg('text', { x: 23, y: 19.5, 'text-anchor': 'middle', 'font-size': 14, fill: 'currentColor' }); t.textContent = '一句'; s.append(stroke([{ left: 9, right: 37, top: 5, bottom: 23, width: 28, height: 18 }], { pen, ink, id: pen, say: '一句' }), t); s.firstChild.style.mixBlendMode = 'normal'; return s; } // 小样在深色的条上，叠色会看不见
