// PDF 里拖着选字的底色。系统自带的是一小截字一块，叠出深浅、右边参差；这里按行并好，一行一条，行间留缝，行尾空格不算
// 一段字在版面上占的几条：[{left, top, right, bottom}]
export function pieces(range) {
  const out = [], root = range.commonAncestorContainer, one = (n) => {
    let a = n === range.startContainer ? range.startOffset : 0, b = n === range.endContainer ? range.endOffset : n.length; while (a < b && !n.data[a].trim()) a++; while (b > a && !n.data[b - 1].trim()) b--; if (a >= b) return;
    const r = document.createRange(); r.setStart(n, a); r.setEnd(n, b); for (const c of r.getClientRects()) if (c.width >= 1) out.push({ left: c.left, top: c.top, right: c.right, bottom: c.bottom });
  };
  if (root.nodeType === 3) { one(root); return out; }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n = w.nextNode();
  while (n) { if (range.intersectsNode(n)) one(n); else if (range.comparePoint(n, 0) > 0) break; n = w.nextNode(); }
  return out;
}
export function rows(list) {
  const out = [];
  for (const r of list) {
    const h = r.bottom - r.top, w = r.right - r.left, y = (r.top + r.bottom) / 2, tall = h > w * 3 && h > 40; // 竖着排的字不并
    const near = (o) => Math.max(h, o.bottom - o.top) * 1.6, l = !tall && out.find((o) => !o.tall && Math.min(o.bottom, r.bottom) - Math.max(o.top, r.top) > Math.min(o.bottom - o.top, h) * .5 && r.left - o.right < near(o) && o.left - r.right < near(o));
    if (!l) { out.push({ ...r, tall, most: w, y }); continue; }
    l.left = Math.min(l.left, r.left); l.right = Math.max(l.right, r.right); if (w > l.most) { l.most = w; l.top = r.top; l.bottom = r.bottom; l.y = y; } // 高低跟着这一行里最长的那截，角标不把它撑歪
  }
  // 行挨得比字还紧：各行一样往中间收，留出一道缝
  const gaps = out.map((o) => { let gap = Infinity; if (!o.tall) for (const q of out) if (q !== o && !q.tall && q.left < o.right && q.right > o.left) { const d = Math.abs(q.y - o.y); if (d > 3) gap = Math.min(gap, d); } return gap; });
  return out.map((o, i) => { const h = o.bottom - o.top, k = Math.min(h, gaps[i] - 2), cut = k < h && k > h * .4; return { left: o.left, right: o.right, top: cut ? o.y - k / 2 : o.top, bottom: cut ? o.y + k / 2 : o.bottom }; });
}
const OFF = ['pointerup', 'pointercancel', 'blur'];
// 拖着的时候跟着画。每一页一层 .sweep，放在 .marks 后面
export class Sweep {
  constructor(box) {
    this.box = box; this.on = () => this.later(); this.stop = () => this.rest(); document.addEventListener('selectionchange', this.on); for (const k of OFF) addEventListener(k, this.stop, true);
    box.addEventListener('pointerdown', (e) => { if (!e.button && e.target.closest('.page')) { this.held = true; this.was = null; } }, true);
  }
  close() { document.removeEventListener('selectionchange', this.on); for (const k of OFF) removeEventListener(k, this.stop, true); cancelAnimationFrame(this.raf); }
  later() { this.#guard(); cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.draw()); }
  get range() { const s = getSelection(), r = s.rangeCount && !s.isCollapsed ? s.getRangeAt(0) : null; return r && r.intersectsNode(this.box) ? r : null; }
  draw() {
    const r = this.range;
    for (const p of this.box.querySelectorAll('.page')) {
      const layer = p.querySelector('.textLayer'), at = p.querySelector('.sweep'); if (!r || !layer.firstChild || !r.intersectsNode(layer)) { if (at.firstChild) at.replaceChildren(); continue; }
      const x = document.createRange(); x.selectNodeContents(layer); if (r.compareBoundaryPoints(Range.START_TO_START, x) > 0) x.setStart(r.startContainer, r.startOffset); if (r.compareBoundaryPoints(Range.END_TO_END, x) < 0) x.setEnd(r.endContainer, r.endOffset);
      const o = p.getBoundingClientRect(), l = rows(pieces(x)); while (at.children.length > l.length) at.lastChild.remove(); while (at.children.length < l.length) at.append(document.createElement('i'));
      l.forEach((c, i) => { at.children[i].style.cssText = `left:${c.left - o.left - 1}px;top:${c.top - o.top}px;width:${c.right - c.left + 2}px;height:${c.bottom - c.top}px`; });
    }
  }
  // 鼠标滑进没有字的地方，系统会把后面整页都选上。拖着时在选区尽头垫一块看不见的板，空白处就落在它上面
  #guard() {
    const r = this.held && this.range; if (!r) return; const was = this.was, front = !!was && (r.compareBoundaryPoints(Range.END_TO_END, was) === 0 || r.compareBoundaryPoints(Range.START_TO_END, was) === 0);
    let n = front ? r.startContainer : r.endContainer; if (n.nodeType === 3) n = n.parentNode;
    if (!front && r.endOffset === 0) do { while (n && !n.previousSibling) n = n.parentNode; n = n?.previousSibling; } while (n && !n.childNodes.length);
    const layer = n?.parentElement?.closest('.textLayer');
    if (layer && this.box.contains(layer)) { let e = layer.querySelector('.endOfContent'); if (!e) { e = document.createElement('div'); e.className = 'endOfContent'; } layer.classList.add('selecting'); e.style.userSelect = 'text'; e.style.width = layer.style.width; e.style.height = layer.style.height; const to = front ? n : n.nextSibling; if (to !== e) n.parentElement.insertBefore(e, to); }
    this.was = r.cloneRange();
  }
  rest() {
    if (!this.held) return; this.held = false; this.was = null;
    for (const l of this.box.querySelectorAll('.textLayer.selecting')) { l.classList.remove('selecting'); const e = l.querySelector('.endOfContent'); if (e) { e.style.cssText = ''; l.append(e); } }
  }
}
