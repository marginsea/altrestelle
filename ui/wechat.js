// 发公众号：把文章排成公众号认得的样子，拷下来，去后台粘贴。
// 公众号不认类名和样式表，只认写在每个标签上的样式；外面的链接点不开，收到文末。
// 十一套样子和这个拷法，来自作者自己的“排版台”
import { numbers, isUrl } from './essay-doc.js';

export const LOOKS = [['ink', '墨', '#1a1a1a'], ['swiss', '瑞士', '#111111'], ['mist', '雾', '#9aa1ad'], ['dai', '黛', '#44546a'], ['wine', '绛', '#7a2e3a'], ['kan', '刊', '#a8322d'], ['sand', '砂', '#8a5a2b'], ['pine', '松', '#2f4a3f'], ['box', '匣', '#2f3a4a'], ['tan', '炭', '#2d3748'], ['academic', '学术', '#1f3a68']];
const el = (tag, ...kids) => { const e = document.createElement(tag); e.append(...kids.filter((k) => k != null)); return e; }, cls = (e, c) => { e.className = c; return e; };
const TAG = { strong: 'strong', em: 'em', strike: 'del', lit: 'mark', code_: 'code' };

// doc 文章；x(节点) 卡片现在的内容；pic(地址)、face(卡片号) → 图的 data 地址，没有就是 null
export async function lay(doc, { x, pic, face }) {
  const out = el('section'), refs = [], nth = new Map(); numbers(doc, (n, at, k) => nth.set(n, k));
  const inline = (n) => { const list = []; n.forEach((c) => {
    if (c.type.name === 'br') return list.push(el('br')); let k = c.type.name === 'ref' ? document.createTextNode(`《${c.attrs.t || '没起名的文章'}》`) : document.createTextNode(c.text), href = null;
    for (const m of [...c.marks].reverse()) if (m.type.name === 'link') href = m.attrs.href; else k = el(TAG[m.type.name], k);
    list.push(k); if (href && isUrl(href) && !/^mailto:/i.test(href)) { const next = n.maybeChild(n.content.content.indexOf(c) + 1); if (next?.marks.some((m) => m.type.name === 'link' && m.attrs.href === href)) return; let i = refs.indexOf(href); if (i < 0) i = refs.push(href) - 1; list.push(el('sup', `[${i + 1}]`)); }
  }); return list; };
  const image = (src, alt) => el('figure', Object.assign(el('img'), { src, alt: alt || '' }), alt ? el('figcaption', alt) : null);
  const walk = async (list, to) => {
    let stack = [], quote = null;
    for (const n of list) {
      const k = n.type.name; if (k !== 'item') stack = []; if (k !== 'quote') quote = null; if (n.isTextblock && !n.content.size && k !== 'item') continue;
      if (k === 'title') continue; // 公众号的题目单独填
      if (k === 'para') to.append(el('p', ...inline(n)));
      else if (k === 'head') to.append(el('h' + (n.attrs.level + 1), ...inline(n)));
      else if (k === 'fold_head') to.append(el('h4', ...inline(n)));
      else if (k === 'item') {
        const d = Math.min(n.attrs.depth, stack.length), tag = n.attrs.kind === 'ol' ? 'ol' : 'ul', todo = n.attrs.kind === 'todo'; stack.length = Math.min(stack.length, d + 1);
        if (!stack[d] || stack[d].kind !== n.attrs.kind) { const l = el(tag); if (todo) l.className = 'todo'; if (tag === 'ol' && nth.get(n) > 1) l.start = nth.get(n); (d ? stack[d - 1].list.lastChild : to).append(l); stack[d] = { list: l, kind: n.attrs.kind }; }
        stack[d].list.append(el('li', todo ? (n.attrs.done ? '☑ ' : '☐ ') : null, ...inline(n)));
      } else if (k === 'quote') { if (!quote) to.append(quote = el('blockquote')); quote.append(el('p', ...inline(n))); }
      else if (k === 'tip') to.append(cls(el('section', el('p', ...inline(n))), 'tip2 ' + n.attrs.tone));
      else if (k === 'code') { const c = el('code'); n.textContent.replace(/\t/g, '  ').split('\n').forEach((l, i) => { if (i) c.append(el('br')); c.append(l.replace(/^ +/, (s) => '\u00a0'.repeat(s.length))); }); to.append(el('pre', c)); }
      else if (k === 'rule') to.append(el('hr'));
      else if (k === 'pic') { const s = await pic(n.attrs.src); if (s) to.append(image(s, n.attrs.alt)); }
      else if (k === 'card') {
        const c = x(n); if (!c) continue; const s = n.attrs.as === 'face' && !c.gone ? await face(c.id) : null; if (s) { to.append(cls(image(s, ''), 'whole')); continue; }
        to.append(el('blockquote', ...c.quote.trim().split(/\n+/).map((l) => el('p', l)), cls(el('p', '—— ' + [c.author, `《${c.title}》`].filter(Boolean).join(' ')), 'src'))); if (c.note?.trim()) to.append(cls(el('p', ...c.note.trim().split('\n').flatMap((l, i) => i ? [el('br'), l] : [l])), 'nt'));
      } else if (k === 'fold') await walk(n.content.content, to);
      else if (k === 'table') { const b = el('tbody'); n.forEach((r) => { const tr = el('tr'); r.forEach((c) => { const t = el(c.type.name === 'table_header' ? 'th' : 'td'); if (c.attrs.colspan > 1) t.colSpan = c.attrs.colspan; if (c.attrs.rowspan > 1) t.rowSpan = c.attrs.rowspan; c.forEach((p, _o, i) => { if (i) t.append(el('br')); t.append(...inline(p)); }); tr.append(t); }); b.append(tr); }); to.append(cls(el('section', el('table', b)), 'tw')); }
    }
  };
  await walk(doc.content.content, out);
  if (refs.length) out.append(cls(el('section', el('p', '文中的链接'), ...refs.map((u, i) => cls(el('p', `[${i + 1}] ${u}`), 'u'))), 'refs'));
  return out;
}

