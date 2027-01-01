// 猫光标：小黑猫，和自己画的猫。鼠标变成一个圆点，猫在旁边跟着
import { Kitty } from './kitty.js';
export class Cat {
  // docs() 给出要一起换光标的几份文档：界面自己，和书页里那份
  constructor(docs) { this.docs = docs; }
  // purr 小黑猫，mine 自己画的，别的就是系统箭头。显卡画不了小黑猫时退回箭头
  async set(kind, art = []) {
    this.kind = kind; if (kind === 'purr') try { if (!this.purr) { const p = await (await import('./purr.js')).Purr.make(); p.board.addEventListener('webglcontextlost', () => { p.set(false); if (this.purr === p) this.purr = null; if (this.kind === 'purr') setTimeout(() => this.kind === 'purr' && this.set('purr'), 800); }); this.purr ??= p; } } catch (e) { console.warn('小黑猫画不了', e); this.kind = false; }
    if (kind !== this.kind && this.kind) return; // 等的时候又换了
    const k = this.kind; if (k === 'mine' && art.includes('坐')) this.mine ??= new Kitty(art); const live = k === 'purr' ? this.purr : k === 'mine' && art.includes('坐') ? this.mine : null;
    for (const c of [this.purr, this.mine]) if (c && c !== live) c.set(false); this.kitty = live; this.cute = !!live; live?.set(true); this.stir();
  }
  loading(on) { this.kitty?.loading?.(on); }
  stir() { this.paint(); }
  paint() { const want = !!this.cute; for (const d of this.docs()) { if (this.cute) this.kitty.hear(d); const l = d?.documentElement?.classList; if (!l) continue; if (l.contains('kit') !== want) l.toggle('kit', want); } }
}
