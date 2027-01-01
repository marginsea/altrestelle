// 阅读尺：只亮正在读的那几行，别处淡下去。跟着鼠标走，也能用上下键一行行挪，读到页底自己翻
export class Ruler {
  // hooks：reader() 眼前的书；next() / prev() 翻页
  constructor(host, hooks) { this.host = host; this.h = hooks; this.n = 0; this.el = Object.assign(document.createElement('div'), { id: 'ruler', hidden: true }); this.el.setAttribute('aria-hidden', 'true'); }
  set(n) { this.n = n || 0; if (!this.n) { this.el.hidden = true; this.at = null; return; } if (this.at) this.put(this.at); else setTimeout(() => this.n && !this.at && this.first(), 60); }
  close() { this.el.hidden = true; this.el.remove(); this.at = null; }
  put(l) {
    this.at = l; if (!l || !this.n) { this.el.hidden = true; return; } if (this.el.parentElement !== this.host) this.host.append(this.el);
    const r = this.host.getBoundingClientRect(), z = this.host.offsetWidth ? r.width / this.host.offsetWidth : 1, high = l.pitch * this.n, s = this.el.style, was = this.el.hidden || Math.abs(parseFloat(s.left) - (l.left - r.left) / z) > 40;
    if (was) this.el.style.transition = 'none'; s.left = (l.left - r.left) / z + 'px'; s.width = (l.right - l.left) / z + 'px'; s.top = (l.mid - high / 2 - r.top) / z + 'px'; s.height = high / z + 'px'; this.el.hidden = false; if (was) { this.el.offsetWidth; s.transition = ''; }
  }
  follow(x, y) { if (!this.n) return; this.mouse = [x, y]; const r = this.host.getBoundingClientRect(); if (x < r.left || x > r.right || y < r.top || y > r.bottom) return; const l = this.h.reader()?.lineAt?.(x, y); if (l) this.put(l); }
  // 这一栏里，从 y 往 d 的方向找下一行
  seek(col, y, d) { const r = this.host.getBoundingClientRect(), rd = this.h.reader(), x = (col.left + col.right) / 2; for (let t = y; t > r.top + 4 && t < r.bottom - 4; t += d * 5) for (const u of [x, col.left + (col.right - col.left) * .2, col.left + (col.right - col.left) * .34]) { const l = rd?.lineAt?.(u, t); if (l && (l.mid - y) * d >= -2) return l; } return null; }
  cols() { return this.h.reader()?.columns?.() ?? []; }
  first(d = 1) { const c = this.cols(), r = this.host.getBoundingClientRect(); for (const k of d > 0 ? c : [...c].reverse()) { const l = this.seek(k, d > 0 ? r.top + 6 : r.bottom - 6, d); if (l) return this.put(l); } }
  step(d) {
    if (!this.n) return false; if (!this.at) { this.first(d); return true; } const c = this.cols(), i = Math.max(0, c.findIndex((k) => Math.abs(k.left - this.at.left) < 4)), l = this.seek(c[i], this.at.mid + d * this.at.pitch * .62, d); if (l) { this.put(l); return true; }
    const n = c[i + d]; if (n) { const r = this.host.getBoundingClientRect(), m = this.seek(n, d > 0 ? r.top + 6 : r.bottom - 6, d); if (m) { this.put(m); return true; } }
    this.turned = d; d > 0 ? this.h.next() : this.h.prev(); return true;
  }
  // 翻过页了：用键翻的落在头一行，用鼠标翻的看指针在哪
  moved() { if (!this.n) return; const d = this.turned; this.turned = 0; clearTimeout(this.t); this.t = setTimeout(() => { if (d) this.first(d); else if (this.mouse && this.at) { this.follow(...this.mouse); } else this.first(); }, d ? 40 : 160); }
}
