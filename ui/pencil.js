// 铅笔：AI 写在书里的字。书里凡是铅笔写的都是 AI，墨水写的是自己。
// 四个来处：掰开两行（写在行间）、点页边空白写一句（它在下面接）、翻到哪儿它自己嘀咕一句（一本一本开）、读完拼成的诗（在 poem.js）
// 页边放得下就写在页边；放不下，写进那一行下面；PDF 撑不开行，又没有页边的，画一条点线，点了浮出来
import { move } from './motion.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const clean = (s, n) => String(s ?? '').replace(/\*\*|^#+\s*/gm, '').replace(/\s*\n+\s*/g, ' ').trim().replace(/^[“"「]([^”"」]*)[”"」]$/, '$1').slice(0, n);
export const SPLIT = '读者把书从选中的这一行下面掰开，想让你用铅笔在行间写几句，帮着读懂这里。只写最要紧的一两点：难在哪、关键的字词是什么意思、和前文怎么接。最多八十个字，一段写完，不换行，不用标题、编号和引号开头，不复述原文，不寒暄。';
const REPLY = '读者在这一行旁边的页边写了下面这句话。用铅笔在它下面接一句，像朋友在书页上回话：直接回应，最多六十个字，不换行，不寒暄，不反问。\n读者写的：';
export const HUM = `你在一本旧书的页边用铅笔写字，书的主人翻到这儿会看见。材料分两段：“前面读过的”和“眼前这一页”。
从“眼前这一页”里挑最值得停一下的一句，在旁边嘀咕一句：指出它和前面哪里对得上或对不上、一个容易滑过去的字、一处没说破的意思。不解释大意，不夸，不提问题考读者，最多三十个字。
真没什么可说的，只回一个字：无。
有的话只回一行，用｜隔开，格式照抄：
眼前这一页里的原话（一字不差，六到二十个字）｜你写的那句｜你提到前文时，前文的原话（一字不差；没提到就空着）`;
const squash = (s) => String(s ?? '').replace(/\s+/g, ''), bareQ = (s) => String(s ?? '').trim().replace(/^[“"「『]+|[”"」』]+$/g, '');
// 它回的那一行：原话得真在这一页里，提到前文的那句也得真有，对不上就不要
export function humOf(raw, page) {
  const l = String(raw ?? '').replace(/\*\*/g, '').split('\n').map((s) => s.trim()).find((s) => /[｜|]/.test(s)); if (!l) return null; const [q, t, old] = l.split(/\s*[｜|]\s*/).map(bareQ), say = clean(t, 80);
  if (squash(q).length < 2 || !say || !squash(page.text).includes(squash(q))) return null; if (squash(old).length > 1 && !squash(page.before + page.text).includes(squash(old))) return null; return { q, say };
}
const W = 104; // 页边最少要这么宽才写得下

