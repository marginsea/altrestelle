// 一摊：手头一件事要用的几份 PDF。读的时候是顶上一条标签，摊开是一桌纸，收起来是书架上的一摞
import { ARTS, artOf } from './arts.js';
import { faces } from './faces.js';
import { move } from './motion.js';

const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.flat().filter((k) => k != null && k !== false)); return e; };
const put = (e, o) => { for (const [k, v] of Object.entries(o)) e.style.setProperty(k, v); return e; };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), LEAN = [-.7, .5, -.35, .8, -.5, .4], SHIFT = [7, -8, 5, -5, 9], TURN = [2.4, -3.1, 1.4, -1.8, 3.6];
const still = matchMedia('(prefers-reduced-motion: reduce)');
// 什么时候读过：说人话
export function ago(t, now = Date.now()) {
  if (!t) return ''; const day = (x) => { const d = new Date(x); return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12) / 864e5); }, n = day(now) - day(t), d = new Date(t);
  return n <= 0 ? '今天' : n === 1 ? '昨天' : n < 7 ? `${n} 天前` : n < 14 ? '上周' : `${d.getFullYear() === new Date(now).getFullYear() ? '' : d.getFullYear() + ' 年 '}${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

export class Stacks {
  // hooks: books(id)；pdfs() 书架上的 PDF；cards(id)；open(id) 翻开一份；reading() 正在读哪份；at() 在哪一屏；paper(b) 纸色；run、toast、menu、pick、art(el, art)；shelf()；left() 标签有变；fresh() 书架要重画
  constructor(els, h) {
    Object.assign(this, els); this.h = h; this.all = new Map(); this.now = null; this.tabs = new Map(); this.tipT = 0;
    this.name = make('button', { className: 'sname', title: '把这一摊摊开看', onclick: () => this.spread() }); this.row = make('div', { className: 'tabs' }); this.row.setAttribute('role', 'tablist'); this.row.ariaLabel = '开着的几份';
    this.plus = make('button', { textContent: '加', title: '再开一份 PDF', onclick: () => this.h.run(this.more(this.plus)) }); this.strip.append(this.name, this.row, this.plus, make('button', { textContent: '摊开', title: '几份一起看全', onclick: () => this.spread() }));
    this.tipBox.onmouseenter = () => clearTimeout(this.tipT); this.tipBox.onmouseleave = () => this.#leaving(); new ResizeObserver(() => { if (this.on) this.drawTabs(true); }).observe(this.row); addEventListener('resize', () => { if (this.h.at() === 'desk') this.#fit(); });
  }
  set(list) { this.all = new Map(list.map((s) => [s.id, s])); this.now = this.now && this.all.get(this.now.id); }
  ids(s = this.now) { return s ? s.ids.filter((id) => { const b = this.h.books(id); return b && !b.removed; }) : []; }
  get on() { return this.ids().length > 1; }
  has(id) { return this.ids().includes(id); }
  // 书架上看得见的：两份以上，或者起过名、连着文件夹的
  shown() { return [...this.all.values()].filter((s) => { const n = this.ids(s).length; return n > 1 || n && (s.named || s.folder); }).sort((a, b) => b.opened - a.opened); }
  holding(id) { return this.shown().find((s) => s.ids.includes(id)) ?? null; }
  save(s) { if (!s.ids.includes(s.cur)) s.cur = this.ids(s)[0] ?? s.ids[0]; this.all.set(s.id, s); this.h.run(window.api.putStack(s)); return s; }
  // 要翻开这一份了：它在哪一摊里，就把那一摊一起拿出来；都不在，就只读它自己
  take(id) {
    this.hideTip(); if (!this.now?.ids.includes(id)) { this.tidy(); this.now = this.holding(id); this.#clear(); }
    const s = this.now; if (s) { s.cur = id; s.opened = Date.now(); s.out = (s.out ?? []).filter((o) => o.id !== id); this.save(s); }
  }
  // 只剩一份、又没起过名的，不用留着
  tidy() { const s = this.now; if (s && this.ids(s).length < 2 && !s.named && !s.folder) { this.all.delete(s.id); this.h.run(window.api.dropStack(s.id)); this.now = null; } }
  begin(ids) {
    const d = new Date(), used = new Set([...this.all.values()].map((s) => s.art)), own = artOf(this.h.books(ids[0])).id, art = !used.has(own) ? own : Object.keys(ARTS).find((k) => !used.has(k)) ?? own;
    let name = `${d.getMonth() + 1} 月 ${d.getDate()} 日`, k = 2; const names = new Set([...this.all.values()].map((s) => s.name)); if (names.has(name)) { while (names.has(`${name}，之${'一二三四五六七八九十'[k - 1] ?? k}`)) k++; name += `，之${'一二三四五六七八九十'[k - 1] ?? k}`; }
    return this.save({ id: crypto.randomUUID(), name, named: false, art, ids: [...ids], rest: [], cur: ids[0], opened: Date.now(), made: Date.now(), folder: '', got: {} });
  }
  // 添进手头这一摊；手头只有一份在读，就和它凑成一摊
  async add(ids, look = true) {
    const base = this.h.reading(); ids = ids.filter((id) => this.h.books(id)?.kind === 'pdf'); if (!ids.length) return;
    if (!this.now) { const l = [...new Set([...(base && this.h.books(base)?.kind === 'pdf' ? [base] : []), ...ids])]; if (l.length < 2) return this.h.open(ids[0]); this.now = this.begin(l); }
    const s = this.now, fresh = ids.filter((id) => !s.ids.includes(id)); s.ids.push(...fresh); s.rest = s.rest.filter((id) => !ids.includes(id)); this.save(s); if (look) return this.h.open(ids.at(-1)); this.redraw();
  }
  // ---- 拿出去：一份自己一个窗口。标签还留着，点一下就能找到它 ----
  outs() { const l = this.ids(); return (this.now?.out ?? []).filter((o) => l.includes(o.id)); }
  away(id) { return this.outs().find((o) => o.id === id) ?? null; }
  inside() { return this.ids().filter((id) => !this.away(id)); }
  // 该开着的开着，不该开的收掉：读和摊开的时候在，收回书架就一起收。去看卡片、写文章，不动它们
  settle(fresh) {
    const at = this.h.at(); if (!['read', 'desk', 'shelf'].includes(at)) return; const want = at === 'shelf' ? [] : this.outs(); this.live ??= new Map();
    for (const id of [...this.live.keys()]) if (!want.some((o) => o.id === id)) { this.live.delete(id); this.h.run(window.api.outShut(id)); }
    for (const o of want) if (!this.live.has(o.id)) { const v = this.h.view(o.id), now = fresh?.id === o.id; this.live.set(o.id, JSON.stringify({ ...v, loc: 0 })); this.h.run(window.api.outOpen(o.id, v, now ? fresh.at : o, !now)); }
  }
  // 纸色、大小、画的线变了，说给那边。停在哪是那边说了算，不算变
  tell() { if (!this.live?.size) return; clearTimeout(this.tellT); this.tellT = setTimeout(() => { for (const [id, was] of this.live) { const v = this.h.view(id), k = v && JSON.stringify({ ...v, loc: 0 }); if (k && k !== was) { this.live.set(id, k); this.h.run(window.api.outView(id, v)); } } }, 30); }
  async takeOut(id, at) {
    const s = this.now, l = this.inside(); this.hideTip(); if (this.away(id)) return window.api.outPut(id, at ?? {}); if (l.length < 2 || !l.includes(id)) return this.h.toast('这个窗口里得留一份');
    const i = l.indexOf(id), left = this.h.fold(id), here = !left && this.h.reading() === id, next = left ?? (s.cur === id ? l[i + 1] ?? l[i - 1] : s.cur); if (s.views?.includes(id)) s.views = []; s.out = [...(s.out ?? []), { id }]; s.cur = next; this.save(s);
    this.settle({ id, at }); if (here) await this.h.open(next); else this.redraw();
  }
  // 放回来：show 是拖回标签条的，直接换过去看；点“放回去”和关掉窗口的，只回到标签里
  bring(id, show) { const s = this.now; if (!s || !this.away(id)) return; if (show) return this.h.run(this.h.open(id)); s.out = s.out.filter((o) => o.id !== id); this.save(s); this.settle(); this.redraw(); }
  place(id, at) { const o = this.now?.out?.find((x) => x.id === id); if (o) { Object.assign(o, at); this.save(this.now); } }
  // 那个窗口正挪到标签条上：亮一下，松手就收进来
  hover(at) { const r = this.strip.getBoundingClientRect(), on = !!at && !this.strip.hidden && this.h.at() === 'read' && at.x > r.left && at.x < r.right && at.y > r.top - 6 && at.y < r.bottom + 6; this.strip.classList.toggle('take', on); return on; }
  // 关掉一份：回到书架上，不删。随时能放回来
  async shut(id) {
    const s = this.now, list = this.ids(); this.hideTip(); if (!s || !list.includes(id)) return; if (list.length < 2) return this.h.toast('这是最后一份'); if (this.inside().join() === id) return this.h.toast('这个窗口里得留一份');
    const was = { ids: [...s.ids], rest: [...s.rest], cur: s.cur, views: [...(s.views ?? [])], out: [...(s.out ?? [])] }, inn = this.inside(), i = list.indexOf(id), left = this.h.fold(id), here = !left && this.h.reading() === id, seen = left || here;
    s.ids = s.ids.filter((x) => x !== id); s.rest = [id, ...s.rest.filter((x) => x !== id)].slice(0, 20); if (left) s.cur = left; if (s.cur === id) { const k = inn.indexOf(id); s.cur = inn[k + 1] ?? inn[k - 1] ?? list[i + 1] ?? list[i - 1]; } s.out = was.out.filter((o) => o.id !== id); this.save(s);
    if (here) await this.h.open(s.cur); else this.redraw();
    this.h.toast(`关了“${this.title(id)}”，还在书架上`, '放回来', () => { Object.assign(s, was); this.save(s); this.now ??= s; this.now === s && seen && this.h.at() === 'read' ? this.h.run(this.h.open(id)) : this.redraw(); });
  }
  forget(id) { for (const s of [...this.all.values()]) if (s.ids.includes(id) || s.rest.includes(id)) { s.ids = s.ids.filter((x) => x !== id); s.rest = s.rest.filter((x) => x !== id); if (s.ids.length) this.save(s); else { this.all.delete(s.id); if (this.now === s) this.now = null; this.h.run(window.api.dropStack(s.id)); } } }
  title(id) { return this.h.books(id)?.title ?? ''; }
  redraw() { const at = this.h.at(); if (at === 'read') { this.drawStrip(); this.h.left(); } else if (at === 'desk') this.drawDesk(); else if (at === 'shelf') this.h.fresh(); }
  step(d) { const l = this.inside(), i = l.indexOf(this.h.reading()); if (l.length > 1 && i >= 0) return this.h.open(l[(i + d + l.length) % l.length]); }

  // ---- 标签 ----
  #clear() { for (const e of this.tabs.values()) e.remove(); this.tabs.clear(); }
  drawStrip() { this.settle(); const s = this.now, on = this.on && this.h.at() === 'read'; this.strip.hidden = !on; this.strip.parentElement.classList.toggle('piled', on); if (!on) { this.hideTip(); return; } this.h.art(this.strip, ARTS[s.art] ?? ARTS.coral); this.name.textContent = s.name; this.drawTabs(); this.#warm(); clearTimeout(this.idleT); this.idleT = setTimeout(async () => { for (const id of this.ids()) { const b = this.h.books(id); if (this.h.at() !== 'read') return; if (b && id !== this.h.reading() && faces.stale(b)) await faces.renew(b); } this.#warm(); }, 1200); }
  drawTabs(now) {
    const l = this.ids(), wide = this.row.clientWidth || 600, w = Math.min(198, wide / l.length), cur = this.h.reading(), seen = this.h.views(), two = seen.length > 1;
    for (const [id, e] of this.tabs) if (!l.includes(id)) { this.tabs.delete(id); e.classList.add('gone'); e.inert = true; setTimeout(() => e.remove(), 260); }
    l.forEach((id, i) => {
      let e = this.tabs.get(id); const b = this.h.books(id), at = { transform: `translateX(${i * w}px)`, width: w + 'px' };
      if (!e) { e = make('button', { className: 'tab' }, make('span'), make('i', { className: 'x', title: '关掉' })); e.setAttribute('role', 'tab'); e.dataset.id = id; this.#wire(e, id); this.tabs.set(id, e); this.row.append(e); put(e, { ...at, transition: 'none', opacity: 0 }); void e.offsetWidth; put(e, { transition: '', opacity: '' }); }
      if (now) { e.style.transition = 'none'; put(e, at); void e.offsetWidth; e.style.transition = ''; } else if (!e._held) put(e, at);
      const on = id === cur || seen.includes(id), [paper, night] = this.h.paper(b); e.firstChild.textContent = b.title; e.ariaLabel = b.title; e.classList.toggle('on', on); e.classList.toggle('half', two && on && id !== cur); e.classList.toggle('night', on && night); e.classList.toggle('slim', w < 84); e.classList.toggle('out', !!this.away(id)); e.title = this.away(id) ? '在单独的窗口里，点一下找到它' : ''; e.setAttribute('aria-selected', on); e.tabIndex = id === cur ? 0 : -1; put(e, { '--on': paper });
    });
  }
  #wire(e, id) {
    e.onmouseenter = () => { clearTimeout(this.tipT); this.tipT = setTimeout(() => this.tip(id), this.tipBox.hidden ? 420 : 60); }; e.onmouseleave = () => this.#leaving();
    e.onclick = (c) => { if (e._moved) return void (e._moved = false); if (c.target.classList.contains('x')) return this.h.run(this.shut(id)); if (this.away(id)) { this.hideTip(); return this.h.run(window.api.outFind(id)); } if (this.h.reading() !== id) this.h.run(this.h.open(id)); }; e.onauxclick = (c) => { if (c.button === 1) this.h.run(this.shut(id)); };
    e.onkeydown = (k) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[k.key]; if (d) { k.preventDefault(); k.stopPropagation(); this.h.run(Promise.resolve(this.step(d)).then(() => this.tabs.get(this.h.reading())?.focus())); } if (k.key === 'Delete' || k.key === 'Backspace') { k.preventDefault(); this.h.run(this.shut(id)); } };
    // 左右拖换先后：拎着的跟着手，别的让开
    e.onpointerdown = (d) => {
      e._moved = false; if (d.button || d.target.classList.contains('x')) return; const x0 = d.clientX, s = this.now, l0 = this.ids(), w = Math.min(198, this.row.clientWidth / l0.length), from = l0.indexOf(id); e.setPointerCapture(d.pointerId); const was = [...s.ids]; let side = null;
      e.onpointermove = (m) => {
        const dx = m.clientX - x0; if (!e._moved) { if (Math.hypot(dx, m.clientY - d.clientY) < 6) return; e._moved = e._held = true; e.classList.add('held'); this.hideTip(); }
        // 拖到纸上：放在左半边还是右半边；拖出窗口：单独一个窗口
        side = this.#over(m, id); if (side != null || m.clientY > this.strip.getBoundingClientRect().bottom + 8) { if (s.ids.join() !== was.join()) { s.ids = [...was]; this.drawTabs(); } e.style.transform = `translateX(${this.ids().indexOf(id) * w}px)`; return; }
        const at = clamp(from * w + dx, 0, (l0.length - 1) * w), n = Math.round(at / w), l = this.ids(); e.style.transform = `translateX(${at}px)`; if (l.indexOf(id) !== n) { const left = l.filter((k) => k !== id); left.splice(n, 0, id); s.ids = [...left, ...s.ids.filter((k) => !left.includes(k))]; this.drawTabs(); }
      };
      e.onpointerup = e.onpointercancel = (u) => { e.onpointermove = e.onpointerup = e.onpointercancel = null; this.#over(null); const gone = side === 'away' && u.type === 'pointerup'; if (this.far) { this.far = null; this.h.run(window.api.outCarry(gone && (this.away(id) || this.inside().length > 1) ? 'drop' : null)); } if (!e._held) return; e._held = false; e.classList.remove('held'); this.save(s); this.drawTabs(); setTimeout(() => { e._moved = false; }); if (gone) this.h.run(this.takeOut(id, { px: u.screenX, py: u.screenY })); else if (side != null && u.type === 'pointerup') this.h.run(this.h.beside(id, side)); };
    };
  }
  // 拎到纸上：手里是停着的那一页，要落的那一半亮起来
  #over(m, id) {
    const off = !!m && (m.clientX < -14 || m.clientY < -14 || m.clientX > innerWidth + 14 || m.clientY > innerHeight + 14);
    if (off) { const b = this.h.books(id); this.ghost?.remove(); this.zone?.remove(); this.ghost = this.zone = null; const had = this.far; this.far = { id, x: m.screenX, y: m.screenY, a: b.face?.a ?? .707, face: b.face ? `/face/${id}?${b.face.at}` : '', tint: (ARTS[this.now.art] ?? ARTS.coral).tint, word: this.away(id) ? '松手，挪到这里' : this.inside().length > 1 ? '松手，单独一个窗口' : '原来的窗口里得留一份' }; if (!had) requestAnimationFrame(() => this.#carry()); return 'away'; }
    if (m && this.far) { this.far = null; this.h.run(window.api.outCarry(null)); }
    const r = m && this.h.page().getBoundingClientRect(), on = m && m.clientY > r.top + 8 && m.clientY < r.bottom && m.clientX > r.left && m.clientX < r.right; if (!on) { this.ghost?.remove(); this.zone?.remove(); this.ghost = this.zone = null; return null; }
    if (!this.ghost) { this.ghost = make('div', { className: 'pairghost' }, faces.pic(this.h.books(id))); this.zone = make('div', { className: 'pairzone' }, make('span')); document.body.append(this.zone, this.ghost); }
    const side = m.clientX < r.left + r.width / 2 ? 0 : 1; this.ghost.style.transform = `translate(${m.clientX - 40}px, ${m.clientY - 14}px)`; this.zone.style.cssText = `left:${r.left + (side ? r.width / 2 : 0)}px;top:${r.top}px;width:${r.width / 2}px;height:${r.height}px`; this.zone.firstChild.textContent = side ? '放在右边' : '放在左边'; return side;
  }
  #carry() { const f = this.far; if (!f) return; if (f !== this.sent) { this.sent = f; this.h.run(window.api.outCarry(f)); } requestAnimationFrame(() => this.#carry()); }
  // 指着标签，掉下来一小张：停在哪一页
  tip(id) {
    const b = this.h.books(id), t = this.tabs.get(id), box = this.tipBox; if (!b || !t?.isConnected || !this.on) return; const n = this.h.cards(id).length, shot = make('div', { className: 'shot' }, faces.pic(b)), a = t.getBoundingClientRect();
    put(shot, { '--y': clamp((b.loc?.y ?? 0) * 100, 0, 100) + '%' }); box.replaceChildren(shot, make('div', { className: 't' }, make('b', { textContent: b.title }), make('small', { textContent: [`第 ${faces.page(b) + 1} 页`, n ? `摘了 ${n} 句` : ''].filter(Boolean).join('，') }), make('div', { className: 'acts' }, this.away(id) ? make('button', { textContent: '放回来', onclick: () => { this.hideTip(); this.bring(id); } }) : [this.#aside(id), make('button', { textContent: '拿出去', title: '单独一个窗口，能放到别的屏幕上', onclick: () => this.h.run(this.takeOut(id)) })], make('button', { textContent: '关掉', onclick: () => this.h.run(this.shut(id)) }))));
    const was = box.hidden; box.hidden = false; if (was) box.style.transition = 'none'; box.style.transform = `translateX(${clamp(a.left - 10, 8, innerWidth - 272)}px)`; if (was) { void box.offsetWidth; box.style.transition = ''; }
  }
  #aside(id) { const v = this.h.views(), here = v.includes(id); return make('button', here && v.length > 1 ? { textContent: '收起这边', onclick: () => { this.hideTip(); this.h.fold(id); } } : { textContent: here ? '同一份开两边' : '放到旁边', onclick: () => { this.hideTip(); this.h.run(this.h.beside(id, 1)); } }); }
  hideTip() { clearTimeout(this.tipT); this.tipBox.hidden = true; }
  #leaving() { clearTimeout(this.tipT); this.tipT = setTimeout(() => this.hideTip(), 200); }

  // ---- 再开一份 ----
  async more(at) {
    const s = this.now, f = s?.folder ? await window.api.stackFolder(s.id) : null, inn = new Set(s ? s.ids : [this.h.reading()]), near = (s?.rest ?? []).map((id) => this.h.books(id)).filter((b) => b && !b.removed && !inn.has(b.id)), all = [...new Set([...near, ...this.h.pdfs().filter((b) => !inn.has(b.id))])], show = all.slice(0, f?.files.length ? 4 : 6);
    this.h.menu(at, [...(f?.files.slice(0, 6).map((x) => [x.file.replace(/\.pdf$/i, ''), () => this.fromFolder(x.file)]) ?? []), null, ...show.map((b) => [b.title, () => this.add([b.id])]), ...(all.length > show.length ? [['书架上别的 PDF', () => this.h.choose(all).then((b) => b && this.add([b.id]))]] : []), null, ['从电脑里挑', () => this.h.pick().then((ids) => this.add(ids))], [f ? '换一个文件夹' : '连一个文件夹', () => this.tie()], ...(f ? [[`不跟着“${f.name}”了`, () => this.tie(true)]] : [])]);
  }
  async fromFolder(file) { const r = await window.api.stackFile(this.now.id, file); await this.h.took([r]); this.now.got = { ...this.now.got, [file]: r.book.id }; return this.add([r.book.id]); }
  // 连上文件夹：新放进去的 PDF 自己会列出来，点了才打开、才存一份
  async tie(off) {
    let s = this.now; const solo = !s; if (solo) { const id = this.h.reading(); if (!id) return; s = this.begin([id]); }
    const n = await window.api.stackTie(s.id, !!off); if (!n) { if (solo) { this.all.delete(s.id); await window.api.dropStack(s.id); } return; } Object.assign(s, { folder: n.folder, got: n.got }); this.now = s;
    if (off) this.h.toast('不跟着那个文件夹了'); else { const f = await window.api.stackFolder(s.id); this.h.toast(f.files.length ? `连上了，里面有 ${f.files.length} 份还没打开` : '连上了，新放进去的 PDF 会列在“加”里'); } this.redraw();
  }

  // ---- 左页：这一摊叫什么、停在哪、还有什么没打开 ----
  lead(s, desk) {
    const l = this.ids(s), cur = this.h.books(l.includes(s.cur) ? s.cur : l[0]), said = [cur, ...l.map((id) => this.h.books(id))].flatMap((b) => this.h.cards(b.id).sort((a, b) => b.created - a.created))[0];
    const name = make('input', { className: 'heapname', value: s.name, maxLength: 80, ariaLabel: '这一摊的名字', title: '点一下改名字', spellcheck: false }); name.onchange = () => { const v = name.value.trim(); if (v && v !== s.name) { s.name = v; s.named = true; this.save(s); this.h.renamed(); } name.value = s.name; }; name.onkeydown = (e) => { e.stopPropagation(); if ((e.key === 'Enter' || e.key === 'Escape') && !e.isComposing) name.blur(); };
    const file = (t, when, fn) => make('button', { className: 'pfile', title: '打开', onclick: () => this.h.run(fn()) }, make('span', { textContent: t }), make('small', { textContent: when })), left = make('div', { className: 'pleft' }), by = make('p', { className: 'by', textContent: s.folder ? '跟着一个文件夹' : `${ago(s.opened)}读过` });
    const list = (f) => { const rows = [...(f?.files ?? []).map((x) => file(x.file.replace(/\.pdf$/i, ''), ago(x.at) + '放进来的', () => { this.now = s; return this.fromFolder(x.file); })), ...s.rest.map((id) => this.h.books(id)).filter((b) => b && !b.removed && !l.includes(b.id)).map((b) => file(b.title, '关掉的', () => { this.now = s; return this.add([b.id]); }))]; left.replaceChildren(...(rows.length ? [make('h3', { textContent: '还没打开的' }), ...rows.slice(0, 5), ...(rows.length > 5 ? [make('p', { className: 'by', textContent: `还有 ${rows.length - 5 + (f?.more ?? 0)} 份，在“加”里` })] : [])] : [])); };
    list(null); if (s.folder) this.h.run(window.api.stackFolder(s.id).then((f) => { if (!f) return; by.textContent = f.gone ? `文件夹“${f.name}”找不到了` : `跟着文件夹“${f.name}”`; list(f); }));
    const acts = make('div', { className: 'acts' }), rest = make('button', { textContent: '更多', onclick: () => this.h.menu(rest, [['换画', () => { const k = Object.keys(ARTS); s.art = k[(k.indexOf(s.art) + 1) % k.length]; this.save(s); this.h.renamed(); }], ...(s.folder ? [['不跟着文件夹了', () => { this.now = s; return this.tie(true); }]] : []), null, ['拆开，各回书架', () => this.undo(s)]]) });
    acts.append(rest, make('button', { textContent: desk ? '收起来' : '摊开', onclick: () => desk ? this.h.shelf() : this.spread(s) }), make('button', { className: 'solid', textContent: '接着读', onclick: () => this.resume(s) }));
    return [name, by, make('h3', { textContent: '停在' }), make('p', { className: 'by', textContent: `${cur.title}，第 ${faces.page(cur) + 1} 页` }), said && make('blockquote', { textContent: said.quote }), left, make('div', { className: 'low' }, make('div', { className: 'num' }, String(l.length), make('em', { textContent: desk ? '份开着' : '份' })), acts)].filter(Boolean);
  }
  resume(s = this.now) { this.now = s; const l = this.ids(s); return this.h.run(this.morph(() => this.h.open(l.includes(s.cur) ? s.cur : this.inside()[0] ?? l[0]))); }
  async undo(s) { const kept = structuredClone(s); this.all.delete(s.id); if (this.now === s) this.now = null; await window.api.dropStack(s.id); this.h.shelf(); this.h.toast(`“${s.name}”拆开了，${kept.ids.length} 份都还在书架上`, '放回来', () => this.h.run(window.api.restoreStack(kept).then((n) => { this.all.set(n.id, n); this.h.fresh(n.id); }))); }

  // ---- 摊开 ----
  spread(s = this.now) { if (!s || !this.ids(s).length) return; this.now = s; this.hideTip(); return this.morph(() => { this.h.desk(); this.drawDesk(); }); }
  drawDesk() {
    this.settle();
    const s = this.now; if (!s) return this.h.shelf(); const l = this.ids(s); this.h.art(this.lead1, ARTS[s.art] ?? ARTS.coral); this.lead1.replaceChildren(make('div', { className: 'art' }), make('div', { className: 'in' }, this.lead(s, true)));
    this.sheets.replaceChildren(...l.map((id, i) => {
      const b = this.h.books(id), e = make('button', { className: 'deskone' + (id === s.cur || s.views?.includes(id) ? ' on' : '') + (this.away(id) ? ' away' : ''), title: b.title, onclick: (c) => { if (c.target.classList.contains('do')) return this.h.run(this.shut(id)); if (this.away(id)) return this.h.run(window.api.outFind(id)); if (s.views?.length === 2 && !s.views.includes(id)) s.views[Math.max(0, s.views.indexOf(s.cur))] = id; s.cur = id; this.resume(s); } }, make('span', { className: 'face' }, faces.pic(b)), make('b', { textContent: b.title }), make('small', { textContent: this.away(id) ? '在单独的窗口里' : `第 ${faces.page(b) + 1} 页` }), l.length > 1 && make('span', { className: 'do', textContent: '关掉' }));
      e.dataset.id = id; return put(e, { '--r': LEAN[i % 6] + 'deg' });
    })); this.#fit();
  }
  // 开得再多，也尽量一眼看全：试每种行数，挑纸最大的那种，每行差不多一样多
  #fit() {
    const box = this.sheets, all = [...box.querySelectorAll('.deskone')], n = all.length, W = box.clientWidth - 60, H = box.clientHeight - 30, as = all.map((e) => this.h.books(e.dataset.id)?.face?.a ?? .707), wide = (a, t) => a > 1.15 ? t * .96 : Math.max(74, t * a); if (!n || W < 1) return;
    const split = (r) => Array.from({ length: r }, (_, k) => [Math.floor(k * n / r), Math.floor((k + 1) * n / r)]); let best = null;
    for (let r = 1; r <= n; r++) { const parts = split(r); let t = Math.min(330, (H - (r - 1) * 24) / r - 60); while (t > 96 && parts.some(([a, b]) => as.slice(a, b).reduce((s, x) => s + wide(x, t), (b - a - 1) * 38) > W)) t -= 4; if (parts.some(([a, b]) => as.slice(a, b).reduce((s, x) => s + wide(x, Math.max(96, t)), (b - a - 1) * 38) > W)) continue; if (!best || t > best.t) best = { t, parts }; }
    const t = Math.max(96, best?.t ?? 96), parts = best?.parts ?? split(n); all.forEach((e, i) => put(e, { '--tall': t + 'px', '--w': wide(as[i], t) + 'px' })); box.replaceChildren(...parts.map(([a, b]) => make('div', { className: 'line' }, all.slice(a, b))));
  }

  // ---- 书架上的几摞 ----
  drawPiles(q, lead, pick) {
    const hit = (s) => !q || s.name.toLowerCase().includes(q) || this.ids(s).some((id) => this.title(id).toLowerCase().includes(q)), l = this.shown().filter(hit), box = this.piles; box.hidden = !l.length; const x = box.lastElementChild?.scrollLeft ?? 0;
    box.replaceChildren(make('header', { className: 'colhead' }, make('h2', { textContent: '几摊 PDF' })), make('div', { className: 'heaps' }, l.map((s) => {
      const ids = this.ids(s), top = ids.includes(s.cur) ? s.cur : ids[0], order = [...ids.filter((id) => id !== top).slice(0, 5), top], n = order.length;
      const heap = make('span', { className: 'heap' }, order.map((id, i) => { const k = n - 1 - i, e = faces.pic(this.h.books(id)); return put(e, { '--x': (k ? SHIFT[(k - 1) % 5] : 0) + 'px', '--y': -k * 2.5 + 'px', '--r': (k ? TURN[(k - 1) % 5] : -.4) + 'deg', '--fan': (i - (n - 1) / 2) * 9 }); }));
      const e = make('button', { className: 'mound', title: '点两下接着读', onclick: () => pick(s), ondblclick: () => this.resume(s) }, heap, make('b', { textContent: s.name }), make('small', { textContent: `${ids.length} 份，${ago(s.opened)}` })); e.dataset.id = s.id; e.setAttribute('aria-pressed', s.id === lead); return e;
    }))); box.lastElementChild.scrollLeft = x; return l;
  }

  #warm() { return faces.warm(this.ids().map((id) => this.h.books(id))); }
  // ---- 纸自己挪过去：同一份在前后两屏里各是哪一块 ----
  #reps() {
    const m = new Map(), at = this.h.at(), s = this.now; if (!s) return m;
    for (const id of this.ids(s)) { const e = at === 'read' ? this.h.seat(id) ?? this.tabs.get(id) : at === 'desk' ? this.sheets.querySelector(`[data-id="${id}"] .face i`) : at === 'shelf' ? this.piles.querySelector(`[data-id="${s.id}"] [data-face="${id}"]`) : null; if (e?.isConnected && e.offsetWidth) m.set(id, e); }
    return m;
  }
  morph(fn) {
    if (!document.startViewTransition || this.moving || document.hidden || still.matches || this.h.quiet()) return fn(); let out; const name = (m) => { for (const [id, e] of m) e.style.viewTransitionName = 'p' + id; }, clear = (m) => { for (const e of m.values()) e.style.viewTransitionName = e.style.viewTransitionClass = ''; }, a = this.#reps(); let b = new Map(); name(a); this.moving = true; document.documentElement.classList.add('morphing');
    const t = document.startViewTransition(async () => { clear(a); out = fn(); out?.catch?.(() => {}); await Promise.race([this.#warm(), new Promise((r) => setTimeout(r, 160))]); b = this.#reps(); name(b); for (const [id, e] of b) if (a.has(id)) e.style.viewTransitionClass = this.tabs.get(id) === a.get(id) ? 'outtab' : this.tabs.get(id) === e ? 'totab' : ''; }); t.ready.catch(() => {}); return t.finished.catch(() => {}).then(() => { clear(b); this.moving = false; document.documentElement.classList.remove('morphing'); return out; });
  }
}
