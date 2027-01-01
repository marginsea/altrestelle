// 查词：点一下英文词，就地出一张词典卡。查的是本机的词典（src/dict.js），不联网、不用 AI
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const L = "A-Za-zÀ-ɏ\\u00ad", WORD = new RegExp(`[${L}]+(?:['’‐‑-][${L}]+)*`, 'g'), INK = new RegExp(`[${L}'’‐‑-]`);
export const wordsIn = (s) => s.matchAll(WORD);

// 选中的是不是一个英文词或词组：最多五个词，没有断句
export function wordy(q) { const t = q.trim().replace(/^[“"‘'(\[]+|[”"’'),.;:!?\]]+$/g, ''); return t.length > 1 && t.length <= 60 && new RegExp(`^[${L}]+(?:['’‐‑ -]+[${L}]+){0,4}$`).test(t); }

// 点到的那个词。书里的行间批注会把词分成两截，PDF 行尾的连字符会把词断成两行，都接起来
export function wordAt(doc, x, y, pdf) {
  const p = doc.caretPositionFromPoint?.(x, y), n = p?.offsetNode; if (n?.nodeType !== 3 || pdf && !n.parentElement.closest('.textLayer')) return null;
  const box = n.parentElement.closest(pdf ? '.textLayer' : 'p, li, dd, dt, td, th, blockquote, h1, h2, h3, h4, h5, h6, figcaption, div') ?? n.parentElement, w = doc.createTreeWalker(box, 4, { acceptNode: (t) => t.data && !t.parentElement.closest('script, style') ? 1 : 2 });
  const step = (from, d) => { w.currentNode = from; return d > 0 ? w.nextNode() : w.previousNode(); }, near = (a, b) => !pdf && a.nextSibling?.localName === 'x-gloss' && a.nextSibling.nextSibling === b;
  let sn = n, s = p.offset, en = n, e = p.offset;
  for (;;) { while (s > 0 && INK.test(sn.data[s - 1])) s--; if (s) break; const o = step(sn, -1); if (!o || !(near(o, sn) || pdf && /[a-z]-$/.test(o.data) && /^[a-z]/.test(sn.data))) break; sn = o; s = o.data.length; }
  for (;;) { while (e < en.data.length && INK.test(en.data[e])) e++; if (e < en.data.length) break; const o = step(en, 1); if (!o || !(near(en, o) || pdf && /[a-z]-$/.test(en.data) && /^[a-z]/.test(o.data))) break; en = o; e = 0; }
  while ((sn !== en || s < e) && s < sn.data.length && /['’‐‑-]/.test(sn.data[s])) s++; while ((sn !== en || s < e) && e > 0 && /['’‐‑-]/.test(en.data[e - 1])) e--;
  if (sn === en && e <= s) return null; const r = doc.createRange(); r.setStart(sn, s); r.setEnd(en, e);
  return wordy(r.toString()) && [...r.getClientRects()].some((c) => x >= c.left - 1 && x <= c.right + 1 && y >= c.top - 1 && y <= c.bottom + 1) ? r : null;
}

// 看前后两个词，猜它在这里是名词、动词还是形容词；猜不出就空着，用词典排在最前的意思
const DET = /^(the|an?|his|her|its|their|our|my|your|this|that|these|those|some|any|no|every|each|such|of|in|on|by|with|from|for|between|into|upon|through|under|over)$/, BE = /^(is|are|was|were|be|been|being|very|so|too|more|most|as|quite|rather|less|seems?|seemed|became|become)$/, DO = /^(to|will|would|can|could|may|might|must|shall|should|cannot|not|never|i|we|you|they|who|did|do|does|let)$/, SMALL = /^(the|an?|of|in|on|by|with|from|for|and|or|but|to|is|are|was|were|be|as|at|that|which|who|when|where|if|than|into|upon|had|has|have|not|he|she|it|they|we|his|her|its|their)$/;
export function guess(prev = '', next = '', w = '') {
  const p = prev.toLowerCase(), n = next.toLowerCase(); if (/[a-z]{3}ly$/i.test(w)) return 'r'; if (DO.test(p)) return 'v'; if (BE.test(p)) return 'a'; if (DET.test(p)) return n && !SMALL.test(n) ? 'a' : 'n'; return '';
}
// 词所在的那一句，前半、后半分开放。缩写、人名首字母后面的点不算句号；两段连在一起、中间没空格的也断得开
const SHORT = /(?:^|[\s(])(?:[A-ZÀ-Þ]|Mrs?|Ms|Dr|St|Prof|Rev|cf|vs|viz|eds?|vols?|nos?|pp?|ch|ll?|fr|ff?|e\.g|i\.e|etc|ca?)$/;
const stops = (s) => [...s.matchAll(/[.!?。！？]["”’)\]]*(?=\s+["“‘(\[]*[A-ZÀ-Þ0-9]|\s*$|[A-ZÀ-Þ“])/g)].filter((m) => m[0][0] !== '.' || !SHORT.test(s.slice(0, m.index))).map((m) => m.index + m[0].length);
export function sentenceOf(before = '', after = '') {
  const flat = (s) => s.replace(/\s+/g, ' '), a = flat(before), b = flat(after); let x = a.slice(stops(a).at(-1) ?? 0).trimStart(), y = b.slice(0, stops(b)[0] ?? b.length).trimEnd();
  if (x.length > 220) x = '…' + x.slice(-200).replace(/^\S*\s/, ''); if (y.length > 220) y = y.slice(0, 200).replace(/\s\S*$/, '') + '…';
  // 取前后文的时候两头的空格去掉了，补回来
  if (x && /[^\s(\[“‘"—–-]$/.test(x)) x += ' '; if (/^["“‘(\[]?[A-Za-zÀ-ɏ0-9]/.test(y) || /^[“‘(\[–]/.test(y)) y = ' ' + y; return [x, y];
}

// 读出来：系统自带的英文嗓音，不联网
let voices; const voice = () => { voices ??= speechSynthesis.getVoices(); if (!voices.length) { voices = null; return null; } const en = voices.filter((v) => /^en/i.test(v.lang) && v.localService); return ['Daniel', 'Samantha', 'Kate', 'Serena', 'Karen'].map((n) => en.find((v) => v.name.startsWith(n))).find(Boolean) ?? en[0] ?? null; };
if (globalThis.speechSynthesis) voice();
export function say(text, quiet) { if (quiet || !globalThis.speechSynthesis) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text), v = voice(); u.lang = v?.lang ?? 'en-GB'; if (v) u.voice = v; u.rate = .88; speechSynthesis.speak(u); }

const KIND = { n: /^(n|pl|pron|num)$/, v: /^(v|vt|vi|aux|vbl)$/, a: /^(a|adj|s)$/, r: /^(ad|adv)$/ };
export function parse(line) {
  const m = line.match(/^(?:<.>\s*)?([a-z]+)\.\s*(.*)$/s), f = !m && line.match(/^\[([^\]]{1,6})\]\s*(.*)$/s), body = m?.[2] ?? f?.[2] ?? line, out = []; let deep = 0, cur = '';
  for (const c of body) { if ('（(['.includes(c)) deep++; if ('）)]'.includes(c)) deep--; if (deep <= 0 && ',，;；'.includes(c)) { out.push(cur.trim()); cur = ''; } else cur += c; } out.push(cur.trim());
  return { p: m ? m[1] + '.' : f ? f[1] : '', field: !!f, s: [...new Set(out.filter(Boolean))] };
}
// 猜到了词性，就把那一行挪到最前
export const order = (lines, pos) => { const seen = new Set(), l = lines.map(parse).filter((x) => { const fresh = x.s.some((s) => !seen.has(s)); for (const s of x.s) seen.add(s); return fresh; }), hit = (x) => KIND[pos]?.test(x.p.slice(0, -1)); return pos ? [...l.filter(hit), ...l.filter((x) => !hit(x))] : l; };
// 存进生词本的：最合适的那一行，前四个意思
export const gist = (lines, pos) => { const l = order(lines, pos)[0]; return l ? [l.p, l.s.slice(0, 4).join('，')].filter(Boolean).join(' ') : ''; };
export const best = (lines, pos) => { const s = order(lines, pos)[0]?.s.slice(0, 4).map((x) => x.replace(/[（(][^（()）]*[)）]/g, '').trim()).filter(Boolean) ?? []; return s.find((x) => x.length <= 8) ?? s[0] ?? ''; };
const usual = (r) => !r ? '' : r <= 3000 ? '很常用' : r <= 8000 ? '常见' : r <= 20000 ? '书面里常见' : '少见';

export class Lexis {
  constructor(h) { this.h = h; }
  wants(q) { return this.h.on() && wordy(q); }
  // 点到词了就选中它，剩下的和自己选中一样；点的是刚才那个词，就当收起来
  tap(x, y) { if (!this.h.on()) return false; const last = this.gone && performance.now() - this.gone.t < 700 ? this.gone.loc : null; return !!this.h.reader()?.pickWord?.(x, y, last); }
  left(sel) { if (this.sel && sel === this.sel) this.gone = { loc: JSON.stringify(sel.loc), t: performance.now() }; clearTimeout(this.keepT); this.sel = null; }
  async open(sel, rect) {
    const near = sel.near ?? sel, a = near.before || sel.before || '', b = near.after || sel.after || '', r = await window.api.look(sel.quote, a, b); if (this.h.now() !== sel) return true; if (!r) return false;
    this.sel = sel; const prev = a.match(/([A-Za-z']+)\s*$/)?.[1], next = b.match(/^\s*([A-Za-z']+)/)?.[1], pos = /过去|分词|第三/.test(r.list[0]?.how) ? 'v' : r.list[0]?.how === '复数' ? 'n' : guess(prev, next, sel.quote);
    this.#draw(sel, rect, r, pos); return true;
  }
  #draw(sel, rect, r, pos) {
    const h = this.h, main = r.list[0], key = r.key, box = h.box(), had = h.words().get(key), t0 = main ? best(main.t, pos) : r.phrase ? best(r.phrase.t) : '';
    const sense = (t) => make('button', { className: 'sense', textContent: t, title: '注在这个词下面', onclick: () => h.gloss(sel, t.replace(/[（(][^（()）]*[)）]/g, '').trim() || t) });
    const rows = (lines, p, max = 9) => order(lines, p).slice(0, max).map((l) => make('p', { className: l.field ? 'field' : '' }, make('i', { textContent: l.p }), make('span', {}, ...l.s.slice(0, 9).flatMap((s, i) => i ? ['，', sense(s)] : [sense(s)]))));
    const entry = (e, first) => { const p = first ? pos : /过去|分词|第三/.test(e.how) ? 'v' : ''; return make('section', {}, make('header', {}, make('b', { textContent: e.w }), e.phon ? make('span', { className: 'phon', textContent: `/${e.phon}/` }) : null, make('button', { className: 'hear', textContent: '听', title: '读一遍', ariaLabel: `读一遍 ${e.w}`, onclick: () => say(e.w, h.quiet()) })), e.how ? make('small', { className: 'how', textContent: `${r.said.toLowerCase()} 是 ${e.w} 的${e.how}` }) : null, ...rows(e.t, p, first ? 5 : 3)); };
    const save = make('button', { className: 'save' }), mark = () => { const w = h.words().get(key); save.textContent = w ? '在生词本里' : '收进生词本'; save.title = w ? '点一下拿出来' : ''; save.setAttribute('aria-pressed', !!w); };
    const keep = async () => { await h.keep(sel, r, main ? gist(main.t, pos) : gist(r.phrase?.t ?? [])); mark(); }; save.onclick = () => { clearTimeout(this.keepT); h.run(h.words().get(key) ? h.drop(key).then(mark) : keep()); }; mark();
    const facts = [...(main?.tags.slice(0, 1) ?? []), usual(main?.rank)].filter(Boolean).join('　'), more = this.#more(r, h);
    const acts = make('div', { className: 'acts' }, ...(t0 ? [make('button', { textContent: '注在下面', onclick: () => h.gloss(sel, t0) })] : []), make('button', { textContent: '摘下来', onclick: () => h.take() }), make('button', { textContent: '讲讲', onclick: () => h.explain() }), ...(h.hinting() && main ? [make('button', { textContent: '认识了', title: '以后不再注这个词', onclick: () => h.know(key, main.w) })] : []), make('button', { textContent: '更多', onclick: () => h.more(sel, rect) }));
    box.className = 'dict'; box.replaceChildren(make('div', { className: 'body' },
      ...(main ? [] : [make('section', {}, make('header', {}, make('b', { textContent: r.said }), make('button', { className: 'hear', textContent: '听', onclick: () => say(r.said, h.quiet()) })), make('p', { className: 'none', textContent: r.phrase ? '单独一个词没查到，下面是它所在的词组' : '词典里没有' }))]),
      ...(r.phrase ? [make('section', { className: 'phrase' }, make('header', {}, make('b', { textContent: r.phrase.w }), make('small', { textContent: '这里像是这个词组' })), ...rows(r.phrase.t, '', 2))] : []),
      ...r.list.map((e, i) => entry(e, !i)), more?.box ?? null), make('footer', {}, make('div', { className: 'line' }, make('small', { textContent: facts }), more?.btn ?? null, save), acts));
    box.hidden = false; this.#place(box, rect); more?.btn.addEventListener('click', () => this.#place(box, rect));
    // 看了一会儿才算查过，点错的不收；太常见的词也不自己收
    clearTimeout(this.keepT); if (h.auto() && main && !had && !(main.tags.includes('中考') && main.rank < 2500)) this.keepT = setTimeout(() => { if (this.sel === sel && !box.hidden) h.run(keep()); }, h.dwell ?? 1300); else if (had) h.run(h.keep(sel, r, had.t).then(mark));
  }
  // 词根、近义词、英文解释：平时收着
  #more(r) {
    const main = r.list[0]; if (!main) return null; const syn = main.d.filter((d) => d.syn.length), word = (w, t) => make('span', { className: 'kin' }, make('em', { textContent: w }), t ? ` ${t}` : '');
    const kids = [
      ...(r.roots.length ? [make('h4', { textContent: '词根' }), ...r.roots.map((x) => make('div', { className: 'root' }, make('p', {}, make('em', { textContent: x.name }), ` ${x.t}`, make('small', { textContent: { Latin: '拉丁语', Greek: '希腊语' }[x.from] ?? (/^Latin/.test(x.from) ? '拉丁语' : '') })), x.ex.length ? make('p', { className: 'kins' }, ...x.ex.slice(0, 4).map((e) => word(e.w, e.t))) : null))] : []),
      ...(syn.length ? [make('h4', { textContent: '近义词' }), ...syn.slice(0, 4).map((d) => make('p', { className: 'syn' }, make('em', { textContent: d.syn.join(', ') }), make('small', { textContent: d.t })))] : []),
      ...(main.d.length ? [make('h4', { textContent: '英文解释' }), ...main.d.slice(0, 4).map((d) => make('p', { className: 'en' }, make('i', { textContent: { n: 'n.', v: 'v.', a: 'a.', r: 'ad.' }[d.k] ?? '' }), make('span', { textContent: d.t })))] : []),
    ]; if (!kids.length) return null;
    const box = make('div', { className: 'deep', hidden: !this.h.deep() }, ...kids), name = [r.roots.length && '词根', syn.length && '近义词', !r.roots.length && !syn.length && '英文解释'].filter(Boolean).join('、'), btn = make('button', { textContent: box.hidden ? name : '收起' });
    btn.onclick = () => { box.hidden = !box.hidden; btn.textContent = box.hidden ? name : '收起'; this.h.deep(!box.hidden); }; return { box, btn };
  }
  // 贴着词放，先放下面；不盖住这一行
  #place(p, r) { p.style.maxHeight = ''; const w = p.offsetWidth, h = p.offsetHeight, low = innerHeight - r.bottom - 26, up = r.top - 26, down = h <= low || low >= up; p.style.maxHeight = Math.max(200, down ? low : up) + 'px'; p.style.left = Math.max(12, Math.min((r.left + r.right) / 2 - w / 2, innerWidth - w - 12)) + 'px'; p.style.top = (down ? r.bottom + 12 : Math.max(12, r.top - 12 - Math.min(h, up))) + 'px'; p.style.transformOrigin = down ? '50% 0' : '50% 100%'; }
}

