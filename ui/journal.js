// 手帐：把一本书划过的句子拼成几页。平时不用，在“更多”里打开；自己摆过的位置都记着
// 每页一个主角，留一整块白；六种版式轮着来，有满的有静的：字压着画、画填进字里、撕的、剪的。一页只有一个强调色，从画里取
import { face } from './cards.js';
import { oreKey } from './ores.js';
import { ARTS, CREDIT } from './arts.js';
import { spot } from './spot.js';
import { move } from './motion.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
export const W = 860, H = 1216, GAP = 30; // 一页纸的大小，摆的时候都按这个算，屏幕上整个缩放
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
// 能换的字，名字就用它自己写。中文一组，英文一组；夹着中文的算中文
const CN = { zhuoshu: '鸿雷拙书', xingshu: '鸿雷行书', longcang: '龙藏体', zhimang: '志莽行书', maocao: '流江毛草', mashan: '马善政楷书', foxi: '佛系体', kai: '霞鹜文楷', huiwen: '汇文明朝', jinghua: '京華老宋', xiaowei: '站酷小薇', hutu: '胡涂体', song: '思源宋体' }, EN = { pen: 'Fountain pen', bold: 'Flourish', fell: 'Old type', last: 'Last Chapter', lasti: 'Last Italic', memo: 'Memo', loose: 'Loose', thin: 'Thin pen', chunky: 'Marker', crayon: 'Crayon', kai: 'Plain' };
export const HANDS = [CN, EN];
// 没挑过的话：书名用旧铅字，画填进去的大字要粗，自己写的用手写体；早先写下的不动
const latin = (t) => /[a-z]/i.test(t), isEn = (t) => latin(t) && !/[^\0-\u024f\u2010-\u2026]/.test(t);
const faceOf = (it, t = it.t) => isEn(t) ? (EN[it.f] ? it.f : it.auto || !EN.pen ? 'fell' : 'pen') : CN[it.f] || latin(t) && EN[it.f] ? it.f : it.fill ? 'song' : it.big ? 'huiwen' : it.auto ? 'jinghua' : it.hand ?? 'kai';
const look = (it, t) => 'jt f-' + faceOf(it, t) + (it.big ? ' big' : '') + (it.v ? ' jv' : '') + (it.fill ? ' fill' : '') + (it.on ? ' on' : '') + (it.of ? ' cap' : '');
const uid = () => crypto.randomUUID().slice(0, 12), arts = Object.keys(ARTS);
// 高一点的画给大块撕片用，扁的给横贯一页的那条用
const TALL = ['sea', 'dune', 'winter', 'tide', 'lily', 'wild', 'cape', 'ridge', 'gust', 'plain', 'bay', 'moon'], LONG = ['lake', 'coral', 'mist', 'night', 'dusk', 'cloud', 'rays'];
const STYLES = ['print', 'torn', 'dark', 'tint', 'card'];
const tearOf = (it) => it.tear ?? (it.w / it.h > 2.1 ? 'band' : it.w / it.h < .95 ? 'tall' : it.w < 330 ? 'bit' : 'wide');
// 字越少越大
const sizeOf = (n, print) => { const t = print ? [[10, 68], [18, 54], [32, 42], [60, 32], [110, 27], [220, 22]] : [[12, 36], [28, 29], [60, 24], [120, 20]]; return t.find(([m]) => n <= m)?.[1] ?? 18; };
// 哪些画能压字：OVER 能整幅铺开压字，其中 DARK 压白字、别的压黑字；RICH 颜色够重，能填进大字里。POS 是裁的时候该留住哪一块
const DARK = ['moon', 'night', 'wild', 'bay', 'lily', 'tide'], OVER = ['moon', 'cape', 'night', 'haze', 'tide'], RICH = ['coral', 'lake', 'sea', 'night', 'tide', 'plain', 'cloud', 'cape', 'wild'], TWIN = ['tide', 'sea', 'lake', 'cape', 'winter'];
const POS = { dune: '35% 50%', wild: '60% 50%', ridge: '40% 50%', cape: '80% 50%', gust: '66% 50%', tide: '36% 50%', lily: '70% 50%', bay: '55% 80%', winter: '50% 90%', rays: '30% 60%' };
// 内页版式：a 印在纸上的一栏，b 压着画的纸条，cap 画名写在哪
const PAGES = {
  glyph: { a: [64, 96, 262, 580, 1], a2: [300, 640, 480, 1140, 2], cap: [64, 1096, 200] },
  over: { a: [64, 880, 520, 1140, 1], cap: [596, 790, 200] },
  torn: { art: [-90, 560, 640, 740, -2], a: [92, 96, 600, 470, 2], b: [500, 610, 300, 1130, 3], cap: [596, 540, 200] },
  twin: { a: [300, 742, 470, 1140, 2], cap: [64, 744, 200] },
  band: { art: [-60, 430, 980, 350, .8], a: [360, 90, 420, 400, 2], b: [84, 720, 400, 1130, 2], b2: [520, 862, 270, 1130, 2], cap: [596, 792, 200] },
};
// 在标点处断句，一口气的话不拆成两行
const clauses = (t) => t.split(/(?<=[，。；：！？…—,;:!?][」”’》）]*)(?![，。；：！？…—」”’》）,;:!?])/);
const rnd = (s) => { let h = 5; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return (n) => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296 * n; }; };

