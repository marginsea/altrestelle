// 导图的几种形式。同一批节点和线，换一种摆法、换一种画法；规整的那种在 map.js 和 flow.js 里。
// 每种形式三样：place 算位置，wire 画线，deco 铺底下的东西（河、圈、书页、画）。手拖过的记在 n.p[形式]，是离上级多远，上级挪了跟着挪
import { under } from './flow.js';
import { ARTS, artOf, artFor } from './arts.js';
export const FORMS = [['', '规整'], ['vine', '枝蔓'], ['side', '旁注'], ['river', '长河'], ['star', '星图'], ['ring', '圈'], ['paste', '拼贴']];
export const LOOKS = { line: '一句', big: '大字', hand: '手写', slip: '纸片', old: '旧纸', pic: '画', card: '卡片', bit: '短条' };
export const PICS = Object.keys(ARTS), HUES = ['#34466e', '#a5563c', '#6f7f5f', '#7b5a77', '#b08a45', '#4f7f8a'];
const SCAPES = ['mist', 'lake', 'dune', 'haze', 'rays', 'ridge', 'cloud', 'sea', 'plain', 'dusk'], SIZE = [13.5, 16, 20, 29, 44, 66];
export const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; return (h ^ h >>> 13) >>> 0; };
const wob = (s, k = 1) => (hash(s) % 1000 / 500 - 1) * k, clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
// 多要紧：书、章、底下挂着东西的、连得多的；再加上手调的大小
export function weigh(n, t, links) { const up = t.parent.get(n.id), k = t.kids.get(n.id)?.length ?? 0, many = links.filter((l) => (l.a === n.id || l.b === n.id) && t.parent.get(l.b) !== l).length; return Math.max(0, Math.min(5, (n.g === 'book' || !up && k ? 4 : n.g || !t.parent.get(up?.a) && k && !n.ex ? 3 : k > 1 || many ? 2 : 1) + (n.s ?? 0))); }
export const sizeOf = (w) => SIZE[w];
// 没指定样子的时候用什么
export function lookFor(form, n, x) {
  if (n.as) return n.as; if (!form) return ''; if (n.pl) return 'pic'; if (n.g) return 'line'; if (form !== 'paste') return n.ex ? 'line' : clean(n.t).length <= 26 ? 'hand' : 'line';
  if (!n.ex) return clean(n.t).length <= 26 ? 'hand' : 'slip'; const q = clean(x?.quote).length; return q <= 9 ? 'big' : ['old', 'pic', 'slip', 'pic', 'slip'][hash(n.ex) % 5];
}
const bare = (c, id) => ['line', 'big', 'hand'].includes(c.as.get(id));

// ---- 算位置 ----
// 压着的互相推开。hold 里的不动
function shove(at, size, ids, px, py, hold = new Set(), turns = 160) {
  for (let r = 0; r < turns; r++) { let hit = false; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = at.get(ids[i]), b = at.get(ids[j]), A = size.get(ids[i]), B = size.get(ids[j]), dx = b.x + B.w / 2 - a.x - A.w / 2, dy = b.y + B.h / 2 - a.y - A.h / 2, ox = (A.w + B.w) / 2 + px - Math.abs(dx), oy = (A.h + B.h) / 2 + py - Math.abs(dy); if (ox <= 0 || oy <= 0) continue; const fa = hold.has(ids[i]) ? 0 : hold.has(ids[j]) ? 1 : .5; if (fa === .5 || hold.has(ids[i]) !== hold.has(ids[j])) hit = true; else continue;
    const [u, v] = ox < oy ? [(dx < 0 ? -1 : 1) * ox, 0] : [0, (dy < 0 ? -1 : 1) * oy]; a.x -= u * fa; a.y -= v * fa; b.x += u * (1 - fa); b.y += v * (1 - fa);
  } if (!hit) break; } return at;
}
const box = (at, size, ids) => { let x = Infinity, y = Infinity, r = -Infinity, d = -Infinity; for (const i of ids) { const p = at.get(i), s = size.get(i); x = Math.min(x, p.x); y = Math.min(y, p.y); r = Math.max(r, p.x + s.w); d = Math.max(d, p.y + s.h); } return { x, y, w: r - x, h: d - y }; };
// 好几个开头的，一棵棵往下摞
function stack(c, t, one, gap = 90) { const at = new Map(); let low = null; for (const r of t.roots) { const ids = under(r, t.kids), p = one(r, ids), b = box(p, c.size, ids), dy = low == null ? 0 : low + gap - b.y; for (const [i, q] of p) at.set(i, { x: q.x, y: q.y + dy }); low = b.y + b.h + dy; } return at; }

