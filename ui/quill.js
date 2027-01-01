// 一支真的笔：慢处浓，快处细，弯处顺，收笔出尖。写法和“贴一下”的一张纸是同一套
// 进来的是一串点 [x, y, 力气(可以没有)]，长短按“一页宽是 1”算；出去的是每一处的位置和半粗
const force = (v) => 8 + 82 / (1 + (v / .0013) ** 1.35), STEP = .0014;
export function flow(pts, { live = false, weight = 1 } = {}) {
  const raw = []; for (const [x, y, f = 0] of pts) { const p = raw.at(-1); if (!p || Math.hypot(x - p[0], y - p[1]) > .0004) raw.push([x, y, f]); }
  // 没记下快慢的，看点得疏还是密：疏是快，密是慢
  const at = raw.map((p) => p[2]); raw.forEach((p, i) => { if (at[i]) return; const a = raw[Math.max(0, i - 1)], b = raw[Math.min(raw.length - 1, i + 1)]; p[2] = force(Math.hypot(b[0] - a[0], b[1] - a[1]) / (i && i < raw.length - 1 ? 24 : 12)) * (1 + .3 * (b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1)); }); // 往下走吃力，往上带就轻
  if (raw.length < 2) return raw.map((p) => [p[0], p[1], p[2], .0034 * weight]);
  const line = [], knot = (a, b) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-4;
  for (let i = 0; i < raw.length - 1; i++) {
    const b = raw[i], c = raw[i + 1], a = raw[i - 1] ?? [2 * b[0] - c[0], 2 * b[1] - c[1]], d = raw[i + 2] ?? [2 * c[0] - b[0], 2 * c[1] - b[1]], [u, v, w] = [knot(a, b), knot(b, c), knot(c, d)];
    const slope = (k) => [((b[k] - a[k]) / u - (c[k] - a[k]) / (u + v) + (c[k] - b[k]) / v) * v, ((c[k] - b[k]) / v - (d[k] - b[k]) / (v + w) + (d[k] - c[k]) / w) * v], sx = slope(0), sy = slope(1), n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / STEP));
    for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t, to = (k, s) => (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * s[0] + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * s[1]; line.push([to(0, sx), to(1, sy), b[2] + (c[2] - b[2]) * t]); }
  }
  line.push([...raw.at(-1)]); const N = line.length;
  const soften = (k, r) => { const src = line.map((p) => p[k]); for (let i = 0; i < N; i++) { const m = Math.min(r, i, N - 1 - i); let s = 0, q = 0; for (let j = -m; j <= m; j++) { const g = 1 - (j / (m + 1)) ** 2; s += src[i + j] * g; q += g; } line[i][k] = s / q; } };
  for (const k of [0, 1]) { soften(k, 5); soften(k, 4); } soften(2, 12);
  const seed = pts[0][0] * 7e4 + pts[0][1] * 13e4, quick = 1 - line[Math.max(0, N - 8)][2] / 100, tail = Math.min(N * .45, 9 + quick * 60);
  line.forEach((p, i) => { const f = p[2] / 100, start = Math.min(1, .45 + i / 11), lift = live ? 1 : Math.min(1, .14 + .86 * ((N - 1 - i) / tail) ** .7), wave = 1 + .045 * Math.sin(i * .21 + seed) + .03 * Math.sin(i * .57 + seed * 1.7); p[3] = .0029 * weight * (.3 + 1.05 * f ** 1.25) * start * lift * wave; });
  return line;
}
const edges = (line) => line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], h = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / h * p[3], (b[0] - a[0]) / h * p[3]]; });
// 笔尖擦过纸：顺着笔画几缕细丝，重处连着，轻处断开露纸
export function threads(line, k = 4) {
  const out = [], hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); }, z = Math.round((line[0][0] + line[0][1]) * 9973);
  for (let s = 0; s < k; s++) { const off = ((s + .5) / k - .5) * 1.9, p = hash(z, s) * 9, q = hash(z, s + 9) * 9; let run = null; for (let i = 1; i < line.length - 1; i += 2) { const a = line[i - 1], b = line[i + 1], c = line[i], h = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; if (Math.sin(i * .31 + p) + Math.sin(i * .83 + q) * .8 + (hash(i, s) - .5) * 1.5 < -.7 - (c[2] - 40) * .02) { run = null; continue; } if (!run) out.push(run = []); const w = off * c[3] + (hash(i, s + 5) - .5) * .0003; run.push([c[0] - (b[1] - a[1]) / h * w, c[1] + (b[0] - a[0]) / h * w]); } }
  return out.filter((l) => l.length > 1);
}
// 铅粉：小颗粒落在笔画里，重处密，轻处稀。出去的是一截截极短的线，[x, y, 往前, 往下]
export function dust(line, r, n = 4) {
  const out = []; for (let i = 1; i < line.length - 1; i++) { const a = line[i - 1], b = line[i + 1], c = line[i], h = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = (b[0] - a[0]) / h, v = (b[1] - a[1]) / h; for (let k = 0; k < n; k++) { if (r() > .25 + c[2] / 110) continue; const w = (r() + r() - 1) * 1.25 * c[3], l = (.3 + r() * .7) / 640, s = (r() - .5) / 640; out.push([c[0] - v * w + u * s, c[1] + u * w + v * s, u * l, v * l]); } }
  return out;
}
export const HAIR = .0011;
// 拿笔绕一圈：左上起笔，逆时针，往下重、往上轻，收口往外错开。跨行时开着口：first 包头，last 包尾，mid 是上下两道。尺寸按 640 宽的一页算
export function loop(x0, y0, x1, y1, r, part = 'all') {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, j = (n) => (r() - .5) * 2 * n, bow = j(1.2);
  if (part === 'all') { const q = 2 / Math.min(3.4, 2 + Math.max(0, rx / (ry || 1) - 1.6) * .22), pow = (v) => Math.sign(v) * Math.abs(v) ** q, p = r() * 6, lean = j(.02) - .012, from = -1.95 + j(.12), turn = Math.PI * 2 + .42 + r() * .2, n = Math.max(26, Math.round((rx + ry) * 3 / 11)); return [Array.from({ length: n + 1 }, (_, i) => { const t = i / n, w = from - turn * t, g = -1.4 + 4 * t + Math.sin(w * 2 + p) * .8, x = pow(Math.cos(w)) * (rx + g), y = pow(Math.sin(w)) * (ry + g * .8); return [cx + x - y * lean, cy + y + x * lean * .5, (46 + 26 * Math.cos(w - Math.PI * .86) + j(4)) * (1 - .35 * t * t)]; })]; }
  if (part === 'mid') return [y0, y1].map((y) => Array.from({ length: 12 }, (_, i) => [x0 + (x1 - x0) * i / 11, y + Math.sin(Math.PI * i / 11) * bow + j(.3), 48 + j(4)]));
  const L = part === 'first', c = L ? x0 : x1, o = L ? x1 : x0, s = L ? 1 : -1, k = Math.min(ry * 1.25, rx * 1.8), m = c + s * k, n = Math.max(3, Math.round(Math.abs(o - m) / 14)), out = [];
  for (let i = 0; i < n; i++) out.push([o + (m - o) * i / n, y0 + Math.sin(i / n * 3) * bow * .7 + j(.25), 42 + j(3)]);
  for (let i = 0; i <= 12; i++) { const w = -Math.PI / 2 - Math.PI * i / 12; out.push([m + s * k * Math.cos(w), cy + ry * Math.sin(w), (L ? 64 : 40) - 4 * Math.cos(w * 2)]); }
  for (let i = 1; i <= n; i++) out.push([m + (o - m) * i / n, y1 + Math.sin(i / n * 3) * bow + j(.25), 50 - 14 * i / n]);
  return [out];
}
// 画布上用：一笔的身子，和慢处洇开的一点浓墨
export function shape(line, body = new Path2D(), pool = new Path2D(), hair = new Path2D()) {
  const dot = (to, [x, y, , r], k = 1) => { to.moveTo(x + r * k, y); to.arc(x, y, r * k, 0, 7); }, e = edges(line);
  line.forEach((p, i) => { dot(body, p); if (p[2] > 66) dot(pool, p, .72); if (!i) return; const q = line[i - 1], a = e[i - 1], b = e[i]; body.moveTo(q[0] - a[0], q[1] - a[1]); body.lineTo(p[0] - b[0], p[1] - b[1]); body.lineTo(p[0] + b[0], p[1] + b[1]); body.lineTo(q[0] + a[0], q[1] + a[1]); body.closePath(); });
  for (const l of threads(line)) l.forEach((p, i) => i ? hair.lineTo(...p) : hair.moveTo(...p));
  return { body, pool, hair };
}
// 网页图形里用：沿着两边走一圈
export function outline(all, side) { const line = all.filter((_, i) => !(i % 3) || i > all.length - 6), e = edges(line), f = (n) => (n * side).toFixed(2), l = line.map((p, i) => `${f(p[0] - e[i][0])} ${f(p[1] - e[i][1])}`), r = line.map((p, i) => `${f(p[0] + e[i][0])} ${f(p[1] + e[i][1])}`).reverse(); return `M${[...l, ...r].join('L')}Z`; }
export const luck = (s) => { let h = 11; for (const c of String(s)) h = (h * 33 + c.codePointAt(0)) >>> 0; return () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; }; };
// 直线、箭头、框、圈：给两头，按手画的样子走出来。线有一点弓，圈收口时错过起笔，框的四边各是一笔
export function gesture(kind, [x0, y0, x1, y1], id) {
  const r = luck(id), j = (n) => (r() - .5) * 2 * n;
  const pull = (ax, ay, bx, by, f = 52, bow = 1) => { const l = Math.hypot(bx - ax, by - ay) || 1e-4, n = Math.max(4, Math.round(l / .02)), k = j(.011) * bow * l, nx = -(by - ay) / l, ny = (bx - ax) / l, m = .35 + r() * .3; return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, b = Math.sin(Math.PI * t ** (m * 2)) * k + (i && i < n ? j(.00045) : 0); return [ax + (bx - ax) * t + nx * b, ay + (by - ay) * t + ny * b, f + 16 * Math.cos(t * 2.6) + j(3)]; }); };
  if (kind === 'line') return [pull(x0, y0, x1, y1)];
  if (kind === 'arrow') { const a = Math.atan2(y1 - y0, x1 - x0), l = Math.min(Math.hypot(x1 - x0, y1 - y0) * .42, .03), tip = (d, s) => [x1 - Math.cos(a + d) * l * s, y1 - Math.sin(a + d) * l * s]; return [pull(x0, y0, x1, y1), pull(...tip(.46 + j(.05), 1), x1, y1, 46, 4), pull(x1, y1, ...tip(-.5 + j(.05), .92), 46, 4)]; }
  if (kind === 'box') { const o = () => j(.0022), [l, rr, t, b] = [Math.min(x0, x1), Math.max(x0, x1), Math.min(y0, y1), Math.max(y0, y1)]; return [pull(l + o(), t - .001, l + o(), b + .002), pull(l - .003, b + o(), rr + .002, b + o()), pull(rr + o(), b + .003, rr + o(), t - .002), pull(rr + .003, t + o(), l - .002, t + o())]; }
  return loop(Math.min(x0, x1) * 640, Math.min(y0, y1) * 640, Math.max(x0, x1) * 640, Math.max(y0, y1) * 640, r).map((l) => l.map(([x, y, f]) => [x / 640, y / 640, f]));
}
