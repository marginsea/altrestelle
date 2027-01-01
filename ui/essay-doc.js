// 文章的骨架，和 Markdown 的来回转换。只算，不碰界面。
// 列表是平的：一条一个 item，记着第几层。转成别的、拖动、缩进都只改一个字段
import { Schema, tableNodes, MarkdownIt } from '../vendor/prose.js';

const own = (cls, more = {}) => ({ class: cls, ...more });
const cells = tableNodes({ tableGroup: 'block', cellContent: 'para', cellAttributes: {} });
export const schema = new Schema({
  nodes: {
    doc: { content: 'title block+' },
    para: { content: 'inline*', group: 'block', parseDOM: [{ tag: 'p' }], toDOM: () => ['p', 0] },
    title: { content: 'text*', marks: '', defining: true, isolating: true, parseDOM: [{ tag: 'h1.etitle' }], toDOM: () => ['h1', own('etitle'), 0] },
    head: { attrs: { level: { default: 1 } }, content: '(text | ref)*', group: 'block', defining: true, parseDOM: [1, 2, 3, 4, 5, 6].map((n) => ({ tag: 'h' + n, getAttrs: (e) => e.dataset?.lv ? { level: +e.dataset.lv } : { level: Math.min(3, n) } })), toDOM: (n) => ['h' + (n.attrs.level + 1), { 'data-lv': n.attrs.level }, 0] },
    item: { attrs: { kind: { default: 'ul' }, depth: { default: 0 }, done: { default: false } }, content: 'inline*', group: 'block', defining: true, parseDOM: [{ tag: 'div.it', getAttrs: (e) => ({ kind: ['ul', 'ol', 'todo'].includes(e.dataset.kind) ? e.dataset.kind : 'ul', depth: Math.min(5, Math.max(0, +e.dataset.depth || 0)), done: e.dataset.done === '1' }) }], toDOM: (n) => ['div', { class: 'it', 'data-kind': n.attrs.kind, 'data-depth': n.attrs.depth, ...(n.attrs.done ? { 'data-done': 1 } : {}), style: `--d:${n.attrs.depth}` }, 0] },
    quote: { content: 'inline*', group: 'block', defining: true, parseDOM: [{ tag: 'blockquote' }], toDOM: () => ['blockquote', 0] },
    tip: { attrs: { tone: { default: 'ivory' } }, content: 'inline*', group: 'block', defining: true, parseDOM: [{ tag: 'div.tip', getAttrs: (e) => ({ tone: e.dataset.tone || 'ivory' }) }], toDOM: (n) => ['div', { class: 'tip ' + n.attrs.tone, 'data-tone': n.attrs.tone }, 0] },
    code: { attrs: { lang: { default: '' } }, content: 'text*', marks: '', group: 'block', code: true, defining: true, parseDOM: [{ tag: 'pre', preserveWhitespace: 'full' }], toDOM: () => ['pre', ['code', 0]] },
    rule: { group: 'block', parseDOM: [{ tag: 'hr' }], toDOM: () => ['hr'] },
    pic: { attrs: { src: {}, alt: { default: '' } }, group: 'block', atom: true, parseDOM: [{ tag: 'img[src^="/pic/"]', getAttrs: (e) => ({ src: e.getAttribute('src'), alt: e.getAttribute('alt') ?? '' }) }], toDOM: (n) => ['img', { src: n.attrs.src, alt: n.attrs.alt }] },
    // as：strip 一条，face 整张。snap 是留底：卡片撕了，文章里还在
    card: { attrs: { ex: {}, as: { default: 'strip' }, snap: { default: null } }, group: 'block', atom: true, parseDOM: [{ tag: 'blockquote[data-ex]', priority: 60, getAttrs: (e) => { let snap = null; try { snap = JSON.parse(e.dataset.snap); } catch { /* 没有留底 */ } return { ex: e.dataset.ex, as: e.dataset.as === 'face' ? 'face' : 'strip', snap }; }, getContent: () => null }], toDOM: (n) => ['blockquote', { 'data-ex': n.attrs.ex, 'data-as': n.attrs.as, 'data-snap': JSON.stringify(n.attrs.snap) }, n.attrs.snap?.quote ?? ''] },
    fold: { attrs: { open: { default: true } }, content: 'fold_head block+', group: 'block', defining: true, parseDOM: [{ tag: 'div.efold', getAttrs: (e) => ({ open: e.dataset.open !== '0' }) }], toDOM: (n) => ['div', { class: 'efold', 'data-open': n.attrs.open ? 1 : 0 }, 0] },
    fold_head: { content: '(text | ref)*', defining: true, parseDOM: [{ tag: 'div.fh' }], toDOM: () => ['div', own('fh'), 0] },
    ...cells,
    br: { inline: true, group: 'inline', selectable: false, parseDOM: [{ tag: 'br' }], toDOM: () => ['br'] },
    ref: { attrs: { id: {}, t: { default: '' } }, inline: true, group: 'inline', atom: true, parseDOM: [{ tag: 'span.eref', getAttrs: (e) => ({ id: e.dataset.id, t: e.textContent }) }], toDOM: (n) => ['span', { class: 'eref', 'data-id': n.attrs.id }, n.attrs.t || '没起名的文章'], leafText: (n) => n.attrs.t },
    text: { group: 'inline' },
  },
  marks: {
    link: { attrs: { href: {} }, inclusive: false, parseDOM: [{ tag: 'a[href]', getAttrs: (e) => isUrl(e.getAttribute('href')) ? { href: e.getAttribute('href') } : false }], toDOM: (m) => ['a', { href: m.attrs.href, title: m.attrs.href }, 0] },
    lit: { parseDOM: [{ tag: 'mark' }], toDOM: () => ['mark', 0] },
    strong: { parseDOM: [{ tag: 'strong' }, { tag: 'b', getAttrs: (e) => e.style.fontWeight !== 'normal' && null }, { style: 'font-weight', getAttrs: (v) => /^(bold(er)?|[6-9]\d\d)$/.test(v) && null }], toDOM: () => ['strong', 0] },
    em: { parseDOM: [{ tag: 'em' }, { tag: 'i' }], toDOM: () => ['em', 0] },
    strike: { parseDOM: [{ tag: 's' }, { tag: 'del' }], toDOM: () => ['s', 0] },
    code_: { excludes: '_', parseDOM: [{ tag: 'code' }], toDOM: () => ['code', 0] },
  },
});
export const isUrl = (u) => /^(https?:\/\/|mailto:)\S+$/i.test(u ?? '');
export const blank = (title = '') => ({ type: 'doc', content: [{ type: 'title', ...(title ? { content: [{ type: 'text', text: title }] } : {}) }, { type: 'para' }] });
export const toNode = (json) => { const n = schema.nodeFromJSON(json); n.check(); return n; };