const PLACE = {
  // 枝蔓：中间往两边长，越靠中间的高度伸得越远，合起来是个鼓的
  vine(c, t) {
    const S = (i) => c.size.get(i), sit = (i) => bare(c, i) && (t.kids.get(i).length || c._node(i).g);
    return { at: stack(c, t, (r, ids) => {
      const at = new Map(), need = new Map(), kids = t.kids.get(r), R = S(r).w / 2; at.set(r, { x: -R, y: -S(r).h / 2 });
      for (const i of [...ids].reverse().sort((a, b) => t.rank.get(b) - t.rank.get(a))) need.set(i, Math.max(S(i).h * (sit(i) ? 1.6 : 1) + 22, t.kids.get(i).reduce((s, k) => s + need.get(k), 0)));
      const all = kids.reduce((s, k) => s + need.get(k), 0), left = [], right = []; let sum = 0; for (const k of kids) { if (kids.length > 1 && sum + need.get(k) / 2 < all / 2) left.push(k); else right.push(k); sum += need.get(k); }
      const spread = (list, x0, mid, s, top) => { const tall = list.reduce((a, k) => a + need.get(k), 0), slack = top && list.length > 1 ? Math.max(28, (list.length * 150 - tall) / list.length) : 0, H = tall + slack * list.length; let y = mid - H / 2;
        for (const k of list) { const own = need.get(k) + slack, m = y + own / 2; y += own; const out = top ? 84 + 110 * Math.sqrt(Math.max(0, 1 - ((m - mid) / (H / 2 + 60)) ** 2)) : 50, e = x0 + s * (out + wob(k, top ? 22 : 12)), ym = m + (list.length > 1 ? wob(k + 'y', top ? 10 : 3) : top ? -46 : 0); at.set(k, { x: s > 0 ? e : e - S(k).w, y: ym - (sit(k) ? S(k).h * .8 : S(k).h / 2) }); spread(t.kids.get(k), e + s * S(k).w, ym, s); } };
      spread(right, R, 0, 1, true); spread(left, -R, 0, -1, true); return at;
    }) };
  },
  // 长河：按书里的先后一路排过去，字挂在杆子上，高高低低
  river(c, t) {
    const S = (i) => c.size.get(i), at = new Map(), geo = { stems: [], segs: [], segOf: new Map() }, flow = (x) => 62 * Math.sin(x / 215 + .5) + 16 * Math.sin(x / 97), put = [], poles = []; let x = 0, was;
    const heads = [], walk = (i, seg) => { const n = c._node(i); if (n.g === 'book' || n.g?.startsWith('ch:') || !t.parent.get(t.parent.get(i)?.a) && t.kids.get(i).length && !n.ex) { const s = n.g === 'book' || !t.parent.get(i) ? seg : i; for (const k of t.kids.get(i)) walk(k, s); if (s === i && !t.kids.get(i).length) heads.push([null, s]); } else heads.push([i, seg]); };
    for (const r of t.roots) walk(r, null);
    const range = (a, b) => { let lo = Infinity, hi = -Infinity; for (let q = a; q <= b; q += 12) { lo = Math.min(lo, flow(q)); hi = Math.max(hi, flow(q)); } return [lo, hi]; };
    for (const [h, seg] of heads) {
      if (seg !== was || !geo.segs.length) { if (geo.segs.length) x += 70; geo.segs.push({ id: seg, x }); was = seg; } if (!h) { x += S(seg).w + 60; continue; }
      const ids = under(h, t.kids), rows = []; let w = 0, H = 0; const lay = (i, d) => { rows.push([i, 13 + d * 18, H]); w = Math.max(w, S(i).w + 13 + d * 18); H += S(i).h + 4; for (const k of t.kids.get(i)) lay(k, d + 1); }; lay(h, 0);
      const heavy = c.heavy.get(h) > 1, first = hash(h) % 3, ups = [0, 1, 2, 3, 4].map((k) => ['u', (k + (heavy ? 2 : first)) % 5]), downs = [0, 1, 2].map((k) => ['d', k]), turn = geo.stems.length % 2 && !heavy; let spot;
      for (let g = 0; g < 400 && !spot; g++, x += spot ? 0 : 22) { const [lo, hi] = range(x, x + w); for (const [side, k] of turn ? [...downs, ...ups] : [...ups.slice(0, 2), ...downs.slice(0, heavy ? 0 : 2), ...ups.slice(2), ...downs]) {
        const y = side === 'u' ? lo - 26 - H - k * 66 : hi + 26 + k * 58, me = { x: x - 4, y: y - 9, w: w + 26, h: H + 18 }, p = flow(x), pole = side === 'u' ? [y, p] : [p, y + H]; if (put.some((o) => me.x < o.x + o.w && o.x < me.x + me.w && me.y < o.y + o.h && o.y < me.y + me.h || x > o.x - 4 && x < o.x + o.w && pole[0] < o.y + o.h && o.y < pole[1]) || poles.some((o) => o.x > me.x && o.x < me.x + me.w && o.a < me.y + me.h && me.y < o.b)) continue;
        put.push(me); poles.push({ x, a: pole[0], b: pole[1] }); spot = { x, y }; break; } }
      spot ??= { x, y: flow(x) - 30 - H }; for (const [i, dx, dy] of rows) at.set(i, { x: spot.x + dx, y: spot.y + dy }); geo.stems.push(h); geo.segOf.set(h, seg); x = spot.x + 92;
    }
    const low = Math.max(150, ...put.map((o) => o.y + o.h)) + 44, high = Math.min(-90, ...put.map((o) => o.y)); geo.w = Math.max(x + 60, ...put.map((o) => o.x + o.w)); geo.low = low; geo.flow = flow;
    for (const s of geo.segs) if (s.id) at.set(s.id, { x: s.x, y: low }); let ty = high - 30; for (const r of t.roots) if (!at.has(r)) { ty -= S(r).h; at.set(r, { x: -10, y: ty }); }
    for (const n of c.see) if (!at.has(n.id)) at.set(n.id, { x: 0, y: low + 60 }); return { at, geo };
  },
  // 星图：一层层散出去，再互相推开
  star(c, t) {
    const S = (i) => c.size.get(i), leaf = new Map(); return { at: stack(c, t, (r, ids) => {
      const at = new Map([[r, { x: 0, y: 0 }]]); for (const i of [...ids].sort((a, b) => t.rank.get(b) - t.rank.get(a))) leaf.set(i, 1 + t.kids.get(i).reduce((s, k) => s + leaf.get(k), 0) * .8);
      const fan = (i, a0, a1, d) => { const k = t.kids.get(i), sum = k.reduce((s, q) => s + leaf.get(q), 0), p = at.get(i); let a = a0; k.forEach((q, j) => { const own = (a1 - a0) * leaf.get(q) / sum, m = a + own / 2 + wob(q, Math.min(.16, own * .2)); a += own; const far = (d ? 185 + Math.min(150, k.length * 12) * (j % 2) : Math.max(215, k.length * 46)) + wob(q + 'd', 26); at.set(q, { x: p.x + Math.cos(m) * far * (d ? 1.2 : 1.55), y: p.y + Math.sin(m) * far }); const w = Math.min(1.25, .5 + k.length * .1); fan(q, m - w, m + w, d + 1); }); };
      fan(r, -Math.PI * 1.08, Math.PI * .92, 0); return shove(at, c.size, ids, 26, 16, new Set([r]), ids.length > 150 ? 40 : 160);
    }, 130) };
  },
  // 圈：一章一个圈，挨着的叠一点；两章都连着的，放在叠着的地方
  ring(c, t) {
    const S = (i) => c.size.get(i), at = new Map(), geo = { rings: new Map() }, root = t.roots[0]; if (!root) return { at, geo };
    let tops = t.roots.flatMap((r) => c._node(r).g === 'book' || t.kids.get(r).some((k) => t.kids.get(k).length) ? t.kids.get(r) : [r]), rings = tops.filter((i) => t.kids.get(i).length || c._node(i).g); if (!rings.length && t.kids.get(root).length) { rings = [root]; tops = [root]; }
    const inside = new Set(rings), loose = tops.filter((i) => !inside.has(i)), shared = new Map(); for (const l of c.ties) { const a = inside.has(l.a) ? l.a : null, k = l.b, home = t.parent.get(k)?.a; if (a && home && home !== a && inside.has(home) && !inside.has(k)) shared.set(k, [...(shared.get(k) ?? [home]), a]); }
    const pairs = new Set([...shared.values()].flatMap((g) => g.flatMap((a) => g.map((b) => a + ' ' + b)))), info = new Map();
    const pile = (ids) => { const list = ids.flatMap((i) => under(i, t.kids).map((k) => [k, t.rank.get(k) - t.rank.get(i)])), h = list.reduce((s, [k]) => s + S(k).h + 7, 0); return { list, h, w: Math.max(0, ...list.map(([k]) => S(k).w)) }; };
    for (const r of rings) { const own = t.kids.get(r).filter((k) => !shared.has(k)), one = pile(own), cols = one.h > 300 && own.length > 2 ? [[], []] : [own]; if (cols.length > 1) { let h = 0; for (const k of own) { const p = pile([k]).h; cols[h < one.h / 2 ? 0 : 1].push(k); h += p; } } const ps = cols.filter((l) => l.length).map(pile), w = ps.reduce((s, p) => s + p.w, 0) + 34 * Math.max(0, ps.length - 1), h = Math.max(0, ...ps.map((p) => p.h)) + S(r).h + 16; info.set(r, { ps, w, h, r: Math.max(165, Math.hypot(Math.max(w, S(r).w) / 2, h / 2) + 30) + ([...pairs].some((p) => p.startsWith(r + ' ') && !p.endsWith(' ' + r)) ? 75 : 0) }); }
    const mid = new Map(), R = (i) => info.get(i).r, want = (a, b) => pairs.has(a + ' ' + b) ? R(a) + R(b) - Math.min(290, R(a), R(b)) : (R(a) + R(b)) * .9, N = rings.length; rings.forEach((r, j) => { if (N === 3) { const a = -Math.PI * .83 + j / N * Math.PI * 2; return mid.set(r, { x: Math.cos(a) * 300, y: Math.sin(a) * 300 }); } const k = N > 7 ? Math.ceil(N / Math.ceil(Math.sqrt(N / 2))) : N, row = Math.floor(j / k), c0 = row % 2 ? k - 1 - j % k : j % k; mid.set(r, { x: c0 * 430, y: row * 620 + (c0 % 2 ? 150 : -60) }); });
    for (let g = 0; g < 260; g++) for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const a = mid.get(rings[i]), b = mid.get(rings[j]), d = Math.hypot(b.x - a.x, b.y - a.y) || 1, w = want(rings[i], rings[j]), near = j === i + 1 || pairs.has(rings[i] + ' ' + rings[j]) || N < 4, f = (d < w ? (d - w) / 2 : near ? (d - w) * .25 : (d - w) * .012) / d, u = (b.x - a.x) * f, v = (b.y - a.y) * f; a.x += u; a.y += v; b.x -= u; b.y -= v; }
    for (const r of rings) { // 里头的字离叠着的地方远一点
      const o = mid.get(r), f = info.get(r); let px = 0, py = 0; for (const q of rings) if (q !== r) { const b = mid.get(q), d = Math.hypot(b.x - o.x, b.y - o.y), lap = R(r) + R(q) - d; if (lap > 0) { px -= (b.x - o.x) / d * lap * .5; py -= (b.y - o.y) / d * lap * .5; } } const k = Math.min(1, f.r * .42 / (Math.hypot(px, py) || 1)), cx = o.x + px * k, cy = o.y + py * k; let y = cy - f.h / 2; at.set(r, { x: cx - S(r).w / 2, y }); geo.rings.set(r, { x: o.x, y: o.y, r: f.r }); y += S(r).h + 16; let x = cx - f.w / 2;
      for (const p of f.ps) { let q = y; for (const [i] of p.list) { at.set(i, { x: x + (p.w - S(i).w) / 2, y: q }); q += S(i).h + 7; } x += p.w + 34; } }
    const nest = new Map(); for (const [k, g] of shared) { const key = [...new Set(g)].sort().join(' '); nest.set(key, [...(nest.get(key) ?? []), k]); }
    for (const [key, ids] of nest) { const g = key.split(' '), p = pile(ids); let sx = 0, sy = 0, sw = 0; if (g.length === 2) { const a = mid.get(g[0]), b = mid.get(g[1]), d = Math.hypot(b.x - a.x, b.y - a.y) || 1, e = (R(g[0]) + d - R(g[1])) / 2 / d; sx = a.x + (b.x - a.x) * e; sy = a.y + (b.y - a.y) * e; } else { for (const r of g) { sx += mid.get(r).x; sy += mid.get(r).y; sw++; } sx /= sw; sy /= sw; } let y = sy - p.h / 2; for (const [i] of p.list) { at.set(i, { x: sx - S(i).w / 2, y }); y += S(i).h + 7; } }
    shove(at, c.size, [...at.keys()], 8, 5, new Set(shared.keys()), 60); for (const [r, g] of geo.rings) Object.assign(g, { dx: g.x - at.get(r).x, dy: g.y - at.get(r).y });
    const ends = rings.map((r) => { const o = mid.get(r), q = R(r); return [o.x - q, o.y - q, o.x + q, o.y + q]; }), L = Math.min(0, ...ends.map((e) => e[0])), T = Math.min(0, ...ends.map((e) => e[1])), B = Math.max(0, ...ends.map((e) => e[3])); let y = B + 24; for (const i of loose) for (const [k, d] of pile([i]).list) { at.set(k, { x: L + d * 18, y }); y += S(k).h + 8; } y = T - 20; for (const r of [...t.roots].reverse()) if (!at.has(r)) { y -= S(r).h; at.set(r, { x: L, y }); } return { at, geo };
  },
  // 拼贴：一章一摊，画垫在底下，纸片压着画；先替人摆一遍，之后随便挪
  paste(c, t) {
    const S = (i) => c.size.get(i), at = new Map(), geo = { plates: [] }; let top = 0; for (const r of t.roots) {
      const kids = t.kids.get(r), groups = kids.filter((k) => c._node(k).g || t.kids.get(k).length > 1 && !c._node(k).ex), rest = kids.filter((k) => !groups.includes(k)), heads = groups.length ? [...(rest.length ? [[null, rest]] : []), ...groups.map((g) => [g, t.kids.get(g)])] : [[null, kids]]; at.set(r, { x: 54, y: top - 6 });
      const N = heads.length > 3 ? 3 : Math.min(2, heads.length), low = Array.from({ length: N }, (_, i) => top + S(r).h * (i ? .5 : .74) + (i === 2 ? 60 : 0)), W = 660;
      heads.forEach(([g, list], j) => { const col = j < N ? j : low.indexOf(Math.min(...low)), x0 = col * (W + 60), y0 = low[col], flip = j % 2, pw = 400 + hash((g ?? r) + 'w') % 90, ph = pw * (.62 + hash(g ?? r) % 30 / 100), px = x0 + (flip ? W - pw : 0), cols = [[x0 + (flip ? 0 : 40), y0 + (flip ? 70 : ph * .62)], [x0 + 320 + (flip ? 30 : 75), y0 + (flip ? ph * .66 : 64)]]; if (!list.length && !g) return; geo.plates.push({ id: g ?? r, x: px, y: y0, w: pw, h: ph, j });
        if (g) at.set(g, { x: flip ? px - S(g).w * .4 : px + pw - S(g).w * .45, y: y0 + 12 });
        for (const k of list) { const q = cols[0][1] <= cols[1][1] ? cols[0] : cols[1]; let y = q[1]; for (const i of under(k, t.kids)) { at.set(i, { x: q[0] + wob(i, 17) + (i === k ? 0 : 34), y }); y += S(i).h + (i === k && t.kids.get(k).length ? 2 : 12); } q[1] = y + 16 + Math.abs(wob(k, 12)); }
        low[col] = Math.max(y0 + ph, cols[0][1], cols[1][1]) + 60; }); top = Math.max(top + S(r).h, ...low) + 50;
    } return { at, geo };
  },
  // 旁注：中间一页原文，话写在两边，从划线那里牵出来
  side(c, t) {
    const S = (i) => c.size.get(i), at = new Map(), W = 600, geo = { from: new Map(), W }, pg = c._d('page', 'leafpage'), ps = [], order = [], st = [...t.roots].reverse(); while (st.length) { const i = st.pop(); order.push(i); st.push(...[...t.kids.get(i)].reverse()); }
    const blocks = []; for (const i of order) { const n = c._node(i), x = n.ex && c.xOf(n); if (n.g) blocks.push({ g: i }); else if (x) { const q = clean(x.quote), last = blocks.at(-1); if (!last?.t || !last.t.includes(q)) blocks.push({ t: n.c && clean(n.c).includes(q) ? clean(n.c) : q, ids: [[i, q]] }); else last.ids.push([i, q]); } }
    const key = JSON.stringify([blocks, blocks.map((b) => b.g && S(b.g).h), c.night]); if (pg._k !== key) { pg._k = key; let hue = 0; pg.replaceChildren(...blocks.map((b) => {
      if (b.g) { const e = document.createElement('div'); e.style.height = S(b.g).h + 26 + 'px'; e.dataset.head = b.g; return e; } const p = document.createElement('p'), cuts = b.ids.map(([i, q]) => [b.t.indexOf(q), q.length, i]).sort((a, z) => a[0] - z[0]); let k = 0;
      for (const [s, l, i] of cuts) { const a = Math.max(s, k); if (a > k) p.append(b.t.slice(k, a)); const u = document.createElement('u'); u.dataset.id = i; u.style.setProperty('--b', HUES[hue++ % HUES.length]); u.textContent = b.t.slice(a, Math.max(a, s + l)) || ''; p.append(u); k = Math.max(k, s + l); } p.append(b.t.slice(k)); return p; })); }
    for (const e of pg.querySelectorAll('[data-head]')) { const i = e.dataset.head; at.set(i, { x: (W - S(i).w) / 2, y: e.offsetTop + 8 }); geo.from.set(i, { l: e.offsetTop + e.offsetHeight / 2, r: e.offsetTop + e.offsetHeight / 2, b: 'var(--ink)' }); }
    for (const u of pg.querySelectorAll('u')) geo.from.set(u.dataset.id, { l: u.offsetTop + 15, r: u.offsetTop + u.offsetHeight - 15, b: u.style.getPropertyValue('--b') }); geo.h = Math.max(200, pg.offsetHeight);
    const low = { l: -Infinity, r: -Infinity }; for (const i of order) { const n = c._node(i), f = geo.from.get(i); if (n.g) continue; let src = i; while (src && !geo.from.has(src)) src = t.parent.get(src)?.a; const o = geo.from.get(src) ?? { l: geo.h - 40, r: geo.h - 40, b: 'var(--ink)' }; if (f && !S(i).h) { at.set(i, { x: W + 46, y: f.r }); continue; }
      const H = S(i).h, want = (s) => Math.max(o[s] - Math.min(H / 2, 24), low[s]), s = want('l') - o.l <= want('r') - o.r ? 'l' : 'r', y = want(s); low[s] = y + H + 18; geo.from.set('>' + i, { s, y: o[s], b: o.b, src }); at.set(i, { x: s === 'l' ? -74 - S(i).w : W + 74, y }); }
    return { at, geo };
  },
};
// 摆好，再把手拖过的放回手拖的地方
export function settle(c, t) {
  const f = c.m.form, sizes = c.see.map((n) => { const s = c.size.get(n.id); return [n.id, s.w, s.h, c.as.get(n.id), c.heavy.get(n.id)]; }), key = f + c.night + JSON.stringify([sizes, c.ties.map((l) => [l.a, l.b]), f === 'side' && c.see.map((n) => n.ex && [n.c, c.xOf(n).quote])]);
  if (c._lay?.key !== key) c._lay = { key, geo: {}, ...PLACE[f](c, t) }; const auto = c._lay.at, at = new Map();
  for (const r of t.roots) for (const i of under(r, t.kids)) { const n = c._node(i), p = auto.get(i) ?? { x: 0, y: 0 }, u = f !== 'side' && t.parent.get(i)?.a, U = u && at.get(u), pin = !(f === 'side' && n.g) && n.p?.[f]; at.set(i, pin ? { x: Math.round((U?.x ?? 0) + pin[0]), y: Math.round((U?.y ?? 0) + pin[1]) } : U ? { x: Math.round(p.x + U.x - auto.get(u).x), y: Math.round(p.y + U.y - auto.get(u).y) } : { x: Math.round(p.x), y: Math.round(p.y) }); }
  return at;
}
export const pinAt = (c, t, i) => { const u = c.m.form !== 'side' && t.parent.get(i)?.a, p = c.at.get(i), U = u ? c.at.get(u) : null; return [Math.round(p.x - (U?.x ?? 0)), Math.round(p.y - (U?.y ?? 0))]; };

