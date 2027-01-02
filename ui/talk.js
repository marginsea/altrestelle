// 讲解的侧页：一句原文，下面是一问一答。数据和存取的办法由 app.js 给
import { Ink, mindOf } from './ink.js';
import { say } from './lang.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
// 默认的几套，用户可以改、可以增删。deep：换成会先思考的模型，慢一些，讲得深一些
export const PROMPTS = [
  { name: '精读', text: '陪我把这段慢慢走一遍。按原文的次序讲，说清为什么下一步是这一步；最难的地方放慢，不要概括过去。论证依赖了没明说的假设，就如实指出，不急着批评。最后用两三句说出作者真正想让人看见的东西。', deep: false },
  { name: '问题', text: '这段话在回答什么问题？用两三个连续的追问直接提出来，要短，要直抵根本。再说作者为什么非面对它不可，当时困在哪里，这段话回答到了哪一步，还剩下什么没有解决。', deep: false },
  { name: '论证', text: '用平常的话重建这段的推理：从什么前提出发，经过哪几步，到达什么结论，关键处用 → 标出。再倒过来检验：结论成立，能不能反推前提？只指出最要紧的一处缺口。如果它不是论证，直说，改讲它靠什么推进。', deep: true },
  { name: '概念', text: '挑出这段最要紧的一两个概念。作者怎么界定它，它在这里承担什么作用，和平常的用法或别的思想家差在哪里，含义有没有悄悄变化。首次出现附上原文词，拿不准就说明。', deep: false },
  { name: '来路', text: '这个想法从哪里来？讲它接着谁、反对谁，当时出了什么事让它变得必要，后来又被谁改写。写出具体的人和处境，不排年表。分清哪些是有据可查的影响，哪些只是相似。', deep: false },
  { name: '展开', text: '把这句话当作一粒种子，不要注解它。找出它没说出口的前提和最有张力的地方，选一个方向往下推，看会得出什么；遇到反例就回头修正。最后落回具体的生活处境，留下真正没解决的困难。', deep: true },
];
// 最早的三套。以前点过“存下”但一个字没改的，跟着换成新的；改过的留着
export const FIRST = [
  { name: '精讲', text: '精讲这段话。先用一两句说清它在讲什么，再顺着原文逐句往下讲：关键的词为什么这样用，难懂的地方到底是什么意思，和前后文怎么连着。有典故、概念或时代背景就顺手讲明。讲给认真读、但不是这个领域的人听。', deep: false },
  { name: '分析', text: '分析这段话。它想说的核心是什么？作者站在什么立场，针对的是谁或什么问题？写法上有什么用心？放到整本书和作者的思想里看，它处在什么位置？有不同的读法就摆出来，说说各自的依据。', deep: true },
  { name: '逻辑拆解', text: '拆开这段话的逻辑。按顺序写出：它要证明或主张的结论；用了哪些前提，其中哪些是明说的、哪些是没说出来的；一步一步怎么从前提走到结论；哪一步最薄弱，可以怎样反驳。如果这段不是在论证，就直说，改讲它的叙述或情感是怎样推进的。', deep: true },
];
export const promptsOf = (l) => Array.isArray(l) && JSON.stringify(l.map((p) => [p.name, p.text, !!p.deep])) !== JSON.stringify(FIRST.map((p) => [p.name, p.text, p.deep])) ? l : null;