// ---- 把看见的样子写到每个标签上 ----
const SIDES = ['top', 'right', 'bottom', 'left'], PLAIN = ['color', 'background-color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align', 'text-indent', 'text-decoration-line', 'list-style-type', 'white-space', 'overflow-x', 'word-break', 'vertical-align', 'border-collapse', 'border-radius'];
const NONE = { 'background-color': 'rgba(0, 0, 0, 0)', 'text-indent': '0px', 'text-decoration-line': 'none', 'white-space': 'normal', 'overflow-x': 'visible', 'word-break': 'normal', 'vertical-align': 'baseline', 'border-collapse': 'separate', 'border-radius': '0px', 'font-style': 'normal', 'letter-spacing': 'normal' };
const INHERIT = new Set(['color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align', 'text-indent', 'white-space', 'word-break', 'border-collapse']);
function styleOf(e, top) {
  const cs = getComputedStyle(e), up = top ? null : getComputedStyle(e.parentElement), own = /^(STRONG|EM|DEL|MARK|CODE|SUP|TH|H\d|PRE|TABLE)$/.test(e.tagName); let s = '';
  for (const p of PLAIN) { const v = cs.getPropertyValue(p); if (!v || p === 'list-style-type' && !/^[UO]L$/.test(e.tagName) || NONE[p] === v && !(up && INHERIT.has(p) && up.getPropertyValue(p) !== v)) continue; if (up && INHERIT.has(p) && !own && !/^(P|LI|SECTION|TD)$/.test(e.tagName) && up.getPropertyValue(p) === v) continue; s += `${p === 'text-decoration-line' ? 'text-decoration' : p}:${v.replaceAll('"', "'")};`; }
  for (const k of ['margin', 'padding']) { const v = SIDES.map((d) => cs.getPropertyValue(`${k}-${d}`)); if (v.some((q) => q !== '0px') || /^(P|H\d|UL|OL|FIGURE|BLOCKQUOTE|PRE)$/.test(e.tagName)) s += `${k}:${v.every((q) => q === v[0]) ? v[0] : v.join(' ')};`; }
  for (const d of SIDES) { const w = cs.getPropertyValue(`border-${d}-width`), t = cs.getPropertyValue(`border-${d}-style`); if (t !== 'none' && w !== '0px') s += `border-${d}:${w} ${t} ${cs.getPropertyValue(`border-${d}-color`)};`; }
  if (cs.display === 'inline-block') s += 'display:inline-block;'; if (e.tagName === 'TABLE') s += 'width:100%;'; if (e.tagName === 'IMG') s += 'display:block;max-width:100%;'; return s;
}
// box 是正显示着的那一份
export function carry(box) {
  const copy = box.cloneNode(true), go = (a, b, top) => { if (a.tagName !== 'BR') b.setAttribute('style', styleOf(a, top)); b.removeAttribute('class'); for (let i = 0; i < a.children.length; i++) go(a.children[i], b.children[i]); };
  go(box, copy, true);
  // 标亮和划掉换成最普通的标签：样子已经写在身上了，少见的标签后台可能会滤掉
  for (const m of copy.querySelectorAll('mark, del')) { const s = document.createElement('span'); s.setAttribute('style', m.getAttribute('style')); s.append(...m.childNodes); m.replaceWith(s); } return copy.outerHTML;
}
// 图收到 1080 宽以内：太大的后台不收。动图照原样
export async function shrink(url) {
  try {
    const b = await (await fetch(url)).blob(), data = (q) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(q); }); if (b.type === 'image/gif') return await data(b);
    const m = await createImageBitmap(b), k = Math.min(1, 1080 / m.width), c = new OffscreenCanvas(Math.round(m.width * k), Math.round(m.height * k)), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(m, 0, 0, c.width, c.height); m.close(); return await data(await c.convertToBlob({ type: 'image/jpeg', quality: .9 }));
  } catch { return null; }
}