// ---- 画线 ----
const NONE = 'M0 0', f1 = (v) => v.toFixed(1);
const along = (a, b, c, d, n = 16) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [0, 1].map((j) => k[0] * a[j] + k[1] * b[j] + k[2] * c[j] + k[3] * d[j]); });
// 由粗到细的一枝
function limb(pts, wide, thin) { const L = [], R = [], n = pts.length - 1; pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = (wide + (thin - wide) * (i / n) ** .65) / 2, x = -(b[1] - a[1]) / d * w, y = (b[0] - a[0]) / d * w; L.push([p[0] + x, p[1] + y]); R.unshift([p[0] - x, p[1] - y]); }); return 'M' + [...L, ...R].map((p) => p.map(f1).join(' ')).join('L') + 'Z'; }
const curve = (A, B, bend = .18) => { const dx = B.cx - A.cx, dy = B.cy - A.cy, d = Math.hypot(dx, dy) || 1, edge = (o, x, y) => { const k = Math.min((o.w / 2 + 7) / (Math.abs(x) || .01), (o.h / 2 + 7) / (Math.abs(y) || .01)); return [o.cx + x * k, o.cy + y * k]; }, mx = (A.cx + B.cx) / 2 - dy * bend, my = (A.cy + B.cy) / 2 + dx * bend, p = edge(A, mx - A.cx, my - A.cy), q = edge(B, mx - B.cx, my - B.cy); return { d: `M${p.map(f1).join(' ')}Q${f1(mx)} ${f1(my)} ${q.map(f1).join(' ')}`, x: (p[0] + q[0]) / 4 + mx / 2, y: (p[1] + q[1]) / 4 + my / 2, d0: d }; };
const WIRE = {
  vine(c, l, A, B) {
    const t = c._t, s = B.cx >= A.cx ? 1 : -1, root = !t.parent.get(l.a), sitA = bare(c, l.a), sitB = bare(c, l.b) && (t.kids.get(l.b).length || c._node(l.b).g), deep = t.rank.get(l.a), q = [s > 0 ? B.x - (sitB ? 2 : 7) : B.x + B.w + (sitB ? 2 : 7), sitB ? B.y + B.h : B.cy]; let p, k;
    if (root) { const a = Math.atan2(q[1] - A.cy, q[0] - A.cx); p = [A.cx + Math.cos(a) * A.w * .38, A.cy + Math.sin(a) * A.h * .38]; k = [p[0] + Math.cos(a * 1.0) * 90, p[1] + (q[1] - p[1]) * .55]; } else { p = [s > 0 ? A.x + A.w : A.x, sitA ? A.y + A.h : A.cy]; k = [p[0] + (q[0] - p[0]) * .5, p[1]]; }
    const pts = along(p, k, [q[0] - (q[0] - p[0]) * .45, q[1]], q), [w, e] = root ? [19, 5] : deep < 2 ? [4.5, 1.8] : [2.4, 1.3]; if (sitB) pts.push([q[0] + s * B.w * .5, q[1] + 1.5], [q[0] + s * (B.w + 3), q[1]]); return { d: limb(pts, w, e), x: pts[9][0], y: pts[9][1], cls: 'limb', b: c.hue.get(l.b) };
  },
  star(c, l, _A, _B) { const [x, y, r] = c._star(l.a), [X, Y, R] = c._star(l.b), d = Math.hypot(X - x, Y - y) || 1, u = (X - x) / d, v = (Y - y) / d, a = r + 7, b = R + 7; return d < a + b ? null : { d: `M${f1(x + u * a)} ${f1(y + v * a)}L${f1(X - u * b)} ${f1(Y - v * b)}`, x: (x + X) / 2, y: (y + Y) / 2, cls: c.heavy.get(l.b) > 2 ? 'ray' : 'ray faint' }; },
  paste(c, l, A, B) { const n = c._node(l.b); if (n.g || !l.t && !n.p?.paste) return null; const r = curve(A, B, wob(l.id, .2) + .1); return r.d0 < (A.h + B.h) / 2 + 30 && !l.t ? null : { ...r, cls: 'yarn' }; },
};
// 树上的线在河、圈、旁注里都不用画，写了关系的标在旁边；另外连的照画
export function wire(c, l, A, B) {
  const own = c._t.parent.get(l.b) === l, f = c.m.form; let r; if (own || f === 'star') r = WIRE[f]?.(c, l, A, B); else if (f === 'ring' && c._lay.geo.rings?.has(l.a) && !c._lay.geo.rings.has(l.b)) r = null; else r = { ...curve(A, B), cls: 'yarn far' };
  return { tip: NONE, ...(r ?? { d: NONE, x: B.x + 14, y: B.y - 9 }) };
}