// 一行里的记号：==高亮==、**加粗**，可以套着；括号里的外文单独排。只建文字节点，不解析 HTML
const MARK = /==(?![=\s])(.+?)(?<![=\s])==|\*\*(?!\s)(.+?)\*\*|（([A-Za-zÀ-ɏͰ-Ͽἀ-῿][A-Za-zÀ-ɏͰ-Ͽἀ-῿ ,;:'’\-./]*)）/;
function spans(t) {
  const m = MARK.exec(t); if (!m) return t ? [t] : []; const [all, hot, bold, word] = m, e = hot ? make('mark', { className: 'aihot' }, ...spans(hot)) : bold ? make('b', {}, ...spans(bold)) : make('span', { className: 'aien', lang: 'en', textContent: `（${word}）` });
  return [...(m.index ? [t.slice(0, m.index)] : []), e, ...spans(t.slice(m.index + all.length))];
}
// 还在写的那一行，记号只来了前半个：先当它已经合上，免得露出等号和星号
function shut(l) {
  l = l.replace(/(^|[^=])=$/, '$1').replace(/(^|[^*])\*$/, '$1'); const open = [];
  for (const m of l.matchAll(/==|\*\*/g)) { const k = m[0], at = open.lastIndexOf(k), next = l[m.index + 2]; if (at >= 0 && !/\s/.test(l[m.index - 1])) open.length = at; else if (next == null) return shut(l.slice(0, m.index).trimEnd()); else if (!/[\s=]/.test(next)) open.push(k); }
  return l + open.reverse().join('');
}
// 另外认标题、列表和 > 引文，其余都当文字
export function prose(text) {
  const ls = text.trim().split(/\n+/).filter((l) => l.trim() && !/^\s*([-*_])\1{2,}\s*$/.test(l));
  return ls.map((raw, i) => {
    const head = /^\s*#{1,6}\s/.test(raw), cite = /^\s*>/.test(raw), item = /^\s*([-*•]|\d+[.、)])\s*(?!\*)/.test(raw) && !head;
    const l = raw.trim().replace(/^(#{1,6}\s+|>\s*)/, '').replace(/^[-*•]\s+/, '· ');
    return make('p', { className: head ? 'head' : cite ? 'cite' : item ? 'item' : '' }, ...spans(i === ls.length - 1 ? shut(l) : l));
  }).filter((p) => p.textContent);
}
// 拷走的时候不带记号
export const bareOf = (t) => t.replace(/==(?![=\s])(.+?)(?<![=\s])==/g, '$1').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^>\s*/gm, '');

// 选中一个词点“释义”：短，不展开
export const DEFINE = '解释选中的这个词或短语在这里的意思。生僻字、多音字先注音，外文词给音标。用一两句说清本义，再说它放在这句话里是什么意思。总共不超过一百二十字，不写标题，不列点。';

// 写在行间的，要短
export const GLOSS = '给选中的这个词写一条行间小注，说清它在这句话里的意思。最多二十个字，只写意思本身，不重复这个词，不加引号，不换行，句末不加句号。中文生僻字先注拼音；外文词用中文写意思；专有概念说清它指什么。';
export const glossOf = (s) => String(s ?? '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().replace(/^[“"'「]+|[”"'」。]+$/g, '').slice(0, 120);

export class Talk {
  // hooks: ask(请求, 流式回调) → {text, cut}；stop(id)；key(要换) → 有没有密钥；keep(subject, turns) → 卡片；copy(文字)；prompts()；closed()
  constructor(el, hooks) {
    this.el = el; this.hooks = hooks; this.turns = []; for (const n of ['pointerdown', 'focusin']) el.addEventListener(n, () => hooks.front?.(this));
    el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') hooks.pinned?.() ? document.activeElement?.blur() : this.close(); });
  }
  get open() { return !this.el.hidden; }
  // 还没问过什么的，新的问题先用它
  get blank() { return this.open && !this.turns.length && !this.s?.quote; }

  // subject: { x 已有的卡片, sel 刚选的字, book, quote, before, after, chapter }
  show(subject, quiet) {
    this.stop();
    this.s = subject; this.turns = structuredClone(subject.x?.talk ?? []); this.err = null; this.box = this.input = null;
    this.el.hidden = false; this.draw();
    if (!subject.quote && !quiet) this.input.focus();
  }
  // rest：换到别的画面，先收着；close：人点了收起
  rest() { if (!this.open) return; this.stop(); this.el.hidden = true; this.s = null; }
  close() { if (!this.open) return; this.rest(); this.hooks.closed(); }
  stop() { if (this.busy) { this.hooks.stop(this.busy); this.busy = null; } }

  // name 是按钮上的名字；自己打字问的没有
  async say(q, deep = false, name = '') {
    q = q.trim();
    if (!q || this.busy) return;
    const s = this.s, turns = this.turns, t = { q, a: '', ...(name && { name }) }, id = crypto.randomUUID(), mine = () => this.s === s && this.turns === turns;
    this.busy = id;
    if (!await this.hooks.key()) { if (this.busy === id) this.busy = null; if (mine()) { if (!name && !this.input.value) this.input.value = q; this.draw(); } return; }
    if (!mine() || this.busy !== id) return;
    this.err = null; turns.push(t); this.draw(); this.toEnd();
    let err = null;
    try {
      const r = await this.hooks.ask({ id, deep, model: this.m, book: s.book.id, title: s.book.title, author: s.book.author, chapter: s.chapter, quote: s.quote, before: s.before, after: s.after, turns }, (text, thinking, steps) => {
        if (this.busy === id) { t.a = text; this.flow(text, thinking, steps); }
      });
      t.a = r.text; if (r.cut) t.cut = true; if (r.mind) t.mind = r.mind;
    } catch (e) { err = { msg: e.message, q, deep, name }; }
    if (!t.a) turns.splice(turns.indexOf(t), 1);
    if (this.busy === id) this.busy = null; this.fresh = t;
    // 已经是卡片的，讲解自动跟着存，合上了也存；刚选的字，等点了“留下来”才存
    if (t.a && s.x) await this.hooks.keep(s, turns).then((x) => { s.x = x; }, (e) => { err = { msg: e.message, q, deep, name }; });
    if (mine()) { this.err = err; this.draw(); } this.fresh = null;
  }
  toEnd() { this.box.scrollTop = this.turns.length > 1 ? this.box.scrollHeight : 0; }
  // 一边来一边写。人往回翻了就不拽着走
  flow(text, thinking, steps) {
    const b = this.box, near = b.scrollHeight - b.scrollTop - b.clientHeight < 60;
    if (steps?.length) this.ink?.steps(steps); if (text) { this.live.replaceChildren(...prose(text)); this.ink?.say('正在写'); } else { const w = this.live.querySelector('.wait'); if (w) w.textContent = steps?.length ? steps.at(-1)[0] : thinking ? '正在细想' : '正在看这一段'; this.ink?.say(thinking ? '正在细想' : '正在看'); }
    if (near && this.turns.length > 1) b.scrollTop = b.scrollHeight;
  }

  // 点原文里的词，看它在哪
  mark(word) { const q = this.el.querySelector('.said > blockquote'), t = this.s.quote || '', i = word ? t.indexOf(word) : -1; if (!q || !t) return; q.replaceChildren(...(i < 0 ? [t] : [t.slice(0, i), make('mark', { textContent: word }), t.slice(i + word.length)])); }
  redraw() { if (this.open) this.draw(); }
  draw() {
    const { s, turns, busy } = this, btn = (t, f, cls = '') => make('button', { textContent: t, className: cls, onclick: f });
    const at = this.box?.scrollTop ?? 0, typed = this.input?.value ?? '', typing = document.activeElement === this.input;
    const box = this.box = make('div', { className: 'said' }); this.ink?.end(); this.ink = null; this.opened ??= new WeakSet();
    box.append(make('blockquote', { textContent: s.quote || say(`问问《${s.book.title.replace(/[（(【\[].*$/, '').trim() || s.book.title}》`) }));
    turns.forEach((t, i) => {
      box.append(make('p', { className: t.name ? 'q name' : 'q', textContent: t.name || t.q }));
      const a = make('div', { className: 'a' }, ...prose(t.a));
      if (busy && i === turns.length - 1) { this.live = a; this.ink = new Ink(); box.append(this.ink.el); if (!t.a) a.append(make('p', { className: 'wait', textContent: '正在看这一段' })); }
      else if (t.mind) { const m = mindOf(t.mind, { open: this.opened.has(t), fresh: this.fresh === t, toggle: (on) => { on ? this.opened.add(t) : this.opened.delete(t); }, mark: (w) => this.mark(w), ask: busy ? null : (l) => { this.input.value = `“${l}”这一步是怎么来的？`; this.input.focus(); } }); if (m) box.append(m); }
      if (t.cut) a.append(make('p', { className: 'wait', textContent: '讲到这里停了' }));
      box.append(a);
    });
    if (this.err) {
      const { q, deep, msg, name } = this.err;
      box.append(make('p', { className: 'err', textContent: msg }), make('div', { className: 'more' }, ...(q ? [btn('再试一次', () => this.say(q, deep, name))] : []), btn('AI 调控台', () => this.hooks.key(true))));
    }
    // 一排按钮只有名字；背后的提示词在 AI 调控台里
    const ways = make('div', { className: this.hooks.prompts().every((p) => [...p.name].length <= 4) ? 'ways even' : 'ways' }, ...this.hooks.prompts().map((p) => { const b = btn(p.name, () => this.say(p.text, p.deep, p.name)); b.disabled = !!busy; return b; }));
    this.input = make('textarea', { rows: 1, placeholder: turns.length ? '接着问' : s.quote ? '自己问' : '粘贴一句，或者直接问', value: typed, ariaLabel: '接着问' });
    this.input.onkeydown = (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      e.preventDefault();
      const q = this.input.value;
      if (q.trim() && !this.busy) { this.input.value = ''; this.say(q); }
    };
    // 要不要多带些资料，由用户勾。勾之前写明会发什么
    const extra = this.hooks.extra?.(s), tick = extra && make('input', { type: 'checkbox', checked: extra.on, onchange: () => extra.set(tick.checked) });
    const foot = make('div', { className: 'foot' }), kind = this.hooks.model?.(this); if (kind) { const b = btn(kind, () => this.hooks.models(b, this), 'engine'); b.disabled = !!busy; b.title = b.ariaLabel = `换模型，现在是 ${kind}`; foot.append(b); }
    if (busy) foot.append(btn('停', () => this.hooks.stop(busy)));
    else if (turns.length) {
      if (s.x) foot.append(make('span', { textContent: '留在卡片里了' }));
      else if (s.sel) foot.append(btn('留下来', async () => { try { s.x = await this.hooks.keep(s, turns); } catch (e) { this.err = { msg: e.message, q: '', deep: false }; } if (this.s === s) this.draw(); }, 'strong'));
      const grow = this.hooks.growName?.(); if (grow) foot.append(btn(grow, () => this.hooks.grow(this)));
      foot.append(btn('拷贝', () => this.hooks.copy(turns.map((t) => `${t.name || t.q}\n${bareOf(t.a)}`).join('\n\n'))));
    }
    foot.append(make('span', { className: 'gap' }), btn('收起', () => this.close()));
    this.el.replaceChildren(box, ways, ...(extra ? [make('label', { className: 'with' }, tick, make('span', {}, extra.label))] : []), this.input, foot);
    box.scrollTop = at; if (typing) this.input.focus();
  }
}
