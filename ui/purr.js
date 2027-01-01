// 小黑猫：Purrsor 的猫（vendor/purrsor，MIT），跟着阅读器里的鼠标跑。听鼠标、让开正文沿用 kitty.js 那一套
import { Cat, Painter, PlayDetector, drawEffects, effectBounds, hasEffect } from '/vendor/purrsor/cat.js';
import { Kitty } from './kitty.js';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export class Purr extends Kitty {
  constructor(size = 1) {
    super([]); this.zoom = size; this.el = document.createElement('div'); this.el.className = 'purr'; this.el.popover = 'manual'; this.el.setAttribute('aria-hidden', 'true');
    this.board = document.createElement('canvas'); this.fuss = document.createElement('canvas'); this.el.append(this.board, this.fuss);
    this.painter = new Painter(this.board); this.plays = new PlayDetector(); this.cat = new Cat([-300, -300]); this.cat.size = size;
  }
  static async make() { const p = new Purr(); await p.painter.ready(); return p; }
  start() { if (this.to.x > -100) this.cat.jump([this.to.x, this.to.y]); }
  first(x, y) { this.cat.jump([x - 70, y + 30]); this.goal2 = [x, y]; }
  moving(x, y) { const play = this.plays.moved([x, y], performance.now() / 1000); if (play) this.cat.handle(play); }
  press(e) { this.cat.isOverText = this.text; this.cat.handle('press', ['left', 'both', 'right'][e.button] ?? 'left'); }
  release() { this.cat.handle('release'); }
  scroll() { this.cat.handle('scroll'); }
  loading(on) { if (!this.on) return; this.cat.handle('loading', on); this.wake(); }
  step(dt) {
    const t = this.t += dt, { cat } = this, real = [this.to.x, this.to.y]; if (real[0] < -100) return;
    // 停在正文上久了：换一个假的鼠标慢慢挪到页脚，猫就跟着走过去睡
    const rest = this.text && t - this.moved > 4 && this.down == null, goal = rest ? [Math.max(60, Math.min(innerWidth - 60, real[0])), innerHeight - 14] : real;
    if (rest) { const p = this.goal2 ?? real, d = [goal[0] - p[0], goal[1] - p[1]], n = Math.hypot(...d), s = Math.min(n, 260 * dt); this.goal2 = n < .5 ? goal : [p[0] + d[0] / n * s, p[1] + d[1] / n * s]; } else this.goal2 = real;
    cat.calm = still(); cat.pointerWidth = this.hand ? 8 : 6.5; cat.isOverText = this.text; cat.size = this.zoom; cat.yard = { min: [0, 0], max: [innerWidth, innerHeight] };
    cat.shrink = ['#pop', '#look'].some((q) => document.querySelector(q)?.hidden === false) ? .6 : 1; // 开着小菜单时缩小一点，别挡
    cat.step(dt, this.goal2); cat.takeCues(); this.x = cat.position[0]; this.y = cat.position[1]; this.state = cat.clip; this.slow = cat.isAsleep;
  }
  draw() {
    this.top(); if (this.to.x < -100) return; const { cat, board, fuss } = this, s = cat.scale, g = cat.position, k = Math.min(3, Math.max(1, devicePixelRatio || 1));
    const fit = (c, w, h) => { if (c.width >= w && c.height >= h && c.k === k) return; const same = c.k === k; c.width = same ? Math.max(w, c.width) : w; c.height = same ? Math.max(h, c.height) : h; c.k = k; c.style.width = c.width / k + 'px'; c.style.height = c.height / k + 'px'; };
    // 画布落在整像素上，零头留给画的时候补，慢慢走也不抖
    const put = (c, x, y) => { const l = Math.floor((g[0] + x) * k), t = Math.floor((g[1] + y) * k); c.style.transform = `translate(${l / k}px, ${t / k}px)`; return [g[0] * k - l, g[1] * k - t]; };
    const { box, frame, clip, progress } = cat, w = Math.ceil(box.width * s * k) + 2, h = Math.ceil(box.height * s * k) + 2; fit(board, w, h);
    this.painter.draw(frame, s * k, put(board, box.x * s, box.y * s), [0, 0, Math.min(w, board.width), Math.min(h, board.height)]);
    const more = hasEffect(clip, progress); fuss.style.visibility = more ? 'visible' : 'hidden'; if (!more) return;
    const [ex, ey, ew, eh] = effectBounds(clip), c = fuss.getContext('2d'); fit(fuss, Math.ceil(ew * s * k) + 2, Math.ceil(eh * s * k) + 2); const o = put(fuss, ex * s, ey * s);
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, fuss.width, fuss.height); c.setTransform(s * k, 0, 0, s * k, ...o); drawEffects(c, clip, progress, frame, { area: [-g[0] / s, -g[1] / s, (innerWidth - g[0]) / s, (innerHeight - g[1]) / s] });
  }
}
