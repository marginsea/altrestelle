// 黑白花园：字一个个印上去，细茎从笔画边上弯弯地伸出来，抽叶、结苞、开花。花头和叶子剪自 1676 年的铜版画。鼠标就是风
const DIR = 'art/garden/', clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, u) => a + (b - a) * u, ease = (u) => 1 - (1 - clamp(u)) ** 3, bloom = (u) => { u = clamp(u); return 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2; };
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.ceil(w)), height: Math.max(1, Math.ceil(h)) }), MARK = /[\p{P}\s]/u;

// 一句话摆成一行或几行：不拆词，尽量在标点后面断
function lines(words) {
  const all = [...words], n = all.length; if (n <= 14) return [words]; const ends = new Set([...new Intl.Segmenter('zh', { granularity: 'word' }).segment(words)].map((s) => [...words.slice(0, s.index)].length)), rows = n <= 28 ? 2 : 3, out = []; let i = 0;
  for (let k = rows; k > 1; k--) { const want = i + (n - i) / k; let best = Math.round(want), cost = 99; for (let j = Math.ceil(want - 6); j <= want + 6; j++) if (j > i && j < n) { const c = Math.abs(j - want) * .8 + (/[，。、；：！？,.;:!? ]/.test(all[j - 1]) ? 0 : 3) + (/[，。、；：！？”》]/.test(all[j]) ? 20 : 0) + (ends.has(j) ? 0 : 8); if (c < cost) { cost = c; best = j; } } out.push(all.slice(i, best).join('')); i = best; }
  return [...out, all.slice(i).join('')];
}
// 印章似的字：边缘毛一点，里面漏几星纸色
function stamp(ch, size, font, k, ink, rnd, pad = size * .12, pic) {
  const m = canvas(1, 1).getContext('2d'); m.font = font; const q = pic?.words[ch], w = q ? q[4] * size : m.measureText(ch).width, c = canvas((w + pad * 2) * k, (size * 1.3 + pad * 2) * k), g = c.getContext('2d', { willReadFrequently: true });
  g.scale(k, k); g.font = font; g.filter = `blur(${(.5 * k).toFixed(2)}px)`; if (q) { const z = size / pic.Z; g.drawImage(pic.img, q[0], q[1], q[2], q[3], pad - pic.pad * z, pad - pic.pad * z, q[2] * z, q[3] * z); } else g.fillText(ch, pad, pad + size); g.filter = 'none';
  const im = g.getImageData(0, 0, c.width, c.height), d = im.data, W = c.width, H = c.height, cell = 1.25 * k, nw = Math.ceil(W / cell) + 2, noise = Float32Array.from({ length: nw * (Math.ceil(H / cell) + 2) }, rnd);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, a = d[i + 3] / 255; if (!a) continue; const u = x / cell, v = y / cell, X = u | 0, Y = v | 0, f = u - X, e = v - Y, n = mix(mix(noise[Y * nw + X], noise[Y * nw + X + 1], f), mix(noise[(Y + 1) * nw + X], noise[(Y + 1) * nw + X + 1], f), e); let o = clamp((a - .28 - n * .42) * 5); if (n > .84) o *= 1 - clamp((n - .84) * 9) * .62; o *= .86 + .14 * noise[((Y >> 3) * nw + (X >> 3)) % noise.length]; d[i] = ink[0]; d[i + 1] = ink[1]; d[i + 2] = ink[2]; d[i + 3] = o * 255; }
  g.putImageData(im, 0, 0); const wet = canvas(W, H), b = wet.getContext('2d'); b.globalAlpha = .24; b.filter = `blur(${(size * .028 * k).toFixed(1)}px)`; b.drawImage(c, 0, 0); b.filter = 'none'; b.globalAlpha = 1; b.drawImage(c, 0, 0); return { c: wet, w, pad, d, W, H };
}
function paper(ink, rnd) { const c = canvas(256, 256), g = c.getContext('2d'), im = g.createImageData(256, 256); for (let i = 0; i < 65536; i++) { const v = rnd(); im.data.set([...ink, v > .5 ? (v - .5) * 26 : 0], i * 4); } g.putImageData(im, 0, 0); return c; }

