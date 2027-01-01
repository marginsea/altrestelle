// 读完拼一首诗：全用读者在这本书里划过的句子，一个字不添，直接题在画的空处。右页讲为什么留下这几句，再连到别的书里划过的一句
import { move, settled } from './motion.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
// 留得出题字地方的画：[画, 裁哪儿, 字的颜色, 怎么落上去, 左下小字]
export const SKIES = [['plain', '55% 50%', '#2f3a35', 'multiply', '#eef0e2'], ['haze', '35% 50%', '#26333f', 'multiply'], ['cape', '12% 50%', '#2c3440', 'multiply'], ['ridge', '8% 50%', '#33312f', 'multiply'], ['night', '70% 50%', '#e6e8e2', 'normal'], ['mist', '40% 50%', '#f3e9d6', 'normal']];
const CJK = /[\u2e80-\u9fff]/, ENDS = /^[\s，。、；：！？“”"'‘’「」『』（）()…—,.;:!?-]+|[\s，。、；：！？“”"'‘’「」『』（）()…—,.;:!?-]+$/g, squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
export const LEAST = 4; // 至少划过这么多句才拼得出
export const ASK = `读者读完了这本书，材料里是读者自己划过的句子，每句前面有编号。从里面剪出字句，拼成一首短诗。规矩：
- 诗分三节，每节两到三行。每行都从某一条里原样剪下来：连着的一小段，一字不改、不添、不调换；中文四到十个字，外文三到八个词；头尾不带标点。
- 行与行之间要有意思上的推进，读下来像一首诗；不要两行说同一件事。
- 每节后面讲一句：为什么把这几行放在一起。最多五十个字，平实，不夸。
- 如果材料里有“别的书”，每节可以挑一条真说得上话的，写上编号；没有合适的就不写。
只按下面的格式回，每条一行，别的都不要：
诗｜编号｜剪下来的字
诗｜编号｜剪下来的字
讲｜这一节的话
连｜别的书那条的编号
（空一行，写下一节）`;
const nos = (l, tag) => l.map((x, i) => `${tag}${i + 1} ${squash(x.quote).slice(0, 160)}`).join('\n');
export const pileOf = (mine, others) => `这本书里划过的：\n${nos(mine, '')}${others.length ? `\n\n别的书里划过的：\n${others.map((x, i) => `别${i + 1}《${x.title}》 ${squash(x.quote).slice(0, 120)}`).join('\n')}` : ''}`;
// 剪下来的每一条都得真在那一句里，对不上就扔掉；一节只剩不到一行的，整节不要
export function poemOf(raw, mine, others) {
  const st = []; let now = null; const used = new Set(), fresh = () => { st.push(now = { q: [], say: '', to: null }); return now; };
  for (const line of String(raw ?? '').replace(/\*\*/g, '').split('\n')) {
    const [k, a, b] = line.trim().replace(/^[-*·]\s*/, '').split(/\s*[｜|]\s*/); if (k === '诗') { const x = mine[parseInt(a, 10) - 1], t = squash(b).replace(ENDS, ''); if (!now || now.say) fresh(); if (!x || t.length < 2 || t.length > (CJK.test(t) ? 14 : 60) || !squash(x.quote).includes(t) || used.has(t)) continue; used.add(t); if (now.q.length < 3) now.q.push({ t, x: x.id }); }
    else if (k === '讲' && now) now.say ||= squash(a).slice(0, 90); else if (k === '连' && now) { const y = others[parseInt(String(a).replace(/^别/, ''), 10) - 1]; if (y && !st.some((s) => s.to === y.id)) now.to = y.id; }
  }
  const good = st.filter((s) => s.q.length).slice(0, 4); return good.reduce((n, s) => n + s.q.length, 0) >= 3 ? good : null;
}
// 找料：这本书的新旧都要，太多就匀着取；别的书每本最多三条
export function gather(all, id) { const thin = (l, n) => l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor(i * l.length / n)]), mine = thin(all.filter((x) => x.bookId === id && squash(x.quote).length > 1).sort((a, b) => a.created - b.created), 70), by = new Map(); for (const x of [...all].sort((a, b) => b.created - a.created)) if (x.bookId !== id && squash(x.quote).length > 3) { const l = by.get(x.bookId) ?? []; if (l.length < 3) by.set(x.bookId, [...l, x]); } return { mine, others: [...by.values()].flat().slice(0, 45) }; }

