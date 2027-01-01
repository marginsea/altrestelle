// 拿出去的窗口：一份 PDF 一个。里面画什么、停在哪、摘了什么，都由主窗口说了算；这里只管窗口：开在哪、跟着手走、找得到、关掉
const { BrowserWindow, screen } = require('electron');
const path = require('path'), clamp = (x, a, b) => Math.round(Math.min(Math.max(a, b), Math.max(a, x))), num = (v) => Number.isFinite(v), BAR = 42;

class Outs {
  // main() 主窗口；tell(频道, 话) 说给主窗口；quiet 测试时窗口不露面
  constructor({ main, tell, prefs, quiet, bye }) { Object.assign(this, { main, tell, prefs, quiet, bye }); this.all = new Map(); this.ghost = null; }
  idOf(w) { for (const [id, o] of this.all) if (o.w === w) return id; return null; }
  say(id, m) { this.tell('out', { ...m, id }); }
  // 上回的位置照旧；刚拖出来的，落在手底下；点“拿出去”的，挨着主窗口右边。屏幕换过了，也不会开到看不见的地方
  #spot({ x, y, w, h, px, py } = {}, wide) {
    const m = this.main().getBounds(), n = this.all.size, W = num(w) ? w : wide ? 560 : 420, H = num(h) ? h : wide ? 390 : 520, p = num(px) && num(py) ? { x: px - 90, y: py - 20 } : num(x) && num(y) ? { x, y } : { x: m.x + m.width - 80 + n * 26, y: m.y + 112 + n * 26 };
    const { workArea: a } = screen.getDisplayNearestPoint({ x: Math.round(num(px) ? px : p.x + W / 2), y: Math.round(num(py) ? py : p.y + BAR / 2) }), width = clamp(W, 280, a.width), height = clamp(H, 240, a.height);
    return { width, height, x: clamp(p.x, a.x, a.x + a.width - width), y: clamp(p.y, a.y, a.y + a.height - height) };
  }
  open(id, view, at, still) {
    if (this.all.has(id) || !this.main()) return;
    const w = new BrowserWindow({ ...this.#spot(at, view.wide), minWidth: 280, minHeight: 240, show: false, title: view.title, autoHideMenuBar: true, acceptFirstMouse: true, fullscreenable: false, titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default', trafficLightPosition: { x: 16, y: 14 }, backgroundColor: view.paper, webPreferences: { ...this.prefs, backgroundThrottling: !this.quiet } }), o = { w, view, still }; this.all.set(id, o);
    w.webContents.on('will-navigate', (e) => e.preventDefault()); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.on('page-title-updated', (e) => e.preventDefault());
    const place = () => { clearTimeout(o.t); o.t = setTimeout(() => { if (!w.isDestroyed() && this.all.get(id) === o) { const b = w.getBounds(); this.say(id, { kind: 'place', at: { x: b.x, y: b.y, w: b.width, h: b.height } }); } }, 300); }; w.on('move', place); w.on('resize', place);
    // 人自己把窗口关了，就是放回去；退出、收起来时关的不算，下回还在
    w.on('closed', () => { clearTimeout(o.t); clearTimeout(o.late); if (this.all.get(id) !== o) return; this.all.delete(id); if (!this.bye()) this.say(id, { kind: 'back' }); });
    o.late = setTimeout(() => this.#shown(o), 900); w.loadURL('reader://app/ui/out.html'); place();
  }
  // 第一页画好了再露面，不闪一下白
  #shown(o) { clearTimeout(o.late); if (o.seen || o.w.isDestroyed()) return; o.seen = true; if (!this.quiet) o.still ? o.w.showInactive() : o.w.show(); this.hideGhost(); }
  view(id, view) { const o = this.all.get(id); if (!o) return; o.view = view; o.w.setTitle(view.title); o.w.webContents.send('out:view', view); }
  shut(id) { const o = this.all.get(id); if (!o) return; this.all.delete(id); clearTimeout(o.late); o.w.destroy(); }
  clear() { for (const id of [...this.all.keys()]) this.shut(id); this.hideGhost(); }
  // 点它的标签：叫到前面，轻轻跳一下，好认出是哪个
  find(id) { const o = this.all.get(id); if (!o) return; const { w } = o; if (w.isMinimized()) w.restore(); if (this.quiet) return; w.show(); w.focus(); const [x, y] = w.getPosition(); [-4, -8, -9, -6, -2, 2, 2, 0].forEach((d, i) => setTimeout(() => { if (!w.isDestroyed() && !o.drag) w.setPosition(x, y + d); }, 28 * (i + 1))); }
  put(id, at) { const o = this.all.get(id); if (!o) return; const b = o.w.getBounds(); o.w.setBounds(this.#spot({ ...at, w: b.width, h: b.height })); this.find(id); }

  // 窗口里传来的话
  heard(sender, m) {
    const w = BrowserWindow.fromWebContents(sender), id = this.idOf(w), o = this.all.get(id); if (!o) throw new Error('不允许');
    if (m.kind === 'ready') return o.view;
    if (m.kind === 'drawn') return void this.#shown(o);
    if (m.kind === 'drag' || m.kind === 'drop') {
      if (![m.x, m.y, m.px, m.py].every(num)) return; const M = this.main(), c = M?.getContentBounds(), near = !!M && !M.isMinimized() && (this.quiet || M.isVisible());
      o.drag = m.kind === 'drag'; const { workArea: a } = screen.getDisplayNearestPoint({ x: Math.round(m.px), y: Math.round(m.py) }); w.setPosition(Math.round(m.x), Math.round(Math.max(a.y, m.y))); return this.say(id, { kind: m.kind, at: near ? { x: m.px - c.x, y: m.py - c.y } : null });
    }
    if (['moved', 'keep', 'back', 'size', 'frame', 'look'].includes(m.kind)) this.say(id, m);
  }
  // 菜单里的快捷键：手在这个窗口里时，字大字小是它的；开书、回书架这些，回主窗口做
  command(w, cmd) {
    if (!w || !this.idOf(w)) return false; if (['bigger', 'smaller'].includes(cmd)) { w.webContents.send('command', cmd); return true; }
    if (['find', 'toc', 'askBook', 'map', 'board', 'bookmark', 'pair', 'otherHalf', 'takeOut'].includes(cmd)) { w.webContents.send('command', 'no'); return true; }
    const M = this.main(); if (M && !this.quiet) { if (M.isMinimized()) M.restore(); M.show(); M.focus(); } return false;
  }

  // ---- 拎着的那一页 ----
  // 出了主窗口，网页里的小图就看不见了，换一个透明的小窗跟着手走。它不接鼠标，也不抢焦点
  carry(g) {
    if (!g) return this.hideGhost(); if (!num(g.x) || !num(g.y)) return; const a = clamp(num(g.a) ? g.a * 1000 : 707, 200, 4000) / 1000, width = 250, height = Math.round(178 / a + 13 + 100), key = JSON.stringify([g.id, g.word]);
    if (!this.ghost) {
      const w = this.ghost = new BrowserWindow({ width, height, show: false, frame: false, transparent: true, hasShadow: false, resizable: false, focusable: false, skipTaskbar: true, fullscreenable: false, alwaysOnTop: true, webPreferences: { ...this.prefs, backgroundThrottling: false } });
      w.setIgnoreMouseEvents(true); w.setAlwaysOnTop(true, 'pop-up-menu'); w.webContents.on('will-navigate', (e) => e.preventDefault()); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.once('did-finish-load', () => { if (this.ghost !== w) return; w.ready = true; if (this.held) { w.webContents.send('out:view', this.held); if (!this.quiet) w.showInactive(); } }); w.loadURL('reader://app/ui/ghost.html');
    }
    const w = this.ghost; clearTimeout(this.ghostT); w.setBounds({ x: Math.round(g.x - 76), y: Math.round(g.y - 50), width, height }); if (w.key !== key) { w.key = key; this.held = { ...g, a }; if (w.ready) { w.webContents.send('out:view', this.held); if (!this.quiet) w.showInactive(); } }
  }
  // 松了手：等新窗口露面了再收，中间不空一下
  drop() { clearTimeout(this.ghostT); this.ghostT = setTimeout(() => this.hideGhost(), 1000); }
  hideGhost() { clearTimeout(this.ghostT); const w = this.ghost; this.ghost = this.held = null; if (w && !w.isDestroyed()) w.destroy(); }
}
module.exports = { Outs };
