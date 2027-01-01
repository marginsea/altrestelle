// 文章：所见就是所得，不用学记号。顶上两个按钮：样式、插入；空行左边有个 ＋；选中字才有格式；指到哪段，哪段旁边有个抓手。
// 会记号的照打：# - 1. [] > / [[ 都认得，打错了退一格就还原。
// 正文交给 ProseMirror（vendor/prose.js），骨架和 Markdown 的转换在 essay-doc.js
import { keys } from './os.js';
import { EditorState, EditorView, Plugin, PluginKey, TextSelection, NodeSelection, Selection, Decoration, DecorationSet, Slice, Fragment, DOMSerializer, keymap, history, undo, redo, baseKeymap, chainCommands, toggleMark, setBlockType, splitBlockAs, inputRules, InputRule, textblockTypeInputRule, undoInputRule, tableEditing, goToNextCell, addRowAfter, addColumnAfter, deleteRow, deleteColumn, deleteTable, isInTable, gapCursor, dropCursor } from '../vendor/prose.js';
import { schema, blank, toNode, toMd, fromMd, smells, gist, numbers, isUrl, fromCards, STARTS } from './essay-doc.js';
import { face } from './cards.js';
import { ARTS, artFor, nextArt } from './arts.js';
import { move } from './motion.js';
import { say, tongueBtn } from './lang.js';

const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const N = schema.nodes, M = schema.marks, name = (n) => n?.type.name;
export const newId = () => crypto.randomUUID().slice(0, 13);
export const titleOfEssay = (e) => e.title || e.brief?.slice(0, 18) || '没起名的文章';
const snapOf = (x) => ({ quote: x.quote, title: x.title, author: x.author, chapter: x.chapter, note: x.note || '', theirs: x.theirs || '', before: x.before || '', after: x.after || '', art: artFor(x).id, plate: x.plate, bookId: x.bookId, loc: x.loc, source: x.source, created: x.created });

// 能变成的样子：[键, 名字, 字段, 别的叫法]
const TURNS = [['para', '正文', null, 'zw text p'], ['head', '大标题', { level: 1 }, 'dbt h1 bt'], ['head', '中标题', { level: 2 }, 'zbt h2 bt'], ['head', '小标题', { level: 3 }, 'xbt h3 bt'], ['item', '圆点', { kind: 'ul' }, 'yd list lb 列表'], ['item', '编号', { kind: 'ol' }, 'bh number lb 列表'], ['item', '待办', { kind: 'todo' }, 'db todo 清单'], ['quote', '引用', null, 'yy quote'], ['tip', '提示', null, 'ts callout'], ['fold', '折叠', null, 'zd toggle'], ['code', '代码', null, 'dm code']];

// ---- 命令 ----
// 选中的几段都变成同一种；已经是了就变回正文
export const turn = (kind, attrs) => (state, send) => {
  const { $from, from, to } = state.selection; if (kind === 'fold') return makeFold(state, send);
  if (name($from.parent) === 'fold_head') { const t = unfold(state); if (!t) return false; const s = state.apply(t); return turn(kind, attrs)(s, (t2) => { if (send) { for (const st of t2.steps) t.step(st); send(t.setSelection(Selection.near(t.doc.resolve(Math.min(t2.selection.from, t.doc.content.size))))); } }); }
  const type = N[kind], hit = []; state.doc.nodesBetween(from, to, (n, p, par) => { if (n.isTextblock && name(n) !== 'title' && name(n) !== 'fold_head' && par.type.spec.tableRole == null) hit.push([n, p]); }); if (!hit.length) return false;
  const all = hit.every(([n]) => n.type === type && (!attrs || Object.entries(attrs).every(([k, v]) => n.attrs[k] === v))); if (!send) return true;
  const tr = state.tr; for (const [n, p] of hit) { const at = tr.mapping.map(p); if (all) tr.setBlockType(at, at + n.nodeSize, N.para); else tr.setBlockType(at, at + n.nodeSize, type, { ...attrs, ...(kind === 'item' && name(n) === 'item' ? { depth: n.attrs.depth } : {}) }); }
  send(tr.scrollIntoView()); return true;
};
function makeFold(state, send) {
  const { $from } = state.selection, n = $from.parent, at = $from.depth && $from.before(); if (!n.isTextblock || name(n) === 'title' || name(n) === 'fold_head' || isInTable(state)) return false;
  if (send) { const kids = []; n.forEach((c) => { if (c.isText || name(c) === 'ref') kids.push(c); }); const t = state.tr.replaceWith(at, at + n.nodeSize, N.fold.create({ open: true }, [N.fold_head.create(null, kids), N.para.create()])); send(t.setSelection(TextSelection.create(t.doc, at + 2 + Fragment.from(kids).size)).scrollIntoView()); } return true;
}
// 拆开折叠：头变成正文，里面的跟在后面
function unfold(state) { const { $from } = state.selection; if (name($from.parent) !== 'fold_head') return null; const d = $from.depth - 1, f = $from.node(d), at = $from.before(d), tr = state.tr.replaceWith(at, at + f.nodeSize, [N.para.create(null, f.firstChild.content), ...f.content.content.slice(1)]); return tr.setSelection(TextSelection.create(tr.doc, at + 1 + $from.parentOffset)); }
// 往里缩：不能比上一条深出两层
const shift = (d) => (state, send) => {
  const { from, to } = state.selection, tr = state.tr; let any = false; state.doc.nodesBetween(from, to, (n, p) => { if (name(n) !== 'item') return; any = true; const $p = state.doc.resolve(p), prev = $p.nodeBefore, now = tr.doc.nodeAt(p), up = name(prev) === 'item' ? tr.doc.nodeAt(p - prev.nodeSize).attrs.depth + 1 : 0, depth = Math.max(0, Math.min(5, up, now.attrs.depth + d)); if (depth !== now.attrs.depth) tr.setNodeMarkup(p, null, { ...now.attrs, depth }); });
  if (!any) return false; if (send && tr.docChanged) send(tr); return true;
};
const enter = (state, send) => {
  const { $from, empty } = state.selection, n = $from.parent, k = name(n); if (!n.isTextblock) return false; const at = $from.before(), whole = state.selection.$to.sameParent($from);
  if (k === 'title') { const t = state.tr.deleteSelection(), $p = t.selection.$from, rest = t.doc.firstChild.content.cut($p.parentOffset), end = t.doc.firstChild.nodeSize; if (send) { if (rest.size) t.delete($p.pos, end - 1); const next = t.doc.nodeAt(t.doc.firstChild.nodeSize); if (rest.size || !(name(next) === 'para' && !next.content.size)) t.insert(t.doc.firstChild.nodeSize, N.para.create(null, rest)); send(t.setSelection(TextSelection.create(t.doc, t.doc.firstChild.nodeSize + 1)).scrollIntoView()); } return true; }
  if (isInTable(state)) { if (send) send(state.tr.replaceSelectionWith(N.br.create()).scrollIntoView()); return true; }
  if (k === 'fold_head') { if (send) { const t = state.tr.deleteSelection(), $p = t.selection.$from, rest = $p.parent.content.cut($p.parentOffset), f = $p.before($p.depth - 1); t.delete($p.pos, $p.end()); if (!t.doc.nodeAt(f).attrs.open) t.setNodeMarkup(f, null, { open: true }); const b = f + 1 + t.doc.nodeAt(f).firstChild.nodeSize, first = t.doc.nodeAt(b); if (rest.size || !(name(first) === 'para' && !first.content.size)) t.insert(b, N.para.create(null, rest)); send(t.setSelection(TextSelection.create(t.doc, b + 1)).scrollIntoView()); } return true; }
  if (empty && !n.content.size && k === 'item') { if (send) send(n.attrs.depth ? state.tr.setNodeMarkup(at, null, { ...n.attrs, depth: n.attrs.depth - 1 }) : state.tr.setNodeMarkup(at, N.para)); return true; }
  if (empty && !n.content.size && (k === 'quote' || k === 'tip')) { if (send) send(state.tr.setNodeMarkup(at, N.para)); return true; }
  // 折叠里最后一个空行再回车，就出来
  if (empty && !n.content.size && k === 'para' && $from.depth > 1 && name($from.node(-1)) === 'fold' && $from.indexAfter(-1) === $from.node(-1).childCount && $from.node(-1).childCount > 2) { if (send) { const t = state.tr.delete(at, at + n.nodeSize), out = t.mapping.map($from.after(-1)); t.insert(out, N.para.create()); send(t.setSelection(TextSelection.create(t.doc, out + 1)).scrollIntoView()); } return true; }
  if (whole && (k === 'item' || k === 'quote')) return splitBlockAs(() => ({ type: n.type, attrs: k === 'item' ? { ...n.attrs, done: false } : null }))(state, send);
  if (whole && k === 'tip') return splitBlockAs(() => ({ type: N.para }))(state, send); return false;
};
const back = (state, send) => {
  const { $from, empty } = state.selection, n = $from.parent, k = name(n); if (!empty || !n.isTextblock || $from.parentOffset) return false; const at = $from.before();
  if (k === 'title') return true; if (k === 'item' && n.attrs.depth) { if (send) send(state.tr.setNodeMarkup(at, null, { ...n.attrs, depth: n.attrs.depth - 1 })); return true; }
  if (k === 'fold_head') { if (send) send(unfold(state)); return true; } if (['item', 'head', 'quote', 'tip', 'code'].includes(k)) { if (send) send(state.tr.setBlockType(at + 1, at + 1, N.para)); return true; }
  if ($from.depth === 1 && $from.index(0) === 1) { if (send) { const t = state.tr; if (!n.content.size && state.doc.childCount > 2) t.delete(at, at + n.nodeSize); send(t.setSelection(TextSelection.create(t.doc, state.doc.firstChild.nodeSize - 1)).scrollIntoView()); } return true; }
  return false;
};
// ⌘回车：待办打勾；别的，在下面另起一行
const done = (state, send) => { const { $from } = state.selection, n = $from.parent; if (!$from.depth) return false; if (name(n) === 'item' && n.attrs.kind === 'todo') { if (send) send(state.tr.setNodeMarkup($from.before(), null, { ...n.attrs, done: !n.attrs.done })); return true; } if (name(n) === 'title' || isInTable(state)) return false; if (send) { const p = $from.after(name(n) === 'fold_head' ? -1 : undefined), t = state.tr.insert(p, N.para.create()); send(t.setSelection(TextSelection.create(t.doc, p + 1)).scrollIntoView()); } return true; };
const soft = (state, send) => { if (!state.selection.$from.parent.type.contentMatch.matchType(N.br)) return enter(state, send); if (send) send(state.tr.replaceSelectionWith(N.br.create()).scrollIntoView()); return true; };
const codeTab = (state, send) => { if (!state.selection.$from.parent.type.spec.code) return false; if (send) send(state.tr.insertText('  ')); return true; };

