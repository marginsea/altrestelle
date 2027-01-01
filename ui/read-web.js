// 微信读书当一本书来读：官方网页原样摆在“书”那一格里，画布、文章、分格、时间都和别的书一样用。正文不读不取。
// 网页是盖在界面上面的一层：有单子、对话框要压过来时，先换成一张照片，收起了再换回来。照片只在内存里
const frame = () => new Promise((r) => requestAnimationFrame(r));
const none = () => {};
export class WebReader {
  // hooks：side 右边那一栏；away() 这一格眼下是不是被别的格子占满了；failed() 网页没打开
  constructor(host, hooks) {
    this.web = true; this.host = host; this.h = hooks; this.toc = []; this.now = ''; this.turn = 0;
    this.el = document.createElement('div'); this.el.className = 'webpage'; this.msg = document.createElement('p'); this.msg.textContent = '正在打开'; this.still = document.createElement('canvas'); this.still.hidden = true; this.el.append(this.msg, this.still);
  }
  async open(b) {
    this.host.replaceChildren(this.el); this.size = new ResizeObserver(() => this.stir()); this.size.observe(this.el);
    this.clock = document.querySelector('#clock'); this.look = new MutationObserver((l) => { if (l.some((m) => m.type === 'childList')) this.#watch(); this.stir(); }); this.#watch();
    this.nudge = () => { this.stir(); clearTimeout(this.ct); this.ct = setTimeout(() => this.stir(), 320); }; for (const k of ['pointerenter', 'pointerleave', 'focusin', 'focusout', 'transitionend']) this.clock.addEventListener(k, this.nudge); addEventListener('resize', this.nudge);
    const r = this.#rect(); this.now = JSON.stringify(r); await window.api.wrOpen(b.id, r); this.stir();
  }
  #watch() { this.look.disconnect(); this.look.observe(this.clock, { attributes: true, attributeFilter: ['hidden', 'class'] }); this.look.observe(document.body, { childList: true, attributes: true, attributeFilter: ['class'] }); for (const e of document.body.children) if (!e.matches('.screen, script')) this.look.observe(e, { attributes: true, attributeFilter: ['hidden', 'open', 'class', 'style'] }); }
  #rect() { const r = this.el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }
  // 有没有东西压在网页上
  covered() {
    if (document.body.classList.contains('cutting')) return true; const p = this.#rect(), over = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.left < p.x + p.width - 1 && r.right > p.x + 1 && r.top < p.y + p.height - 1 && r.bottom > p.y + 1; };
    if (document.querySelector('dialog[open]')) return true; const ck = this.clock?.querySelector('.ck'); if (ck && !this.clock.hidden && over(ck) && ck.getBoundingClientRect().top < p.y + p.height - 12) return true; // 收着时只高出一点白边，不算
    return [...document.body.children].some((e) => { if (e.hidden || e.matches('.screen, script, dialog, .cell')) return false; const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && s.pointerEvents !== 'none' && over(e); });
  }
  stir() { if (this.due || this.gone) return; this.due = true; requestAnimationFrame(() => { this.due = false; if (!this.gone) this.#fit().catch(none); }); }
  async #fit() {
    const off = this.bad || this.h.away(), cover = !off && this.covered(), want = off || cover ? { x: 0, y: 0, width: 0, height: 0 } : this.#rect(), key = JSON.stringify(want); if (key === this.now) return; this.now = key; const turn = ++this.turn;
    if (cover && this.still.hidden) { const p = await window.api.wrShot().catch(() => null); if (turn !== this.turn || this.gone) return; if (p) { const i = await createImageBitmap(new Blob([p], { type: 'image/jpeg' })); if (turn !== this.turn || this.gone) return i.close(); this.still.width = i.width; this.still.height = i.height; this.still.getContext('2d').drawImage(i, 0, 0); i.close(); this.still.hidden = false; } }
    await window.api.wrPlace(want); if (!cover) { await frame(); await frame(); if (turn === this.turn) { this.still.hidden = true; this.still.width = 0; } }
  }
  fail(t) { this.bad = true; this.msg.textContent = t; this.stir(); }
  close() { if (this.gone) return; this.gone = true; this.size?.disconnect(); this.look?.disconnect(); clearTimeout(this.ct); if (this.nudge) { for (const k of ['pointerenter', 'pointerleave', 'focusin', 'focusout', 'transitionend']) this.clock.removeEventListener(k, this.nudge); removeEventListener('resize', this.nudge); } this.el.remove(); this.h.shut(); window.api.wrClose(); }
  // 网页里的字碰不到：和正文有关的这些都不做事
  loose() { return true; } visible() { return []; } async go() {} async goFraction() {} glossSpot() { return null; } pickWord() { return false; } holds() { return false; } picked() { return null; }
}
for (const k of ['mark', 'unmark', 'gloss', 'ungloss', 'style', 'clear', 'next', 'prev', 'endFind']) WebReader.prototype[k] = none;
