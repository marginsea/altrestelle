// 中英文切换：界面照旧生成中文，画出来之前换成英文。书、卡片、批注、对话这些用户自己的字一概不碰
import LINES from './en.js';
import { mac, inKeys } from './os.js';
const HAN = /[\u3400-\u9fff]/, MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
// 正文和用户写的字住在这些地方
const KEEP = '[contenteditable]:not([contenteditable=false]), .face, .cover, .jworld .jt, .wx, .mread, .clip, .cgsay, .graphite, .ink, blockquote, q, p.q, .textLayer, foliate-view, foliate-paginator, [data-own], script, style, math';
const exact = new Map(), shapes = [];
for (const l of LINES.split('\n').flatMap((l) => mac || !/[⌘⇧]|钥匙串/.test(l) ? [l] : [l, inKeys(l)])) {
  const i = l.indexOf('=', 1); if (i < 1) continue; const zh = l.slice(0, i), en = l.slice(i + 1);
  if (!/\{\d\}/.test(zh)) { exact.set(zh, en); continue; }
  const plain = zh.replace(/\{\d\}/g, ''), han = (plain.match(/[\u3400-\u9fff]/g) ?? []).length, ids = [];
  const re = zh.split(/(\{\d\})/).map((p, i, all) => { const m = p.match(/^\{(\d)\}$/); if (!m) return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); ids.push(m[1]); if (/^ (小时|分|天|本|张|条|句|次|页|份|个|年|月|日|秒|步|篇|处|笔|字|星)/.test(all[i + 1] ?? '')) return '([\\d.,]+)'; return han < 2 ? '([^，。；：！？\\n]{0,24}?)' : han < 3 ? '([^。；！？\\n]{0,60}?)' : '([^\\n]{0,200}?)'; }).join('');
  shapes.push({ re: new RegExp(`^${re}$`), en, ids, n: plain.length, loose: han < 4 && !/[《“：（]/.test(plain) });
}
shapes.sort((a, b) => b.n - a.n);
const known = new Map();
// 字少的句式（“{0}在{1}”）太像人话，书名“存在与时间”也对得上：里面的中文得是查得到的词，或者书友、书、章节的名字，才算数
let names = () => [], shy = false; export const know = (f) => { names = f; };
const sure = (v) => !HAN.test(v) || put(v) != null || (shy = true, [...names()].includes(v));
function find(s) {
  if (exact.has(s)) return exact.get(s);
  for (const { re, en, ids, loose } of shapes) {
    const m = s.match(re); if (!m || loose && !m.slice(1).every(sure)) continue; const got = {}; ids.forEach((k, i) => { got[k] = m[i + 1]; });
    return en.replace(/\{(\d)(?::m|\|([^|}]*)\|([^}]*))?\}/g, (all, k, one, many) => { const v = got[k] ?? ''; if (all.endsWith(':m}')) return MONTHS[v - 1] ?? v; if (one != null) return `${v} ${+v === 1 ? one : many}`; return HAN.test(v) ? put(v) ?? v : v; });
  }
  return null;
}
// 整句查不到，就按标点、换行拆开各查各的；有一段不认识就整句不动
export function put(s) {
  if (!HAN.test(s)) return s; if (known.has(s)) return known.get(s);
  const [, a, t, b] = s.match(/^([\s·]*)([\s\S]*?)([\s·]*)$/); shy = false; let r = find(t); const wait = shy && r == null;
  if (r == null) for (const [cut, glue] of [[' · ', ' · '], ['\n', '\n'], ['　', '　'], ['。', '. '], ['，', ', '], ['、', ', '], ['：', ': '], ['／', ' / '], [' ', ' ']]) {
    const l = t.split(cut); if (l.length < 2) continue; const o = l.map((x) => x === '' ? '' : HAN.test(x) ? put(x) : x); if (o.every((x) => x != null)) { r = o.join(glue).trim(); break; }
    if (l.length === 2 && l[0].length < 40 && /^(Today|Yesterday|\d+ days? ago|[A-Z][a-z]{2} \d+|p\. \d+)/.test(o[1] ?? '')) { r = l[0] + glue + o[1]; break; } // 章名认不得，后面的日子、页码照换
  }
  r = r == null ? null : a + r + b; if (known.size > 4000) known.clear(); if (!wait) known.set(s, r); return r;
}
let on = false; const docs = new Map(), was = new WeakMap(), ATTRS = ['title', 'placeholder', 'aria-label', 'data-ph', 'data-hint'];
export const say = (s) => on && typeof s === 'string' ? put(s) ?? s : s;
export const english = () => on;
function text(n) {
  const t = n.data; if (!HAN.test(t)) return; const e = n.parentElement; if (!e || (e.closest(KEEP) && !e.closest('.tools, .face button')) || t.trim().length === 1 && !e.closest('button, h2, h3, h4, nav, label, header, form, #look')) return;
  const r = put(t); if (r != null && r !== t) { was.set(n, [t, r]); n.data = r; }
}
function attrs(e, only) {
  for (const k of only ? [only] : ATTRS) { const t = e.getAttribute(k); if (!t || !HAN.test(t) || e.closest('[data-own], .ProseMirror')) continue; /* 编辑器里的自己换，从外面改它会没完没了地重画 */ const r = put(t); if (r == null || r === t) continue; const m = was.get(e) ?? {}; m[k] = [t, r]; was.set(e, m); e.setAttribute(k, r); }
}
function sweep(root) {
  if (root.nodeType === 3) return text(root); if (root.nodeType !== 1 || root.matches('.textLayer, foliate-view')) return;
  const w = root.ownerDocument.createTreeWalker(root, 5, (n) => n.nodeType === 1 && n.matches('.textLayer, foliate-view, script, style') ? 2 : 1);
  for (let n = root; n; n = w.nextNode()) n.nodeType === 3 ? text(n) : attrs(n);
}
function back(doc) {
  const w = doc.createTreeWalker(doc.documentElement, 5);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const m = was.get(n); if (!m) continue; if (n.nodeType === 3) { if (n.data === m[1]) n.data = m[0]; } else for (const k in m) if (n.getAttribute(k) === m[k][1]) n.setAttribute(k, m[k][0]); was.delete(n); }
}
// 一扇窗口：主窗口、共读的小窗、拿出去的 PDF、玻璃看板各来一次
export function watch(doc) {
  for (const [d, o] of docs) if (!d.defaultView) { o.disconnect(); docs.delete(d); }
  if (!doc?.body) return; doc.documentElement.lang = on ? 'en' : 'zh-CN';
  if (!on) { docs.get(doc)?.disconnect(); if (docs.delete(doc)) back(doc); return; } if (docs.has(doc)) return;
  const o = new MutationObserver((l) => { for (const m of l) { if (m.type === 'characterData') text(m.target); else if (m.type === 'attributes') attrs(m.target, m.attributeName); else for (const n of m.addedNodes) if (n.isConnected) sweep(n); } });
  docs.set(doc, o); sweep(doc.documentElement); o.observe(doc.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}
export function speak(v) { on = v === 'en'; for (const d of new Set([...docs.keys(), ...(globalThis.document ? [document] : [])])) watch(d); }
// 顶栏最右边那个小按钮。字写在样式里：中文界面显示 EN，英文界面显示中
export const tongueBtn = () => { const b = Object.assign(document.createElement('button'), { className: 'tongue', title: '中英文切换', ariaLabel: '中英文切换' }); b.dataset.do = 'tongue'; return b; };
