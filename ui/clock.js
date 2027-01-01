// 时间：页脚里一小条刻度和剩下的时间，鼠标过来才展开。不响、不弹窗，换一本书也接着走
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const two = (n) => String(n).padStart(2, '0');
export const fit = (n) => Math.max(5, Math.min(60, Math.round(Number(n) || 25)));
export class Clock {
  // hooks：book() 正在读的；mins() / keep(分钟) 上回定的时长；back() 把键盘还给书
  constructor(el, hooks) {
    this.el = el; this.h = hooks; this.state = 'off'; this.gone = 0; this.mins = 25; this.speed = 1;
    this.name = make('p', { className: 'ckbook' }); this.ticks = make('div', { className: 'ticks', tabIndex: 0 }); this.ticks.setAttribute('role', 'slider'); for (const [k, v] of [['aria-label', '读多久'], ['aria-valuemin', 5], ['aria-valuemax', 60]]) this.ticks.setAttribute(k, v);
    this.num = make('span', { className: 'cknum' }); this.acts = make('div', { className: 'ckacts' }); this.in = make('div', { className: 'ck' }, make('div', { className: 'ckmore' }, this.name), this.ticks, this.num, make('div', { className: 'ckmore' }, this.acts)); el.replaceChildren(this.in);
    const put = (x) => { const r = this.ticks.getBoundingClientRect(); this.set((x - r.left) / r.width * 60); }, t = this.ticks;
    t.onpointerdown = (e) => { if (this.state !== 'idle' || e.button) return; t.setPointerCapture(e.pointerId); put(e.clientX); t.onpointermove = (m) => put(m.clientX); }; t.onpointerup = t.onpointercancel = () => { t.onpointermove = null; };
    el.addEventListener('keydown', (e) => { e.stopPropagation(); const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d && e.target === t && this.state === 'idle') { e.preventDefault(); this.set(this.mins + d); } if (e.key === 'Escape') { if (this.state === 'idle') this.go('off'); this.leave(); } });
    el.addEventListener('pointerenter', () => this.title());
  }
  get on() { return this.state !== 'off'; }
  set(n) { const v = fit(n); if (v !== this.mins) { this.mins = v; this.h.keep(v); } this.draw(); }
  title() { const b = this.h.book(); this.name.replaceChildren(make('b', { textContent: b?.title ?? '' }), b?.author ?? ''); }
  leave() { if (this.el.contains(document.activeElement)) document.activeElement.blur(); this.h.back(); }
  // off 不开；idle 定时长；run 走着；rest 停着；done 读完了
  toggle() { this.go(this.on ? 'off' : 'idle'); }
  go(s) {
    if (s === 'idle') { this.mins = fit(this.h.mins()); this.gone = 0; } if (s === 'run' && this.state !== 'rest') this.gone = 0; const was = this.state; this.state = s; clearInterval(this.t); if (s === 'run') { this.last = Date.now(); this.t = setInterval(() => this.beat(), 250); }
    this.el.hidden = s === 'off'; this.el.className = s; this.title(); this.buttons(); this.draw(); if (was !== 'off' && s !== 'idle') this.leave();
  }
  // 隔了一分半都没走到，是电脑睡着了，那一段不算
  beat() { const n = Date.now(), d = n - this.last; this.last = n; if (d > 0 && d < 9e4) this.gone += d / 6e4 * this.speed; if (this.gone >= this.mins) { this.gone = this.mins; return this.go('done'); } this.draw(); }
  buttons() {
    const b = (t, s, c = '') => make('button', { textContent: t, className: c, onclick: () => this.go(s) });
    this.acts.replaceChildren(...{ off: [], idle: [b('开始', 'run', 'main'), b('收起', 'off')], run: [b('停一下', 'rest', 'main'), b('不读了', 'off')], rest: [b('接着读', 'run', 'main'), b('不读了', 'off')], done: [b('再读一段', 'run', 'main'), b('收起', 'off')] }[this.state]);
  }
  // 定的时候 60 根，走的时候一分钟一根，读过一根淡一根
  draw() {
    const s = this.state, idle = s === 'idle', n = idle ? 60 : this.mins, at = idle ? this.mins : Math.floor(this.gone), t = this.ticks; if (t.children.length !== n + 1) t.replaceChildren(...Array.from({ length: n + 1 }, (_, i) => make('i', { className: i % 5 ? '' : 'ckfive' })));
    [...t.children].forEach((e, i) => { e.classList.toggle('ckpast', idle ? i > this.mins : i < at || s === 'done'); e.classList.toggle('ckpin', s !== 'done' && i === at); });
    const l = Math.ceil((this.mins - this.gone) * 60 - 1e-6), small = (x) => make('small', { textContent: x }); this.num.replaceChildren(...(idle ? [String(this.mins), small('分钟')] : s === 'done' ? [small('读了'), String(this.mins), small('分钟')] : [`${two(Math.floor(l / 60))}:${two(l % 60)}`, ...(s === 'rest' ? [small('停着')] : [])]));
    t.tabIndex = idle ? 0 : -1; t.setAttribute('aria-valuenow', this.mins); t.setAttribute('aria-valuetext', `${this.mins} 分钟`);
  }
}
