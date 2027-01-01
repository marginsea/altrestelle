// 自由摆：每个人、谈话、按钮、白纸，都能从格子里拖出来，放在书上的任何地方，拉大拉小。
// 位置按“离边多近”记成比例，窗口变了大小，靠右下角的还在右下角
const GAP = 10, SNAP = 9, $read = () => document.querySelector('#read');
// 顶栏下边在哪。同时开着几份 PDF 时上面多一条标签，书整块往下让，这里也跟着让
export const topOf = () => 46 + ($read()?.offsetTop || 0);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const lim = (n, a, b) => Math.min(Math.max(a, b), Math.max(a, n)), part = (n, room) => room > 0 ? lim(n / room, 0, 1) : 0;
const least = (k) => k.startsWith('seat:') ? [84, 63] : k === 'sheet' ? [320, 0] : k === 'ctl' ? [236, 0] : [200, 150];
const own = (k) => k === 'ctl' || k === 'sheet' || k === 'pens'; // 这几样高矮由内容定

export class Free {
  // hooks: tools(名字) 悬停时那几个小按钮，changed() 挪过了，home() 格子在哪（拖回去就收回去），back(名字)，out(名字, 屏幕上的 x, y) 拖出窗口了
  constructor(layer, hooks) { this.el = layer; this.h = hooks; this.at = {}; this.on = new Map(); this.top = 1; addEventListener('resize', () => this.place()); const r = $read(); if (r) new ResizeObserver(() => { this.place(); hooks.moved?.(); }).observe(r); }
  get size() { return [innerWidth, innerHeight]; }
  has(k) { return !!this.at[k]; }
  set(at) { this.at = Object.fromEntries(Object.entries(at ?? {}).filter(([, r]) => r && [r.x, r.y, r.w].every(Number.isFinite)).map(([k, r]) => [k, { x: r.x, y: r.y, w: r.w, h: Number.isFinite(r.h) ? r.h : 0, ...(r.round ? { round: true } : {}) }])); }
  // 放到屏幕上这一块（像素）
  put(k, { x, y, w, h }, more = {}) { const [W, H] = this.size; this.at[k] = { ...this.at[k], w: Math.round(w), h: Math.round(h), x: part(x, W - w), y: part(y - topOf(), H - topOf() - h), ...more }; this.place(k); }
  rect(k) { const r = this.at[k], [W, H] = this.size, e = this.on.get(k); if (!r) return null; const [a, b] = least(k), w = lim(r.w, a, W - 2 * GAP), h = own(k) ? e?.offsetHeight || r.h || 90 : lim(r.h, b, H - topOf() - GAP); if (k === 'pens') { const q = e?.offsetWidth || 560; return { x: r.x * (W - q), y: topOf() + r.y * (H - topOf() - h), w: q, h }; } return { x: r.x * (W - w), y: topOf() + r.y * (H - topOf() - h), w, h }; }
  // 把这一块装进它的框里
  mount(k, kid) {
    let e = this.on.get(k); if (!e) { e = make('div', { className: 'cfp cf-' + k.split(':')[0] }); e.dataset.k = k; for (const s of ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se']) if (k !== 'pens' && !(own(k) && /[ns]/.test(s) && s.length === 1)) { const g = make('i', { className: 'cfg ' + s }); g.onpointerdown = (d) => this.size1(d, k, s); e.append(g); } const bar = make('div', { className: 'cfbar' }); e.append(bar); e._bar = bar; e.addEventListener('pointerdown', (d) => { this.lift(k); if (!d.button && !d.target.closest(k.startsWith('seat:') ? '.cfbar, .cfg' : 'button, input, textarea, canvas.on, p, .cfbar, .cfg')) this.drag(d, k, !!d.target.closest('.nm')); }); this.on.set(k, e); this.el.append(e); e.style.zIndex = ++this.top; if (own(k)) (e._ro = new ResizeObserver(() => this.place(k))).observe(e); e.classList.add('fresh'); setTimeout(() => e.classList.remove('fresh'), 400); }
    if (kid.parentElement !== e) e.prepend(kid); e._bar.replaceChildren(...this.h.tools(k)); this.place(k); return e;
  }
  drop(k) { delete this.at[k]; this.hide(k); }
  hide(k) { const e = this.on.get(k); e?._ro?.disconnect(); e?.remove(); this.on.delete(k); }
  lift(k) { const e = this.on.get(k); if (e && +e.style.zIndex < this.top) e.style.zIndex = ++this.top; }
  place(only) { for (const [k, e] of this.on) { if (only && k !== only) continue; const r = this.rect(k); if (!r) continue; e.style.left = r.x + 'px'; e.style.top = r.y + 'px'; e.style.width = k === 'pens' ? 'max-content' : r.w + 'px'; e.style.height = own(k) ? 'auto' : r.h + 'px'; const round = !!this.at[k].round; if (e._r !== round) { e._r = round; e._bar.replaceChildren(...this.h.tools(k)); } e.classList.toggle('round', round); e.classList.toggle('under', r.y < topOf() + 34); e.classList.toggle('right', r.x + 190 > this.size[0]); if (own(k)) { const q = this.rect(k); e.style.top = q.y + 'px'; } } }
  // 找一块不压着别人的地方：先沿右边往下排，再往左
  spot(w, h) { const [W, H] = this.size, l = [...this.on.keys()].map((k) => this.rect(k)).filter(Boolean); for (let x = W - w - 24; x > 0; x -= w + GAP) for (let y = topOf() + 14; y + h < H - 14; y += 20) if (!l.some((r) => x < r.x + r.w + GAP && x + w + GAP > r.x && y < r.y + r.h + GAP && y + h + GAP > r.y)) return { x, y, w, h }; return { x: W - w - 40, y: H - h - 40, w, h }; }

  // 从格子里往外拖：挪出一点点才算拖，不然就是点
  pull(e, k, el) {
    if (e.button) return; const x = e.clientX, y = e.clientY, r = el.getBoundingClientRect(), stop = () => { removeEventListener('pointermove', go, true); removeEventListener('pointerup', stop, true); };
    const go = (m) => { if (m.pointerId !== e.pointerId || Math.hypot(m.clientX - x, m.clientY - y) < 7) return; stop(); this.put(k, { x: r.x, y: r.y, w: Math.max(r.width, least(k)[0]), h: k.startsWith('seat:') ? r.width * .75 : Math.min(r.height, 340) }); this.h.changed(k); this.drag({ clientX: x, clientY: y, pointerId: e.pointerId, preventDefault() {} }, k); };
    addEventListener('pointermove', go, true); addEventListener('pointerup', stop, true);
  }
  // 抓住以后的动静都由整层来收：书是另一张网页，鼠标到了它上面，消息就收不到了
  #hold(e, move, up) {
    e.preventDefault(); const { el } = this; el.classList.add('held'); document.body.classList.add('cutting'); try { el.setPointerCapture(e.pointerId); } catch { /* 手已经松了 */ }
    const m = (q) => { if (q.pointerId === e.pointerId) move(q); }, u = (q) => { if (q.pointerId !== e.pointerId) return; el.removeEventListener('pointermove', m); el.removeEventListener('pointerup', u); el.removeEventListener('pointercancel', u); el.classList.remove('held'); document.body.classList.remove('cutting'); up(q); };
    el.addEventListener('pointermove', m); el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u);
  }
  #lines(k) { const [W, H] = this.size, xs = [GAP, W / 2, W - GAP], ys = [topOf() + 4, H / 2, H - GAP]; for (const o of this.on.keys()) if (o !== k) { const r = this.rect(o); xs.push(r.x, r.x + r.w, r.x - GAP, r.x + r.w + GAP); ys.push(r.y, r.y + r.h, r.y - GAP, r.y + r.h + GAP); } return [xs, ys]; }
  // 按下没挪动就是点：点名字，或者连着点两下放大。整层接管以后，网页自己的单击双击就不来了，得在这里认
  #tap(k, name) { const t = performance.now(), two = this.tapped?.k === k && t - this.tapped.t < 400; this.tapped = two ? null : { k, t }; if (two) this.big(k); else if (name) this.h.tap?.(k); }
  drag(e, k, name) {
    let still = true; const r = this.rect(k), dx = e.clientX - r.x, dy = e.clientY - r.y, [xs, ys] = this.#lines(k), box = this.on.get(k); let far = false, home = null; this.lift(k); box?.classList.add('going');
    const snap = (v, size, l, mid) => { let best = v, d = SNAP; for (const q of l) for (const o of mid ? [0, size / 2, size] : [0, size]) if (Math.abs(v + o - q) < d) { d = Math.abs(v + o - q); best = q - o; } return best; };
    this.#hold(e, (m) => {
      if (still && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 4) return; still = false; const [W, H] = this.size, h = this.rect(k).h; let x = m.clientX - dx, y = m.clientY - dy; if (!m.altKey) { x = snap(x, r.w, xs, true); y = snap(y, h, ys, true); } x = lim(x, 0, W - r.w); y = lim(y, topOf(), H - h); this.at[k].x = part(x, W - r.w); this.at[k].y = part(y - topOf(), H - topOf() - h); this.place(k);
      far = m.clientX < -30 || m.clientY < -30 || m.clientX > W + 30 || m.clientY > H + 30; const b = this.h.home(k); home = b && m.clientX > b.left && m.clientX < b.right && m.clientY > b.top && m.clientY < b.bottom; this.el.classList.toggle('home', !!home); this.on.get(k)?.classList.toggle('far', far && k.startsWith('seat:'));
    }, (u) => { box?.classList.remove('going'); this.el.classList.remove('home'); this.on.get(k)?.classList.remove('far', 'going'); if (still) { if (u.type === 'pointerup' && k.startsWith('seat:')) this.#tap(k, name); } else if (u.type === 'pointerup' && home) this.h.back(k); else if (u.type === 'pointerup' && far && k.startsWith('seat:')) this.h.out(k, u.screenX - dx, u.screenY - dy); else this.h.changed(k, true); });
  }
  size1(e, k, side) {
    if (e.button) return; e.stopPropagation(); this.lift(k); const r = this.rect(k), [a, b] = least(k), round = this.at[k].round; this.#hold(e, (m) => {
      const [W, H] = this.size; let { x, y, w, h } = r; const dx = m.clientX - e.clientX, dy = m.clientY - e.clientY;
      if (side.includes('e')) w = lim(r.w + dx, a, W - r.x); if (side.includes('w')) { w = lim(r.w - dx, a, r.x + r.w); x = r.x + r.w - w; } if (!own(k)) { if (side.includes('s')) h = lim(r.h + dy, b, H - r.y); if (side.includes('n')) { h = lim(r.h - dy, b, r.y + r.h - topOf()); y = r.y + r.h - h; } }
      // 圆的保持圆；按住 ⇧ 保持原来的比例
      if (round) { const s = side.length === 1 && /[ns]/.test(side) ? h : w; if (side.includes('w')) x = r.x + r.w - s; if (side.includes('n')) y = r.y + r.h - s; w = h = s; } else if (m.shiftKey && !own(k)) { h = w * r.h / r.w; if (side.includes('n')) y = r.y + r.h - h; }
      this.put(k, { x, y, w, h });
    }, () => this.h.changed(k, true));
  }
  // 圆的、方的来回换；放大到中间、再缩回去
  turn(k) { const r = this.rect(k); if (this.at[k].round) this.put(k, { ...r, h: r.w * .75 }, { round: false }); else { const s = Math.min(r.w, Math.max(r.h, 84)); this.put(k, { x: r.x + (r.w - s) / 2, y: r.y + (r.h - s) / 2, w: s, h: s }, { round: true }); } this.h.changed(k, true); }
  big(k) { const [W, H] = this.size, e = this.on.get(k); e?.classList.add('glide'); setTimeout(() => e?.classList.remove('glide'), 420); if (this.was?.k === k) { this.at[k] = this.was.r; this.was = null; this.place(k); } else { this.was = { k, r: { ...this.at[k] } }; const q = this.rect(k).h / this.rect(k).w, w = Math.min(W * .62, (H - topOf()) * .72 / q), h = w * q; this.put(k, { x: (W - w) / 2, y: topOf() + (H - topOf() - h) / 2, w, h }); } this.lift(k); this.h.changed(k, true); }
}
// 现成的摆法。每个都是一张“谁在哪”的表，拿到手随便再挪
export const WAYS = {
  靠在一边: () => ({}),
  横在下面: () => ({ low: true }),
  散开: (ids, W, H) => { const w = Math.min(190, W * .17), h = w * .75, o = {}; ids.forEach((id, i) => { const n = Math.max(1, Math.floor((H - topOf() - 204) / (h + 12))); o['seat:' + id] = { x: W - 22 - w - Math.floor(i / n) * (w + 12), y: topOf() + 18 + i % n * (h + 12), w, h }; }); o.ctl = { x: W - 22 - 346, y: H - 98, w: 346, h: 78 }; o.talk = { x: 22, y: H - 262, w: 290, h: 240 }; return o; },
  只留人: (ids, W, H) => { const w = Math.min(132, (W - 60) / ids.length - 10), o = {}; ids.forEach((id, i) => { o['seat:' + id] = { x: W - 12 - (ids.length - i) * (w + 10), y: H - w - 22, w, h: w, round: true }; }); o.off = ['ctl', 'talk']; return o; },
  摊开白纸: (ids, W, H) => { const w = Math.min(170, W * .15), h = w * .75, s = Math.min(W - w - 70, (H - topOf() - 164) / .75), o = { sheet: { x: 22, y: topOf() + 14, w: s, h: s * .75 + 36 } }; ids.forEach((id, i) => { o['seat:' + id] = { x: W - 22 - w, y: topOf() + 14 + i * (h + 10), w, h }; }); o.ctl = { x: W - 22 - 260, y: H - 196, w: 260, h: 104 }; o.off = ['talk']; return o; },
};
export function mini(way) { const e = make('span', { className: 'mini cfmini' }), ids = ['a', 'b', 'c'], W = 1200, H = 800, at = typeof way === 'function' ? Object.fromEntries(Object.entries(way(ids, W, H)).map(([k, r]) => [k, r])) : way; const add = (cls, x, y, w, h) => { const i = make('i', { className: 'm-' + cls }); i.style.cssText = `left:${x * 60}px;top:${y * 42}px;width:${Math.max(3, w * 60)}px;height:${Math.max(3, h * 42)}px`; e.append(i); };
  const l = Object.entries(at).filter(([k]) => k !== 'off'); if (at.low) { add('book', 0, 0, 1, .68); for (const i of [0, 1, 2]) add('seat', .02 + i * .15, .74, .12, .2); add('talk', .52, .74, .46, .24); return e; } if (!l.some(([k]) => k !== 'sheet')) { add('book', 0, 0, .72, 1); for (const i of [0, 1]) add('seat', .76 + i * .12, .06, .1, .14); add('talk', .76, .28, .22, .7); return e; } add('book', 0, 0, 1, 1);
  for (const [k, r] of l) add(k.split(':')[0] + (r.round ? ' round' : ''), typeof way === 'function' ? r.x / W : r.x * (1 - r.w / W), typeof way === 'function' ? r.y / H : r.y * (1 - (r.h || 90) / H), r.w / W, (r.h || 90) / H); return e; }