export class Poem {
  // hooks：ex(id) 卡片；all() 所有卡片；key()；ask(b, q, pile) → 字；save(b, poem)；jump(x) 回到书里；name() AI 叫什么；toast
  constructor(el, hooks) { this.el = el; this.h = hooks; el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') this.close(); }); el.addEventListener('click', (e) => { if (e.target === el) this.close(); }); addEventListener('resize', () => this.fit()); }
  get on() { return !this.el.hidden; }
  fit() { if (this.on) this.el.style.setProperty('--k', Math.min(1.3, (innerWidth - 60) / 1160, (innerHeight - 130) / 700)); }
  open(b) { this.b = b; this.busy = false; this.el.hidden = false; this.fit(); move(this.el, [{ opacity: 0 }, { opacity: 1 }], 260); this.draw(); }
  async close() { if (!this.on || this.going) return; this.going = true; await settled(move(this.el, [{ opacity: 1 }, { opacity: 0 }], 200, { fill: 'forwards' }), 200); this.el.getAnimations().forEach((a) => a.cancel()); this.going = false; this.el.hidden = true; this.el.replaceChildren(); this.b = null; }
  buttons(...l) { return make('div', { className: 'sacts' }, ...l.map(([t, f, solid]) => make('button', { textContent: t, className: solid ? 'solid' : '', onclick: f }))); }
  draw() {
    const b = this.b, p = b.poem, art = p?.art ?? 0, [n, pos, on, mix, seal] = SKIES[art % SKIES.length], left = make('section', { className: 'sky' }), right = make('section', { className: 'why' }), leaf = make('div', { className: 'psheet' }, left, right); left.style.cssText = `background:url(/ui/art/full/${n}.webp) ${pos}/cover;--on:${on};--mix:${mix};--seal:${seal ?? on}`;
    if (!p) {
      const { mine } = gather(this.h.all(), b.id), enough = mine.length >= LEAST; left.append(make('p', { className: 'title', textContent: b.title }));
      right.append(make('div', { className: 'begin' }, make('h2', { textContent: enough ? '用划过的句子，拼一首诗' : '还拼不出来' }), make('p', { textContent: this.busy ? '正在剪' : enough ? `会把划过的 ${mine.length} 句，和别的书里的几句，发给 ${this.h.name()}` : `划过 ${LEAST} 句就能拼，现在 ${mine.length} 句` })));
      this.el.replaceChildren(leaf, this.buttons(...(this.busy ? [] : enough ? [['拼一首', () => this.h.run(this.make()), true]] : []), [enough ? '算了' : '合上', () => this.close(), !enough])); this.el.querySelector('.sacts button')?.focus({ preventScroll: true }); return;
    }
    const flat = p.st.flatMap((s) => s.q.map((q) => q.t)), up = flat.every((t) => CJK.test(t) && !/[A-Za-z]{3}/.test(t)), lit = (i) => { leaf.classList.toggle('dim', i >= 0); for (const e of leaf.querySelectorAll('[data-i]')) e.classList.toggle('on', +e.dataset.i === i); }, over = (e, i) => { e.dataset.i = i; e.onmouseenter = e.onfocus = () => lit(i); e.onmouseleave = e.onblur = () => lit(-1); return e; }, go = (id) => { const x = this.h.ex(id); if (!x) return this.h.toast('这张卡片不在了'); this.close(); this.h.jump(x); };
    const cols = flat.length + (p.st.length - 1) * .7, long = Math.max(...p.st.flatMap((s) => s.q.map((q, j) => q.t.length + j * 1.6))), size = up ? Math.min(27, 470 / cols / 1.9, 400 / long / 1.14) : 24, verse = make('div', { className: 'verse' + (up ? ' up' : '') }, ...p.st.flatMap((s, i) => s.q.map((q, j) => { const e = over(make('button', { textContent: q.t, title: '回到书里这一句', onclick: () => go(q.x) }), i); if (i && !j) e.classList.add('st'); e.style.setProperty('--j', j); return e; }))); verse.style.fontSize = size + 'px'; left.append(verse, make('small', { textContent: `集《${b.title}》句` }));
    right.append(...p.st.map((s, i) => { const y = s.to && this.h.ex(s.to), x = this.h.ex(s.q[0].x); return over(make('article', {}, make('button', { className: 'q', title: '回到书里这一句', onclick: () => go(s.q[0].x) }, s.q[0].t, make('small', { textContent: x?.chapter ?? '' })), s.say && make('p', { className: 'graphite', textContent: s.say }), y && make('button', { className: 'to', title: '翻开那一本', onclick: () => go(s.to) }, make('span', {}, squash(y.quote).length > 90 ? squash(y.quote).slice(0, 88) + '……' : squash(y.quote), make('small', { textContent: [y.title && `《${y.title}》`, y.author].filter(Boolean).join('　') })))), i); }));
    this.el.replaceChildren(leaf, this.buttons(['合上', () => this.close(), true], ['换一幅画', () => { this.b = { ...b, poem: { ...p, art: (art + 1) % SKIES.length } }; this.h.save(b, this.b.poem); this.draw(); }], ['重新拼', () => this.h.run(this.make())]));
    this.el.querySelector('.sacts button')?.focus({ preventScroll: true }); if (right.scrollHeight > right.clientHeight) right.classList.add('tight');
  }
  async make() {
    if (this.busy || !await this.h.key() || !this.b) return; const b = this.b, had = b.poem, { mine, others } = gather(this.h.all(), b.id); this.busy = true; this.b = { ...b, poem: null }; this.draw();
    try { const st = poemOf(await this.h.ask(b, ASK, pileOf(mine, others)), mine, others); if (!st) throw new Error('这回剪出来的对不上原句，没有留下。再拼一次试试'); const poem = { at: Date.now(), art: had?.art ?? Math.abs([...b.id].reduce((h, c) => h * 31 + c.charCodeAt(0) | 0, 7)) % SKIES.length, st }; this.h.save(b, poem); this.busy = false; if (this.b?.id !== b.id) return; this.b = { ...b, poem }; this.draw(); this.el.querySelectorAll('.verse button').forEach((e, i) => move(e, [{ opacity: 0 }, { opacity: 1 }], 900, { delay: i * 220, fill: 'backwards' })); }
    catch (e) { this.busy = false; if (this.b?.id === b.id) { this.b = b; this.draw(); } throw e; }
  }
}