// ---- 打字时就成形 ----
const wrapRule = (re, mark) => new InputRule(re, (state, m, start, end) => { const text = m[2], from = end - (m[0].length - 1) + m[1].length, $p = state.doc.resolve(from); if (!text.trim() || !$p.parent.type.allowsMarkType(mark) || state.doc.rangeHasMark(from, end, M.code_)) return null; const inner = state.doc.slice(from + (m[0].length - m[1].length - text.length) / 2, from + (m[0].length - m[1].length - text.length) / 2 + text.length).content, t = state.tr.replaceWith(from, end, inner); return t.addMark(from, from + inner.size, mark.create()).removeStoredMark(mark); });
const rules = [
  textblockTypeInputRule(/^([#＃]{1,3})\s$/, N.head, (m) => ({ level: m[1].length })), textblockTypeInputRule(/^[-*+·]\s$/, N.item, { kind: 'ul' }), textblockTypeInputRule(/^1[.、。)]\s$/, N.item, { kind: 'ol' }), textblockTypeInputRule(/^(?:\[\s?\]|【\s?】)\s$/, N.item, { kind: 'todo' }), textblockTypeInputRule(/^[>》]\s$/, N.quote), textblockTypeInputRule(/^(?:```|···)$/, N.code),
  new InputRule(/^(?:---|———|——-)$/, (state, _m, start) => { const $s = state.doc.resolve(start); if (name($s.parent) !== 'para' || isInTable(state)) return null; const t = state.tr.replaceWith($s.before(), $s.after(), [N.rule.create(), N.para.create()]); return t.setSelection(TextSelection.create(t.doc, $s.before() + 2)); }),
  wrapRule(/(^|[^*])\*\*([^*]+)\*\*$/, M.strong), wrapRule(/(^|[^=])==([^=]+)==$/, M.lit), wrapRule(/(^|[^~])~~([^~]+)~~$/, M.strike), wrapRule(/(^|[^*])\*([^*\s][^*]*)\*$/, M.em), wrapRule(/(^|[^`])`([^`]+)`$/, M.code_),
];

// 拷出去：列表还是真列表，贴到别处认得
class Out extends DOMSerializer {
  serializeFragment(f, o, target) {
    const box = super.serializeFragment(f, o, target), kids = [...box.childNodes]; let st = [];
    for (const e of kids) { if (!e.classList?.contains('it')) { st = []; continue; } const d = Math.min(+e.dataset.depth, st.length), tag = e.dataset.kind === 'ol' ? 'ol' : 'ul', li = document.createElement('li'); st.length = Math.min(st.length, d + 1); let l = st[d]; if (l?.localName !== tag) { l = document.createElement(tag); if (d) st[d - 1].lastChild.append(l); else e.before(l); st[d] = l; } for (const k of ['kind', 'depth', 'done']) if (e.dataset[k] != null) li.dataset[k] = e.dataset[k]; const box2 = document.createElement('p'); box2.append(...e.childNodes); li.append(box2); l.append(li); const s = e.getAttribute('data-pm-slice'); if (s) l.setAttribute('data-pm-slice', s); e.remove(); }
    return box;
  }
}
const outer = new Out(DOMSerializer.nodesFromSchema(schema), DOMSerializer.marksFromSchema(schema));
// 贴进来：把别处的列表、引用摊平；外面的图不收
function flatten(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  for (const i of d.querySelectorAll('script, style, meta, img:not([src^="/pic/"])')) i.remove();
  const inside = (e, box) => { let run = null; for (const c of [...e.childNodes]) { if (/^(UL|OL|P|DIV|BLOCKQUOTE|PRE|TABLE|H[1-6])$/.test(c.nodeName)) { run = null; if (/^(P|DIV)$/.test(c.nodeName) && !c.querySelector('ul, ol, table, pre')) { const n = box(); n.append(...c.childNodes); } else if (/^(P|DIV)$/.test(c.nodeName)) inside(c, box); else box.other(c); } else if (c.textContent.trim() || c.nodeName === 'BR' && run || run) (run ??= box()).append(c); } };
  const list = (l, depth, out) => { for (const li of [...l.children]) { if (/^(UL|OL)$/.test(li.nodeName)) { list(li, depth + 1, out); continue; } if (li.nodeName !== 'LI') continue; const tick = li.querySelector('input[type=checkbox]'), todo = li.dataset.kind === 'todo' || tick && tick.closest('li') === li; let n = 0; const done = li.dataset.done === '1' || !!tick?.hasAttribute('checked'); if (tick) tick.remove(); const box = () => { const e = d.createElement('div'); e.className = 'it'; Object.assign(e.dataset, { kind: todo ? 'todo' : l.nodeName === 'OL' ? 'ol' : 'ul', depth: Math.min(5, depth), ...(done ? { done: 1 } : {}) }); n++; out.push(e); return e; }; box.other = (c) => /^(UL|OL)$/.test(c.nodeName) ? list(c, depth + 1, out) : out.push(c); inside(li, box); if (!n) box(); } };
  for (const l of [...d.querySelectorAll('ul, ol')]) { if (!d.body.contains(l) || l.parentElement.closest('ul, ol')) continue; const out = []; list(l, 0, out); const s = l.getAttribute('data-pm-slice'); if (s && out[0]) out[0].setAttribute('data-pm-slice', s); l.replaceWith(...out); }
  for (const q of [...d.querySelectorAll('blockquote:not([data-ex])')]) { if (!q.querySelector('p, div')) continue; const out = [], box = () => { const e = d.createElement('blockquote'); out.push(e); return e; }; box.other = (c) => out.push(c); inside(q, box); q.replaceWith(...out); }
  return d.body.innerHTML;
}

export class Essay {
  // hooks：ex(id)、cards(书) 排好序的摘录、every()、book(id)、list() 所有文章；save(e)、drop(e)、open(id)、jump(卡片)、look(卡片)、unlink(卡片, 文章)、pickCards(书, 已有的)→[id]、say(话)、copy(字)、file()、md(名, 字, 图)、pdf(e)、home()、read(书)、isFull()、full(开)
  constructor(el, hooks) {
    this.el = el; this.h = hooks; this.e = null; this.views = new Set(); this.solo = false;
    this.bar = make('div', { className: 'ebar' }); this.page = make('div', { className: 'epage' }); this.cover = make('div', { className: 'ecover' }); this.sheet = make('div', { className: 'esheet' }); this.foot = make('section', { className: 'efoot' }); this.raw = make('textarea', { className: 'eraw', spellcheck: false, ariaLabel: 'Markdown', hidden: true }); this.none = make('div', { className: 'enone', hidden: true });
    this.grip = make('button', { className: 'egrip', ariaLabel: '拖动这一段，或者点开', title: '拖着换位置，点一下看能做什么', tabIndex: -1, hidden: true }); this.mark = make('div', { className: 'edrop', hidden: true }); this.plus = make('button', { className: 'eplus', textContent: '+', title: '插东西', ariaLabel: '插东西', tabIndex: -1, hidden: true }); this.toc = make('nav', { className: 'etoc', ariaLabel: '小标题', hidden: true });
    this.bub = make('div', { className: 'ebub', hidden: true }); this.menu = make('div', { className: 'emenu', hidden: true }); this.page.append(this.cover, this.sheet, this.raw, this.foot, this.grip, this.plus, this.mark); if (!hooks.flat) el.append(this.page, this.toc, this.bar, this.none, this.bub, this.menu); else el.append(this.page); if (hooks.flat) return;
    el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' && !e.defaultPrevented) this._esc(e); });
    for (const t of ['dragover', 'drop']) el.addEventListener(t, (e) => { e.preventDefault(); e.stopPropagation(); });
    this.page.addEventListener('pointermove', (e) => this._hover(e)); this.page.addEventListener('pointerleave', (e) => { if (!this.menu._grip && !this.dragging && e.relatedTarget !== this.grip) this.grip.hidden = true; });
    this.page.addEventListener('scroll', () => { this.shutMenu(); this.bub.hidden = true; this.grip.hidden = true; this._here(); }, { passive: true }); this.grip.onpointerdown = (e) => this._drag(e); this.plus.onpointerdown = (e) => e.preventDefault(); this.plus.onclick = () => { this.view.focus(); this._list(this._rows(), this.plus.getBoundingClientRect()); };
    this.page.addEventListener('pointerdown', (e) => { if (e.target === this.page || e.target === this.sheet) { e.preventDefault(); this._tail(e); } });
    document.addEventListener('pointerdown', (e) => { if (!this.menu.contains(e.target) && !this.grip.contains(e.target) && !this.plus.contains(e.target) && !e.target.closest?.('.ebar .drop')) this.shutMenu(); this.down = true; }, true); document.addEventListener('pointerup', () => { this.down = false; setTimeout(() => this.view && this._bubble()); }, true);
    this.raw.oninput = () => { this.dirty = true; clearTimeout(this.t); this.t = setTimeout(() => this.flush(), 700); }; this.raw.onkeydown = (e) => { if (e.key === 'Tab') { e.preventDefault(); document.execCommand('insertText', false, '  '); } };
    this.seen = new ResizeObserver(() => this._outline()); this.seen.observe(el);
  }

  // ---- 打开、合上、存 ----
  open(e, { focus, at } = {}) {
    if (this.e?.id === e.id && this.view) { if (at) this.goto(at); return; } this.close(); this.e = e; this.bookId = e.bookId; this.el.classList.toggle('isnote', !!e.note); this.none.hidden = true; this.page.hidden = false; this.raw.hidden = true; this.sheet.hidden = false;
    let doc; try { doc = toNode(this._fresh(e.doc)); if (doc.childCount < 2 || name(doc.lastChild) !== 'para' && !this.h.flat) doc = doc.copy(doc.content.addToEnd(N.para.create())); } catch (err) { console.warn(err); doc = toNode(blank(e.title)); this.h.say('这篇有一处读不出来，原来的没有动'); this.stuck = true; }
    this.view = new EditorView(this.sheet, {
      state: this._state(doc), attributes: { spellcheck: 'false', 'aria-label': '正文', role: 'textbox', 'aria-multiline': 'true' }, editable: () => !this.h.flat && !this.stuck, clipboardSerializer: outer,
      dispatchTransaction: (tr) => { const v = this.view; v.updateState(v.state.apply(tr)); if (tr.docChanged) this._changed(tr); this._sense(tr); },
      nodeViews: { card: (n, v, p) => new CardView(this, n, v, p), pic: (n, v, p) => new PicView(this, n, v, p) },
      clipboardTextSerializer: (s) => s.content.childCount === 1 && s.content.firstChild.isTextblock ? s.content.firstChild.textBetween(0, s.content.firstChild.content.size, '\n', (l) => name(l) === 'br' ? '\n' : l.attrs.t ?? '') : toMd({ content: s.content }, { x: (n) => this.x(n) }).trim(),
      transformPastedHTML: flatten, handlePaste: (_v, ev) => this._paste(ev), handleDrop: (v, ev) => this._drop(v, ev), handleDOMEvents: { mousedown: (v, ev) => this._press(v, ev), compositionend: () => { setTimeout(() => this.view && this._sense({ docChanged: true })); } },
      clipboardTextParser: (t, $c, plain) => plain || $c.parent.type.spec.code || !smells(t) ? null : new Slice(Fragment.from(toNode(this._fresh(fromMd(t, { find: (n) => this._find(n) }))).content.content.filter((n) => name(n) !== 'title' || n.content.size).map((n) => name(n) === 'title' ? N.head.create({ level: 1 }, n.content) : n)), 0, 0),
    });
    this.drawBar(); this.drawCover(); this.drawFoot(); this._outline(); this.page.scrollTop = 0; if (this.h.flat) return; if (e.note) this.pull();
    move(this.page, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], 300); if (at) this.goto(at); else if (focus) this.focus();
  }
  close() { if (this.e) this.flush(); this.shutMenu(); this.bub.hidden = this.grip.hidden = this.plus.hidden = this.toc.hidden = true; this.view?.destroy(); this.view = null; this.e = null; this.stuck = false; this.views.clear(); this.raw.hidden = true; }
  focus() { this.view?.dispatch(this.view.state.tr.setSelection(TextSelection.create(this.view.state.doc, this.view.state.doc.firstChild.nodeSize - 1))); this.view?.focus(); }
  // 新的一篇，写了东西才存
  create(bookId = '', { doc, title, art } = {}) { const e = { id: newId(), bookId, title: '', brief: '', n: 0, art: art ?? this.h.artFor(bookId), doc: doc ?? blank(title), cards: [], refs: [], created: Date.now() }; if (doc) Object.assign(e, gist(toNode(doc))); return e; }
  _fresh(json) { const titles = new Map(this.h.list().map((e) => [e.id, titleOfEssay(e)])), walk = (n) => n.type === 'card' ? { ...n, attrs: { ...n.attrs, snap: this.h.ex(n.attrs.ex) ? snapOf(this.h.ex(n.attrs.ex)) : n.attrs.snap ?? null } } : n.type === 'ref' && titles.has(n.attrs.id) ? { ...n, attrs: { ...n.attrs, t: titles.get(n.attrs.id) } } : n.content ? { ...n, content: n.content.map(walk) } : n; return walk(json); }
  _find(t) { return this.h.list().find((e) => e.title && e.title === t.trim())?.id ?? null; }
  x(n) { const live = this.h.ex(n.attrs.ex); return live ?? (n.attrs.snap && { id: n.attrs.ex, ...n.attrs.snap, gone: true }); }
  _state(doc) { return EditorState.create({ doc, plugins: this._plugins() }); }
  _changed(tr) { if (this.stuck) return; this.dirty = true; clearTimeout(this.t); this.t = setTimeout(() => this.flush(), 500); this._count(); if (this.foot.firstChild?.className === 'begin') this._start(); if (tr) { clearTimeout(this.t2); this.t2 = setTimeout(() => { this._outline(); if (this.e) this._start(); }, 160); } }
  flush() {
    clearTimeout(this.t); if (!this.dirty || !this.e || this.stuck) return; this.dirty = false; if (!this.raw.hidden) this._readRaw();
    const doc = this.view.state.doc, g = gist(doc), e = this.e; if (!e.updated && !g.title && !g.n && !g.cards.length && doc.childCount < 3 && !doc.child(1).isAtom) return;
    if (e.note) { const now = new Set(g.cards); e.gone = [...new Set([...(e.gone ?? []), ...(e.cards ?? []).filter((i) => this.h.ex(i))])].filter((i) => !now.has(i)); } // 从笔记里拿掉的，不再自己跑回来
    Object.assign(e, g, { doc: this._fresh(doc.toJSON()), updated: Date.now() }); this.h.save(e); this._name();
  }
  // 卡片那边变了：文章里的跟着变
  sync() { if (!this.e) return; if (this.e.note) this.pull(); for (const v of this.views) v.draw(); this.drawFoot(); }
  // 笔记：书里划了新的，按先后插到该在的那一章；撕掉的拿走。自己写的字一个不动
  pull() {
    const v = this.view, e = this.e; if (!v || this.stuck || !this.raw.hidden || v.composing) return; const xs = this.h.cards(e.bookId), at = new Map(xs.map((x, i) => [x.id, i])), t = v.state.tr, skip = new Set([...(e.gone ?? []), ...(e.cards ?? [])]); let fresh = null;
    const drop = []; t.doc.descendants((n, p) => { if (name(n) === 'card' && !this.h.ex(n.attrs.ex)) drop.push([p, p + n.nodeSize]); }); for (const [a, b] of drop.reverse()) t.doc.resolve(a).parent.childCount > 1 ? t.delete(a, b) : t.replaceWith(a, b, N.para.create());
    const had = new Set(gist(t.doc).cards);
    for (const x of xs) {
      if (had.has(x.id) || skip.has(x.id)) continue; const list = []; t.doc.forEach((n, p) => list.push([n, p, p + n.nodeSize])); const i = at.get(x.id), card = N.card.create({ ex: x.id, as: 'strip', snap: snapOf(x) }), isCard = (n) => name(n) === 'card' && at.has(n.attrs.ex), chap = (k) => xs[at.get(list[k][0].attrs.ex)].chapter || '';
      let prev = -1, next = -1; list.forEach(([n], k) => { if (!isCard(n)) return; if (at.get(n.attrs.ex) < i) prev = k; else if (next < 0) next = k; }); if (next >= 0 && next < prev) next = -1;
      const c = x.chapter || '', head = c ? [N.head.create({ level: 1 }, schema.text(c.replace(/\s+/g, ' ').trim() || c))] : [], own = (k) => list[k] && name(list[k][0]) === 'head' && list[k][0].textContent === head[0]?.textContent; let pos, put = [card];
      if (prev >= 0) { let k = prev + 1; while (k < list.length && name(list[k][0]) !== 'head' && !isCard(list[k][0])) k++; if (k === list.length) while (k > prev + 1 && name(list[k - 1][0]) === 'para' && !list[k - 1][0].content.size) k--; if (chap(prev) !== c) { let q = list.length; if (next >= 0) { q = next; while (q > k && name(list[q][0]) !== 'head') q--; if (name(list[q][0]) !== 'head') q = next; } const h = list.findIndex((_l, i2) => i2 >= k && i2 <= q && own(i2)); if (h >= 0) k = h + 1; else { k = q; if (k === list.length) while (k > prev + 1 && name(list[k - 1][0]) === 'para' && !list[k - 1][0].content.size) k--; put = [...head, card]; } } pos = list[k]?.[1] ?? t.doc.content.size; }
      else if (next >= 0) { let k = next; if (chap(next) !== c) { if (name(list[k - 1][0]) === 'head') k--; put = [...head, card]; } pos = list[k][1]; }
      else { const h = list.findIndex((_l, k) => own(k)); if (h >= 0) pos = list[h][2]; else { let k = list.length; while (k > 1 && name(list[k - 1][0]) === 'para' && !list[k - 1][0].content.size) k--; pos = list[k]?.[1] ?? t.doc.content.size; put = [...head, card]; } }
      t.insert(pos, put); fresh = x.id; had.add(x.id);
    }
    if (!t.docChanged) return; v.dispatch(t.setMeta('addToHistory', false)); this.dirty = true; this.flush(); return fresh;
  }

  // ---- 插件 ----
  _plugins() {
    const list = [
      new Plugin({ props: { handleKeyDown: (_v, e) => this._menuKey(e) } }),
      keymap({
        Enter: enter, 'Shift-Enter': soft, 'Mod-Enter': done, Backspace: chainCommands(undoInputRule, back), Tab: chainCommands(goToNextCell(1), codeTab, shift(1), () => true), 'Shift-Tab': chainCommands(goToNextCell(-1), shift(-1), () => true),
        'Mod-z': undo, 'Mod-Shift-z': redo, 'Mod-b': toggleMark(M.strong), 'Mod-i': toggleMark(M.em), 'Mod-e': toggleMark(M.lit), 'Mod-Shift-x': toggleMark(M.strike), 'Mod-Shift-c': toggleMark(M.code_),
        'Mod-Alt-0': turn('para'), 'Mod-Alt-1': turn('head', { level: 1 }), 'Mod-Alt-2': turn('head', { level: 2 }), 'Mod-Alt-3': turn('head', { level: 3 }), 'Alt-ArrowUp': () => this._hop(-1), 'Alt-ArrowDown': () => this._hop(1), 'Mod-s': () => { this.flush(); return true; },
      }),
      inputRules({ rules }), keymap(baseKeymap), history(), gapCursor(), dropCursor({ color: 'var(--line)', width: 3 }), tableEditing(),
      new Plugin({ props: { decorations: (s) => this._deco(s) } }),
      // 最后一块要是图、卡片、表格，底下总留一行能写
      new Plugin({ appendTransaction: (trs, _o, s) => { if (!trs.some((t) => t.docChanged)) return null; const l = s.doc.lastChild; return l.isTextblock && name(l) !== 'title' && name(l) !== 'code' ? null : s.tr.insert(s.doc.content.size, N.para.create()); } }),
    ]; return this.h.flat ? list.slice(-2, -1) : list;
  }
  _deco(s) {
    const out = [], { $from, empty } = s.selection; numbers(s.doc, (n, p, k) => out.push(Decoration.node(p, p + n.nodeSize, { 'data-n': k }))); if (this.h.flat) return DecorationSet.create(s.doc, out);
    const t = s.doc.firstChild, only = s.doc.childCount === 2 && s.doc.child(1).type === N.para && !s.doc.child(1).content.size; if (!t.content.size) out.push(Decoration.node(0, t.nodeSize, { class: 'ph', 'data-ph': say('题目') }));
    if (only) out.push(Decoration.node(t.nodeSize, s.doc.content.size, { class: 'ph', 'data-ph': say('写点什么') }));
    else if (empty && !$from.parent.content.size && $from.depth) { const k = name($from.parent), ph = k === 'para' ? isInTable(s) ? '' : '接着写，点 + 插东西' : { head: '标题', item: '', quote: '引用', tip: '提示', code: '代码', fold_head: '折叠的标题' }[k]; if (ph) out.push(Decoration.node($from.before(), $from.after(), { class: 'ph', 'data-ph': ph })); }
    s.doc.descendants((n, p) => { if (name(n) === 'fold_head' && !n.content.size && !(empty && $from.parent === n)) out.push(Decoration.node(p, p + n.nodeSize, { class: 'ph', 'data-ph': say('折叠的标题') })); });
    return DecorationSet.create(s.doc, out);
  }

  // ---- 打 / 、[[ 出来的单子 ----
  _sense(tr) {
    this._bubble(); this._plus(); this._style(); const s = this.view.state, { $from, empty } = s.selection; if (this.menu._grip || this.view.composing) return; if (!empty || !$from.parent.isTextblock || $from.parent.type.spec.code || !$from.parent.type.contentMatch.matchType(schema.nodes.text) || name($from.parent) === 'title') return this._ask(null);
    const before = $from.parent.textBetween(0, $from.parentOffset, '', '\ufffc'), rest = $from.parent.textBetween($from.parentOffset, $from.parent.content.size, '', '\ufffc'), block = !['fold_head'].includes(name($from.parent)) && !isInTable(s); let m;
    if ((m = before.match(/(?:\[\[|【【)([^\][】【]{0,30})$/))) { if (tr.docChanged || this.ask) return this._ask('ref', m[1], $from.pos - m[0].length); }
    else if (block && (m = before.match(/(?:^|\s)[/／]([^\s/／]{0,12})$/) ?? (!rest && before.match(/^、([^\s、]{0,8})$/)))) { if (tr.docChanged || this.ask) return this._ask('add', m[1], $from.pos - m[1].length - 1); }
    this._ask(null);
  }
  _ask(kind, q = '', from = 0) {
    if (!kind) { if (this.ask) this.shutMenu(); this.ask = this.hush = null; return; } if (this.hush === from) return; q = q.trim().toLowerCase();
    const cut = () => { const v = this.view, to = v.state.selection.from; v.dispatch(v.state.tr.delete(from, to)); }, fresh = !this.ask; this.ask = { kind, from }; let rows;
    if (kind === 'add') { rows = this._adds().filter(([t, , k]) => !q || t.includes(q) || k.split(' ').some((w) => w.startsWith(q))).map(([t, fn, k, sign, head]) => ({ t, sign, head: q ? null : head, fn: () => { cut(); fn(); } })); }
    else { const es = this.h.list().filter((e) => e.id !== this.e.id && (!q || titleOfEssay(e).toLowerCase().includes(q))).sort((a, b) => b.updated - a.updated).slice(0, 6); rows = es.map((e, i) => ({ t: titleOfEssay(e), sub: this.h.book(e.bookId)?.title, head: i ? null : '连到文章', fn: () => { cut(); this._ref(e); } })); if (q) { rows.push({ t: `新写一篇“${q}”`, head: es.length ? '' : '连到文章', fn: () => { cut(); const e = this.create(this.e.bookId, { title: q }); Object.assign(e, gist(toNode(e.doc)), { updated: Date.now() }); this.h.save(e); this._ref(e); } }); } this.h.every().filter((x) => q && (x.quote + x.note).toLowerCase().includes(q)).slice(0, 5).forEach((x, i) => rows.push({ t: x.quote.slice(0, 40), sub: `《${x.title}》`, head: i ? null : '放进卡片', fn: () => { cut(); this.addCards([x.id]); } })); if (!rows.length) rows.push({ t: '打几个字，找文章，也找卡片', off: true }); }
    if (!rows.length) return this.shutMenu(); const c = this.view.coordsAtPos(from); this._list(rows, { left: c.left, top: c.top, bottom: c.bottom }, !fresh);
  }
  _ref(e) { const v = this.view; v.dispatch(v.state.tr.replaceSelectionWith(N.ref.create({ id: e.id, t: titleOfEssay(e) })).scrollIntoView()); v.focus(); }
  _adds() {
    const go = (k, a) => () => { turn(k, a)(this.view.state, this.view.dispatch); this.view.focus(); };
    return [['卡片', () => this.pickCards(), 'kp card 摘录', '❝', '插进来'], ['图片', () => this.pickPic(), 'tp image pic', '▨'], ['表格', () => this.table(), 'bg table', '⊞'], ['另一篇文章', () => this.pickRef(), 'wz link page 连 文章', '↗'], ['分隔线', () => this.put(N.rule.create()), 'fgx line hr', '—'], ...TURNS.map(([k, t, a, w], i) => [t, go(k, a), w, { 正文: '文', 大标题: '一', 中标题: '二', 小标题: '三', 圆点: '•', 编号: '1.', 待办: '☐', 引用: '｜', 提示: '■', 折叠: '▸', 代码: '‹›' }[t], i ? null : '这一段写成'])];
  }
  _rows() { return this._adds().map(([t, fn, , sign, head]) => ({ t, fn, sign, head })); }
  // 样式：光标在的这一段现在是什么、能写成什么。右边灰字是捷径，不看也行
  _nowStyle() { const n = this.view?.state.selection.$from.parent; if (!n) return ''; const k = name(n); return k === 'title' ? '题目' : k === 'fold_head' ? '折叠' : TURNS.find(([t, , a]) => t === k && (!a || Object.entries(a).every(([x, y]) => n.attrs[x] === y)))?.[1] ?? '正文'; }
  _style() { if (this.sty) this.sty.textContent = this._nowStyle(); }
  styles(at) { const now = this._nowStyle(), v = this.view, HINT = { 大标题: '# 空格', 中标题: '## 空格', 小标题: '### 空格', 圆点: '- 空格', 编号: '1. 空格', 待办: '[] 空格', 引用: '> 空格' }; if (now === '题目') return this.h.say('题目就是题目，先点到正文里'); this._list(TURNS.map(([k, t, a]) => ({ t, sub: HINT[t], look: k + (a?.level ?? ''), on: t === now, fn: () => { if (t !== now) turn(k, a)(v.state, v.dispatch); v.focus(); } })), at.getBoundingClientRect()); }
  inserts(at) { this._list(this._rows().slice(0, 5).map((r) => ({ ...r, head: null })), at.getBoundingClientRect()); }
  // 空行左边的 ＋：光标在哪个空行，它就在哪
  _plus() { const g = this.plus, v = this.view, s = v?.state, $f = s?.selection.$from, on = s && this.raw.hidden && !this.stuck && s.selection.empty && name($f.parent) === 'para' && !$f.parent.content.size && !isInTable(s); g.hidden = !on; if (!on) return; const e = v.nodeDOM($f.before()); if (!e?.getBoundingClientRect) { g.hidden = true; return; } const r = e.getBoundingClientRect(), p = this.page.getBoundingClientRect(); g.style.left = r.left - p.x - 31 + 'px'; g.style.top = r.top - p.y + this.page.scrollTop + r.height / 2 - 13 + 'px'; if (this.held?.pos === $f.before()) this.grip.hidden = true; }
  async pickRef() { const e = this.e, to = await this.h.pickEssay(e); if (this.e !== e || !this.view) return; this.view.focus(); if (to) this._ref(to); }
  // 一张竖单子：打出来的、抓手点开的、“更多”，都是它
  _list(rows, at, keep) {
    const el = this.menu, was = keep ? this.pointed : 0; this.rows = []; el.replaceChildren(); el.classList.remove('dark');
    for (const r of rows) { if (r.head != null) el.append(make('h4', { textContent: r.head })); if (r.el) { el.append(r.el); continue; } const b = make('button', { type: 'button', tabIndex: -1, disabled: !!r.off }, ...(r.sign ? [make('i', { textContent: r.sign })] : []), make('span', { textContent: r.t }), ...(r.sub ? [make('small', { textContent: r.sub })] : [])); if (r.look) b.dataset.look = r.look; b.onpointerdown = (e) => e.preventDefault(); b.onclick = () => { this.shutMenu(); this.ask = null; r.fn(); }; if (r.on) b.setAttribute('aria-pressed', true); el.append(b); if (!r.off) { const i = this.rows.length; b.onpointermove = () => { if (this.pointed !== i) this._point(i); }; this.rows.push(b); } }
    el.hidden = false; if (!keep) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; } el.scrollTop = 0; el.style.maxHeight = ''; const o = this.el.getBoundingClientRect(), w = el.offsetWidth, below = innerHeight - at.bottom - 20, above = at.top - o.y - this.bar.offsetHeight - 16, up = el.offsetHeight > below && below < 230 && above > below; if (el.offsetHeight > Math.max(150, up ? above : below)) el.style.maxHeight = Math.max(150, up ? above : below) + 'px'; const h = el.offsetHeight; el.style.left = Math.max(10, Math.min(at.left, innerWidth - w - 10)) - o.x + 'px'; el.style.top = (up ? at.top - h - 8 : Math.min(at.bottom + 8, innerHeight - h - 10)) - o.y + 'px'; this._point(Math.min(was, this.rows.length - 1));
  }
  _point(i, show) { this.pointed = i; this.rows.forEach((r, k) => r.classList.toggle('on', k === i)); if (show) this.rows[i]?.scrollIntoView({ block: 'nearest' }); }
  _menuKey(e) { if (this.menu.hidden || e.isComposing) return false; const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d && this.rows.length) { this._point((this.pointed + d + this.rows.length) % this.rows.length, true); return true; } if ((e.key === 'Enter' || e.key === 'Tab') && this.rows.length) { this.rows[this.pointed]?.onclick(); return true; } if (e.key === 'Escape') { this.hush = this.ask?.from ?? null; this.shutMenu(); return true; } return false; }
  shutMenu() { if (this.menu.hidden) return; this.menu.hidden = true; this.menu._grip = false; }
  _esc() { if (!this.menu.hidden) return this.shutMenu(); if (!this.bub.hidden) { this.bub.hidden = true; const s = this.view?.state; if (s && !s.selection.empty) this.view.dispatch(s.tr.setSelection(TextSelection.near(s.selection.$to))); return this.view?.focus(); } if (this.el.contains(document.activeElement) && document.activeElement !== document.body) { document.activeElement.blur(); return; } this.h.leave(); }

  // ---- 选中字才有的一排 ----
  _bubble() {
    const v = this.view, b = this.bub; if (!v || b.contains(document.activeElement)) return; const s = v.state, { from, to, empty, $from } = s.selection, text = s.selection instanceof TextSelection && !empty && name($from.parent) !== 'title' && !$from.parent.type.spec.code, link = empty && $from.depth && ($from.marks().find((m) => m.type === M.link)), tab = empty && isInTable(s);
    if (this.down && text || !v.hasFocus() || !text && !link && !tab || !this.menu.hidden || v.composing) { b.hidden = true; return; }
    const on = (m) => { let all = true; s.doc.nodesBetween(from, to, (n) => { if (n.isText && !m.isInSet(n.marks)) all = false; }); return all; }, btn = (t, tip, fn, press, cls = '') => { const e = make('button', { type: 'button', textContent: t, title: tip, className: cls, onclick: () => { fn(); } }); e.onpointerdown = (x) => x.preventDefault(); if (press != null) e.setAttribute('aria-pressed', press); return e; }, run = (c) => () => { c(v.state, v.dispatch, v); v.focus(); };
    if (text) { const k = $from.parent, now = TURNS.find(([t, , a]) => t === name(k) && (!a || Object.entries(a).every(([x, y]) => k.attrs[x] === y)))?.[1] ?? '折叠'; b.replaceChildren(...(isInTable(s) || name(k) === 'fold_head' ? [] : [btn(now, '换成别的', () => this._list(TURNS.filter(([t]) => t !== 'fold').map(([t, n, a]) => ({ t: n, on: n === now, fn: run(turn(t, a)) })), b.firstChild.getBoundingClientRect()), null, 'kind')]), ...[['加粗', '⌘B', M.strong, 'b'], ['标亮', '⌘E', M.lit, 'l'], ['划掉', '⌘⇧X', M.strike, 's'], ['斜体', '⌘I', M.em, 'i']].map(([t, tip, m, c]) => btn(t, keys(tip), run(toggleMark(m)), on(m), 'm ' + c)), btn('链接', '连到一个网址', () => this._link(from, to), on(M.link), 'm')); }
    else if (link) { let a = $from.pos, z = a; const p = $from.parent, base = $from.start(); p.forEach((n, o) => { if (link.isInSet(n.marks) && base + o <= $from.pos && base + o + n.nodeSize >= $from.pos) { a = base + o; z = a + n.nodeSize; } }); b.replaceChildren(make('span', { textContent: link.attrs.href.replace(/^https?:\/\/(www\.)?/, '').slice(0, 36) }), btn('打开', '用浏览器打开', () => this.h.out(link.attrs.href)), btn('改', '换个地址', () => this._link(a, z, link.attrs.href)), btn('去掉', '去掉链接', run((st, send) => send(st.tr.removeMark(a, z, M.link))))); }
    else b.replaceChildren(btn('加一行', '', run(addRowAfter)), btn('加一列', '', run(addColumnAfter)), btn('删这行', '', run(deleteRow)), btn('删这列', '', run(deleteColumn)), btn('删表格', '', run(deleteTable)));
    const c1 = v.coordsAtPos(from), c2 = v.coordsAtPos(to, -1); let at = { left: Math.min(c1.left, c2.left), right: c1.top === c2.top ? c2.right : Math.max(c1.left, c2.right), top: c1.top, bottom: c2.bottom }; if (tab) { const t = v.domAtPos($from.pos).node, r = (t.nodeType === 1 ? t : t.parentElement).closest('table').getBoundingClientRect(); at = { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; } this._float(at);
  }
  _float(r) { const b = this.bub, was = b.hidden; b.hidden = false; if (was) { b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; } const o = this.el.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight, top = r.top - h - 9; b.style.left = Math.max(o.x + 8, Math.min((r.left + r.right) / 2 - w / 2, o.right - w - 8)) - o.x + 'px'; b.style.top = (top > o.y + 46 ? top : Math.min(r.bottom + 10, o.bottom - h - 10)) - o.y + 'px'; }
  _link(from, to, href = '') {
    const v = this.view, i = make('input', { type: 'text', value: href, placeholder: '贴上网址，回车', ariaLabel: '网址', spellcheck: false }); this.bub.replaceChildren(i); i.focus(); i.select(); let over;
    const end = (ok) => { if (over) return; let u = i.value.trim(); if (u && !/^[a-z]+:/i.test(u)) u = 'https://' + u; if (ok && u && !isUrl(u)) return this.h.say('这不像网址'); over = 1; this.bub.hidden = true; if (ok) { const t = v.state.tr.removeMark(from, to, M.link); if (u) t.addMark(from, to, M.link.create({ href: u })); v.dispatch(t.setSelection(TextSelection.create(t.doc, to))); } v.focus(); };
    i.onkeydown = (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); end(true); } if (e.key === 'Escape') { e.preventDefault(); end(false); } }; i.onblur = () => { over = 1; this.bub.hidden = true; };
  }

  // ---- 插东西 ----
  // 放在光标这一块下面；这一行是空的就占掉它。在表格里、折叠头里就放到外面去
  put(...nodes) {
    const v = this.view, s = v.state, { $to } = s.selection; let d = $to.depth; while (d > 0 && !(name($to.node(d - 1)) === 'doc' || name($to.node(d - 1)) === 'fold')) d--; const tr = s.tr; let at;
    if (!d) at = s.selection.to || s.doc.content.size; else { const n = $to.node(d), p = $to.before(d); at = p + n.nodeSize; if (name(n) === 'para' && !n.content.size) { tr.delete(p, at); at = p; } }
    if (at < s.doc.firstChild.nodeSize) at = s.doc.firstChild.nodeSize; const f = Fragment.from(nodes); let end = at + f.size; const parent = tr.doc.resolve(at).parent; if (tr.doc.nodeAt(at)?.isTextblock !== true || !parent) { tr.insert(at, f.append(Fragment.from(N.para.create()))); } else tr.insert(at, f);
    tr.setSelection(Selection.near(tr.doc.resolve(Math.min(end + 1, tr.doc.content.size)))); v.dispatch(tr.scrollIntoView()); v.focus(); return at;
  }
  addCards(ids, at) {
    const ns = ids.map((i) => this.h.ex(i)).filter(Boolean).map((x) => N.card.create({ ex: x.id, as: 'strip', snap: snapOf(x) })); if (!ns.length) return; const v = this.view; let p;
    if (at == null) p = this.put(...ns); else { const t = v.state.tr.insert(at, ns); v.dispatch(t); p = at; } requestAnimationFrame(() => { const e = v.nodeDOM(p); if (e?.classList) move(e, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], 380); });
  }
  async pickCards() { const e = this.e, had = new Set(gist(this.view.state.doc).cards), ids = await this.h.pickCards(e.bookId, had); if (this.e !== e || !this.view) return; this.view.focus(); if (ids?.length) this.addCards(ids); }
  table() { const cell = (t) => N[t].create(null, N.para.create()), row = (t) => N.table_row.create(null, [cell(t), cell(t), cell(t)]), at = this.put(N.table.create(null, [row('table_header'), row('table_cell'), row('table_cell')])), v = this.view; v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, at + 4))); }
  async pickPic() { const fs = await this.h.file('image/png,image/jpeg,image/gif,image/webp'); await this.pics(fs); }
  async pics(files, at) { const e = this.e, ns = []; for (const f of files) { try { ns.push(N.pic.create({ src: await this.h.addPic(new Uint8Array(await f.arrayBuffer())), alt: '' })); } catch (err) { this.h.say(err.message); } } if (!ns.length || this.e !== e) return; if (at == null) this.put(...ns); else this.view.dispatch(this.view.state.tr.insert(at, ns)); }
  _paste(ev) {
    const fs = [...ev.clipboardData?.files ?? []].filter((f) => /^image\//.test(f.type)); if (fs.length && !ev.clipboardData.getData('text/html').match(/<(p|table|h\d|li)\b/i)) { this.pics(fs); return true; }
    const t = ev.clipboardData?.getData('text/plain').trim(), s = this.view.state, { from, to, empty, $from } = s.selection; if (!empty && isUrl(t) && $from.parent.type.allowsMarkType(M.link) && s.selection instanceof TextSelection) { this.view.dispatch(s.tr.addMark(from, to, M.link.create({ href: t }))); return true; }
    if (empty && isUrl(t) && $from.parent.type.allowsMarkType(M.link)) { this.view.dispatch(s.tr.replaceSelectionWith(schema.text(t, [M.link.create({ href: t })]), false).scrollIntoView()); return true; } return false;
  }
  _spot(y) { const bs = this._blocks(); let best = null; for (const b of bs) for (const [at, py] of [[b.pos, b.rect.top], [b.pos + b.node.nodeSize, b.rect.bottom]]) { const d = Math.abs(y - py); if (!best || d < best.d - .5) best = { at, y: py, d, left: b.rect.left, w: b.rect.width }; } return best; }
  _drop(_v, ev) { const id = ev.dataTransfer?.getData('text/reader-ex'), fs = [...ev.dataTransfer?.files ?? []].filter((f) => /^image\//.test(f.type)); if (!id && !fs.length) return false; const at = this._spot(ev.clientY)?.at; if (id) this.addCards([id], at); else this.pics(fs, at); return true; }
  // 点在记号上：待办打勾、折叠开合；点文章的名字就过去
  _press(v, ev) {
    if (ev.button) return false; const t = ev.target.nodeType === 1 ? ev.target : ev.target.parentElement, ref = t.closest('.eref'), a = t.closest('a[href]'); if (ref && !this.h.flat) { ev.preventDefault(); this.h.open(ref.dataset.id); return true; } if (a && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); this.h.out(a.getAttribute('href')); return true; }
    const it = t.closest('.it[data-kind=todo], .fh'); if (!it) return false; const r = it.getBoundingClientRect(), pad = parseFloat(getComputedStyle(it).paddingLeft); if (ev.clientX > r.left + pad - 3) return false; ev.preventDefault();
    if (it.classList.contains('fh')) { const p = v.posAtDOM(it, 0), $p = v.state.doc.resolve(p), f = $p.before($p.depth - 1); v.dispatch(v.state.tr.setNodeMarkup(f, null, { open: !v.state.doc.nodeAt(f).attrs.open }).setMeta('addToHistory', false)); return true; }
    const p = v.state.doc.resolve(v.posAtDOM(it, 0)).before(), n = v.state.doc.nodeAt(p); v.dispatch(v.state.tr.setNodeMarkup(p, null, { ...n.attrs, done: !n.attrs.done })); return true;
  }
  _tail(e) { const v = this.view; if (!v || !this.raw.hidden) return; const last = v.dom.lastElementChild?.getBoundingClientRect(); if (last && e.clientY > last.bottom) { const s = v.state, l = s.doc.lastChild, t = s.tr; if (l.content.size || !l.isTextblock) t.insert(s.doc.content.size, N.para.create()); v.dispatch(t.setSelection(Selection.atEnd(t.doc))); v.focus(); } }

  // ---- 抓手：拖着换位置，点一下看能做什么 ----
  _blocks() { const v = this.view, out = [], walk = (n, from) => n.forEach((c, o) => { const pos = from + o, k = name(c); if (k === 'title' || k === 'fold_head') return; const dom = v.nodeDOM(pos); if (!dom?.getBoundingClientRect) return; const rect = dom.getBoundingClientRect(); if (!rect.height) return; out.push({ pos, node: c, dom, rect }); if (k === 'fold' && c.attrs.open) walk(c, pos + 1); }); walk(v.state.doc, 0); return out; }
  _hover(e) {
    if (this.dragging || this.menu._grip || !this.view || !this.raw.hidden || e.buttons || this.grip.contains(e.target)) return; cancelAnimationFrame(this.raf); const y = e.clientY;
    this.raf = requestAnimationFrame(() => { if (!this.view) return; let hit = null; for (const b of this._blocks()) if (y >= b.rect.top - 3 && y <= b.rect.bottom + 3) hit = b; const g = this.grip; if (!hit || !this.plus.hidden && name(hit.node) === 'para' && !hit.node.content.size && this.view.state.selection.$from.parent === hit.node) { g.hidden = true; return; } if (this.held?.pos === hit.pos && this.held.node === hit.node && !g.hidden) return; this.held = hit; const p = this.page.getBoundingClientRect(), line = hit.node.isTextblock ? Math.min(hit.rect.height, parseFloat(getComputedStyle(hit.dom).lineHeight) + 2 * parseFloat(getComputedStyle(hit.dom).paddingTop) || 30) : 34; g.hidden = false; g.style.left = hit.rect.left - p.x - 27 + 'px'; g.style.top = hit.rect.top - p.y + this.page.scrollTop + line / 2 - 13 + 'px'; });
  }
  // 一条列表带着它底下的一起走
  _run(b) { let to = b.pos + b.node.nodeSize; if (name(b.node) === 'item') { const $p = this.view.state.doc.resolve(b.pos), par = $p.parent; for (let i = $p.index() + 1; i < par.childCount; i++) { const n = par.child(i); if (name(n) !== 'item' || n.attrs.depth <= b.node.attrs.depth) break; to += n.nodeSize; } } return [b.pos, to]; }
  _shift(from, to, at) {
    if (at >= from && at <= to) return false; const v = this.view, s = v.state, cut = s.doc.slice(from, to).content, t = s.tr, $f = s.doc.resolve(from), alone = $f.parent.childCount - cut.childCount < (name($f.parent) === 'fold' ? 2 : 2); if (at < s.doc.firstChild.nodeSize) return false;
    if (alone) t.replaceWith(from, to, N.para.create()); else t.delete(from, to); const to2 = t.mapping.map(at, at <= from ? -1 : 1); t.insert(to2, cut); t.setSelection(cut.firstChild.isTextblock ? TextSelection.create(t.doc, to2 + 1) : Selection.near(t.doc.resolve(to2))); v.dispatch(t); return to2;
  }
  _hop(d) { const s = this.view.state, { $from } = s.selection; let k = $from.depth; while (k > 0 && !['doc', 'fold'].includes(name($from.node(k - 1)))) k--; if (!k) return false; const n = $from.node(k); if (name(n) === 'title') return false; const [from, to] = this._run({ pos: $from.before(k), node: n }), $a = s.doc.resolve(d < 0 ? from : to), next = d < 0 ? $a.nodeBefore : $a.nodeAfter; if (!next || name(next) === 'title' || name(next) === 'fold_head') return true; const off = $from.pos - from, at = this._shift(from, to, d < 0 ? from - next.nodeSize : to + next.nodeSize); if (at !== false) { const v = this.view; v.dispatch(v.state.tr.setSelection(Selection.near(v.state.doc.resolve(at + off))).scrollIntoView()); } return true; }
  _drag(e) {
    if (e.button || !this.held) return; e.preventDefault(); const g = this.grip, b = this.held, y0 = e.clientY, x0 = e.clientX, [from, to] = this._run(b); g.setPointerCapture(e.pointerId); let spot = null, doms = [], roll = 0, last = null; if (this.menu._grip) { this.shutMenu(); return; }
    const aim = (m) => { last = m; let s = this._spot(m.clientY); if (s && s.at > from && s.at < to) s = { ...s, at: from }; spot = s && s.at >= this.view.state.doc.firstChild.nodeSize ? s : null; const p = this.page.getBoundingClientRect(), k = this.mark; k.hidden = !spot || spot.at === from || spot.at === to; if (spot) k.style.cssText = `left:${spot.left - p.x}px;top:${spot.y - p.y + this.page.scrollTop - 1}px;width:${spot.w}px`; const edge = m.clientY < p.y + 90 ? -9 : m.clientY > p.bottom - 60 ? 9 : 0; cancelAnimationFrame(roll); if (edge) { const go = () => { this.page.scrollTop += edge; this.grip.hidden = false; roll = requestAnimationFrame(() => aim(last)); }; roll = requestAnimationFrame(go); } };
    g.onpointermove = (m) => { if (!this.dragging) { if (Math.hypot(m.clientX - x0, m.clientY - y0) < 5) return; this.dragging = true; this.el.classList.add('moving'); doms = this._blocks().filter((q) => q.pos >= from && q.pos < to).map((q) => q.dom); for (const d of doms) d.classList.add('lifted'); } aim(m); };
    g.onpointerup = g.onpointercancel = (u) => { g.onpointermove = g.onpointerup = g.onpointercancel = null; cancelAnimationFrame(roll); for (const d of doms) d.classList.remove('lifted'); this.el.classList.remove('moving'); this.mark.hidden = true; const was = this.dragging; this.dragging = false; if (u.type !== 'pointerup') return; if (!was) return this._gripMenu(b); g.hidden = true; if (spot) { const at = this._shift(from, to, spot.at); if (at !== false) { const d = this.view.nodeDOM(at); if (d?.classList) move(d, [{ opacity: .2, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], 320); } } this.view.focus(); };
  }
  _gripMenu(b) {
    const v = this.view, k = name(b.node), n = b.node, [from, to] = this._run(b), attr = (a) => () => { v.dispatch(v.state.tr.setNodeMarkup(b.pos, null, { ...n.attrs, ...a })); v.focus(); }, rows = [];
    if (k === 'card') { const x = this.x(n); rows.push({ t: n.attrs.as === 'face' ? '收成一条' : '换成整张', fn: attr({ as: n.attrs.as === 'face' ? 'strip' : 'face' }) }, ...(x && !x.gone ? [{ t: '看卡片', fn: () => this.h.look(x) }] : []), ...(x ? [{ t: '回到书里', fn: () => this.h.jump(x) }] : [])); }
    if (k === 'tip') { const box = make('div', { className: 'dots' }); for (const [c, t] of [['ivory', '牙'], ['rose', '藕'], ['mist', '青灰'], ['dark', '墨']]) { const d = make('button', { type: 'button', className: 'dot ' + c, title: t, ariaLabel: t, onclick: () => { this.shutMenu(); attr({ tone: c })(); } }); d.setAttribute('aria-pressed', n.attrs.tone === c); box.append(d); } rows.push({ el: box }); }
    if (k === 'fold') rows.push({ t: '拆开折叠', fn: () => { v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, b.pos + 2))); v.dispatch(unfold(v.state)); v.focus(); } });
    if (n.isTextblock) TURNS.forEach(([t, nm, a], i) => rows.push({ t: nm, head: i ? null : '换成', on: t === k && (!a || Object.entries(a).every(([x, y]) => n.attrs[x] === y)), fn: () => { v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, b.pos + 1))); if (!(t === k && (!a || Object.entries(a).every(([x, y]) => n.attrs[x] === y)))) turn(t, a)(v.state, v.dispatch); v.focus(); } }));
    rows.push({ t: '复制一份', head: rows.length ? '' : null, fn: () => { v.dispatch(v.state.tr.insert(to, v.state.doc.slice(from, to).content)); v.focus(); } }, { t: '删掉', fn: () => { const last = v.state.doc.resolve(from).parent.childCount <= 2; v.dispatch(last ? v.state.tr.replaceWith(from, to, N.para.create()) : v.state.tr.delete(from, to)); v.focus(); } });
    const r = this.grip.getBoundingClientRect(); this.bub.hidden = true; this._list(rows, { left: r.left, top: r.top, bottom: r.bottom }); this.menu._grip = true; this.grip.hidden = false;
  }

  // ---- 顶上、画、脚下 ----
  drawBar() {
    if (this.h.flat) return; const note = this.e?.note; // 打印的那份不要工具
    const e = this.e, b = (t, f, cls = '', tip = '') => { const x = make('button', { textContent: t, className: cls, title: tip }); x.onclick = () => f(x); return x; }, gap = make('span', { className: 'gap' }); this.num = make('span', { className: 'num' }); this.nm = this.solo || note ? null : b('', (x) => this.list(x), 'ename');
    const book = e?.bookId && this.h.book(e.bookId), full = this.h.isFull(), drop = (t, f, tip) => { const x = b(t, f, 'drop', tip); x.onpointerdown = (d) => d.preventDefault(); return x; }; this.sty = e ? drop('正文', (x) => this.menu.hidden ? this.styles(x) : this.shutMenu(), '这一段写成什么样') : null;
    this.bar.replaceChildren(...(this.solo ? [b('书架', () => this.h.home()), ...(note ? [] : [b('所有文章', () => this.h.all())])] : note ? [] : [this.nm]), ...(e ? [note && !this.solo ? '' : make('span', { className: 'cutoff' }), this.sty, drop('插入', (x) => this.menu.hidden ? this.inserts(x) : this.shutMenu(), '卡片、图片、表格')] : []), gap, ...(e ? [this.num, ...(note ? this.solo && book && !book.removed ? [b('翻开书', () => this.h.read(book.id))] : [] : [b('发公众号', () => this.h.wechat(e), 'wxgo', '排好版，拷去公众号后台粘贴')]), b('更多', (x) => this.more(x))] : []), ...(full == null ? [] : [b(full ? '收回' : '占满', () => this.h.full(!full))]), ...(this.solo ? [tongueBtn()] : [])); this._name(); this._count(); this._style();
  }
  _name() { if (this.nm) this.nm.textContent = this.e ? this.view?.state.doc.firstChild.textContent.trim() || titleOfEssay(this.e) : '挑一篇'; }
  _count() { if (this.num && this.view) { const g = gist(this.view.state.doc); this.num.textContent = g.n ? g.n.toLocaleString() + ' 字' : ''; } }
  list(at) { const all = this.h.list().sort((a, b) => b.updated - a.updated), mine = all.filter((e) => e.bookId === this.bookId), rest = all.filter((e) => e.bookId !== this.bookId).slice(0, 12), r = at.getBoundingClientRect(); this._list([...mine.map((e) => ({ t: titleOfEssay(e), on: e.id === this.e?.id, fn: () => this.open(e) })), ...rest.map((e, i) => ({ t: titleOfEssay(e), sub: this.h.book(e.bookId)?.title, head: i ? null : '别的', on: e.id === this.e?.id, fn: () => this.open(e) })), { t: '新写一篇', head: all.length ? '' : null, fn: () => this.open(this.create(this.bookId), { focus: true }) }], r); }
  more(at) {
    const e = this.e, md = (o) => toMd(this.view.state.doc, { x: (n) => this.x(n), bare: !!e.note, ...o }), raw = !this.raw.hidden; if (raw) this._readRaw();
    const pics = () => { const l = []; this.view.state.doc.descendants((n) => { if (name(n) === 'pic') l.push(n.attrs.src); }); return l; };
    if (e.note) return this._list([{ t: '存成 .md', fn: () => { this.flush(); this.h.md(titleOfEssay(e) + ' 笔记', md(), pics()); } }, { t: '拷贝全文', fn: () => this.h.copy(md()) }, { t: '存成 PDF', fn: () => { this.dirty = true; this.flush(); this.h.pdf(e); } }, ...(e.gone?.some((i) => this.h.ex(i)) ? [{ t: '拿掉的句子放回来', fn: () => { this.flush(); e.gone = []; this.dirty = false; this.pull(); } }] : [])], at.getBoundingClientRect());
    const book = this.solo && e.bookId && this.h.book(e.bookId); this._list([...(book && !book.removed ? [{ t: '翻开书', fn: () => this.h.read(book.id) }] : []), ...(this.bar.querySelector('.wxgo').offsetParent ? [] : [{ t: '发公众号', fn: () => this.h.wechat(e) }]), { t: '拷贝全文', fn: () => this.h.copy(md()) }, { t: '存成文字', sub: '.md', fn: () => { const pics = []; this.view.state.doc.descendants((n) => { if (name(n) === 'pic') pics.push(n.attrs.src); }); this.flush(); this.h.md(titleOfEssay(e), md(), pics); } }, { t: '存成 PDF', fn: () => { this.dirty = true; this.flush(); this.h.pdf(e); } }, { t: raw ? '回到排好的样子' : '看原稿', sub: raw ? '' : 'Markdown', fn: () => this.toggleRaw() }, { t: e.art ? '换一幅画' : '放一幅画', head: '', fn: () => { e.art = nextArt(e.art || 'coral'); this.drawCover(true); this._changed(); } }, ...(e.art ? [{ t: '不要画', fn: () => { e.art = ''; this.drawCover(); this._changed(); } }] : []), { t: '删掉这篇', head: '', fn: () => { this.flush(); const gone = this.e; clearTimeout(this.t); this.dirty = false; this.close(); this.h.drop(gone); } }], at.getBoundingClientRect());
  }
  drawCover(turned) { const a = ARTS[this.e.art]; this.cover.hidden = !a; this.el.classList.toggle('noart', !a); if (!a) return; for (const k of ['tint', 'deep', 'line']) this.el.style.setProperty('--e' + k, a[k]); this.cover.style.backgroundImage = `url(${a.url})`; if (turned) move(this.cover, [{ opacity: .2 }, { opacity: 1 }], 420); }
  // 连着的卡片：连过来、还没放进正文的
  drawFoot() {
    if (!this.e || this.h.flat) return; const inside = new Set(gist(this.view.state.doc).cards), xs = this.h.every().filter((x) => x.links?.includes(this.e.id) && !inside.has(x.id)), refs = this.h.list().filter((e) => e.id !== this.e.id && e.refs?.includes(this.e.id));
    this.foot.replaceChildren(...(xs.length ? [make('h3', { textContent: '连着的卡片' }), ...xs.map((x) => { const a = artFor(x), row = make('div', { className: 'tie' }, make('i'), make('p', { textContent: x.quote, title: '看卡片', onclick: () => this.h.look(x) }), make('button', { textContent: '放进正文', onclick: () => { const v = this.view; this.addCards([x.id], v.state.doc.lastChild.content.size || !v.state.doc.lastChild.isTextblock ? v.state.doc.content.size : v.state.doc.content.size - v.state.doc.lastChild.nodeSize); this.drawFoot(); } }), make('button', { textContent: '断开', onclick: () => this.h.unlink(x, this.e) })); row.firstChild.style.backgroundImage = `url(${a.url})`; return row; })] : []), ...(refs.length ? [make('h3', { textContent: '提到这篇的' }), ...refs.map((e) => make('button', { className: 'from', textContent: titleOfEssay(e), onclick: () => this.h.open(e.id) }))] : [])); this._start();
  }
  // 空白的一篇：给几个现成的开头；书里有摘录，还能先把卡片摆进来
  _start() {
    if (this.e?.note) return;
    const d = this.view?.state.doc, el = this.foot.querySelector('.begin'), bare = d && !this.h.flat && !this.stuck && d.childCount === 2 && !d.child(1).content.size && d.child(1).type === N.para; if (!bare) return el?.remove(); if (el) return;
    const xs = this.e.bookId ? this.h.cards(this.e.bookId) : [], put = (list) => { const v = this.view, s = v.state, at = s.doc.firstChild.nodeSize, kids = toNode({ type: 'doc', content: [{ type: 'title' }, ...this._fresh({ content: list }).content] }).content.content.slice(1), t = s.tr.replaceWith(at, s.doc.content.size, kids), b = this.h.book(this.e.bookId); if (!s.doc.firstChild.content.size && b?.title) t.insertText(`读《${b.title}》`, 1); let to = null; t.doc.descendants((n, p) => { if (to == null && n.isTextblock && !['title', 'head'].includes(name(n)) && !n.content.size) to = p + 1; }); v.dispatch(t.setSelection(to == null ? Selection.atEnd(t.doc) : TextSelection.create(t.doc, to))); this._start(); v.focus(); };
    const one = (t, sub, list) => make('button', { onclick: () => put(list) }, make('b', { textContent: t }));
    this.foot.prepend(make('div', { className: 'begin' }, make('div', {}, ...(xs.length ? [one('摆上卡片', `这本书的 ${xs.length} 张，按章排好`, fromCards(xs))] : []), ...STARTS.map(([t, sub, list]) => one(t, sub, list)))));
  }
  goto(ex) { const v = this.view; let at = null; v.state.doc.descendants((n, p) => { if (at == null && name(n) === 'card' && n.attrs.ex === ex) at = p; }); const e = at == null ? null : v.nodeDOM(at); if (!e) return; requestAnimationFrame(() => { e.scrollIntoView({ block: 'center' }); e.classList.add('flash'); setTimeout(() => e.classList.remove('flash'), 1500); }); }
  // 小标题：单独一屏、够宽、有两个以上才摆出来
  _outline() { if (!this.view || !this.solo || !this.raw.hidden || this.el.clientWidth < 1080) { this.toc.hidden = true; return; } const hs = []; this.view.state.doc.descendants((n, p) => { if (name(n) === 'head' && n.content.size) hs.push([n, p]); return name(n) === 'fold'; }); this.toc.hidden = hs.length < 2; this.toc.replaceChildren(...hs.map(([n, p]) => { const b = make('button', { textContent: n.textContent, className: 'l' + n.attrs.level, onclick: () => { const e = this.view.nodeDOM(p); if (e) this.page.scrollTo({ top: e.getBoundingClientRect().top - this.page.getBoundingClientRect().top + this.page.scrollTop - 80, behavior: 'smooth' }); } }); b._p = p; return b; })); this._here(); }
  _here() { if (this.toc.hidden || !this.view) return; let on = null; const top = this.page.getBoundingClientRect().top + 130; for (const b of this.toc.children) { const e = this.view.nodeDOM(b._p); if (e?.getBoundingClientRect && e.getBoundingClientRect().top < top) on = b; } for (const b of this.toc.children) b.classList.toggle('now', b === on); }

  // ---- Markdown 原文 ----
  toggleRaw() {
    if (this.raw.hidden) { this.bub.hidden = this.grip.hidden = this.plus.hidden = true; this.raw.value = this.was = toMd(this.view.state.doc, { refs: true }); this.sheet.hidden = this.cover.hidden = this.foot.hidden = true; this.raw.hidden = false; this.page.scrollTop = 0; this.raw.focus(); this.raw.setSelectionRange(0, 0); } else { this._readRaw(); this.raw.hidden = true; this.sheet.hidden = this.foot.hidden = false; this.drawCover(); this.drawFoot(); this.view.focus(); } this._outline(); move(this.page, [{ opacity: .2 }, { opacity: 1 }], 240);
  }
  _readRaw() { if (this.raw.hidden || this.raw.value === this.was) return; this.was = this.raw.value; const v = this.view, d = toNode(this._fresh(fromMd(this.raw.value, { find: (n) => this._find(n) }))); v.dispatch(v.state.tr.replaceWith(0, v.state.doc.content.size, d.content)); }
}