// ---- 铺底 ----
const art = (id) => `url("${ARTS[id].url}")`;
const DECO = {
  river(c, geo) {
    const { segs, w, low, flow } = geo; segs.forEach((s, i) => { const a = s.x - 130, b = (segs[i + 1]?.x ?? w + 80) + 70, e = c._d('seg' + i, 'bank'); e.style.cssText = `left:${a}px;top:${-10}px;width:${b - a}px;height:${low + 130}px;background-image:${art(SCAPES[(hash(c.m.bookId) + i * 3) % SCAPES.length])}`; });
    let d = ''; const a = -120, b = w + 60; for (let x = a; x <= b; x += 12) d += (d ? 'L' : 'M') + x + ' ' + f1(flow(x)); let poles = '', dots = ''; for (const h of geo.stems) { const B = c._box(h), x = B.x - 13, y = flow(x), ids = under(h, c._t.kids), end = B.y > y ? Math.max(...ids.map((i) => c._box(i).y + c._box(i).h)) - 4 : B.y + 4, r = c.heavy.get(h) > 1 ? 6.5 : 3.6; poles += `M${f1(x)} ${f1(y)}V${f1(end)}`; dots += `M${f1(x - r)} ${f1(y)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`; }
    c._line('flow', d, 'flow'); c._line('poles', poles, 'poles'); c._line('dots', dots, 'dots'); return [{ x: a, y: -60, w: b - a, h: low + 150 }];
  },
  ring(c, geo) {
    return [...geo.rings].map(([i, g], j) => { const p = c.at.get(i), e = c._d('ring' + i, 'hoop'), x = p.x + g.dx - g.r * 1.05, y = p.y + g.dy - g.r, h = hash(i), k = (n) => 44 + (h >> n & 15) * .85; e.dataset.id = i; e.style.cssText = `left:${x}px;top:${y}px;width:${g.r * 2.1}px;height:${g.r * 2}px;--b:${['#8fa9bf', '#d8b894', '#a9b796', '#c3a9bd', '#d9c48f', '#9dbcc0'][j % 6]};--pic:${art(SCAPES[(hash(c.m.bookId) + j * 3) % SCAPES.length])};border-radius:${k(0)}% ${100 - k(0)}% ${k(4)}% ${100 - k(4)}% / ${k(8)}% ${k(2)}% ${100 - k(2)}% ${100 - k(8)}%`; return { x, y, w: g.r * 2.1, h: g.r * 2 }; });
  },
  paste(c, geo) { return geo.plates.map((q) => { const o = c.at.get(q.id), a = c._lay.at.get(q.id), x = q.x + o.x - a.x, y = q.y + o.y - a.y, e = c._d('plate' + q.id, 'plate'); e.dataset.id = q.id; e.style.cssText = `left:${x}px;top:${y}px;width:${q.w}px;height:${q.h}px;background-image:${art(SCAPES[(hash(c.m.bookId) + q.j * 3 + 1) % SCAPES.length])}`; return { x, y, w: q.w, h: q.h }; }); },
  side(c, geo) {
    c._d('page', 'leafpage'); let j = 0; for (const n of c.see) { const f = geo.from.get('>' + n.id); if (!f) continue; const B = c._box(n.id), s = B.cx < geo.W / 2 ? -1 : 1; c.els.get(n.id).style.textAlign = s < 0 ? 'right' : ''; const e0 = geo.from.get(f.src), y = (s < 0 ? e0?.l : e0?.r) ?? f.y, x = s < 0 ? 26 : geo.W - 26, X = s < 0 ? B.x + B.w + 10 : B.x - 10, Y = B.y + Math.min(B.h / 2, 24); c._line('note' + n.id, `M${x} ${y}C${x + s * 46} ${y} ${X - s * 46} ${f1(Y)} ${f1(X)} ${f1(Y)}M${x - 3} ${y}a3 3 0 1 0 6 0a3 3 0 1 0 -6 0`, 'lead', f.b); j++; } return [{ x: -20, y: 0, w: geo.W + 40, h: geo.h }];
  },
};
export const deco = (c) => DECO[c.m.form]?.(c, c._lay.geo) ?? [];
// 中间那幅画：书自己的画，没有就按书挑一幅
export const coverOf = (c) => { const b = c.h.book?.(c.m.bookId), a = b && artOf(b); return `url("${a && PICS.includes(a.id) ? a.url : ARTS[SCAPES[hash(c.m.bookId) % SCAPES.length]].url}")`; };
export const picOf = (n, x) => `url("${(ARTS[n.pl] ?? artFor(x ?? { id: n.id })).url}")`;
