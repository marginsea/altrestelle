// AI 调控台：讲解用的按钮（名字、提示词、先不先想、次序）和密钥、模型，都在这里配。读书时只看得见按钮的名字
import { PROMPTS } from './talk.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const MOST = 12, LINK = 'https://platform.deepseek.com/api_keys';
export class AiDesk {
  // hooks: prompts()；setPrompts(列表)；who() → {url, model, deep, has}；connect({key, url, model})；test() 当场试一句，返回那一家的名字；forget()；openOut(网址)；cover(挡没挡)；saved()
  constructor(el, hooks) {
    this.el = el; this.h = hooks;
    el.addEventListener('keydown', (e) => e.stopPropagation());
    el.addEventListener('cancel', (e) => { if (this.dirty) { e.preventDefault(); this.say('还没有存下'); } });
    el.addEventListener('close', () => { hooks.cover(false); this.done?.(hooks.who().has); this.done = null; });
  }
  // 关上时告诉来的人：接没接上。go：是要用才来填的，连上就关，接着做刚才的事
  open(at = 0, go = false) {
    if (this.el.open) return Promise.resolve(false); this.go = go;
    const w = this.h.who(); this.list = structuredClone(this.h.prompts()); this.net = { key: '', url: w.url, model: w.model }; this.was = JSON.stringify([this.list, this.net]); this.at = at; this.draw(); this.h.cover(true); this.el.showModal();
    return new Promise((r) => { this.done = r; });
  }
  get dirty() { return JSON.stringify([this.list, this.net]) !== this.was; }
  say(t) { this.err.textContent = t; }
  turn(at, focus) { this.at = at; this.draw(); if (focus) this.el.querySelector('.pane input, .pane textarea')?.focus(); }

  draw() {
    const btn = (t, f, cls = '') => make('button', { type: 'button', textContent: t, className: cls, onclick: f }), { list } = this, net = this.at === 'net';
    if (!net) this.at = Math.min(this.at, list.length - 1);
    this.tabs = list.map((p, i) => { const b = btn(p.name || '没起名', () => this.turn(i), 'way'); b.setAttribute('aria-pressed', !net && i === this.at); return b; });
    const side = make('nav', {}, ...this.tabs, ...(list.length < MOST ? [btn('加一个按钮', () => { list.push({ name: '', text: '', deep: false }); this.turn(list.length - 1, true); }, 'add')] : []));
    const wire = btn('密钥和模型', () => this.turn('net'), 'wire'); wire.setAttribute('aria-pressed', net); side.append(wire);
    this.err = make('p', { className: 'wrong', role: 'alert' });
    this.el.replaceChildren(make('h2', { textContent: 'AI 调控台' }), make('div', { className: 'two' }, side, make('div', { className: 'pane' }, ...(net ? this.#net(btn) : list.length ? this.#way(btn) : []))), this.err,
      make('footer', {}, ...(net ? [] : [btn('换回原来的', () => { this.list = structuredClone(PROMPTS); this.turn(0); })]), make('span'), this.off = btn('算了', () => this.el.close()), this.ok = btn('存下', () => this.save(), 'solid')));
  }
  #way(btn) {
    const { list, at } = this, p = list[at], move = (to) => { list.splice(to, 0, ...list.splice(at, 1)); this.turn(to); };
    const deep = make('input', { type: 'checkbox', checked: p.deep, onchange: () => { p.deep = deep.checked; } });
    return [
      make('input', { type: 'text', className: 'name', value: p.name, maxLength: 10, placeholder: '按钮的名字', ariaLabel: '按钮的名字', oninput: (e) => { p.name = e.target.value; this.tabs[at].textContent = p.name || '没起名'; } }),
      make('textarea', { value: p.text, placeholder: '想让它怎么讲', ariaLabel: '提示词', spellcheck: false, oninput: (e) => { p.text = e.target.value; } }),
      make('div', { className: 'more' }, ...(this.h.who().deep ? [make('label', {}, deep, '先想再答，贵一些')] : []), ...(at ? [btn('往前', () => move(at - 1))] : []), ...(at < list.length - 1 ? [btn('往后', () => move(at + 1))] : []), btn('删掉', () => { list.splice(at, 1); this.turn(Math.max(0, at - 1)); })),
    ];
  }
  #net(btn) {
    const one = (k, label, hint, secret) => make('label', { className: 'field' }, make('span', { textContent: label }), make('input', { type: secret ? 'password' : 'text', value: this.net[k], placeholder: hint, autocomplete: 'off', spellcheck: false, oninput: (e) => { this.net[k] = e.target.value; } })), { has, tail } = this.h.who();
    return [
      one('key', '密钥', has ? tail ? `已存，尾号 ${tail}` : '已存' : 'sk-', true), one('url', '接口地址', 'https://'), one('model', '模型名', ''),
      make('div', { className: 'more' }, btn('去 DeepSeek 开放平台建密钥', () => this.h.openOut(LINK)), ...(has ? [btn('删掉密钥', async () => { await this.h.forget(); this.draw(); })] : [])),
      make('p', { className: 'small', textContent: '问的话和书里相关的内容会发到这个地址，费用从你的账户里扣。' }),
    ];
  }
  async save() {
    if (this.ok.disabled) return;
    const l = this.list.map((p) => ({ name: p.name.trim(), text: p.text.trim(), deep: !!p.deep })), stop = (i, t) => { this.turn(i); this.say(t); };
    this.list = l.filter((p) => p.name || p.text); // 加了又没写的，不算
    for (const [i, p] of this.list.entries()) {
      if (!p.name) return stop(i, '还没有起名字'); if (!p.text) return stop(i, `“${p.name}”还没有写内容`);
      if (this.list.findIndex((o) => o.name === p.name) < i) return stop(i, '有两个按钮名字一样');
    }
    const was = JSON.parse(this.was);
    const why = (e) => e.message.replace(/^Error invoking.*?Error: /, ''), net = this.at === 'net' || JSON.stringify(this.net) !== JSON.stringify(was[1]);
    if (net) try { await this.h.connect(this.net); } catch (e) { return stop('net', why(e)); }
    if (JSON.stringify(this.list) !== JSON.stringify(was[0])) this.h.setPrompts(this.list);
    this.net.key = ''; this.was = JSON.stringify([this.list, this.net]); if (!net) { this.el.close(); this.h.saved(); return; }
    // 密钥和模型：存好就当场试一句，结果写在这里
    this.turn('net'); this.ok.disabled = true; this.ok.textContent = '正在连'; let bad = null, name; try { name = await this.h.test(); } catch (e) { bad = why(e); }
    this.h.saved(); if (!this.el.open) return; if (!bad && this.go) { this.el.close(); return; }
    const typed = this.dirty; this.ok.disabled = false; this.ok.textContent = '存下'; if (!typed) this.off.textContent = '关上'; this.say(bad ? `存下了，但还用不了：${bad}` : `存下了，${name} 连上了`);
  }
}