// 编号：同一层连着的才往下数，隔了别的东西从头来
export function numbers(parent, fn) {
  let count = []; parent.forEach((n, at) => {
    if (n.type.name !== 'item') { count = []; if (n.type.name === 'fold') numbers(n, (m, p, k) => fn(m, at + 1 + p, k)); return; }
    const { kind, depth } = n.attrs; count.length = Math.min(count.length, depth + 1); if (kind === 'ol') { count[depth] = (count[depth] ?? 0) + 1; fn(n, at, count[depth]); } else count[depth] = 0;
  });
}
// 字数：汉字一个算一个，西文一个词算一个
export const words = (s) => (s.match(/[\u3400-\u9fff\uf900-\ufaff]|[A-Za-z0-9À-ɏ]+(?:['’.-][A-Za-z0-9À-ɏ]+)*/g) ?? []).length;
export function gist(doc) {
  const cards = new Set(), refs = new Set(); let n = 0, brief = '';
  doc.descendants((x) => { if (x.type.name === 'card') cards.add(x.attrs.ex); if (x.type.name === 'ref') refs.add(x.attrs.id); if (x.isTextblock) { const t = x.textBetween(0, x.content.size, '', (l) => l.type.name === 'ref' ? l.attrs.t : ' '); n += words(t); if (x.type.name !== 'title' && x.type.name !== 'code' && brief.length < 160 && t.trim()) brief += (brief ? ' ' : '') + t.trim(); } });
  return { title: doc.firstChild.textContent.trim(), n, brief: brief.slice(0, 160), cards: [...cards], refs: [...refs] };
}

// ---- 写成 Markdown ----
const ORDER = ['link', 'lit', 'strong', 'em', 'strike', 'code_'], SIGN = { lit: '==', strong: '**', em: '*', strike: '~~' };
const esc = (s) => s.replace(/[\\`*[\]<]/g, '\\$&').replace(/~~/g, '\\~\\~').replace(/==/g, '\\=\\=').replace(/(^|[^\p{L}\p{N}])_|_(?=$|[^\p{L}\p{N}])/gu, (m) => m.replace('_', '\\_')).replace(/&(?=#?\w+;)/g, '\\&');
const lineStart = (s) => s.replace(/^(\s*)([#>+|-]|={3,})/, '$1\\$2').replace(/^(\s*\d+)([.)])(?=\s|$)/, '$1\\$2');
export function inlineMd(node, o = {}) {
  let out = '', open = []; const shut = (k) => { while (open.length > k) { const m = open.pop(); const sp = out.match(/\s*$/)[0]; out = out.slice(0, out.length - sp.length) + (m.type.name === 'link' ? `](${m.attrs.href.replace(/[()\s<>]/g, encodeURIComponent)})` : SIGN[m.type.name]) + sp; } };
  node.forEach((n) => {
    if (n.type.name === 'br') { shut(0); out += o.cell ? '<br>' : o.flat ? ' ' : '  \n'; return; }
    const marks = [...n.marks].sort((a, b) => ORDER.indexOf(a.type.name) - ORDER.indexOf(b.type.name)), code = marks.find((m) => m.type.name === 'code_'), wrap = marks.filter((m) => m !== code);
    let same = 0; while (same < open.length && wrap[same]?.eq(open[same])) same++; shut(same);
    if (n.type.name === 'ref') { shut(0); out += o.refs ? `[[文章:${n.attrs.id}|${n.attrs.t.replace(/[[\]|\n]/g, ' ')}]]` : `[[${n.attrs.t.replace(/[[\]\n]/g, ' ')}]]`; return; }
    let t = n.text; const sp = t.match(/^\s*/)[0]; if (open.length < wrap.length) { out += sp; t = t.slice(sp.length); if (!t) return; }
    for (const m of wrap.slice(open.length)) { out += m.type.name === 'link' ? '[' : SIGN[m.type.name]; open.push(m); }
    if (code) { const w = '`'.repeat(Math.max(0, ...(t.match(/`+/g) ?? []).map((s) => s.length)) + 1); t = w + (/^`|`$/.test(t) ? ` ${t} ` : t) + w; } else { t = esc(t); if (/(^|\n)$/.test(out)) t = lineStart(t); }
    out += o.cell ? t.replace(/\|/g, '\\|') : t;
  });
  shut(0); return out;
}
// refs：卡片和文章写成记号，还能变回来；不然写成引文，给别处看。x(卡片) 现在的内容
export function toMd(doc, { refs = false, bare = false, x = (n) => n.attrs.snap, pic = (s) => s } = {}) {
  const o = { refs }, walk = (list) => {
    const out = []; let widths = [], count = [], was = null;
    for (const n of list) {
      const k = n.type.name; let t = null, glue = '\n\n';
      if (k !== 'item') { widths = []; count = []; }
      if (k === 'title') t = n.textContent.trim() ? '# ' + esc(n.textContent.trim()) : null;
      else if (k === 'para') { t = inlineMd(n, o); if (!t.trim()) t = null; }
      else if (k === 'head') t = '#'.repeat(n.attrs.level + 1) + ' ' + inlineMd(n, { ...o, flat: true });
      else if (k === 'item') {
        const d = Math.min(n.attrs.depth, widths.length); widths.length = d; count.length = Math.min(count.length, d + 1); count[d] = n.attrs.kind === 'ol' ? (count[d] ?? 0) + 1 : 0;
        const sign = n.attrs.kind === 'ol' ? count[d] + '. ' : n.attrs.kind === 'todo' ? `- [${n.attrs.done ? 'x' : ' '}] ` : '- ', pad = ' '.repeat(widths.reduce((a, b) => a + b, 0)), w = n.attrs.kind === 'ol' ? sign.length : 2;
        t = pad + sign + inlineMd(n, o).replace(/\n/g, '\n' + pad + ' '.repeat(w)); widths.push(w); if (was === 'item') glue = '\n';
      } else if (k === 'quote') { t = inlineMd(n, o).split('\n').map((l) => ('> ' + l)).join('\n'); if (was === 'quote') glue = '\n>\n'; }
      else if (k === 'tip') t = `> [!${n.attrs.tone}]\n` + inlineMd(n, o).split('\n').map((l) => '> ' + l).join('\n');
      else if (k === 'code') { const w = '`'.repeat(Math.max(2, ...(n.textContent.match(/`+/g) ?? []).map((s) => s.length)) + 1); t = `${w}${n.attrs.lang}\n${n.textContent}\n${w}`; }
      else if (k === 'rule') t = '---';
      else if (k === 'pic') t = `![${esc(n.attrs.alt)}](${pic(n.attrs.src)})`;
      else if (k === 'card') { const c = x(n); t = refs ? `![[卡片:${n.attrs.ex}${n.attrs.as === 'face' ? '|整张' : ''}]]` : c ? `${c.quote.trim().split('\n').map((l) => '> ' + lineStart(esc(l))).join('\n')}${bare ? '' : `\n>\n> —— ${[c.author, `《${c.title}》`, c.chapter].filter(Boolean).map(esc).join(' ')}`}${c.note?.trim() ? '\n\n' + c.note.trim().split('\n').map((l) => lineStart(esc(l))).join('  \n') : ''}` : null; if (t && !refs && was === 'quote') out.push(['\n\n', '<!-- -->']); }
      else if (k === 'fold') t = `<details${n.attrs.open ? ' open' : ''}>\n<summary>${inlineMd(n.firstChild, o)}</summary>\n\n${walk(n.content.content.slice(1))}\n\n</details>`;
      else if (k === 'table') { const rows = []; n.forEach((r) => { const c = []; r.forEach((e) => { for (let i = 0; i < e.attrs.colspan; i++) c.push(i ? '' : e.content.content.map((p) => inlineMd(p, { ...o, cell: true })).join('<br>')); }); rows.push(c); }); const w = Math.max(...rows.map((r) => r.length)), line = (r) => `| ${Array.from({ length: w }, (_, i) => r[i] ?? '').join(' | ')} |`; t = [line(rows[0]), line(Array(w).fill('---')), ...rows.slice(1).map(line)].join('\n'); }
      if (t != null) { out.push([out.length ? glue : '', t]); was = k; }
    }
    return out.map((a) => a.join('')).join('');
  };
  return walk(doc.content.content) + '\n';
}

// ---- 从 Markdown 读 ----
const md = new MarkdownIt({ html: true, linkify: true, breaks: true }); md.linkify.set({ fuzzyLink: false, fuzzyEmail: false }); md.disable(['lheading', 'reference', 'code']);
// 标准写法里，**“这样”**接着汉字会认不出来；挨着汉字的放宽
const scan = md.inline.State.prototype.scanDelims, cjk = (c) => c >= 0x2e80 && c <= 0xffef || c >= 0x2018 && c <= 0x201d || c === 0x2014 || c === 0x2026, ws = (c) => Number.isNaN(c) || c === 0x20 || c === 0x0a || c === 0x09 || c === 0x3000;
md.inline.State = class extends md.inline.State { scanDelims(start, split) { const r = scan.call(this, start, split), a = start ? this.src.charCodeAt(start - 1) : NaN, b = this.src.charCodeAt(start + r.length); if (this.src[start] === '_' || !cjk(a) && !cjk(b)) return r; return { ...r, can_open: !ws(b), can_close: !ws(a) }; } };
md.inline.ruler.before('emphasis', 'lit', (s, quiet) => {
  if (quiet || s.src.charCodeAt(s.pos) !== 0x3d) return false; const r = s.scanDelims(s.pos, true); if (r.length < 2) return false;
  let n = r.length; if (n % 2) { s.push('text', '', 0).content = '='; n--; } for (let i = 0; i < n; i += 2) { s.push('text', '', 0).content = '=='; s.delimiters.push({ marker: 0x3d, length: 0, token: s.tokens.length - 1, end: -1, open: r.can_open, close: r.can_close }); } s.pos += r.length; return true;
});
md.inline.ruler2.before('emphasis', 'lit', (s) => { for (const list of [s.delimiters, ...(s.tokens_meta ?? []).map((m) => m?.delimiters)]) for (const d of list ?? []) { if (d.marker !== 0x3d || d.end < 0) continue; const e = list[d.end]; for (const [t, k, n] of [[s.tokens[d.token], 'lit_open', 1], [s.tokens[e.token], 'lit_close', -1]]) { t.type = k; t.nesting = n; t.content = ''; } } return false; });
md.inline.ruler.before('link', 'wiki', (s, quiet) => { if (!s.src.startsWith('[[', s.pos)) return false; const m = s.src.slice(s.pos).match(/^\[\[(?:文章:([\w-]{1,64})\|)?([^[\]\n]{0,300})\]\]/); if (!m) return false; if (!quiet) { const t = s.push('wiki', '', 0); t.meta = { id: m[1], t: m[2] }; } s.pos += m[0].length; return true; });

const TONES = ['ivory', 'rose', 'mist', 'dark'], CARD = /^!\[\[卡片:([^|\]\s]{1,80})(\|整张)?\]\]$/;
// find(题目) → 那篇文章的 id
export function fromMd(text, { find = () => null } = {}) {
  const root = [], stack = [{ out: root }], put = (n) => stack.at(-1).out.push(n), lists = []; let title = null, quote = 0, tip = null, head = 0, used = false, cell = false;
  // 一段里夹着图的，图单独成一块
  const inline = (kids) => {
    const parts = [[]], marks = []; const add = (n) => parts.at(-1).push(marks.length ? { ...n, marks: marks.map((m) => ({ ...m })) } : n), say = (t) => { if (t) add({ type: 'text', text: t }); }, on = (type, attrs) => { if (!marks.some((m) => m.type === type)) marks.push(attrs ? { type, attrs } : { type }); }, off = (type) => { const i = marks.findLastIndex((m) => m.type === type); if (i >= 0) marks.splice(i, 1); };
    const PAIR = { strong_open: 'strong', em_open: 'em', s_open: 'strike', lit_open: 'lit' }; let dead = 0;
    for (const t of kids ?? []) {
      if (PAIR[t.type]) on(PAIR[t.type]); else if (t.type === 'link_open') { const href = t.attrGet('href'); isUrl(href) ? on('link', { href }) : dead++; } else if (t.type === 'link_close') dead ? dead-- : off('link'); else if (t.nesting < 0) off(PAIR[t.type.replace('close', 'open')]);
      else if (t.type === 'code_inline') { const was = marks.splice(0); marks.push({ type: 'code_' }); say(t.content); marks.splice(0, 1, ...was); }
      else if (t.type === 'softbreak' || t.type === 'hardbreak' || t.type === 'html_inline' && /^<br\s*\/?>$/i.test(t.content)) parts.at(-1).push({ type: 'br' });
      else if (t.type === 'image') { const src = t.attrGet('src'), alt = t.content; if (/^\/pic\/[0-9a-f]{16}\.\w+$/.test(src)) parts.push({ src, alt }, []); else if (isUrl(src)) { on('link', { href: src }); say(alt || src); off('link'); } else say(alt); }
      else if (t.type === 'wiki') { const id = t.meta.id ?? find(t.meta.t); id ? parts.at(-1).push({ type: 'ref', attrs: { id, t: t.meta.t } }) : say(`[[${t.meta.t}]]`); }
      else say(t.content);
    }
    return parts;
  };
  const text_ = (l) => ({ ...(l.length ? { content: l } : {}) }), flat = (l) => text_(l.map((n) => n.type === 'br' ? { type: 'text', text: ' ' } : n)), bare = (l) => l.map((n) => n.text ?? n.attrs?.t ?? ' ').join('').trim();
  const block = (t) => {
    if (head) { const [l] = inline(t.children); if (head === 1 && !title && !root.length && stack.length === 1) { title = bare(l); used = true; return; } put({ type: 'head', attrs: { level: Math.min(3, Math.max(1, head - 1)) }, ...flat(l) }); used = true; return; }
    if (cell) { put({ type: 'para', ...text_(inline(t.children).filter(Array.isArray).flat()) }); return; }
    const c = t.content.trim().match(CARD); if (c) { used = true; return put({ type: 'card', attrs: { ex: c[1], as: c[2] ? 'face' : 'strip', snap: null } }); }
    for (const p of inline(t.children)) {
      if (!Array.isArray(p)) { put({ type: 'pic', attrs: { src: p.src, alt: p.alt } }); used = true; continue; }
      while (p[0]?.type === 'br') p.shift(); while (p.at(-1)?.type === 'br') p.pop();
      if (quote) { const m = tip == null && p[0]?.text?.match(/^\[!(\w+)\]\s*/); if (m) { tip = TONES.includes(m[1].toLowerCase()) ? m[1].toLowerCase() : 'ivory'; const rest = p[0].text.slice(m[0].length); rest ? p[0].text = rest : p.shift(); if (p[0]?.type === 'br') p.shift(); } tip ??= ''; put(tip ? { type: 'tip', attrs: { tone: tip }, ...text_(p) } : { type: 'quote', ...text_(p) }); }
      else if (lists.length && !used) { const l = lists.at(-1), m = p[0]?.text?.match(/^\[([ xX])\](?:\s+|$)/); if (m) { const rest = p[0].text.slice(m[0].length); rest ? p[0].text = rest : p.shift(); } put({ type: 'item', attrs: { kind: m ? 'todo' : l, depth: Math.min(5, lists.length - 1), done: !!m && m[1] !== ' ' }, ...text_(p) }); used = true; }
      else if (p.length) put({ type: 'para', ...text_(p) });
    }
  };
  for (const t of md.parse(text.replace(/^\ufeff/, '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, (m) => /^[\w-]+\s*:/m.test(m) ? '' : m), {})) {
    const k = t.type;
    if (k === 'heading_open') head = +t.tag[1]; else if (k === 'heading_close') head = 0; else if (k === 'inline') block(t);
    else if (k === 'bullet_list_open') lists.push('ul'); else if (k === 'ordered_list_open') lists.push('ol'); else if (k === 'bullet_list_close' || k === 'ordered_list_close') { lists.pop(); used = true; }
    else if (k === 'list_item_open') used = false; else if (k === 'list_item_close') { if (!used) put({ type: 'item', attrs: { kind: lists.at(-1), depth: Math.min(5, lists.length - 1), done: false } }); used = true; }
    else if (k === 'blockquote_open') { if (!quote++) tip = null; } else if (k === 'blockquote_close') quote--;
    else if (k === 'fence') { put({ type: 'code', attrs: { lang: t.info.trim().split(/\s/)[0].slice(0, 20) }, ...text_(t.content.replace(/\n$/, '') ? [{ type: 'text', text: t.content.replace(/\n$/, '') }] : []) }); used = true; }
    else if (k === 'hr') put({ type: 'rule' });
    else if (k === 'table_open' || k === 'tr_open') stack.push({ out: [] }); else if (k === 'table_close' || k === 'tr_close') { const { out } = stack.pop(); put({ type: k === 'tr_close' ? 'table_row' : 'table', content: out }); }
    else if (k === 'th_open' || k === 'td_open') { stack.push({ out: [] }); cell = k === 'th_open' ? 'table_header' : 'table_cell'; } else if (k === 'th_close' || k === 'td_close') { const { out } = stack.pop(); put({ type: cell, content: out.length ? out : [{ type: 'para' }] }); cell = false; }
    else if (k === 'html_block') {
      let s = t.content.trim(); const d = s.match(/^<details(\s+open)?\s*>\s*(?:<summary>([\s\S]*?)<\/summary>)?/i);
      if (d) { stack.push({ out: [], fold: { type: 'fold', attrs: { open: !!d[1] } }, name: flat(inline(md.parseInline((d[2] ?? '').trim(), {})[0]?.children).filter(Array.isArray).flat()) }); s = s.slice(d[0].length).trim(); }
      const end = /<\/details>\s*$/i.test(s); if (end) s = s.replace(/<\/details>\s*$/i, '').trim(); if (s && !/^<!--[\s\S]*-->$/.test(s)) put({ type: 'para', content: [{ type: 'text', text: s }] });
      if (end && stack.at(-1).fold) { const f = stack.pop(); put({ ...f.fold, content: [{ type: 'fold_head', ...f.name }, ...(f.out.length ? f.out : [{ type: 'para' }])] }); }
    }
  }
  while (stack.length > 1) { const f = stack.pop(); if (f.fold) put({ ...f.fold, content: [{ type: 'fold_head', ...f.name }, ...(f.out.length ? f.out : [{ type: 'para' }])] }); else stack.at(-1).out.push(...f.out.filter((n) => schema.nodes[n.type]?.isInGroup('block'))); }
  return { type: 'doc', content: [{ type: 'title', ...(title ? { content: [{ type: 'text', text: title }] } : {}) }, ...(root.length ? root : [{ type: 'para' }])] };
}
export const smells = (t) => /^(#{1,6} |[-*+] \S|\d+\. \S|> |```|\|.+\|\s*$|- \[[ x]\] )/m.test(t) || /\*\*[^*\n]+\*\*|==[^=\n]+==|\[[^\]\n]+\]\(https?:/.test(t);

// 画布的“成文”变成文章：摘录还是卡片，自己的话是正文
export function fromBlocks(title, list) {
  const say = (t) => t.split('\n').flatMap((l, i) => [...(i ? [{ type: 'br' }] : []), ...(l ? [{ type: 'text', text: l }] : [])]), out = [];
  for (const b of list) {
    if (b.rel) out.push({ type: 'para', content: [{ type: 'text', text: b.rel + '：', marks: [{ type: 'em' }] }] });
    if (b.k === 'h') out.push({ type: 'head', attrs: { level: 1 }, content: [{ type: 'text', text: b.text.replace(/\s+/g, ' ') }] }); else if (b.k === 'q' && b.id) out.push({ type: 'card', attrs: { ex: b.id, as: 'strip', snap: null } });
    else if (b.k === 'q') out.push({ type: 'quote', content: say(b.text) }); else if (b.ai) out.push(...fromMd(b.text).content.slice(1)); else if (b.parts) out.push({ type: 'para', content: b.parts.flatMap(([s, on]) => say(s).map((n) => on && n.text ? { ...n, marks: [{ type: 'lit' }] } : n)) }); else out.push({ type: 'para', content: say(b.text) });
  }
  return { type: 'doc', content: [{ type: 'title', ...(title?.trim() ? { content: [{ type: 'text', text: title.trim().replace(/\s+/g, ' ') }] } : {}) }, ...(out.length ? out : [{ type: 'para' }])] };
}
// 一叠卡片摆成文章的底稿：按章分开，一张一条，底下留一行写自己的话
export function fromCards(xs) { const out = []; let ch = null; for (const x of xs) { if (x.chapter && x.chapter !== ch) out.push({ type: 'head', attrs: { level: 1 }, content: [{ type: 'text', text: ch = x.chapter }] }); out.push({ type: 'card', attrs: { ex: x.id, as: 'strip', snap: null } }, { type: 'para' }); } return out; }
// 现成的开头：小标题问一句，底下空着等人答
const h = (t) => ({ type: 'head', attrs: { level: 1 }, content: [{ type: 'text', text: t }] }), p = { type: 'para' }, li = (kind) => ({ type: 'item', attrs: { kind, depth: 0, done: false } });
export const STARTS = [
  ['读书笔记', '说了什么、哪句留下来、接着做什么', [h('这本书在说什么'), p, h('留下来的几句'), p, h('读完想做的事'), li('todo')]],
  ['读后感', '读之前、读到哪里变了、现在怎么看', [h('读之前，我以为'), p, h('读到哪里，想法变了'), p, h('现在我怎么看'), p]],
  ['拆一个观点', '他说什么、凭什么、哪里站不住', [h('他说'), { type: 'quote' }, h('理由'), li('ol'), h('哪里站不住'), p, h('我的结论'), p]],
];
