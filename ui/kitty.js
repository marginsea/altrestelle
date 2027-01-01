// 小黑猫：跟在鼠标后面走。图是人画的，放在 ui/art/kitty/ 里，画几张用几张；这里只管它什么时候做什么、走到哪
const BASE = .9; // 脚底在画布从上往下九成的地方，和空白稿上的线一样
const HAND = 'button, a, select, label, summary, [role=button], .card, .mn, .cover, x-gloss, input[type=range], input[type=checkbox]', TEXT = 'p, li, blockquote, dd, td, h1, h2, h3, h4, textarea, input, [contenteditable=true], .textLayer span';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export class Kitty {
  // 鼠标是一个小圆点，点在哪就是哪；猫在旁边陪着，不挡点、不接事件
  constructor(names, size = 92) {
    this.pics = Object.fromEntries(names.map((n) => { const i = new Image(); i.src = '/ui/art/kitty/' + encodeURIComponent(n) + '.png'; return [n, i]; })); this.size = size; this.x = this.y = -200; this.d = this.face = 1; this.to = { x: -200, y: -200 }; this.ph = 0; this.t = 0; this.moved = 0; this.seen = new WeakSet(); this.turns = []; this.spin = 0; this.mode = 'sit';
    this.el = Object.assign(document.createElement('canvas'), { className: 'kitty' }); this.el.setAttribute('aria-hidden', 'true'); this.el.popover = 'manual';
  }
  set(on) {
    if (on === !!this.on) return; this.on = on;
    if (on) { const k = this.k = Math.min(3, devicePixelRatio || 1); if (this.el.getContext) this.el.width = this.el.height = this.size * 2 * k; document.body.append(this.el); this.top(); this.at = performance.now(); this.moved = this.t; this.start?.(); this.go(); }
    else { cancelAnimationFrame(this.raf); clearTimeout(this.nap); this.raf = 0; if (this.el.isConnected) this.el.remove(); }
  }
  // 弹窗开着时，猫也要站到最上面一层
  top() { const d = [...document.querySelectorAll('dialog[open]')].at(-1) ?? null; if (this.el.matches(':popover-open') && d === this.over) return; this.over = d; try { this.el.hidePopover(); } catch { /* 本来就没开 */ } this.el.showPopover(); }
  // 书页在另一份文档里，每一份都听一下
  hear(doc) {
    if (!doc || this.seen.has(doc)) return; this.seen.add(doc);
    const at = (e) => { const f = doc === document ? null : doc.defaultView?.frameElement?.getBoundingClientRect(); return [e.clientX + (f?.x ?? 0), e.clientY + (f?.y ?? 0)]; }, o = { passive: true, capture: true };
    doc.addEventListener('pointermove', (e) => { if (this.on) this.move(...at(e), e.target, doc !== document); }, o);
    doc.addEventListener('pointerdown', (e) => { if (!this.on) return; this.down = this.t; this.tap = this.t; this.from = [...at(e)]; this.press?.(e); this.wake(); }, o);
    for (const n of ['pointerup', 'pointercancel', 'dragend', 'blur']) doc.addEventListener(n, () => { this.down = null; this.drag = false; this.release?.(); }, o);
    doc.addEventListener('wheel', (e) => { if (!this.on || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 4) return; this.rolled = this.t; this.vr = Math.max(-16, Math.min(16, (e.deltaY || e.deltaX) * .25)); this.scroll?.(); this.wake(); }, o);
  }
  move(x, y, el, page) {
    const dx = x - this.to.x, dy = y - this.to.y; if (!dx && !dy) return; if (this.to.x < -100) { this.x = x - 60; this.y = y + 24; this.first?.(x, y); }
    this.to = { x, y }; this.moved = this.t; const hit = el?.closest?.(HAND); this.hand = !!hit; this.text = !hit && !!(page || el?.closest?.(TEXT)); this.moving?.(x, y); this.wake();
    // 来回晃得厉害就晕：一秒里横着掉头六次
    if (Math.abs(dx) > 6 && Math.sign(dx) !== this.was) { this.was = Math.sign(dx); this.turns.push(this.t); this.turns = this.turns.filter((t) => this.t - t < 1); if (this.turns.length > 6 && !this.down) { this.dizzy = this.t; this.turns = []; } }
    if (this.down != null && Math.hypot(x - this.from[0], y - this.from[1]) > 6) this.drag = true;
  }
  wake() { if (!this.on) return; if (this.slow) { this.slow = false; clearTimeout(this.nap); } if (!this.raf) { this.at = performance.now(); this.go(); } }
  go() { this.raf = requestAnimationFrame((now) => { this.raf = 0; if (!this.on) return; this.step(Math.min(.05, (now - this.at) / 1000)); this.at = now; this.draw(); if (document.hidden) return; this.slow ? this.nap = setTimeout(() => { this.at = performance.now() - 40; this.go(); }, 90) : this.go(); }); }
  // 走到哪：点的斜下方。停在书的正文上久了，就自己走到页脚去睡，不挡字
  goal(idle) {
    if (this.text && idle > 4 && !this.down) return { x: Math.max(50, Math.min(innerWidth - 50, this.to.x)), y: innerHeight - 6, rest: true };
    const s = this.x <= this.to.x ? -1 : 1, gap = this.drag ? 30 : 27; let x = this.to.x + s * gap, y = this.to.y + (this.drag ? 34 : 17); if (x < 30) x = this.to.x + gap; if (x > innerWidth - 30) x = this.to.x - gap; return { x, y: Math.max(52, Math.min(innerHeight - 4, y)) };
  }
  step(dt) {
    const t = this.t += dt, idle = t - this.moved, g = this.goal(idle), dx = g.x - this.x, dy = g.y - this.y, far = Math.hypot(dx, dy), calm = still();;
    const dizzy = this.dizzy != null && t - this.dizzy < 2.2, roll = this.rolled != null && t - this.rolled < .45;
    if (calm) { this.x = g.x; this.y = g.y; } else if (dizzy) { /* 晕着，走不动 */ }
    else if (this.drag) { const k = 1 - Math.exp(-dt * 20); this.x += dx * k; this.y += dy * k; }
    else if (far > (this.mode === 'go' ? 2 : 16)) { const v = Math.min(far * 7, g.rest ? 150 : 1500), s = Math.min(far, Math.max(70, v) * dt); this.x += dx / far * s; this.y += dy / far * s; this.ph += Math.min(s / 7, .55); this.v = s / dt; this.mode = 'go'; } else this.mode = 'sit';
    // 脸朝走的方向；站住了就朝着点
    const want = this.mode === 'go' && Math.abs(dx) > 8 ? Math.sign(dx) : Math.sign(this.to.x - this.x) || this.d; if (this.mode !== 'go' || Math.abs(dx) > 8) this.d = want; this.face += (this.d - this.face) * (1 - Math.exp(-dt * 16));
    const asleep = idle > (g.rest ? 6 : 12) && this.mode !== 'go' && !this.down, tap = this.tap != null && t - this.tap < .26 && !this.drag;
    this.spin = roll ? this.spin + this.vr * dt : 0; this.run = this.mode === 'go' && !calm && this.v > 260;
    this.state = dizzy ? 'dizzy' : roll ? 'roll' : this.drag ? 'hold' : tap ? 'tap' : this.mode === 'go' && !calm ? (this.run ? 'run' : 'walk') : asleep ? 'sleep' : this.hand ? 'eager' : 'sit';
    this.slow = asleep && idle > 14 || calm && idle > 1;
  }
  // 哪个动作用哪张图；没画的就用相近的，至少要有“坐”
  pic() { const step = Math.floor(this.ph / 1.6), take = (...l) => l.map((n) => this.pics[n]).find((i) => i?.naturalWidth), cycle = (n) => { const l = [1, 2, 3, 4].map((i) => this.pics[n + i]).filter((i) => i?.naturalWidth); return l.length ? l[step % l.length] : null; }; const sit = () => take('坐');
    return { run: () => cycle('跑') ?? cycle('走'), walk: () => cycle('走'), tap: () => take('拍', '抬爪'), hold: () => take('拖'), eager: () => take('抬爪'), sleep: () => take('睡'), roll: () => take('滚'), dizzy: () => take('晕') }[this.state]?.() ?? sit(); }
  draw() {
    this.top(); const S = this.size, c = this.el.getContext('2d'), k = this.k, i = this.pic(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.el.width, this.el.height); c.setTransform(k, 0, 0, k, S * k, S * 1.4 * k);
    if (i) { const go = this.state === 'walk' || this.state === 'run', b = still() ? 0 : Math.sin(this.t * (this.state === 'sleep' ? 1.9 : 2.6)) * .012; if (this.spin) { c.translate(0, -S * .4); c.rotate(this.spin); c.translate(0, S * .4); } c.scale(Math.abs(this.face) < .12 ? .12 * (Math.sign(this.face) || 1) : this.face, 1); c.scale(1 - (go ? 0 : b), 1 + (go ? 0 : b)); c.imageSmoothingQuality = 'high'; c.drawImage(i, -S / 2, -S * BASE + (go ? -Math.abs(Math.sin(this.ph)) * 1.5 : 0), S, S); }
    this.el.style.transform = `translate(${this.x - S}px, ${this.y - S * 1.4}px)`;
  }
}
