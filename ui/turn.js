// 翻页的样子：覆盖（旧的一页滑开）、掀页（从边上卷过去）。先把眼前这一页拍下来盖在上面，底下立刻换好，再把拍下来的那张拿走
// 滑动和直接不用这里：滑动是书自己滚过去的
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches, ease = (x) => x < .5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2, nap = (t) => new Promise((r) => setTimeout(r, t));
export class Turner {
  // host 书页那一格；hooks：shot(框) 拍下来的图；calm() 猫先躲一下，返回时再出来；top() 顶栏到哪为止，上面的不拍；flat() 页脚的字要不要盖掉
  constructor(host, hooks) { this.host = host; this.h = hooks; }
  stop() { cancelAnimationFrame(this.raf); this.el?.remove(); this.el = null; this.end?.(); this.end = null; }
  // go() 真的翻过去，翻动了返回 true。上一页还没翻完又翻，就不等它了
  async turn(way, dir, go) {
    if (this.busy || still()) { this.stop(); return go(); } this.busy = true;
    try {
      const q = this.host.getBoundingClientRect(), up = Math.max(q.top, this.h.top()), r = { left: q.left, top: up, width: q.width, height: q.bottom - up }, img = await this.#take(r).catch((e) => { console.warn('拍不下来', e?.message); return null; }); if (!img) return await go();
      const k = img.width / r.width, c = this.el = document.createElement('canvas'); c.className = 'turning'; c.width = img.width; c.height = img.height; c.setAttribute('aria-hidden', 'true'); c.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
      const old = new OffscreenCanvas(img.width, img.height), o = old.getContext('2d'); if (dir < 0) { o.translate(img.width, 0); o.scale(-1, 1); } o.drawImage(img, 0, 0); img.close(); const paper = getComputedStyle(this.host.closest('main') ?? this.host).getPropertyValue('--paper').trim() || '#fff'; if (this.h.flat()) { o.fillStyle = paper; o.fillRect(0, old.height - 52 * k, old.width, 52 * k); }
      const g = c.getContext('2d'), draw = (u) => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); if (dir < 0) { g.translate(c.width, 0); g.scale(-1, 1); } (way === 'curl' ? curl : cover)(g, old, u, k, paper); };
      draw(0); this.host.parentElement.append(c); const moved = await go(); if (!moved || this.el !== c) return this.stop(), moved;
      await this.#play(draw, way === 'curl' ? 560 : 340); this.stop(); return true;
    } finally { this.busy = false; }
  }
  async #take(r) { const back = this.h.calm(); try { if (back) await nap(34); const b = await this.h.shot({ x: r.left, y: r.top, width: r.width, height: r.height }); return b?.length ? await createImageBitmap(new Blob([b], { type: 'image/jpeg' })) : null; } finally { back?.(); } }
  #play(draw, ms) { return new Promise((done) => { this.end = done; let t0; const step = (t) => { t0 ??= t; const u = Math.min(1, (t - t0) / ms); if (u >= 1 || document.hidden) return done(); draw(ease(u)); this.raf = requestAnimationFrame(step); }; this.raf = requestAnimationFrame(step); }); }
}
const shade = (g, x0, x1, h, ...stops) => { if (Math.abs(x1 - x0) < 1) return; const l = g.createLinearGradient(x0, 0, x1, 0); stops.forEach(([at, a]) => l.addColorStop(at, `rgba(30,24,20,${a})`)); g.fillStyle = l; g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), h); };
// 都按往后翻画，往前翻时整个左右反过来
export function cover(g, old, u, k) { const { width: w, height: h } = old, x = w * u; g.drawImage(old, -x, 0); shade(g, w - x, w - x + 26 * k, h, [0, .2 * (1 - u * .5)], [1, 0]); }
export function curl(g, old, u, k, paper) {
  const { width: w, height: h } = old, f = w * (1 - u * 1.02), left = w - f; if (f > 0) g.drawImage(old, 0, 0, f, h, 0, 0, f, h); if (left < 1) return;
  const b = Math.min(left * .5, w * .24), x = f - b, room = Math.min(1, left / (60 * k));
  shade(g, f, f + 46 * k * room, h, [0, .22], [1, 0]); shade(g, x, x - 34 * k * room, h, [0, .16], [1, 0]);
  g.save(); g.beginPath(); g.rect(x, 0, b, h); g.clip(); g.fillStyle = paper; g.fillRect(x, 0, b, h); g.globalAlpha = .1; g.translate(f, 0); g.scale(-1, 1); g.drawImage(old, f > 0 ? f : 0, 0, b, h, 0, 0, b, h); g.restore(); // 背面透出一点字
  shade(g, x, f, h, [0, .02], [.35, 0], [.75, .06], [1, .2]);
}
