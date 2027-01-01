// 动态都从这里走：系统开了“减弱动态效果”就全部不动
const still = matchMedia('(prefers-reduced-motion: reduce)');
export const EASE = 'cubic-bezier(.2, .8, .3, 1)';
export const move = (el, frames, ms = 320, o = {}) => still.matches || !el?.isConnected ? null : el.animate(frames, { duration: ms, easing: EASE, ...o });
// 等它动完；窗口藏起来时动画可能不走，到点也算完
export const settled = (a, ms) => a ? Promise.race([a.finished.catch(() => {}), new Promise((r) => setTimeout(r, ms + 120))]) : Promise.resolve();
export const flyFrom = (el, from, ms) => { const to = el.getBoundingClientRect(); if (!from || !to.width) return null; return move(el, [{ transformOrigin: '0 0', transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.width / to.width})` }, { transformOrigin: '0 0', transform: 'none' }], ms); };

// 卡片跟着指针微微侧过去，光也跟着走
export function tilt(root) {
  let on = null;
  const off = () => { if (on) for (const k of ['--rx', '--ry', '--dx', '--dy']) on.style.removeProperty(k); on = null; };
  root.addEventListener('pointermove', (e) => {
    const c = e.target.closest?.('.slip > .card'); if (c !== on) off();
    if (!c || still.matches || e.buttons || c.contains(document.activeElement)) return; on = c;
    const r = c.parentElement.getBoundingClientRect(), x = Math.min(1, Math.max(0, (e.clientX - r.x) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.y) / c.offsetHeight)), s = c.style;
    s.setProperty('--ry', (x - .5) * 7 + 'deg'); s.setProperty('--rx', (.5 - y) * 5 + 'deg'); s.setProperty('--dx', (.5 - x) * 3 + '%'); s.setProperty('--dy', (.5 - y) * 3 + '%'); s.setProperty('--mx', x * 100 + '%'); s.setProperty('--my', y * 100 + '%');
  });
  root.addEventListener('pointerleave', off);
}

// 撕掉：沿一道毛边分成两半，各自落下去
export function rip(slip, host) {
  const card = slip.querySelector('.card'), r = card.getBoundingClientRect(); if (still.matches || !r.width) return;
  const edge = Array.from({ length: 15 }, (_, i) => [50 + (i % 2 ? 1 : -1) * (1 + Math.random() * 2.4) + (i - 7) * .7, i / 14 * 100]), at = (l) => l.map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(', ');
  for (const [k, shape] of [[-1, `polygon(-10% -10%, ${at([[edge[0][0], -10], ...edge, [edge.at(-1)[0], 110]])}, -10% 110%)`], [1, `polygon(110% -10%, ${at([[edge[0][0], -10], ...edge, [edge.at(-1)[0], 110]])}, 110% 110%)`]]) {
    const g = document.createElement('div'); g.className = 'slip ghost ' + [...slip.classList].filter((c) => c === 'big').join(' '); g.inert = true; g.append(card.cloneNode(true));
    for (const [sel, k] of [['.art', 'height'], ['.face', 'minHeight']]) { const a = card.querySelector(sel); if (a) g.querySelector(sel).style[k] = getComputedStyle(a)[k]; } // 换了地方，高度照原样
    g.style.cssText = `position:fixed;left:${r.x}px;top:${r.y}px;width:${r.width}px;margin:0;z-index:25;pointer-events:none;animation:none;clip-path:${shape}`; host.append(g);
    move(g, [{ transform: 'none', opacity: 1 }, { transform: `translate(${k * 12}px, 4px) rotate(${k * 2.5}deg)`, opacity: 1, offset: .28 }, { transform: `translate(${k * 70}px, ${innerHeight * .34}px) rotate(${k * 15}deg)`, opacity: 0 }], 680, { easing: 'cubic-bezier(.5, .1, .8, .6)', fill: 'forwards' });
    setTimeout(() => g.remove(), 720);
  }
}
// 有一张走了，旁边的滑过来补上，不是跳过来
export function reflow(items, change) {
  const seen = items.filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > -200 && r.top < innerHeight + 200; }), was = seen.map((e) => e.getBoundingClientRect());
  change();
  seen.forEach((e, i) => { if (!e.isConnected) return; const r = e.getBoundingClientRect(), dx = was[i].x - r.x, dy = was[i].y - r.y; if (dx || dy) move(e, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], 460); });
}