export class Pencil {
  // hooks：reader() 眼前的书；book()；save(list) 存；ask(q, 哪一行) → 字或 null；askable() 接没接 AI；pop(rect, 单子)；shut() 收起单子；float(rect, ...)；talk(条) 细讲；toast；quiet() 收起行间批注了没有；lead() 这本书开没开；seen(key, 到哪) 记住读过哪些
  constructor(el, hooks) { this.el = el; this.h = hooks; this.el.setAttribute('aria-label', '写在书里的字'); this.busy = new Set(); this.grip = make('button', { className: 'grip', hidden: true, title: '往下拉，把两行掰开；点一下，还能写一句', ariaLabel: '掰开这两行' }); this.#drag(); this.sized = new ResizeObserver(() => requestAnimationFrame(() => this.h.sized?.())); }
  get list() { return this.h.book()?.pencil ?? []; }
  open() { this.sizedOn?.disconnect?.(); this.sized.observe(this.el); this.inline = null; this.draft = null; clearTimeout(this.humT); this.humNext = 0; this.calm = false; }
  close() { clearTimeout(this.humT); this.sized.disconnect(); cancelAnimationFrame(this.raf); this.el.replaceChildren(); this.draft = this.at = null; }
  // 收起了行间批注，就都不出来
  later() { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.lay()); }
  #put(x) { const b = this.h.book(); if (!b) return; const l = [...this.list], i = l.findIndex((o) => o.id === x.id); i < 0 ? l.push(x) : l[i] = x; b.pencil = l; this.h.save(b, l); }
  drop(x) { const b = this.h.book(); if (!b) return; b.pencil = this.list.filter((o) => o.id !== x.id); this.h.reader()?.ungloss(x.id); this.h.save(b, b.pencil); this.lay(); this.h.toast('擦掉了', '撤销', () => { if (this.h.book()?.id !== b.id) return; this.#put(x); this.lay(); }); }
  // 行间那一条要写的：自己写的用墨水，AI 的用铅笔；来回说了好几句的，行间只放最后一来一回
  #inline(x) { const i = x.says.findLastIndex(([w]) => w === 'me'), mine = i >= 0; return { id: x.id, loc: x.loc, wide: true, m: mine ? x.says[i][1] : '', t: x.says.slice(i + 1).map(([, t]) => t).join('\n') || (this.busy.has(x.id) ? '' : mine ? ' ' : '') }; }
  // 旁边那一半：页边窄，写过的都放在行间
  seed(rd, b) { if (!this.h.quiet()) for (const x of b.pencil ?? []) if (!x.shut) rd.gloss(this.#inline(x)); }
  #room(e) { const r = this.el.getBoundingClientRect(); return { left: e.i ? 0 : e.left - r.left - 30, right: e.i < e.k - 1 ? 0 : r.right - e.right - 30 }; }

  lay() {
    const rd = this.h.reader(), b = this.h.book(); if (!rd || !b || !this.el.offsetWidth) { this.el.replaceChildren(); return; } if (this.holding) return;
    const typing = this.el.querySelector('textarea:focus'), box = this.el.getBoundingClientRect(), cols = this.cols = rd.edges(); if (!cols.length) return; const off = this.h.quiet(), all = off ? [] : this.list, loose = rd.loose();
    const roomy = !this.h.tight?.() && cols.some((c) => { const r = this.#room(c); return Math.max(r.left, r.right) >= W; }); this.inline = !roomy;
    // 哪些写在行间、哪些写在页边，说定了再摆
    const inner = new Set(all.filter((x) => !x.shut && (x.k === 'gap' && !loose || !roomy)).map((x) => x.id)); if (off) for (const x of this.list) if (rd.glosses.has(x.id)) rd.ungloss(x.id);
    for (const x of all) { const on = rd.glosses.get(x.id); if (inner.has(x.id)) { const g = this.#inline(x); if (!on || on.t !== g.t || on.m !== g.m) rd.gloss(g); } else if (on) rd.ungloss(x.id); }
    const seen = rd.visible(all.filter((x) => !inner.has(x.id) || loose)).filter((v) => v.rect.bottom > box.top && v.rect.top < box.bottom), out = [];
    if (this.draft) { const v = rd.visible([this.draft])[0]; if (v) seen.push(v); }
    const sides = new Map();
    for (const v of seen.sort((a, c) => a.top - c.top)) {
      const col = cols.find((c) => v.rect.left >= c.left - 8 && v.rect.left <= c.right + 8 && (c.top == null || v.rect.top >= c.top - 2 && v.rect.top <= c.bottom)); if (!col) continue;
      if (v.x.shut) { const t = make('button', { className: 'tick', title: '掰开看看', ariaLabel: '掰开看看写过的', onclick: () => this.shut(v.x, false) }); t.style.cssText = `left:${col.left - box.left - 27}px;top:${v.rect.bottom - box.top - 3}px`; out.push(t); continue; }
      if (!roomy && v.x !== this.draft) continue; const r = this.#room(col), side = v.x.k === 'gap' || r.right >= W && (r.right >= r.left || col.i) ? r.right >= W ? 'right' : 'left' : r.left >= W ? 'left' : 'right', w = Math.min(176, Math.max(W, r[side])); if (r[side] < W && v.x !== this.draft) continue;
      const e = this.els?.get(v.x)?.isConnected && typing && this.els.get(v.x).contains(typing) ? this.els.get(v.x) : this.#note(v.x); e.style.width = w + 'px'; e.style.left = (side === 'left' ? col.left - box.left - 20 - w : col.right - box.left + 20) + 'px'; e.classList.toggle('l', side === 'left'); e.want = v.rect.top - box.top - 1; const key = side + col.i; sides.has(key) ? sides.get(key).push(e) : sides.set(key, [e]); out.push(e); (this.els ??= new WeakMap()).set(v.x, e);
    }
    out.push(this.grip); this.grip.hidden = true; for (const c of [...this.el.children]) if (!out.includes(c)) c.remove(); for (const e of out) if (e.parentElement !== this.el) this.el.append(e); for (const l of sides.values()) this.#stack(l);
  }
  // 一条挨一条往下排；写不下先把旧的收成一行，再整摞往上让
  #stack(l) {
    const H = this.el.clientHeight, gap = 10; for (const e of l) { e.classList.remove('fold'); e.grow?.(); } let sum = l.reduce((n, e) => n + e.offsetHeight + gap, 0); const keep = l.find((e) => e.contains(document.activeElement)) ?? l.at(-1); for (const e of l) { if (sum <= H - 60) break; if (e === keep) continue; const h = e.offsetHeight; e.classList.add('fold'); sum -= h - e.offsetHeight; }
    let y = 24; for (const e of l) { e.y = Math.max(y, e.want); y = e.y + e.offsetHeight + gap; } let foot = H - 34; for (const e of [...l].reverse()) { e.y = Math.max(8, Math.min(e.y, foot - e.offsetHeight)); foot = e.y - gap; } for (const e of l) e.style.top = e.y + 'px';
  }
  #area(done, value = '', x) { const t = make('textarea', { rows: 1, value, maxLength: 300, ariaLabel: '写在页边', placeholder: '写一句，回车' }), grow = () => { t.style.height = '0'; t.style.height = t.scrollHeight + 'px'; }; let over = false; const end = (go) => { if (over) return; over = true; t.blur(); done(t.value.trim(), go); }; t.oninput = () => { grow(); if (x) x.typed = t.value; }; t.onkeydown = (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); end(true); } if (e.key === 'Escape') { e.preventDefault(); t.value = value; end(false); } }; t.onblur = () => { if (document.hasFocus() || !t.value.trim()) end(false); }; t.grow = grow; return t; }
  #note(x) {
    const e = make('div', { className: 'pnote' }), draft = x === this.draft; if (draft) { const t = this.#area((v, go) => this.#wrote(x, v, go), x.typed ?? '', x); e.append(t); e.grow = t.grow; requestAnimationFrame(() => { if (t.isConnected && this.draft === x) { t.focus({ preventScroll: true }); this.#stack([e]); } }); return e; }
    e.append(...x.says.map(([w, t]) => make('p', { className: w === 'me' ? 'ink' : 'graphite', textContent: t }))); if (this.busy.has(x.id)) e.append(make('p', { className: 'graphite wait', textContent: '……' }));
    else e.append(make('div', { className: 'sub' }, ...this.#acts(x).map(([t, f]) => make('button', { textContent: t, onclick: (v) => { v.stopPropagation(); f(e); } }))));
    e.onclick = () => { if (!e.classList.contains('fold')) return; const l = [...this.el.querySelectorAll('.pnote')].filter((o) => o.style.left === e.style.left); for (const o of l) o.classList.toggle('fold', o !== e); let foot = this.el.clientHeight - 34; for (const o of l.sort((a, b) => a.y - b.y).reverse()) { o.y = Math.max(8, Math.min(o.y, foot - o.offsetHeight)); o.style.top = o.y + 'px'; foot = o.y - 10; } };
    if (this.fresh === x.id) { this.fresh = null; const p = e.querySelector('p.graphite:last-of-type'); if (p) this.#type(p.textContent, (s) => { p.textContent = s; }, p); } return e;
  }
  #acts(x) { return [...(x.k === 'gap' && !this.h.reader()?.loose() ? [['合上', () => this.shut(x, true)]] : []), ['回一句', (e) => this.#back(x, e)], ...(x.k === 'gap' ? [['细讲', () => this.h.talk(x)]] : []), ['删掉', (e) => { if (e?.classList) { e.classList.add('rub'); setTimeout(() => this.drop(x), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 620); } else this.drop(x); }]]; }
  // 一个字一个字写出来；先按全文占好地方
  #type(full, put, el) { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; if (el) el.style.minHeight = ''; const cs = [...full], step = Math.max(14, Math.min(42, 1500 / cs.length)), t0 = performance.now(), go = () => { const n = Math.min(cs.length, Math.ceil((performance.now() - t0) / step)); put(cs.slice(0, n).join('')); if (n < cs.length) requestAnimationFrame(go); }; if (el) requestAnimationFrame(() => { el.style.minHeight = el.offsetHeight + 'px'; go(); }); else go(); }

  // ---- 把手：鼠标挨到正文左边，两行之间露出来 ----
  follow(x, y) {
    if (this.holding || !this.cols?.length) return; const g = this.grip; if (g.matches(':hover')) return; const c = this.cols.find((c) => x > c.left - 58 && x < c.left + (c.p ? (c.right - c.left) * .5 : 14) && (c.top == null || y > c.top && y < c.bottom)); if (!c) { g.hidden = true; return; } if (this.now && performance.now() - this.now < 40) return; this.now = performance.now();
    const at = this.h.reader()?.row(c.left + 4, y - 6, this.cols); if (!at || c.p && (x > at.rect.left + 6 || x < at.rect.left - 64)) { g.hidden = true; return; } this.spot = at; const r = this.el.getBoundingClientRect(), left = c.p ? at.rect.left : c.left; g.style.left = left - r.left - 34 + 'px'; g.style.top = at.rect.bottom - r.top + Math.max(0, at.pitch - (at.rect.bottom - at.rect.top)) / 2 - 13 + 'px'; g.hidden = false;
  }
  leave() { if (!this.holding) this.grip.hidden = true; }
  #had(at) { const k = JSON.stringify(at.loc); return this.list.find((x) => x.k === 'gap' && JSON.stringify(x.loc) === k); }
  #drag() {
    const g = this.grip; g.onpointerdown = (e) => {
      if (e.button || !this.spot) return; e.preventDefault(); this.h.shut(); g.setPointerCapture(e.pointerId); const y0 = e.clientY, at = this.spot, rd = this.h.reader(), had = this.#had(at), can = !rd.loose() && !(had && !had.shut), id = 'drag'; let d = 0, on = false; this.holding = true;
      g.onpointermove = (m) => { d = Math.max(0, m.clientY - y0); if (!can || !on && d < 5) return; if (!on) { on = true; g.classList.add('on'); rd.gloss({ id, loc: at.loc, wide: true, t: '', hold: 0 }); } rd.stretch(id, Math.min(d, at.pitch * 3)); };
      g.onpointerup = g.onpointercancel = (v) => { g.onpointermove = g.onpointerup = g.onpointercancel = null; g.classList.remove('on'); this.holding = false; if (on) rd.ungloss(id); if (v.type === 'pointercancel') return this.lay(); if (on && d > at.pitch * .45) return had ? this.shut(had, false) : this.h.run(this.split(at)); if (!on) this.#offer(at, had); else this.lay(); };
    }; g.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (this.spot) this.#offer(this.spot, this.#had(this.spot)); } };
  }
  #offer(at, had) { const r = this.grip.getBoundingClientRect(); this.h.pop(r, [had ? had.shut ? ['掰开看看', () => this.shut(had, false)] : ['合上', () => this.shut(had, true)] : [this.h.reader().loose() ? '讲讲这一行' : '掰开讲讲', () => this.split(at)], ['写一句', () => this.write(at)]]); }

  // ---- 掰开两行 ----
  async split(at) {
    const b = this.h.book(), x = { id: crypto.randomUUID(), k: 'gap', loc: at.loc, quote: at.quote, chapter: at.chapter, before: (at.near?.before ?? at.before ?? '').slice(-600), after: (at.near?.after ?? at.after ?? '').slice(0, 300), says: [], at: Date.now() };
    if (!await this.h.key()) return this.lay(); if (this.h.book()?.id !== b.id) return; b.pencil = [...this.list, x]; this.busy.add(x.id); this.lay(); await this.#answer(b, x, SPLIT);
  }
  // 问；没问到，还没写过字的就撤掉
  async #answer(b, x, q, extra) {
    try { this.busy.add(x.id); const t = clean(await this.h.ask(b, x, q, extra), 220); if (!t) throw new Error('这次没有答出来，再试一次'); x.says.push(['ai', t]); this.busy.delete(x.id); this.#keep(b, x); this.#show(b, x, t); }
    catch (e) { this.busy.delete(x.id); if (!x.says.length) { const n = this.h.now(b); if (n) n.pencil = (n.pencil ?? []).filter((o) => o.id !== x.id); if (this.h.book()?.id === b.id) this.h.reader()?.ungloss(x.id); } this.lay(); throw e; }
  }
  // 问的时候人可能换了书：写进它自己那一本
  #keep(b, x) { const n = this.h.now(b); if (!n) return; const l = [...(n.pencil ?? [])], i = l.findIndex((o) => o.id === x.id); i < 0 ? l.push(x) : l[i] = x; n.pencil = l; this.h.save(n, l); }
  async #show(b, x, t) {
    if (this.h.book()?.id !== b.id) return; this.fresh = x.id; this.lay(); const rd = this.h.reader(), g = rd?.glosses.get(x.id); if (!g || rd.loose()) { if (g && this.inline) this.open1(x.id, rd.glossSpot(x.id)); return; } this.fresh = null; const all = g.t, head = all.slice(0, all.length - t.length); g.full = all; this.#type(t, (s) => rd.type(x.id, head + s || ' '));
    setTimeout(() => { if (this.h.reader() === rd && rd.glosses.has(x.id) && !rd.visible([x]).length) rd.go(x.loc); }, 420); // 撑开以后整行挪到下一页的，跟过去
  }
  async shut(x, on) { x.shut = on; if (!on) delete x.shut; const n = this.h.book(); this.h.save(n, this.list); if (on) this.h.reader()?.ungloss(x.id); this.lay(); }

  // ---- 页边写一句 ----
  tap(x, y) {
    if (!this.calm || this.h.quiet()) return; const c = this.cols?.find((c) => c.top == null || y > c.top && y < c.bottom ? (() => { const r = this.#room(c); return r.left >= W && x < c.left - 12 && x > c.left - 200 && !c.i || r.right >= W && x > c.right + 12 && x < c.right + 200 && c.i === c.k - 1; })() : false); if (!c) return; const at = this.h.reader()?.row(x, y, this.cols); if (at) this.write(at);
  }
  write(at) {
    this.draft = { id: 'draft', k: 'me', loc: at.loc, quote: at.quote, chapter: at.chapter, before: (at.near?.before ?? at.before ?? '').slice(-600), after: (at.near?.after ?? at.after ?? '').slice(0, 300), says: [] }; const c = this.cols?.[0]; if (this.inline ?? !c) { const d = this.draft; this.draft = null; const t = this.#area((v, go) => { this.h.sink(); this.#wrote(d, v, go); }, '', d); this.h.float(at.rect, t); t.grow(); t.focus({ preventScroll: true }); return; } this.lay();
  }
  #wrote(d, v, go) { if (this.draft === d) this.draft = null; if (!v) return this.lay(); const b = this.h.book(), x = { ...d, id: crypto.randomUUID(), says: [['me', v]], at: Date.now() }; delete x.typed; this.#keep(b, x); this.lay(); if (go) this.h.run(this.#reply(b, x, v)); }
  async #reply(b, x, v) { if (!this.h.askable()) return; this.busy.add(x.id); this.lay(); await this.#answer(b, x, REPLY + v, x.says.length > 1 ? '页边原来写着：\n' + x.says.slice(0, -1).map(([w, t]) => (w === 'me' ? '读者：' : '你：') + t).join('\n') : ''); }
  #back(x, e) { const b = this.h.book(), done = (v, go) => { this.h.sink(); if (!v) return this.lay(); x.says.push(['me', v]); this.#keep(b, x); this.lay(); if (go) this.h.run(this.#reply(b, x, v)); }, t = this.#area(done); if (e?.classList) { e.querySelector('.sub')?.replaceWith(t); e.grow = t.grow; t.grow(); t.focus({ preventScroll: true }); this.#stack([...this.el.querySelectorAll('.pnote')].filter((o) => o.style.left === e.style.left)); return; } this.h.float(this.h.reader().glossSpot(x.id) ?? { left: innerWidth / 2, right: innerWidth / 2, top: 200, bottom: 220 }, t); t.focus({ preventScroll: true }); }
  // 点了行间写的字，或 PDF 里的点线
  open1(id, rect) {
    const x = this.list.find((o) => o.id === id); if (!x) return false; if (this.busy.has(id)) return true; if (!this.h.reader().loose()) { this.h.pop(rect, [...(x.says.length > 2 ? [['从头看', () => this.#whole(x, rect)]] : []), ...this.#acts(x)]); return true; }
    return this.#whole(x, rect);
  }
  #whole(x, rect) {
    this.h.float(rect ?? { left: innerWidth / 2, right: innerWidth / 2, top: 200, bottom: 220 }, ...x.says.map(([w, t]) => make('p', { className: w === 'me' ? 'ink' : 'graphite', textContent: t })), make('div', { className: 'acts' }, ...this.#acts(x).map(([t, f]) => make('button', { textContent: t, onclick: () => { this.h.sink(); f(); } })))); return true;
  }

  // ---- 旧书里的铅笔字：停下来看了一会儿，才有一句 ----
  moved(reflow) { this.later(); if (reflow) return; clearTimeout(this.humT); if (!this.h.lead() || this.h.quiet()) return; this.humT = setTimeout(() => this.hum().catch((e) => { console.warn('铅笔字', e?.message); this.humNext = Date.now() + 120000; }), this.h.dwell ?? 6000); }
  async hum() {
    const b = this.h.book(), rd = this.h.reader(), p = rd?.page?.(); if (!p || !b?.lead || this.humming || Date.now() < (this.humNext ?? 0) || !this.h.askable() || p.text.length < 60) return;
    // 隔上几页才有一处：离上回嘀咕的地方不到一千五百字就不问；回头翻旧的也不问。PDF 隔三页
    const seen = b.leadAt ?? {}, last = seen[p.key]; if (p.key[0] === 'p') { const n = +p.key.slice(1); if ((seen.pages ?? []).some((m) => Math.abs(m - n) < 3)) return; } else if (last != null && p.from < last + 1500) return;
    this.humming = true; try {
      const raw = await this.h.ask(b, { quote: '', before: '', after: '', chapter: p.chapter }, HUM, `前面读过的：\n${p.before}\n\n眼前这一页：\n${p.text.slice(0, 3000)}`), n = this.h.now(b); if (!n) return; n.leadAt = { ...n.leadAt, ...(p.key[0] === 'p' ? { pages: [...(n.leadAt?.pages ?? []), +p.key.slice(1)].slice(-400) } : { [p.key]: p.to }) }; this.h.seen(n, n.leadAt);
      const g = humOf(raw, p); if (!g || this.h.book()?.id !== b.id || this.h.reader() !== rd) return; const f = p.find(g.q); if (!f) return; const x = { id: crypto.randomUUID(), k: 'say', loc: f.loc, quote: f.quote, chapter: p.chapter, before: '', after: '', says: [['ai', g.say]], at: Date.now() }; this.#keep(b, x); this.lay(); const e = this.els?.get(x); if (e?.isConnected) move(e, [{ opacity: 0 }, { opacity: 1 }], 1400);
    } finally { this.humming = false; }
  }
}