export class Journal {
  // hooks: ex(id)、cards()、save(册子)、jump(x)、say(话, 撤销字, 撤销)、run、title、author
  constructor(el, hooks, data) { this.el = el; this.h = hooks; this.d = data ?? { items: [], had: [] }; this.d.had ??= []; this.els = new Map(); el.classList.add('jr'); this.build(); }
  build() {
    const b = (t, f) => make('button', { textContent: t, onclick: () => f() });
    this.bar = make('div', { className: 'jbar' }, b('写几个字', () => this.text()), b('贴一块画', () => this.pic()), b('贴条胶带', () => this.tape()), make('span', { className: 'gap' }), b('重新摆一遍', () => this.again()));
    this.world = make('div', { className: 'jworld' }); this.box = make('div', { className: 'jbox' }, this.world); this.el.replaceChildren(this.bar, this.box);
    this.world.onpointerdown = (e) => this.down(e); this.fit = new ResizeObserver(() => this.scale()); this.fit.observe(this.box);
    this.draw(); if (this.d.items.length && this.d.v !== 3) this.again('手帐换了新的排法'); else this.fill();
  }
  close() { this.fit.disconnect(); this.put(); }
  scale() { const z = this.z = Math.min(1.25, this.box.clientWidth / W); this.world.style.transform = `scale(${z})`; this.box.style.height = this.pages() * (H + GAP) * z + 'px'; }
  pages() { return Math.max(1, ...this.d.items.map((i) => Math.floor(Math.max(0, i.y + 30) / (H + GAP)) + 1)); }
  draw() {
    const n = this.pages(); for (const e of [...this.world.querySelectorAll('.jpage')].slice(n)) e.remove();
    for (let i = this.world.querySelectorAll('.jpage').length; i < n; i++) { const p = make('div', { className: 'jpage' + (i % 2 ? ' flip' : '') }); p.style.top = i * (H + GAP) + 'px'; if (i) p.append(make('small', { textContent: this.h.title }), make('small', { textContent: i + 1 })); this.world.prepend(p); }
    const alive = new Set(); for (const it of this.d.items) if (it.k !== 'card' || this.h.ex(it.ex)) { alive.add(it.id); this.one(it); } for (const [id, e] of this.els) if (!alive.has(id)) { e.remove(); this.els.delete(id); }
    this.scale();
  }
  key(it, x) { return x ? [x.updated, oreKey(x), x.plate, x.art, it.s, it.art, it.v, it.on, it.f].join() : it.k === 'text' ? 't' + isEn(it.t) + (it.of ? it.t : '') : ''; }
  // 一排字体名，点哪个就换哪个；点别处自己收起来。下一回写字接着用刚挑的
  faces(it, e, x) {
    const open = e.querySelector('.jfaces'); if (open) return open.remove(); const now = () => x ? it.f ?? 'jinghua' : faceOf(it), set = !x && isEn(it.t) ? EN : CN;
    const box = make('div', { className: 'jfaces' + (it.y % (H + GAP) > H - 380 ? ' over' : '') + (it.x + 400 > W ? ' end' : '') }, ...Object.entries(set).map(([f, t]) => make('button', { className: 'f-' + f, textContent: t, ariaPressed: String(now() === f), onclick: () => { it.f = f; if (!x && set === CN) this.d.hand = f; if (x) { const s = e.querySelector('.jslip'); s.className = s.className.replace(/ f-\w+/, '') + ' f-' + f; } else e.querySelector('.jt').className = look(it); e.dataset.v = this.key(it, x); for (const b of box.children) b.ariaPressed = String(b.className === 'f-' + f); this.keep(); } }))); e.append(box);
  }
  one(it) {
    let e = this.els.get(it.id); const x = it.k === 'card' && this.h.ex(it.ex), v = this.key(it, x);
    if (!e || e.dataset.v !== v) {
      const old = e; e = make('div', { className: 'ji j-' + it.k, tabIndex: 0 }); e.dataset.id = it.id; e.dataset.v = v;
      const a = ARTS[it.art] ?? ARTS.sea; for (const [k, v] of Object.entries({ art: `url(/ui/art/full/${a.pic}.webp)`, tint: a.tint, deep: a.deep, line: a.line })) e.style.setProperty('--' + k, v); e.style.setProperty('--pos', it.pos ?? POS[it.art] ?? '50% 50%'); if (it.zoom) e.style.setProperty('--fit', it.zoom + '%');
      if (x) e.append(this.slip(x, it)); else if (it.k === 'text') e.append(make('div', { className: look(it), textContent: it.t }));
      else if (it.k === 'pic') { const t = tearOf(it), p = make('div', { className: 'scrap' + (it.cut ? ' cut' : '') + (it.rim ? ' rim' : '') }, !it.cut && make('i', { className: 'lip' }), make('i', { className: 'ink' })); p.style.setProperty('--lip', `url(/ui/art/tear/${t}-lip.webp)`); p.style.setProperty('--ink', `url(/ui/art/tear/${t}-ink.webp)`); e.append(p); }
      else if (it.k === 'cal') e.append(this.cal(it)); else if (it.k === 'toc') e.append(make('div', { className: 'jtoc' }, make('small', { textContent: '读过的地方' }), ...it.rows.map(([t, n]) => make('p', {}, make('span', { textContent: t }), make('i'), make('b', { textContent: n })))));
      else e.append(make('div', { className: 'scrap' + (it.s ? ' ' + it.s : '') }));
      const tools = make('div', { className: 'jtool' }, x && make('button', { textContent: '回到书里', onclick: () => this.h.run(this.h.jump(x)) }), x && make('button', { textContent: '换版型', onclick: () => { it.s = STYLES[(STYLES.indexOf(it.s ?? 'card') + 1) % STYLES.length]; if (it.v) { delete it.v; delete it.fs; it.w = 320; } delete it.on; this.one(it); this.keep(); } }), it.k === 'text' && make('button', { textContent: '改字', onclick: () => this.edit(it) }), (it.k === 'text' && !it.of || x && it.s && it.s !== 'card' && /[\u3400-\u9fff]/.test(x.quote)) && make('button', { textContent: '换种字', title: '换一种字体', onclick: () => this.faces(it, e, x) }), (it.k === 'pic' || it.k === 'tape') && make('button', { textContent: it.k === 'tape' ? '换个颜色' : '换一幅', onclick: () => { it.art = arts[(arts.indexOf(it.art) + 1) % arts.length]; e.style.setProperty('--art', `url(/ui/art/full/${it.art}.webp)`); delete it.pos; e.style.setProperty('--pos', POS[it.art] ?? '50% 50%'); e.style.setProperty('--line', ARTS[it.art].line); for (const c of this.d.items) if (c.of === it.id && c.k === 'text') { c.t = CREDIT[it.art]; this.one(c); } this.keep(); } }), make('button', { textContent: '揭下来', onclick: () => this.off(it) }));
      e.append(tools, make('button', { className: 'jgrip', title: '拖动改大小和角度', tabIndex: -1 }));
      e.onkeydown = (k) => { if (k.target !== e) return; const s = k.shiftKey ? 20 : 4, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[k.key]; if (d) { k.preventDefault(); k.stopPropagation(); it.x += d[0]; it.y += d[1]; this.place(it); this.keep(); } else if (['Delete', 'Backspace'].includes(k.key)) { k.preventDefault(); this.off(it); } };
      if (it.k === 'text') e.ondblclick = () => this.edit(it);
      old ? old.replaceWith(e) : this.world.append(e); this.els.set(it.id, e);
    }
    this.place(it); return e;
  }
  // 那个月的月历，划过句子的日子圈出来
  cal(it) {
    const [y, m] = it.m.split('-').map(Number), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, n = new Date(y, m, 0).getDate(), on = new Set(it.days);
    return make('div', { className: 'jcal' }, make('p', {}, make('b', { textContent: m }), make('span', { textContent: `${'一二三四五六七八九十'[m - 1] ?? '十' + '一二'[m - 11]}月\n${y}` })), make('div', {}, ...[...'一二三四五六日'].map((t) => make('small', { textContent: t })), ...Array.from({ length: lead }, () => make('i')), ...Array.from({ length: n }, (_, k) => make('i', { textContent: k + 1, className: on.has(k + 1) ? 'on' : '' }))));
  }
  // 一句话的几种纸：print 直接印在页上，torn 下边撕过的白纸，dark 深色字条，tint 淡色卡纸，card 原来那张卡片
  slip(x, it) {
    if (!it.s || it.s === 'card') return face(x); const en = !/[\u3400-\u9fff]/.test(x.quote), n = Math.round([...x.quote].length / (en ? 2.3 : 1)), q = make('q'), v = it.v && it.s === 'print', el = make('div', { className: `jslip s-${it.s}` + (n <= 32 ? ' brief' : '') + (en ? ' en' : '') + (v ? ' up' : '') + (it.on ? ' on' : '') + (it.rule ? ' ruled' : '') + (en ? '' : ' f-' + (it.f ?? 'jinghua')) }, it.lab && make('small', { textContent: it.lab }), q, x.note && make('p', { textContent: x.note }));
    if (!en && (v || n <= 64)) q.append(...clauses(x.quote).map((t) => make('span', { textContent: t }))); else q.textContent = x.quote;
    let fs = sizeOf(n, it.s === 'print'); const most = en || n > 64 ? 0 : Math.max(...clauses(x.quote).map((t) => [...t].length)), fit = Math.floor((it.w - (it.s === 'print' ? it.rule ? 24 : 2 : 54)) / most); if (most && fit < fs && fit >= (it.s === 'print' ? 22 : 19)) fs = fit; else if (it.s === 'print' && it.w < 380) fs = Math.min(fs, 32);
    q.style.fontSize = `var(--fs, ${fs}px)`; return make('div', { className: 'slipw' }, el, it.tp && make('i', { className: 'tp' }));
  }
  // 画出了纸边就裁掉：把那一页的四个角换算到这块画自己的坐标里
  cut(it) {
    const e = this.els.get(it.id).firstChild, cx = it.x + it.w / 2, cy = it.y + it.h / 2, top = Math.max(0, Math.floor(cy / (H + GAP))) * (H + GAP), a = -(it.r || 0) * Math.PI / 180;
    e.style.clipPath = `polygon(${[[0, top], [W, top], [W, top + H], [0, top + H]].map(([x, y]) => { const u = x - cx, v = y - cy; return `${u * Math.cos(a) - v * Math.sin(a) + it.w / 2}px ${u * Math.sin(a) + v * Math.cos(a) + it.h / 2}px`; }).join()})`;
  }
  place(it) { if (it.k === 'pic') this.cut(it); const s = this.els.get(it.id).style; if (it.fs) s.setProperty('--fs', it.fs + 'px'); s.width = it.v && it.k === 'card' ? 'max-content' : it.w + 'px'; if (it.h) s.height = it.h + 'px'; s.left = it.x + 'px'; s.top = it.y + 'px'; s.rotate = (it.r || 0) + 'deg'; s.zIndex = it.z ?? 1; }
  keep() { clearTimeout(this.t); this.t = setTimeout(() => this.put(), 400); }
  put() { if (!this.t) return; clearTimeout(this.t); this.t = 0; this.h.save(this.d); }
  top() { return Math.max(1, ...this.d.items.map((i) => i.z ?? 1)) + 1; }