const at = (p, t) => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * p[0] + b * p[2] + c * p[4] + d * p[6], a * p[1] + b * p[3] + c * p[5] + d * p[7]]; };
const way = (p, t) => { const u = 1 - t, a = 3 * u * u, b = 6 * u * t, c = 3 * t * t; return Math.atan2(a * (p[3] - p[1]) + b * (p[5] - p[3]) + c * (p[7] - p[5]), a * (p[2] - p[0]) + b * (p[4] - p[2]) + c * (p[6] - p[4])); };

// 几行字排好，各行各自的字体和大小。say: [{ t, font, z }]，z 是跟第一行比；拉丁文整个词一起印，花体的连笔才不断
// 外文那两句的字体不能随软件分发。电脑里没有，就用印成图的同一句
let prints; const printed = async (r) => { if (!r.art || (await document.fonts.load(`80px En-${r.art}`, 'a').catch(() => [])).length) return; const [j, img] = await (prints ??= Promise.all([fetch('art/dawn/words.json').then((x) => x.json()), (async () => { const m = new Image(); m.src = 'art/dawn/words.webp'; await m.decode(); return m; })()])); if (r.t.split(' ').every((c) => j[r.art].words[c])) r.pic = { Z: j.Z, pad: j.pad, img, ...j[r.art] }; };
export async function typeset(say, { W, H, k, ink, rnd, mid = .47, wide = .76, max = .056 }) {
  await Promise.all(say.map((r) => document.fonts.load(`80px ${r.font}`, r.t).catch(() => {}))); await Promise.all(say.map((r) => printed(r).catch(() => {}))); const m = canvas(1, 1).getContext('2d'), long = (r) => { if (r.pic) { const l = r.t.split(' '); return (l.reduce((a, c) => a + r.pic.words[c][4], 0) + r.pic.space * (l.length - 1)) * r.z; } m.font = `100px ${r.font}`; return m.measureText(r.t).width / 100 * r.z; };
  const size = Math.min(W * wide / Math.max(...say.map(long)), W * max, H * .15), G = [], tall = say.reduce((a, r) => a + size * r.z * 1.5, 0); let y = H * mid - tall / 2, i = 0; const n = say.reduce((a, r) => a + (/\p{Script=Han}/u.test(r.t) ? [...r.t].length : r.t.split(' ').length), 0);
  say.forEach((r, row) => { const z = size * r.z, han = /\p{Script=Han}/u.test(r.t), font = `${z}px ${r.font}`, gap = han ? z * .06 : 0; m.font = font; const space = han ? 0 : r.pic ? r.pic.space * z : m.measureText(' ').width, l = (han ? [...r.t] : r.t.split(' ')).map((ch) => [ch, stamp(ch, z, font, k, ink, rnd, z * (han ? .12 : .5), r.pic)]), w = l.reduce((a, c) => a + c[1].w + gap + space, -gap - space); let x = (W - w) / 2; for (const [ch, b] of l) { G.push({ ch, b, x, y, z, row, born: .35 + i++ * Math.min(.13, 1.9 / n) }); x += b.w + gap + space; } y += z * 1.5; });
  return { G, size };
}
// 笔画的边：从上、从下、从两侧，找第一处有墨的地方
export const rim = (q, side, u, k) => { const { b } = q, hit = (X, Y) => b.d[(Y * b.W + X) * 4 + 3] > 150; if (side === 'up' || side === 'down') { const X = Math.round((b.pad + b.w * u) * k); for (let i = 0; i < b.H; i++) { const Y = side === 'up' ? i : b.H - 1 - i; if (hit(X, Y)) return [q.x - b.pad + X / k, q.y - b.pad + Y / k + (side === 'up' ? 2 : -2)]; } } else { const Y = Math.round((b.pad + q.z * (.25 + .7 * u)) * k); for (let i = 0; i < b.W; i++) { const X = side === 'left' ? i : b.W - 1 - i; if (hit(X, Y)) return [q.x - b.pad + X / k + (side === 'left' ? 2 : -2), q.y - b.pad + Y / k]; } } return null; };
// 把印好的字一个个显出来
export const print = (g, G, k, t, back) => { for (const q of G) { const e = clamp((t - q.born) / .16) * clamp(back * 1.6 - .3); if (e > 0) { g.globalAlpha = e; const z = 1 + (1 - e) * .06, w = q.b.W / k, h = q.b.H / k; g.drawImage(q.b.c, q.x - q.b.pad - w * (z - 1) / 2, q.y - q.b.pad - h * (z - 1) / 2, w * z, h * z); } } g.globalAlpha = 1; };