// 文章里的卡片：一条，或者整张。永远是那张卡片现在的样子
class CardView {
  constructor(host, node, view, pos) { this.host = host; this.node = node; this.view = view; this.pos = pos; this.dom = make('div', { className: 'ecard' }); this.dom.contentEditable = 'false'; host.views.add(this); this.draw(); }
  // 笔记里的一句：左边一道笔的颜色，点句子回到书里，想法写在底下
  line(o, n, x) {
    if (this.say && document.activeElement === this.say) return; const q = make('q', { textContent: x.quote, title: '回到书里' }), i = this.say = make('textarea', { value: x.note || '', placeholder: '写想法', ariaLabel: '想法', rows: 1, spellcheck: false }); q.onclick = () => o.h.jump(x); let t;
    const keep = () => { clearTimeout(t); const now = o.h.ex(x.id); if (now && i.value !== (now.note || '')) o.h.thought(x.id, i.value); }; i.oninput = () => { clearTimeout(t); t = setTimeout(keep, 600); }; i.onblur = () => { keep(); this.dom.classList.toggle('told', !!i.value); };
    i.onkeydown = (e) => { e.stopPropagation(); if (!e.isComposing && e.key === 'Escape') { e.preventDefault(); i.blur(); } };
    this.dom.className = 'ecard line' + (x.note ? ' told' : '') + (this.sel ? ' on' : ''); this.dom.style.setProperty('--pen', o.h.hue(x));
    const cut = make('button', { type: 'button', className: 'off', textContent: '拿掉', title: '从笔记里拿掉，书里的划线还在', tabIndex: -1, onclick: () => { const p = this.pos(); this.view.dispatch(this.view.state.tr.delete(p, p + this.node.nodeSize)); o.flush(); } });
    this.dom.replaceChildren(q, ...(x.theirs ? [make('p', { className: 'nt', textContent: x.theirs })] : []), i, cut);
  }
  draw() {
    const { host: o, node: n } = this, x = o.x(n), b = (t, f) => make('button', { type: 'button', textContent: t, tabIndex: -1, onclick: (e) => { e.stopPropagation(); f(); } }); if (!x) { this.dom.className = 'ecard lost'; this.dom.replaceChildren(make('p', { textContent: '这张卡片不在了' })); return; }
    if (o.e?.note && !o.h.flat && n.attrs.as !== 'face' && !x.gone) return this.line(o, n, x);
    const whole = n.attrs.as === 'face'; this.dom.className = 'ecard ' + (whole ? 'whole' : 'strip') + (this.sel ? ' on' : ''); let body;
    if (whole) body = make('div', { className: 'slip' }, face(x)); else { const a = artFor(x), note = [x.theirs, x.note].filter(Boolean).join('\n'); body = make('div', { className: 'bitof' }, make('i'), make('div', {}, make('q', { textContent: x.quote }), ...(note ? [make('p', { className: 'nt', textContent: note })] : []), make('small', { textContent: [`《${x.title}》`, x.chapter].filter(Boolean).join('　') }))); body.style.cssText = `--tint:${a.tint};--deep:${a.deep};--line:${a.line};--art:url(${a.url})`; }
    this.dom.replaceChildren(body, ...(o.h.flat ? [] : [make('div', { className: 'etools' }, b('回到书里', () => o.h.jump(x)), b(whole ? '收成一条' : '换成整张', () => { const p = this.pos(); this.view.dispatch(this.view.state.tr.setNodeMarkup(p, null, { ...this.node.attrs, as: whole ? 'strip' : 'face' })); }), ...(x.gone ? [] : [b('看卡片', () => o.h.look(x))]))]));
  }
  update(n) { if (n.type !== this.node.type) return false; const same = n.attrs.ex === this.node.attrs.ex && n.attrs.as === this.node.attrs.as; this.node = n; if (!same) this.draw(); return true; }
  selectNode() { this.sel = true; this.dom.classList.add('on'); } deselectNode() { this.sel = false; this.dom.classList.remove('on'); }
  stopEvent(e) { return !!e.target.closest?.('.etools, textarea, .off, .line > q') && e.type !== 'dragstart'; } ignoreMutation() { return true; } destroy() { this.host.views.delete(this); }
}
class PicView {
  constructor(host, node, view, pos) {
    this.node = node; this.img = make('img', { alt: node.attrs.alt, draggable: false }); this.img.onerror = () => { this.dom.classList.add('lost'); }; this.img.src = node.attrs.src; this.dom = make('figure', { className: 'epic' }, this.img); this.dom.contentEditable = 'false'; if (host.h.flat) { if (node.attrs.alt) this.dom.append(make('figcaption', { textContent: node.attrs.alt })); return; }
    const i = this.i = make('input', { type: 'text', value: node.attrs.alt, placeholder: '说明', ariaLabel: '图的说明', maxLength: 300 }); this.dom.append(i); const keep = () => { if (i.value !== this.node.attrs.alt && pos() != null) view.dispatch(view.state.tr.setNodeMarkup(pos(), null, { ...this.node.attrs, alt: i.value })); };
    i.oninput = () => this.dom.classList.toggle('told', !!i.value); i.oninput(); i.onblur = keep; i.onkeydown = (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Escape') i.blur(); if (e.key === 'Enter') { e.preventDefault(); keep(); const p = pos() + 1, s = view.state; view.dispatch(s.tr.setSelection(Selection.near(s.doc.resolve(p)))); view.focus(); } };
  }
  update(n) { if (n.type !== this.node.type || n.attrs.src !== this.node.attrs.src) return false; this.node = n; if (this.i && document.activeElement !== this.i) { this.i.value = n.attrs.alt; this.i.oninput(); } return true; }
  selectNode() { this.dom.classList.add('on'); } deselectNode() { this.dom.classList.remove('on'); }
  stopEvent(e) { return e.target === this.i; } ignoreMutation() { return true; }
}

// 所有文章：一篇一行，日子、题目、开头、画
export function drawEssays(box, list, { open, book, q = '' }) {
  const MON = 'January February March April May June July August September October November December'.split(' ');
  box.replaceChildren(...list.map((e) => { const d = new Date(e.updated), a = ARTS[e.art], b = make('button', { className: 'erow', onclick: () => open(e.id) }, make('span', { className: 'when' }, make('b', { textContent: d.getDate() }), make('i', { textContent: `${MON[d.getMonth()]} ${d.getFullYear()}` })), make('span', { className: 'what' }, make('strong', { textContent: titleOfEssay(e) }), make('span', { textContent: e.title ? e.brief : '' }), make('small', { textContent: [book(e.bookId)?.title && `《${book(e.bookId).title}》`, `${(e.n || 0).toLocaleString()} 字`, e.cards.length && `${e.cards.length} 张卡片`].filter(Boolean).join('　') })), make('span', { className: 'pic' })); b.dataset.id = e.id; if (a) b.lastChild.style.backgroundImage = `url(${a.url})`; return b; }), ...(list.length ? [] : [make('p', { className: 'hint', textContent: q ? '没有找到这样的文章' : '还没有文章' })]));
  [...box.querySelectorAll('.erow')].slice(0, 12).forEach((e, i) => move(e, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], 380, { delay: i * 34, fill: 'backwards' }));
}
