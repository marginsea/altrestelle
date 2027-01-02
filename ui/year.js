// 阅读报告：左边一张海报，右边是这一年或这个月。点一本读完的书，海报换成它的纪念页
import { ARTS, nextArt, artOf } from './arts.js';
import { posterOf, long } from './posters.js';
import { move } from './motion.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const ids = Object.keys(ARTS);

export class Year {
  // hooks: cover(书) → 封面；quote(书号) → 自己划过的一句；has(书号)、page(书号) 那本书的页面；arts() 选过的画；setArt(键, 画)；run；toast
  constructor(el, hooks) { this.el = el; this.h = hooks; this.turn = 0; }
  async open(y, id, m) {
    const me = ++this.turn, t = new Date(Date.now() + 288e5); if (m !== undefined || id) this.m = m ?? null;
    // 一月里先看刚过完的那一年
    const jan = !y && !this.y && !this.m && !t.getUTCMonth(); this.y = y ?? this.y ?? t.getUTCFullYear() - jan; this.now = this.d = null; this.el.replaceChildren(make('p', { className: 'hint', textContent: this.m ? '正在翻这个月' : '正在翻这一年' }));
    // 从书架直接来看某一本：先给它的纪念页，再翻到读完的那一年
    let book = null;
    try {
      if (id) { book = await window.api.wrDone(id); if (me !== this.turn) return; if (book.finish) this.y = +book.finish.slice(0, 4); }
      const d = await (this.m ? window.api.wrMonth(this.y, this.m) : window.api.wrYear(this.y)); if (me !== this.turn) return; if (jan && !id && !d.total) return this.open(this.y + 1);
      this.d = d; this.now = book && this.dress(book); this.draw();
    } catch (e) { if (me === this.turn) this.el.replaceChildren(make('div', { className: 'hint' }, make('p', { textContent: e.message }), make('button', { textContent: '再试一次', onclick: () => this.open(this.y, id, this.m) }))); }
  }
  leave() { this.turn++; }
  dress = (b) => ({ ...b, art: this.h.arts()[b.id] ?? artOf(b).id, quote: this.h.quote(b.id), name: `${b.title}，读完` });
  // 画记在哪：一年一张，一个月一张
  key0() { const { year: y, month: m } = this.d; return m ? `m${y}-${m}` : 'y' + y; }
  data() { const { year, month, days, readDays, total, top } = this.d; return this.now ?? { year, month, days, readDays, total, top: top.slice(0, 4), art: this.h.arts()[this.key0()] ?? ids[(year * 7 + 4 + (month ?? 0) * 5) % ids.length], name: month ? `${year} 年 ${month} 月 月历报告` : `${year} 年终报告` }; }
  step(n) { const { year: y, month: m } = this.d; if (!m) return [y + n]; const t = y * 12 + m - 1 + n; return [Math.floor(t / 12), t % 12 + 1]; }
  async pick(b) { const me = this.turn; const r = await window.api.wrDone(b.id); if (me !== this.turn) return; this.now = this.dress(r); this.draw(); }
  draw() {
    const { d } = this, p = this.data(), b = (t, f, cls = '') => make('button', { textContent: t, className: cls, onclick: () => this.h.run(f()) }), at = this.el.querySelector('.about')?.scrollTop ?? 0;
    const acts = make('div', { className: 'acts' }, ...(this.now ? [b(d.month ? '回到这个月' : '回到这一年', () => { this.now = null; this.draw(); })] : []), b('换画', () => { this.h.setArt(this.now?.id ?? this.key0(), nextArt(p.art)); if (this.now) this.now.art = nextArt(p.art); this.draw(); }), b('拷贝图', async () => { await window.api.savePoster(this.data(), true); this.h.toast('海报拷好了'); }), b('存图', async () => { if (await window.api.savePoster(this.data())) this.h.toast('存好了'); }));
    const [ly, lm] = d.today.split('-').map(Number), u = d.month ? '月' : '年', go = (n, t) => { const [y, m] = this.step(n), e = b(t, () => this.open(y, null, m ?? null)); e.disabled = y > ly || !!m && y === ly && m > lm || y < (d.since ?? 2015); return e; };
    const kind = (t, on, f) => { const e = b(t, f); e.setAttribute('aria-pressed', on); return e; };
    const about = make('div', { className: 'about' }, make('nav', { className: 'span' }, kind('年终报告', !d.month, () => this.open(d.year, null, null)), kind('月历报告', !!d.month, () => this.open(d.year, null, d.month ?? (d.year === ly ? lm : 12)))), make('nav', { className: 'years' }, go(-1, '前一' + u), make('b', { textContent: d.month ? `${d.year}.${d.month}` : d.year }), go(1, '后一' + u)));
    if (!d.total && !d.done.length) about.append(make('p', { textContent: d.month ? '这个月没有阅读记录。' : '这一年没有阅读记录。' }));
    else {
      about.append(make('h1', { textContent: long(d.total) }), make('p', { textContent: `读了 ${d.readDays} 天，翻过 ${d.had} 本，读完 ${d.finished} 本。${d.word ? d.word + '。' : ''}` }));
      const list = (t, l) => { if (l.length) about.append(make('h2', { textContent: t }), make('dl', {}, ...l.flatMap(([k, v]) => [make('dt', {}, k), make('dd', { textContent: v })]))); };
      list('每本书读了多久', d.top.map((x) => [this.h.has(x.id) ? make('button', { textContent: x.title, onclick: () => this.h.page(x.id) }) : x.title, long(x.sec)])); if (d.hours?.some((v) => v >= 60)) { const top = Math.max(...d.hours); about.append(make('h2', { textContent: '自己的书，几点在读' }), make('div', { className: 'hours' }, ...d.hours.map((v, i) => { const e = make('i', { className: v === top ? 'most' : '', title: v ? `${i} 点，${long(v)}` : '' }); e.style.height = v / top * 100 + '%'; return e; })), make('div', { className: 'hourtip' }, ...[0, 6, 12, 18, 24].map((n) => make('span', { textContent: n })))); } list('常读的人', d.authors.map((x) => [x.name, `${x.count} 本`])); list('常读的类别', d.cates.map((x) => [x.title, long(x.sec)]));
      if (d.done.length) about.append(make('h2', { textContent: '读完的书' }), make('div', { className: 'row' }, ...d.done.map((x) => { const e = make('button', { className: 'vol', title: x.title }, this.h.cover(x.id), make('span', { className: 'cap', textContent: x.title })); e.setAttribute('aria-current', this.now?.id === x.id); e.onclick = () => this.h.run(this.pick(x)); return e; })));
    }
    const key = [d.year, this.now?.id, p.art].join(), fresh = key !== this.key, sheet = posterOf(p), stage = make('div', { className: 'stage' }, sheet, acts); this.key = key;
    this.el.replaceChildren(stage, about); about.scrollTop = at;
    // 海报多高由内容定，量一次比例，整张缩到放得下
    stage.style.setProperty('--r', sheet.offsetHeight / sheet.offsetWidth);
    if (fresh) move(sheet, [{ opacity: 0, transform: 'translateY(18px) scale(.985)' }, { opacity: 1, transform: 'none' }], 460);
    // 点月份的名字，翻到那个月
    sheet.querySelectorAll('.months h3').forEach((e, i) => { if (d.year < ly || i < lm) { e.className = 'to'; e.onclick = () => this.h.run(this.open(d.year, null, i + 1)); } });
    // 指到哪一天，底下就说那天读了多久
    const say = sheet.querySelector('.say'), was = say?.textContent;
    sheet.addEventListener('pointerover', (e) => { if (say) say.textContent = e.target.title || was; }); sheet.addEventListener('pointerleave', () => { if (say) say.textContent = was; });
  }
}