export async function garden(el, cv, { words, say, foot: low = .9, W, H, k, seed = Math.random() * 1e9 }) {
  let s = (seed % 2147483646 | 0) + 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, r = (a, b) => mix(a, b, rnd()), pick = (l) => l[Math.floor(rnd() * l.length)]; rnd(); rnd();
  const ink = getComputedStyle(el).color.match(/[\d.]+/g).slice(0, 3).map(Number), rgb = `rgb(${ink})`, font = (z) => `600 ${z}px "Noto Serif SC", "Songti SC", serif`;
  const [[[SW, SH], items], img] = await Promise.all([fetch(DIR + 'sheet.json').then((r) => r.json()), (async () => { const m = new Image(); m.src = DIR + 'sheet.webp'; await m.decode(); return m; })(), document.fonts.load(font(80), words).catch(() => {})]);
  if (!el.isConnected) return null;  // 没等画好就被点掉了
  const back0 = getComputedStyle(el).backgroundColor.match(/[\d.]+/g).slice(0, 3).map(Number), src = canvas(SW, SH).getContext('2d', { willReadFrequently: true }); src.drawImage(img, 0, 0); const raw = src.getImageData(0, 0, SW, SH).data;
  // 实墨、晕染、垫在花瓣底下的纸色：后面的茎不会从花瓣里透出来
  const [LINE, WASH, BASE] = [0, 1, 2].map((ch) => { const c = canvas(SW, SH), g = c.getContext('2d'), im = g.createImageData(SW, SH), d = im.data, col = ch === 2 ? back0 : ink; for (let i = 0; i < d.length; i += 4) { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = raw[i + ch] < 6 ? 0 : raw[i + ch] * (ch === 2 ? .92 : 1); } g.putImageData(im, 0, 0); return c; });
  const blot = (() => { const z = 160, c = canvas(z, z), g = c.getContext('2d'), im = g.createImageData(z, z), w = Array.from({ length: 7 }, () => r(0, 6.3)); for (let y = 0; y < z; y++) for (let x = 0; x < z; x++) { const X = x / z * 2 - 1, Y = y / z * 2 - 1, a = Math.atan2(Y, X), R = Math.hypot(X, Y) / (.72 + .09 * Math.sin(a * 2 + w[0]) + .06 * Math.sin(a * 5 + w[1]) + .04 * Math.sin(a * 9 + w[2])), rim = Math.exp(-((R - .93) ** 2) * 160); im.data.set([...ink, 255 * clamp((1 - R) * 5) * (.5 + .3 * R) + 60 * rim * (R < 1 ? 1 : .4)], (y * z + x) * 4); } g.putImageData(im, 0, 0); return c; })();
  const parts = items.map(([name, kind, x, y, w, h, cx, cy, turn]) => ({ name, kind, x, y, w, h, cx, cy, turn, big: Math.max(w, h) })), of = (kind) => parts.filter((p) => p.kind === kind), HEADS = of('head'), BUDS = of('bud'), LEAVES = of('leaf'), FLY = of('fly'), SIT = of('sit');
  // 排字
  const set = say && await typeset(say, { W, H, k, ink, rnd }); if (!el.isConnected) return null;
  const rows = say ? say.map((r) => r.t) : lines(words), long = Math.max(...rows.map((t) => [...t].length)), size = set ? Math.min(W * .062, H * .092) : Math.min(W * .78 / (long * 1.04), W * (rows.length > 1 ? .066 : .09), H * .17), gap = size * 1.36, top = H * .53 - gap * rows.length / 2, G = set?.G ?? [];
  if (!set) rows.forEach((t, i) => { const l = [...t].map((ch) => [ch, stamp(ch, size, font(size), k, ink, rnd)]), w = l.reduce((a, c) => a + c[1].w + size * .03, 0); let x = (W - w) / 2; for (const [ch, b] of l) { G.push({ ch, b, x, y: top + gap * i, z: size, row: i, born: .35 + G.length * Math.min(.13, 1.5 / words.length) }); x += b.w + size * .03; } });
  const edge = (q, side, u) => rim(q, side, u, k);
  const plants = [], seats = []; let last = [];
  const headOf = () => { let l = HEADS.filter((h) => !last.includes(h.name.slice(0, 2))); const h = pick(l.length ? l : HEADS); last = [...last, h.name.slice(0, 2)].slice(-3); return h; };
  // tries 次里挑离别的花最远的一种长法
  const grow = (q, side, rank) => {
    const sg = side === 'down' ? 1 : -1, hero = rank === 'hero', droop = rank === 'bud', part = droop ? pick(BUDS) : headOf(), R = size * (hero ? r(.56, .8) : droop ? r(.12, .17) : side === 'down' ? r(.25, .46) : r(.27, .48)) * (part.name === 'lily' ? 1.2 : 1); let best = null;
    for (let i = 0; i < 26; i++) {
      const o = edge(q, side, r(.12, .88)); if (!o) continue; if (side === 'up' && o[1] > q.y + q.z * (say ? 1 : .62) || side === 'down' && o[1] < q.y + q.z * .62) continue;
      const L = size * (hero ? r(1.25, 2.05) : side === 'down' ? r(.42, 1.15) : r(.45, 1.5)), lean = side === 'left' ? -r(.5, .9) : side === 'right' ? r(.5, .9) : r(-.5, .5), first = side === 'left' || side === 'right' ? (side === 'left' ? Math.PI : 0) + r(-.4, .5) * (side === 'left' ? 1 : -1) : sg * Math.PI / 2 + (rnd() < .5 ? -1 : 1) * r(.35, 1.25);
      const x3 = o[0] + lean * L, y3 = side === 'left' || side === 'right' ? o[1] - r(-.2, .5) * L : o[1] + sg * L * r(.86, 1), final = droop ? Math.PI / 2 + r(-.3, .3) : (sg * Math.PI / 2) + lean * r(.2, .8) * -sg;
      const p = [o[0], o[1], o[0] + Math.cos(first) * L * .58, o[1] + Math.sin(first) * L * .58, x3 - Math.cos(final) * L * (droop ? .55 : .4), y3 - Math.sin(final) * L * (droop ? .55 : .4), x3, y3];
      const cx = x3 + Math.cos(final) * R * .7, cy = y3 + Math.sin(final) * R * .7; if (cx < R + 12 || cx > W - R - 12 || cy < (say ? R * 1.25 + H * .035 : R + 10) || cy > H * low) continue;
      let score = Math.min(3, ...seats.map((t) => Math.hypot(t[0] - cx, t[1] - cy) / (t[2] + R))); for (const t of seats) if (Math.hypot(t[3] - o[0], t[4] - o[1]) < size * .16) score -= .5; if (G.some((t) => cx > t.x - R * .75 && cx < t.x + t.b.w + R * .75 && cy > t.y + t.z * .12 - R * .75 && cy < t.y + t.z * 1.05 + R * .75)) continue; if (!best || score > best.score) best = { score, p, cx, cy };
    }
    if (!best || best.score < (hero ? .7 : .56)) return; const { p } = best; seats.push([best.cx, best.cy, R, p[0], p[1]]); for (const t of [.45, .75]) seats.push([...at(p, t), size * .07, -999, -999]);
    const leaves = [], n = droop ? Math.round(r(0, 1.4)) : hero ? 4 + Math.round(rnd() * 2) : Math.round(r(1.4, 3.4)); let hand = rnd() < .5 ? 1 : -1; for (let i = 0; i < n; i++) { leaves.push({ t: clamp(mix(.16, .74, (i + r(.2, .8)) / n)), hand: hand *= -1, part: pick(LEAVES), z: size * r(.36, .62) * (hero ? 1.2 : 1), wet: r(0, 1), open: r(.55, 1.05) }); }
    plants.push({ p, part, R, leaves, flip: rnd() < .5, droop, tilt: r(-.18, .18), born: q.born + .3 + r(0, .75), time: r(1.5, 2.1) * (hero ? 1.2 : 1), phase: r(0, 6.3), wind: 0, speed: 0, w: Math.max(1.3, size * (hero ? .021 : .0155)), wet: clamp(r(-.25, 1.3)), blot: hero ? r(.05, .09) : rnd() < .3 ? r(.03, .06) : 0 });
  };
  const real = G.filter((q) => ![...q.ch].every((c) => MARK.test(c))), first = real.filter((q) => q.row === 0), foot = real.filter((q) => q.row === rows.length - 1), wing = say ? real.filter((q) => q.row === rows.length - 2 && (q.x < foot[0].x - size * .3 || q.x + q.b.w > foot.at(-1).x + foot.at(-1).b.w + size * .3)) : [], want = Math.max(2, Math.round(first.length / (say ? 1.8 : 2.6)));
  if (say) { // 沿着字从左到右匀着长：大花隔开站，小花补空，两头各探出一枝
    const spots = first.flatMap((q) => Array(Math.max(1, Math.round(q.b.w / (size * 1.05)))).fill(q)), n = spots.length; for (const u of [.12, .4, .66, .9]) grow(spots[Math.floor(u * n)], 'up', 'hero');
    grow(first[0], 'left', 'small'); grow(first.at(-1), 'right', 'small'); for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) grow(spots[(i * 5 + j) % n], 'up', rnd() < .22 ? 'bud' : 'small');
    for (const q of wing) { grow(q, 'down', 'small'); grow(q, 'down', 'small'); } for (let i = 0; i < foot.length; i++) grow(foot[(i * 4) % foot.length], 'down', rnd() < .2 ? 'bud' : 'small'); for (const q of [foot[0], foot.at(-1)]) grow(q, q === foot[0] ? 'left' : 'right', 'small');
    // 称一称左右两边和中间，哪边轻就往哪边添
    const lot = (x) => clamp(Math.floor((x - spots[0].x) / (spots.at(-1).x + spots.at(-1).b.w - spots[0].x) * 5), 0, 4), load = () => { const m = [0, 0, 0, 0, 0]; for (const o of plants) m[lot(o.p[6])] += o.R * o.R + size * size * .02; return m; };
    for (let i = 0; i < 9; i++) { const m = load(), side = m.indexOf(Math.min(...m)); if (m[side] > Math.max(...m) * .55) break; const l = first.filter((q) => lot(q.x + q.b.w / 2) === side || q.b.w > size * 2 && lot(q.x) === side); if (l.length) grow(pick(l), 'up', 'small'); }
  } else if (real.length) {
    for (let i = 0; i < want; i++) grow(first[Math.min(first.length - 1, Math.round((i + r(.25, .75)) / want * first.length - .5))], 'up', 'hero');
    grow(first[0], 'left', 'small'); grow(first.at(-1), 'right', 'small'); if (rows.length > 1) { grow(foot[0], 'left', 'small'); grow(foot.at(-1), 'right', 'small'); }
    const more = Math.max(2, Math.round(14 / first.length)); for (let j = 0; j < more; j++) for (const q of first) { grow(q, 'up', rnd() < .24 ? 'bud' : 'small'); } for (let j = 0; j < more; j++) for (const q of foot) if (!j || rnd() < .6) grow(q, 'down', rnd() < .15 ? 'bud' : 'small');
  }
  // 字底下牵一两根藤
  const vines = []; for (let i = 0; i < Math.max(1, Math.round(foot.length / 4)) && foot.length > 2; i++) { const a = Math.floor(rnd() * (foot.length - 2)), A = edge(foot[a], 'down', r(.3, .7)), b = foot[Math.min(foot.length - 1, a + 2)], B = edge(b, 'down', r(.3, .7)); if (!A || !B || A[1] < foot[0].y + foot[0].z * .8 || B[1] < foot[0].y + foot[0].z * .8) continue; const deep = size * r(.42, .7); vines.push({ p: [A[0], A[1], A[0] + size * r(-.2, .15), A[1] + deep, B[0] - size * r(.1, .5), B[1] + deep, B[0], B[1]], born: b.born + .4, time: 1.9, phase: r(0, 6), wind: 0, speed: 0, w: Math.max(1.2, size * .015), leaves: [.24, .5, .77].map((t, j) => ({ t, hand: j % 2 ? 1 : -1, part: pick(LEAVES), z: size * r(.3, .46), open: r(.6, 1), wet: r(0, 1) })), vine: true }); }
  const all = [...vines, ...plants], g = cv.getContext('2d'), grain = g.createPattern(paper(ink, rnd), 'repeat'); let px = null, py = 0, prev = null;
  const put = (part, x, y, z, turn, flip, alpha, wet, base) => { const f = z / part.big; g.save(); g.translate(x, y); g.rotate(turn - (flip ? Math.PI - part.turn : part.turn)); g.scale(flip ? -f : f, f); const lay = (c, a) => { if (a > .02) { g.globalAlpha = a * alpha; g.drawImage(c, part.x, part.y, part.w, part.h, -part.cx, -part.cy, part.w, part.h); } }; lay(BASE, base); lay(WASH, Math.min(1, wet * 2.2)); lay(LINE, Math.min(1, (1 - wet) * 1.35) * .96); g.restore(); };
  // 蝴蝶：从外面飞来，落在花上；鼠标靠近就惊飞，转一圈再找一朵落下
  const flies = Array.from({ length: clamp(Math.round(plants.length * .42), 4, 13) }, (_, i) => { const left = rnd() < .5; return { x: left ? -40 : W + 40, y: r(.05, .6) * H, vx: 0, vy: 0, wake: 2.1 + i * .16 + r(0, .5), kind: rnd() < .8 ? FLY[0] : FLY[1], sit: pick(SIT), z: size * r(.56, .82), phase: r(0, 6.3), seat: null, on: false, open: rnd() < .5, rest: r(4, 14), wet: r(.1, .9), way: 0, dir: rnd() < .5 }; });
  const seatOf = (f, t) => { const free = plants.filter((o) => o.now && !o.droop && way(o.p, 1) < -.3 && way(o.p, 1) > -2.85 && !flies.some((q) => q !== f && q.seat === o)); return free.length ? free.reduce((a, o) => { const v = Math.hypot(o.now[0] - f.x, o.now[1] - f.y) * (.6 + .8 * Math.abs(Math.sin(o.phase * 7 + t))); return v < a[1] ? [o, v] : a; }, [null, 1e9])[0] : null; };
  // 落脚点：照花的真实轮廓，找最靠上、又离花心不远的那一点，脚略踩进花瓣里
  const angle = (o) => way(o.p, 1) + Math.PI + o.tilt + o.wind * .5 - (o.flip ? Math.PI - o.part.turn : o.part.turn), turned = (o, a, x, y) => { const f = o.R * 2 / o.part.big, X = (o.flip ? -x : x) * f, Y = y * f; return [X * Math.cos(a) - Y * Math.sin(a), X * Math.sin(a) + Y * Math.cos(a)]; };
  const perch = (o) => { const q = o.part, a = angle(o), pts = []; for (let y = 0; y < q.h; y += 3) for (let x = 0; x < q.w; x += 3) if (raw[((q.y + y) * SW + q.x + x) * 4 + 2] > 150) pts.push([x - q.cx, y - q.cy, ...turned(o, a, x - q.cx, y - q.cy)]); if (!pts.length) return [0, 0]; const mid = pts.reduce((m, v) => m + v[2], 0) / pts.length, best = pts.reduce((b, v) => (v[3] + Math.abs(v[2] - mid) * .55 < b[3] + Math.abs(b[2] - mid) * .55 ? v : b)); return [best[0], best[1]]; };
  const spot = (o, f) => { o.perch ??= perch(o); const d = turned(o, angle(o), ...o.perch); return [o.now[0] + d[0], o.now[1] + d[1] + (f.open ? 0 : size * .035)]; };
  function flutter(t, dt, out, mx, my) {
    for (const f of flies) {
      if (t < f.wake) continue; const scare = Math.hypot(f.x - mx, f.y - my) < size * 1.25 && mx > -900;
      if (f.on && (scare || out > 0 || t > f.gone || !f.seat?.now)) { f.on = false; f.seat = null; const a = scare ? Math.atan2(f.y - my, f.x - mx) : r(-2.6, -.5); f.vx = Math.cos(a) * size * 3; f.vy = Math.sin(a) * size * 2.4 - size * 2.6; f.free = t + r(1.1, 2.4); f.aim = [clamp(f.x + r(-3, 3) * size, 40, W - 40), r(.05, .3) * H]; }
      if (!f.on) {
        if (!f.seat && t > (f.free ?? 0) && !out) f.seat = seatOf(f, t); if (f.seat && !f.seat.now) f.seat = null; const to = out > 0 ? [f.x + (f.dir ? 300 : -300), -200] : f.seat ? spot(f.seat, f) : f.aim ?? [W / 2, H * .2], dx = to[0] - f.x, dy = to[1] - f.y, far = Math.hypot(dx, dy), pace = size * (out > 0 ? 8 : 3.1) * clamp(far / (size * 1.1), .22, 1);
        const calm = clamp(far / size, 0, 1), w = [Math.sin(t * 3.1 + f.phase) + Math.sin(t * 5.3 + f.phase * 2) * .6, Math.sin(t * 4.3 + f.phase * 3) + Math.cos(t * 7.1 + f.phase) * .5]; f.vx += ((dx / (far || 1)) * pace + w[0] * size * 1.3 * calm - f.vx) * clamp(dt * 3.4); f.vy += ((dy / (far || 1)) * pace + w[1] * size * 1.5 * calm - f.vy) * clamp(dt * 3.4); f.x += f.vx * dt; f.y += f.vy * dt;
        if (scare) { f.vx += (f.x - mx) * dt * 9; f.vy += (f.y - my) * dt * 9; if (f.seat) { f.seat = null; f.free = t + 1; f.aim = [clamp(f.x + (f.x - mx) * 3, 40, W - 40), r(.05, .25) * H]; } }
        if (f.seat && far < size * .1 && !out) { f.on = true; f.gone = t + f.rest; f.rest = r(5, 14); }
      } else [f.x, f.y] = spot(f.seat, f);
      const a = 1 - clamp(out * 1.3 - .3); if (a <= 0) continue; g.save(); g.translate(f.x, f.y);
      if (f.on && !f.open) { const q = f.z * .8 / f.sit.big; g.rotate(Math.sin(t * .8 + f.phase) * .06); g.scale((f.dir ? -1 : 1) * q * (.93 + .07 * Math.sin(t * 1.7 + f.phase)), q); wings(f.sit, 0, f.sit.w, a, f.wet); }
      else { const v = Math.hypot(f.vx, f.vy), lean = f.on ? .35 * (f.dir ? 1 : -1) : clamp(f.vx / (size * 3), -1, 1) * .9; f.way += (lean - f.way) * clamp(dt * 6); g.rotate(f.way); const beat = f.on ? .62 + .38 * Math.sin(t * 1.9 + f.phase) : Math.abs(Math.cos(t * (v > size ? 17 : 13) + f.phase * 5)) * .88 + .12, q = f.z / f.kind.big, m = f.kind.cx; for (const h of [0, 1]) { g.save(); g.scale(q * beat, q); wings(f.kind, h ? m : 0, h ? f.kind.w - m : m, a, f.wet); g.restore(); } }
      g.restore();
    }
    g.globalAlpha = 1;
  }
  const wings = (p, x, w, a, wet) => { for (const [c, v] of [[BASE, 1], [WASH, Math.min(.8, wet)], [LINE, 1 - wet * .45]]) { g.globalAlpha = a * v; g.drawImage(c, p.x + x, p.y, w, p.h, x - p.cx, -p.cy, w, p.h); } };
  return { count: plants.length, flies, heads: () => plants.map((o) => o.p), draw(t, out, mx, my) {
    const dt = clamp(prev == null ? .016 : t - prev, 0, .05), back = 1 - ease(out * 1.1), vx = px == null || mx < -900 ? 0 : clamp((mx - px) * 1.1, -40, 40); prev = t; px = mx < -900 ? null : mx; py = my;
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H); g.globalAlpha = 1 - clamp(out * 1.2); g.fillStyle = grain; g.fillRect(0, 0, W, H); g.globalAlpha = 1; g.strokeStyle = rgb; g.lineCap = 'round';
    for (const o of plants) if (o.blot) { const e = ease((t - o.born - o.time * .45) / 2.6) * back, z = o.R * 4.6 * mix(.3, 1, e); if (e > 0) { g.globalAlpha = o.blot * Math.min(1, e * 1.4); g.save(); g.translate(o.p[6], o.p[7]); g.rotate(o.phase); g.drawImage(blot, -z / 2, -z / 2, z, z); g.restore(); } } g.globalAlpha = 1;
    for (const o of all) {
      const u = clamp((t - o.born) / o.time) * back; if (u <= 0) continue; const c = o.p, near = Math.exp(-((c[6] - mx) ** 2 + (c[7] - my) ** 2) / (size * size * 1.7)); o.speed += (-o.wind * 34 - o.speed * 3.4 + near * vx * .55 + Math.sin(t * .9 + o.phase) * .05) * dt; o.wind = clamp(o.wind + o.speed * dt, -.5, .5);
      const L = Math.hypot(c[6] - c[0], c[7] - c[1]), d = o.wind * L + Math.sin(t * 1.3 + o.phase) * L * .012, p = o.vine ? [c[0], c[1], c[2] + d, c[3], c[4] + d, c[5], c[6], c[7]] : [c[0], c[1], c[2], c[3], c[4] + d * .6, c[5], c[6] + d, c[7] + Math.abs(d) * .12], stem = ease(u / .82), N = 30;
      for (let i = 1, A = [p[0], p[1]]; i <= N; i++) { const e = i / N * stem, B = at(p, e); g.lineWidth = o.w * (1.3 - .55 * e + .28 * Math.sin(e * 9 + o.phase * 3) * Math.sin(e * 23 + o.phase)); g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.stroke(); A = B; }
      for (const f of o.leaves) { const z = bloom((stem - f.t) * 3.2); if (stem <= f.t) continue; const [x, y] = at(p, f.t), a = way(p, f.t) + f.hand * f.open + o.wind * .8; put(f.part, x, y, f.z * Math.max(.02, z), a + Math.PI, f.hand > 0, .92, f.wet, .5); }
      if (!o.vine && u > .5) { const e = clamp((u - .5) / .5), [x, y] = at(p, stem), z = mix(.18, 1, bloom(e)); o.now = e > .6 && back > .9 ? [x, y] : null; put(o.part, x, y, o.R * 2 * z, way(p, Math.max(.02, stem)) + Math.PI + o.tilt + o.wind * .5, o.flip, clamp(e * 4), o.wet, 1); }
    }
    print(g, G, k, t, back); flutter(t, dt, out, mx, my);
  } };
}
