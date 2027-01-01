// 并排：两份 PDF 在书页那一块里一左一右。点哪边，哪边就是正在读的；另一边自己滚、自己记停在哪
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), room = (b) => Math.max(0, b.scrollHeight - b.clientHeight);

export class Pair {
  // hooks: title(id)；look(el, id) 给这一半上纸色，回答是不是夜里；focus(第几半)；fold(第几半)；save(id) 停在哪马上存；kept() 宽窄或一起翻变了，存下来；count() 从一份变两份、或两份变一份
  constructor(host, root, h) {
    this.host = host; this.root = root; this.h = h; this.halves = []; this.i = 0; this.p = .5; this.sync = false;
    const c = this.line = make('div', { className: 'pairline', title: '拖动改宽窄，点两下对半分' }); c.setAttribute('role', 'separator'); c.setAttribute('aria-orientation', 'vertical');
    c.onpointerdown = (d) => { if (d.button) return; d.preventDefault(); d.stopPropagation(); c.setPointerCapture(d.pointerId); document.body.classList.add('cutting'); let moved = false; c.onpointermove = (m) => { const r = host.getBoundingClientRect(); moved = true; this.p = clamp((m.clientX - r.left) / r.width, .26, .74); this.draw(true); }; c.onpointerup = c.onpointercancel = () => { c.onpointermove = c.onpointerup = c.onpointercancel = null; document.body.classList.remove('cutting'); if (moved) { this.draw(); h.kept(); } }; };
    c.ondblclick = () => { this.p = .5; this.draw(); h.kept(); };
    // 先把那一半换成正在读的，再轮到选字、画线
    host.addEventListener('pointerdown', (e) => { if (!this.on || c.contains(e.target)) return; const k = this.halves.findIndex((o) => o.reader?.box.contains(e.target) || o.foot?.contains(e.target)); if (k >= 0 && k !== this.i && !e.target.closest('.pfoot button')) h.focus(k); }, true);
  }
  get on() { return this.halves.length === 2; }
  get now() { return this.halves[this.i]; }
  get other() { return this.on ? this.halves[1 - this.i] : null; }
  ids() { return this.halves.map((o) => o.id); }
  find(id) { return this.now?.id === id ? this.i : this.halves.findIndex((o) => o.id === id); }
  box(id) { return this.on ? this.halves[this.find(id)]?.reader?.box ?? null : null; }

  // 给要翻开的这一份留个位置：stay 是只换眼前这一半，旁边那份不动
  seat(id, stay) { const o = { id }; if (stay && this.on) { this.now?.foot?.remove(); this.halves[this.i] = o; } else this.set([o], 0); return o; }
  set(halves, i) { const was = this.on; for (const o of this.halves) if (!halves.includes(o)) this.#shut(o); this.halves = halves; this.i = i; if (!this.on) this.sync = false; if (was !== this.on) this.h.count(this.on); this.draw(); }
  #shut(o) { if (o.t) this.h.save(o.id); clearTimeout(o.t); clearTimeout(o.f); o.foot?.remove(); o.foot = null; o.reader?.close(); }
  clear() { const { p, sync } = this; this.set([], 0); this.p = p; this.sync = sync; }

  draw(live) {
    const two = this.on, s = this.root.style; this.root.classList.toggle('two', two);
    if (!two) { this.line.remove(); for (const o of this.halves) { o.foot?.remove(); o.foot = null; const b = o.reader?.box; if (b?.classList.contains('half')) { b.classList.remove('half', 'lead', 'day', 'dark'); b.style.cssText = ''; o.reader.layout(); } } return; }
    s.setProperty('--hx', `calc(var(--bx) + var(--bw) * ${this.i ? this.p : 0})`); s.setProperty('--hw', `calc(var(--bw) * ${this.i ? 1 - this.p : this.p})`);
    this.halves.forEach((o, k) => {
      if (!o.foot) { const shut = make('button', { textContent: '收起这边', onclick: () => this.h.fold(this.halves.indexOf(o)) }); o.foot = make('div', { className: 'pfoot' }, make('b'), make('span', { textContent: o.chapter ?? '' }), shut); }
      if (o.foot.parentElement !== this.host) this.host.append(o.foot);
      o.foot.firstChild.textContent = this.h.title(o.id); const box = o.reader?.box, wide = (k ? 1 - this.p : this.p) * 100 + '%';
      for (const e of [box, o.foot]) if (e) { e.style.left = k ? this.p * 100 + '%' : 0; e.style.width = wide; const night = this.h.look(e, o.id); e.classList.toggle('dark', night); e.classList.toggle('day', !night); e.classList.toggle('lead', k === this.i); }
      if (box) { const fresh = !box.classList.contains('half'); box.classList.add('half'); if (!live && (fresh || box.clientWidth !== o.reader.wide) && o.reader.on) o.reader.layout(); }
    });
    if (this.line.parentElement !== this.host) this.host.append(this.line); this.line.style.left = this.p * 100 + '%';
  }

  // 这一半动了：记下停在哪；开着“一起翻”，另一半走到同样远的地方
  moved(o, { loc, fraction, chapter, reflow }) {
    Object.assign(o, { loc, fraction, chapter }); if (o.foot) o.foot.children[1].textContent = chapter;
    const x = this.halves[1 - this.halves.indexOf(o)], me = o.reader?.box; if (!this.sync || !this.on || reflow || !me || !x?.reader?.on) return;
    if (o.led != null) { const echo = Math.abs(me.scrollTop - o.led) < 3; o.led = null; if (echo) return; } this.#lead(me, x);
  }
  #lead(me, x) { const b = x.reader.box, n = room(me), t = n ? me.scrollTop / n * room(b) : 0; if (Math.abs(b.scrollTop - t) < 1.5) return; x.led = t; b.scrollTop = t; }
  together(on) { this.sync = on; if (on && this.other?.reader) this.#lead(this.now.reader.box, this.other); this.h.kept(); }
}
