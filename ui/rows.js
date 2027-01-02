// 大纲：同一张导图换成一行一行写。回车同级、Tab 进一层、Shift+Tab 退一层、⌥↑↓ 换先后。改的就是那张图，两边永远一样
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export class Rows {
  constructor(map, el) { this.c = map; this.el = make('div', { className: 'mrows', hidden: true }); el.append(this.el); this.on = false; this.el.onkeydown = (e) => this.key(e); this.el.oncontextmenu = (e) => e.stopPropagation(); }
  open() { const c = this.c; c.finish(); c.unveil(); c.pick([]); this.on = true; this.el.hidden = false; c.el.classList.add('inrows'); this.sync(); c.drawBar(); this.at(c.top); }
  shut() { if (!this.on) return; const c = this.c; this.keep(); this.on = false; this.el.hidden = true; c.el.classList.remove('inrows'); if (c.m) { c.draw(); c.drawBar(); c.drawStrip(); c.fit(); } }
  get now() { const e = document.activeElement?.closest?.('.mrow'); return e && this.el.contains(e) ? e : null; }
  node(e) { return e && this.c._node(e.dataset.id); }
  // 正在写的那一行先记下
  keep(e = this.now) { const n = this.node(e), c = this.c; if (!n) return; const t = e.lastChild.innerText.replace(/\s+$/, ''); if (n.ex) { const x = c.h.ex(n.ex); if (x && t !== (x.note || '')) c.h.keepNote(n.ex, t); } else { n.t = t; c.commit(); } }
  at(id, end = true) { const e = this.el.querySelector(`.mrow[data-id="${id}"]`)?.lastChild; if (!e) return; e.focus(); const s = getSelection(); s.selectAllChildren(e); end ? s.collapseToEnd() : s.collapseToStart(); e.scrollIntoView({ block: 'nearest' }); }
  sync() {
    if (!this.on || !this.c.m) return; const c = this.c, { kids, parent, roots } = c.shape, e = this.now, held = e && { id: e.dataset.id, t: e.lastChild.innerText, off: getSelection().focusOffset }, out = [], st = (c.root ? [c.root] : roots).map((r) => [r, 0]).reverse();
    while (st.length) { const [i, d] = st.pop(), n = c._node(i), k = kids.get(i); out.push(this.row(n, d, k.length, parent.get(i)?.t)); if (!n.fold) for (const o of [...k].reverse()) st.push([o, d + 1]); }
    const top = this.el.scrollTop; this.quiet = true; this.el.replaceChildren(...out); this.quiet = false; this.el.scrollTop = top; if (!held) return;
    const b = this.el.querySelector(`.mrow[data-id="${held.id}"]`)?.lastChild; if (!b) return; if (b.innerText !== held.t) b.textContent = held.t; b.focus({ preventScroll: true }); if (b.firstChild) getSelection().collapse(b.firstChild, Math.min(held.off, b.firstChild.length ?? 0));
  }
  row(n, d, kids, tag) {
    const c = this.c, x = n.ex && c.xOf(n), e = make('div', { className: 'mrow' + (n.g ? ' g' : n.ex ? ' ex' : '') + (n.g === 'book' ? ' root' : '') }); e.dataset.id = n.id; e.style.paddingLeft = 24 + d * 26 + 'px';
    e.append(make('button', { className: 'tw' + (n.fold ? ' shut' : ''), tabIndex: -1, disabled: !kids, ariaLabel: n.fold ? '展开' : '收起来', onclick: () => { this.keep(); n.fold = !n.fold || undefined; c.commit(); } })); if (tag) e.append(make('em', { textContent: tag })); if (x) { const q = make('q', { textContent: x.quote, title: '回到书里', onclick: () => c.h.jump(n) }); e.append(q); }
    const t = make('span', { className: 't', textContent: x ? c.h.ex(n.ex)?.note ?? '' : n.t ?? '' }); t.contentEditable = x && !c.h.ex(n.ex) ? 'false' : 'plaintext-only'; t.dataset.ph = x ? '批注' : ''; t.onblur = () => { if (!this.quiet && this.on && e.isConnected) { const was = x ? c.h.ex(n.ex)?.note ?? '' : c._node(n.id)?.t; if (was !== t.innerText.replace(/\s+$/, '')) this.keep(e); } }; e.append(t); return e;
  }
  next(e, s) { const l = [...this.el.children], o = l[l.indexOf(e) + s]; if (o) this.at(o.dataset.id); }
  key(e) {
    e.stopPropagation(); if (e.isComposing || e.keyCode === 229) return; const r = this.now, n = this.node(r), c = this.c, k = e.key, go = () => { e.preventDefault(); this.keep(r); };
    if ((e.metaKey || e.ctrlKey) && k.toLowerCase() === 'z') { go(); c.undo(!e.shiftKey); return this.at(n?.id && c._node(n.id) ? n.id : c.top); }
    if (!n || e.metaKey || e.ctrlKey) return; const { parent, kids } = c.shape, L = c.m.links, l = parent.get(n.id), mates = l ? kids.get(l.a) : [], i = mates.indexOf(n.id), fixed = !l || n.id === c.root;
    const redo = () => { c.commit(); this.at(n.id); };
    if (k === 'Escape') { go(); return this.shut(); }
    if (k === 'Enter' && !e.shiftKey) { go(); const o = { id: crypto.randomUUID().slice(0, 13), t: '' }, inn = fixed || kids.get(n.id).length && !n.fold; c.m.nodes.push(o); const a = inn ? n.id : l.a, first = inn && L.findIndex((q) => q.a === n.id); L.splice(inn ? first < 0 ? L.length : first : L.indexOf(l) + 1, 0, { id: crypto.randomUUID().slice(0, 13), a, b: o.id }); c.commit(); return this.at(o.id); }
    if (k === 'Tab') { go(); if (fixed) return; if (e.shiftKey) { const up = parent.get(l.a); if (!up || l.a === c.root) return; L.splice(L.indexOf(l), 1); L.splice(L.indexOf(up) + 1, 0, { ...l, a: up.a }); } else { const to = mates[i - 1]; if (!to) return; L.splice(L.indexOf(l), 1); L.push({ ...l, a: to }); delete c._node(to).fold; } return redo(); }
    if (e.altKey && (k === 'ArrowUp' || k === 'ArrowDown')) { go(); const o = mates[i + (k === 'ArrowUp' ? -1 : 1)]; if (!o) return; const m = parent.get(o), p = L.indexOf(l), q = L.indexOf(m); L[p] = m; L[q] = l; return redo(); }
    if (k === 'ArrowUp' || k === 'ArrowDown') { const s = getSelection(), box = r.lastChild.getBoundingClientRect(), c0 = s.rangeCount && s.getRangeAt(0).getBoundingClientRect(); if (c0?.height && (k === 'ArrowUp' ? c0.top - box.top > c0.height : box.bottom - c0.bottom > c0.height)) return; go(); return this.next(this.el.querySelector(`.mrow[data-id="${n.id}"]`), k === 'ArrowUp' ? -1 : 1); }
    if (k === 'Backspace' && !n.ex && !n.g && !r.lastChild.textContent && !kids.get(n.id).length) { e.preventDefault(); const p = r.previousSibling?.dataset.id; c.m.nodes = c.m.nodes.filter((o) => o !== n); c.m.links = L.filter((q) => q.a !== n.id && q.b !== n.id); c.commit(); if (p) this.at(p); }
  }
}