  // ---- 自己摆 ----
  down(e) {
    const el = e.target.closest('.ji'); if (e.button || !el || e.target.closest('.jtool, .jfaces, textarea')) return; const it = this.d.items.find((i) => i.id === el.dataset.id); if (!it) return;
    e.preventDefault(); el.focus({ preventScroll: true }); const grip = e.target.closest('.jgrip'), z = this.z, at = { x: e.clientX, y: e.clientY }, was = { ...it }, r = el.getBoundingClientRect(), c = { x: r.x + r.width / 2, y: r.y + r.height / 2 }, ang = (p) => Math.atan2(p.clientY - c.y, p.clientX - c.x), far = (p) => Math.hypot(p.clientX - c.x, p.clientY - c.y), a0 = ang(e), f0 = far(e); let moved = false;
    this.world.setPointerCapture(e.pointerId); el.classList.add('held'); it.z = this.top(); this.place(it);
    this.world.onpointermove = (p) => {
      if (!moved && Math.hypot(p.clientX - at.x, p.clientY - at.y) < 3) return; moved = true;
      if (grip) { const k = Math.min(3, Math.max(.35, far(p) / f0)), h = el.offsetHeight; it.w = Math.min(W, Math.max(60, was.w * k)); if (was.h) it.h = Math.max(20, was.h * it.w / was.w); if (was.fs) it.fs = was.fs * it.w / was.w; let t = (was.r || 0) + (ang(p) - a0) * 180 / Math.PI; t = ((t + 540) % 360) - 180; it.r = Math.abs(t) < 1.2 ? 0 : t; this.place(it); it.x = was.x + (was.w - it.w) / 2; it.y -= (el.offsetHeight - h) / 2; }
      else { it.x = Math.min(W - 40, Math.max(40 - it.w, was.x + (p.clientX - at.x) / z)); it.y = Math.max(-10, was.y + (p.clientY - at.y) / z); }
      this.place(it);
    };
    this.world.onpointerup = this.world.onpointercancel = () => { this.world.onpointermove = this.world.onpointerup = this.world.onpointercancel = null; el.classList.remove('held'); if (moved) this.draw(); this.keep(); };
  }
  off(it) { const e = this.els.get(it.id), gone = this.d.items.filter((i) => i === it || i.of === it.id); move(e, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-14px) rotate(4deg)' }], 200); this.d.items = this.d.items.filter((i) => !gone.includes(i)); setTimeout(() => this.draw(), 190); this.keep(); this.h.say('揭下来了', '撤销', () => { this.d.items.push(...gone); this.draw(); this.keep(); }); }
  // 新东西贴在眼前看得见的地方
  spotNow(h) { const r = this.world.getBoundingClientRect(), mid = Math.min(innerHeight, r.bottom) / 2 + Math.max(0, r.top) / 2; return Math.max(40, Math.min(this.pages() * (H + GAP) - h - 60, (mid - r.top) / this.z - h / 2)); }
  add(it) { const n = this.d.items.filter((i) => !i.auto).length; it.x += (n % 5 - 2) * 46; it.y += (n % 4) * 30; it.id = uid(); it.z = this.top(); this.d.items.push(it); this.draw(); move(this.els.get(it.id), [{ opacity: 0, transform: 'scale(1.12)' }, { opacity: 1, transform: 'none' }], 300); this.keep(); return it; }
  text() { this.edit(this.add({ k: 'text', hand: this.d.hand ?? 'zhuoshu', t: '', x: W / 2 - 150, y: this.spotNow(60), w: 300, r: -1.5 })); }
  pic() { const n = this.d.items.length; this.add({ k: 'pic', art: arts[(n * 7 + 3) % arts.length], x: W / 2 - 130, y: this.spotNow(180), w: 300, h: 230, r: 2 }); }
  tape() { const n = this.d.items.length; this.add({ k: 'tape', art: arts[(n * 5 + 2) % arts.length], x: W / 2 - 90, y: this.spotNow(28), w: 170, h: 30, r: -4 }); }
  edit(it) {
    const e = this.els.get(it.id), d = e.querySelector('.jt'), t = make('textarea', { value: it.t, placeholder: '写点什么', className: d.className, rows: 1, ariaLabel: '手帐上的字' }); let off = false;
    const done = () => { if (off) return; off = true; this.writing = null; it.t = t.value.trim(); d.textContent = it.t; d.className = look(it); t.replaceWith(d); if (it.t) this.one(it); else { this.d.items = this.d.items.filter((i) => i !== it); this.draw(); } this.keep(); };
    this.writing?.(); this.writing = done; t.onblur = done; t.onkeydown = (k) => { k.stopPropagation(); if (k.key === 'Escape' && !k.isComposing) done(); }; t.oninput = () => { t.className = look(it, t.value); }; d.replaceWith(t); t.focus();
  }

  // ---- 替人摆好 ----
  again(say = '重新摆好了') { const old = structuredClone(this.d.items), had = [...this.d.had]; this.d.items = this.d.items.filter((i) => !i.auto && i.k !== 'card'); this.d.had = []; this.draw(); this.fill(); this.h.say(say, '撤销', () => { this.d.items = old; this.d.had = had; this.draw(); this.fill(); this.keep(); }); }
  // 还没贴上来的句子，按书里先后接着往下拼。每条多高，画出来才知道
  fill() {
    const had = new Set(this.d.had), fresh = this.h.cards().sort(spot).filter((x) => !had.has(x.id)); this.d.v = 3; if (!fresh.length) return;
    const first = !this.d.items.some((i) => i.auto), R = rnd(this.h.title + fresh[0].id), flip0 = R(2) < 1, book = this.h.art; let page = first ? 0 : this.pages(), left = [...fresh], chap = null, prev = book;
    const put = (it) => { const o = { id: uid(), auto: 1, z: this.top(), ...it, y: it.y + page * (H + GAP) }; this.d.items.push(o); this.one(o); return { it: o, h: this.els.get(o.id).offsetHeight }; }, drop = (o) => { this.d.items.splice(this.d.items.indexOf(o.it), 1); this.els.get(o.it.id).remove(); this.els.delete(o.it.id); };
    const pick = (pool) => { const p = pool.filter((a) => a !== prev && a !== book); return prev = p[Math.floor(R(p.length))]; }, flipx = (x, w, flip) => flip ? W - x - w : x, long = (q) => [...q.quote].length / (latin(q.quote) ? 2.3 : 1);
    const add = (q, o) => { const r = put({ k: 'card', ex: q.id, lab: q.chapter && q.chapter !== chap ? q.chapter : '', r: 0, ...o }); if (o.v) r.it.w = this.els.get(r.it.id).offsetWidth; return r; }, took = (q) => { chap = q.chapter || chap; this.d.had.push(q.id); left.shift(); };
    // 往一栏里放，放不下就停。印在页上的不歪，纸条才歪
    const lane = ([x, y, w, end, max], kind, art, flip, more) => {
      for (let n = 0; left.length && n < max; n++) {
        const q = left[0], print = kind === 'a', ww = print ? w : Math.round(w * (long(q) < 16 ? .82 : 1)), jog = print ? 0 : n % 2 ? 34 : 0;
        const o = add(q, { s: print ? 'print' : ['torn', 'dark', 'tint'][(page + n + (kind === 'b2' ? 1 : 0)) % 3], art, x: flip ? W - x - ww + jog : x - jog, y, w: ww, r: print ? 0 : (n % 2 ? 1 : -1) * (.5 + R(1.1)), ...(!print && !n && kind === 'b' ? { tp: 1 } : {}), ...more });
        if (y + o.h > end) { drop(o); break; } y += o.h + (print ? 44 : 26); took(q);
      }
    };
    const hero = ([x, y, w, h, r = 0], art, flip, more) => put({ k: 'pic', art, x: flipx(x, w, flip), y, w, h, r: flip ? -r : r, ...more }), mark = (x, y, art, more) => put({ k: 'mark', art, x, y, w: 22, h: 22, r: 0, ...more }), credit = (pic, [x, y, w], art, flip) => put({ k: 'text', of: pic.it.id, art, t: CREDIT[art], x: flipx(x, w, flip), y, w, r: 0 });
    // 主角摆好以后，找这一页最大的空处往里补：先放得下的下一句，再是月历、章节、日期、小块的画。补到不空为止
    const boxes = () => this.d.items.filter((i) => i.s !== 'wash' && Math.floor((i.y + 80) / (H + GAP)) === page).map((i) => {
      const e = this.els.get(i.id), y = i.y - page * (H + GAP), q = (i.k === 'card' && i.s === 'print' || i.k === 'text' && !i.v) && e.querySelector('q, .jt'); let w = e.offsetWidth;
      if (q) { const g = document.createRange(), k = e.getBoundingClientRect().width / w || 1; g.selectNodeContents(q); w = Math.min(w, g.getBoundingClientRect().width / k + 8); const note = e.querySelector('.jslip p'); if (note) { g.selectNodeContents(note); w = Math.max(w, g.getBoundingClientRect().width / k); } }
      return [i.x, y, i.x + w, y + e.offsetHeight];
    });
    const room = () => {
      const S = 20, x0 = 50, y0 = 56, C = Math.floor((W - 2 * x0) / S), N = Math.floor((H - y0 - 70) / S), B = boxes(), high = Array(C).fill(0), pad = 20; let best = [0];
      for (let j = 0; j < N; j++) { const y = y0 + j * S; for (let i = 0; i < C; i++) { const x = x0 + i * S; high[i] = B.some(([a, b, c, d]) => x + S > a - pad && x < c + pad && y + S > b - pad && y < d + pad) ? 0 : high[i] + 1; }
        for (let i = 0; i < C; i++) for (let k = i, low = 1e9; k < C && (low = Math.min(low, high[k])); k++) { const w = (k - i + 1) * S, h = low * S; if (w >= 140 && h >= 110 && w * h > best[0]) best = [w * h, x0 + i * S, y + S - h, w, h]; } }
      return best;
    };
    let toc = 0, cal = 0; const days = (q) => new Date(q.created), month = (x, y, w, h, art) => {const d = days(fresh[0]), same = fresh.filter((q) => days(q).getMonth() === d.getMonth() && days(q).getFullYear() === d.getFullYear()), cw = Math.min(w, 340, h / 1.02); put({ k: 'cal', fil: 1, art, m: d.getFullYear() + '-' + (d.getMonth() + 1), days: same.map((q) => days(q).getDate()), x: x + (w - cw) / 2, y, w: Math.round(cw), r: 0 }); }, rest = (art, home) => {
      const mine = () => this.d.items.filter((i) => i.k === 'card' && Math.floor((i.y + 80) / (H + GAP)) === page); let date = 0, bits = 0, said = 0;
      for (let n = 0; n < 9; n++) {
        const [size, x, y, w, h] = room(); if (size < 27000) return; if (!left.length) toc ||= 1;
        if (home && !cal && w >= 200 && h >= 190) { cal = 1; month(x, y, w, h, art); continue; }
        // 句子和画轮着补，一页不全是字
        if (left.length && said <= bits + date && !(latin(left[0].quote) && w < 300)) { const q = left[0], tall = [54, 44, 36, 31, 27, 24, 21]; let o; const s = n % 2 ? 'tint' : 'print', ww = Math.min(w, s === 'print' ? 620 : 420), inner = ww - (s === 'print' ? 4 : 56), most = Math.max(...clauses(q.quote).map((t) => [...t].length));
          for (const fs of tall) { if (!latin(q.quote) && most <= 22 && most * fs > inner) continue; o = add(q, { s, art, x, y, w: ww, fs, r: s === 'print' ? 0 : -.8 }); if (o.h <= h) break; drop(o); o = null; } if (o) { took(q); said++; continue; } }
        if (toc === 1 && w >= 220 && h >= 150) { const rows = [...new Map(fresh.filter((q) => q.chapter).map((q) => [q.chapter, 0]))].map(([c]) => [c, fresh.filter((q) => q.chapter === c).length]).slice(0, 9); toc = 2; if (rows.length > 2) { const o = put({ k: 'toc', fil: 1, art, rows, x, y, w: Math.min(w, 340), r: 0 }); if (o.h <= h) continue; drop(o); } }
        if (!home && !date && n && w >= 190 && mine().length) { date = 1; const d = new Date(Math.max(...mine().map((i) => +days(this.h.ex(i.ex))))), t = `${d.getMonth() + 1}.${d.getDate()}`, fs = Math.floor(Math.min(h / 1.1, w / (t.length * .56), 210)); put({ k: 'text', big: 1, fill: 1, fil: 1, art: RICH.includes(art) ? art : RICH[page % RICH.length], t, fs, x, y, w: Math.ceil(fs * t.length * .6), r: 0 }); continue; }
        if (bits > 3) return; const other = pick(arts.filter((a) => a !== art && a !== 'haze' && !this.d.items.some((i) => i.k === 'pic' && i.art === a))) ?? art, kind = (page + bits) % 3, slim = w / h > 2, cw = Math.min(w - 16, slim ? 620 : 440, h * (slim ? 3.4 : 1.35)), ch = Math.min(h - 16, cw * (w / h < .7 ? 1.4 : .8)), a = other; bits++;
        const o = put({ k: 'pic', fil: 1, art: a, x: x + (w - cw) / 2, y: y + 8, w: Math.round(cw), h: Math.round(ch), r: slim ? 0 : (bits % 2 ? 1 : -1) * 1.6, ...(slim ? { cut: 1 } : kind === 2 ? {} : { cut: 1, rim: 1 }) }); if (!slim) put({ k: 'tape', fil: 1, of: o.it.id, art, x: o.it.x + cw / 2 - 48, y: y - 8, w: 96, h: 26, r: bits % 2 ? -4 : 3 });
      }
    };
    // 竖着的大字：一句一行，字号按最长的那句定
    const upright = (q, room) => { const n = long(q), most = Math.max(...clauses(q.quote).map((t) => [...t].length + 1.2)); return Math.round(Math.min(n <= 10 ? 84 : n <= 20 ? 64 : n <= 32 ? 50 : 42, room / most)); };
    if (first) {
      const t = [...this.h.title], cjk = !latin(this.h.title), v = cjk && t.length <= 9, dark = DARK.includes(book) && book !== 'tide', fs = v ? (t.length <= 3 ? 176 : t.length <= 5 ? 124 : 80) : t.length < 14 ? 76 : t.length < 40 ? 54 : 38, on = dark ? { on: 1 } : {};
      const pic = hero(dark ? [-50, -60, 960, 860, .6] : [252, -60, 690, 690, 1.4], book, false), tx = v ? (dark ? 60 : Math.round(252 - fs * .62)) : 66, ty = v ? 84 : dark ? 92 : 664;
      const e = put({ k: 'text', big: 1, fs, ...(v ? { v: 1 } : {}), ...on, t: this.h.title, x: tx, y: ty, w: v ? Math.round(fs * 1.24) : dark ? 620 : 370, r: 0 });
      const a = put({ k: 'text', ...(v ? { v: 1 } : {}), ...on, t: this.h.author, x: v ? (dark ? tx + fs * 1.24 + 14 : 62) : 70, y: v ? 92 : ty + e.h + 14, w: v ? 40 : 340, r: 0 });
      lane([478, dark ? 690 : 540, 326, 1130, 2], 'b', book, false); lane([72, Math.max(dark ? 870 : 700, (v ? 84 + e.h : dark ? 0 : a.it.y + a.h) + 56), 340, 1086, 1], 'a', book, false);
      mark(72, 1130, book); put({ k: 'text', f: 'bold', col: 1, art: book, t: MONTHS[new Date(Math.min(...fresh.map((x) => x.created))).getMonth()], x: 108, y: 1108, w: 260, r: 0 }); credit(pic, [596, 1146, 200], book, false); rest(book, 1); page++;
    }
    // 章名只有一两个字（不是“第几章”）时，拿它做大字
    const name = (q) => { const c = q.chapter?.trim() ?? ''; return /^[\u3400-\u9fff]{1,2}$/.test(c) && !/[第章节回卷篇]/.test(c) ? c : ''; }, used = { over: 0, torn: 0, twin: 0, glyph: 0, band: 0 }, fits = { over: (q) => long(q) <= 44 && !q.note && (latin(q.quote) || clauses(q.quote).every((t) => [...t].length <= 13)), torn: () => 1, twin: (q) => long(q) <= 110, glyph: (q) => name(q) && q.chapter !== chap && long(q) <= 90, band: () => left.length > 2 }; let last = '';
    for (let g = 0; left.length && g < 400; g++) {
      const flip = flip0 !== (page % 2 > 0), was = left.length, at = this.d.items.length, kind = Object.keys(PAGES).filter((k) => k !== last && fits[k](left[0])).sort((a, b) => used[a] - used[b])[0] ?? 'torn'; used[kind]++; last = kind; let art, pic, L = PAGES[kind];
      if (kind === 'over') {
        art = pick(OVER); pic = hero([0, 0, W, 770], art, false, { cut: 1 }); const q = left[0], on = DARK.includes(art) ? { on: 1 } : {}, en = !/[\u3400-\u9fff]/.test(q.quote);
        if (en) add(q, { s: 'print', art, ...on, x: 64, y: 84, w: 620, fs: 60 }); else { const o = add(q, { s: 'print', v: 1, art, ...on, fs: upright(q, 610), x: 64, y: 74, w: 300 }); if (!flip && !['cape', 'tide'].includes(art)) o.it.x = W - 70 - o.it.w; this.place(o.it); } took(q); if (left.length) lane(L.a, 'a', art, flip); else { pic.it.h = 1010; this.place(pic.it); L = { cap: [596, 1034, 200] }; }
      } else if (kind === 'twin') {
        art = pick(TWIN); mark(flipx(236, 150, flip), 150, art, { w: 150, h: 560, s: 'deep' }); pic = hero([300, 64, 496, 610], art, flip, { cut: 1 }); hero([64, 452, 304, 250], art, flip, { cut: 1, rim: 1, zoom: 240, pos: { tide: '100% 82%', sea: '96% 100%', lake: '78% 100%', cape: '8% 62%', winter: '84% 6%' }[art] }); lane(L.a, 'a', art, flip);
      } else if (kind === 'glyph') {
        art = pick(RICH); const c = name(left[0]), n = c.length; chap = left[0].chapter; pic = put({ k: 'text', big: 1, fill: 1, ...(n > 1 ? { v: 1 } : {}), art, t: c, fs: n > 1 ? 300 : 460, x: flipx(n > 1 ? 440 : 350, n > 1 ? 360 : 470, flip), y: n > 1 ? 40 : 60, w: n > 1 ? 360 : 470, r: 0 });
        lane([L.a[0], n > 1 ? 110 : L.a[1], n > 1 ? 330 : L.a[2], 600, 1], 'a', art, flip, { rule: 1 }); lane([L.a2[0], n > 1 ? 750 : L.a2[1], ...L.a2.slice(2)], 'a', art, flip);
      } else { art = pick(kind === 'torn' ? TALL : LONG); pic = hero(L.art, art, flip); lane(L.a, 'a', art, flip); lane(L.b, 'b', art, flip); if (L.b2) lane(L.b2, 'b2', art, flip); }
      // 隔一页换一张有底色的纸
      if (page % 2 === 0 && kind !== 'over' && kind !== 'glyph') { const w = put({ k: 'mark', s: 'wash', of: pic.it.id, art, x: 0, y: 0, w: W, h: H, r: 0 }); w.it.z = 0; this.place(w.it); }
      // 特别长的一段：整页让给它，画只留窄窄一条
      if (left.length === was) { for (const it of this.d.items.slice(at)) drop({ it }); art = pick(LONG); pic = hero([-40, 930, 940, 330, -1], art, flip); const q = left[0], o = add(q, { s: 'print', art, x: 110, y: 90, w: 640 }); took(q); if (o.h > H - 340) page += Math.floor((o.h + 90) / (H + GAP)); else { credit(pic, [596, 900, 200], art, false); rest(art); } }
      else { credit(pic, L.cap, art, flip); rest(art); }
      page++;
    }
    this.draw(); this.keep();
  }
}
