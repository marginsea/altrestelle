// ⌘K：一处找到。书、划过的句子、能做的事，都在一个框里；不打字时，摆着刚读的书和今天重看的一句
import { keys } from './os.js';
import { say } from './lang.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
// 命中的字加深。只建文字节点
function lit(text, q) { const i = q ? text.toLowerCase().indexOf(q) : -1; return i < 0 ? [text] : [text.slice(0, i), make('mark', { textContent: text.slice(i, i + q.length) }), text.slice(i + q.length)]; }
// 长句子截到命中的字附近
const near = (s, q, n = 44) => { s = s.replace(/\s+/g, ' '); const i = q ? s.toLowerCase().indexOf(q) : 0, from = i > n - 12 ? i - 14 : 0; return (from ? '…' : '') + s.slice(from, from + n) + (s.length > from + n ? '…' : ''); };

export class Go {
  // hooks: books() 新读的在前；cards()；acts() → [[名字, 做什么, 别的叫法]]；openBook；openCard；run；covered(开着没有)
  constructor(el, hooks) {
    this.el = el; this.h = hooks; this.at = 0;
    this.input = make('input', { type: 'text', placeholder: '找书、找句子，或者想做什么', ariaLabel: '找书、找句子，或者想做什么', autocomplete: 'off', spellcheck: false }); this.list = make('div', { className: 'found' });
    el.append(this.input, this.list);
    this.input.oninput = () => { this.at = 0; this.draw(); };
    el.addEventListener('keydown', (e) => {
      e.stopPropagation(); if (e.isComposing) return;
      const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (d) { e.preventDefault(); this.at = (this.at + d + this.rows.length) % (this.rows.length || 1); this.point(true); } else if (e.key === 'Enter') { e.preventDefault(); this.rows[this.at]?.onclick(); }
    });
    el.addEventListener('click', (e) => { if (e.target === el) el.close(); });
    el.addEventListener('close', () => this.h.covered(false));
  }
  open() { if (this.el.open) return this.el.close(); this.h.covered(true); this.input.value = ''; this.at = 0; this.draw(); this.el.showModal(); this.input.focus(); }
  draw() {
    const q = this.input.value.trim().toLowerCase(), has = (...t) => t.some((s) => s?.toLowerCase().includes(q)), rows = this.rows = [], box = this.list; box.replaceChildren();
    const group = (name, items, one) => { if (!items.length) return; box.append(make('h3', { textContent: name })); for (const x of items) { const [main, sub, fn] = one(x), b = make('button', { type: 'button', tabIndex: -1 }, make('span', {}, ...lit(main, q)), ...(sub ? [make('small', { textContent: sub })] : [])), n = rows.length; b.onclick = () => { this.el.close(); this.h.run(fn()); }; b.onpointermove = () => { if (this.at !== n) { this.at = n; this.point(); } }; rows.push(b); box.append(b); } };
    const books = this.h.books(), cards = this.h.cards();
    group(q ? '书' : '接着读', q ? books.filter((b) => has(b.title, b.author)).sort((a, b) => b.title.toLowerCase().startsWith(q) - a.title.toLowerCase().startsWith(q)).slice(0, 6) : books.filter((b) => b.opened && !b.finished).slice(0, 3), (b) => [b.title, b.author, () => this.h.openBook(b)]);
    // 今天重看的一句，一天之内不变
    const day = Math.floor((Date.now() / 6e4 - new Date().getTimezoneOffset()) / 1440), old = cards.filter((x) => Date.now() - x.created > 6048e5), pool = old.length ? old : cards;
    group(q ? '句子' : '今天重看', q ? cards.filter((x) => has(x.quote, x.note, x.theirs)).sort((a, b) => b.created - a.created).slice(0, 8) : pool.length ? [pool[day * 7919 % pool.length]] : [], (x) => { const hit = [x.quote, x.note, x.theirs].find((t) => t && has(t)) ?? x.quote; return [near(hit, q), `《${x.title}》`, () => this.h.openCard(x)]; });
    group('做什么', this.h.acts().filter(([n, , more]) => !q || has(n, say(n), more)), ([n, fn, , key]) => [say(n), keys(key), fn]);
    if (!rows.length) box.append(make('p', { textContent: '没有找到' }));
    box.scrollTop = 0; this.point();
  }
  point(show) { this.rows.forEach((r, i) => r.classList.toggle('on', i === this.at)); if (show) this.rows[this.at]?.scrollIntoView({ block: 'nearest' }); }
}
