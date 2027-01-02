// 画布上的节点怎么传东西。只算，不碰界面。
// 线上传的是一条条材料：{ id, q 原文, note 批注, src 出处, t 自己的话, ai 是不是 AI 讲的, rel 关系, under 底下的依据 }
export const KINDS = {
  ex: { name: '卡片', ins: [''] }, pile: { name: '一组摘录', ins: [] }, note: { name: '便笺', ins: [''] },
  arg: { name: '论证', ins: ['前提', '反驳'] }, vs: { name: '对照', ins: ['这边', '那边'] }, ask: { name: '讲一讲', ins: [''] },
  out: { name: '成文', ins: [''], end: true },
};
export const WAYS = {
  串起来: '这些材料之间是什么关系？顺着一条线把它们串起来讲：谁是起点，怎么一步步走到后面，哪里其实接不上。',
  挑矛盾: '这些材料里有没有互相打架、或者表面一致其实说的不是一回事的地方？一处一处指出来，说说各自凭什么，能不能调和。',
  逻辑拆解: '把这些材料当作一个论证来拆：它要证明什么；前提有哪些，哪些没有明说；哪一步最薄弱，可以怎样反驳。如果不是论证，就直说。',
  自己问: '',
};
export const kOf = (n) => Object.hasOwn(KINDS, n.k ?? '') ? n.k : n.ex ? 'ex' : 'note';
// 标亮：记起止，字改了跟着挪
export function moveLit(hl, was, now) {
  let p = 0, s = 0; const most = Math.min(was.length, now.length); while (p < most && was[p] === now[p]) p++; while (s < most - p && was[was.length - 1 - s] === now[now.length - 1 - s]) s++;
  const d = now.length - was.length, end = was.length - s, at = (v, last) => v < p || last && v === p ? v : v >= end ? v + d : last || v === p ? p : end + d; return tidyLit((hl ?? []).map(([a, b]) => [at(a), at(b, true)]), now.length);
}
export function tidyLit(hl, len) { const out = []; for (const [a, b] of (hl ?? []).map(([a, b]) => [Math.max(0, a), Math.min(len, b)]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) { const l = out.at(-1); if (l && a <= l[1]) l[1] = Math.max(l[1], b); else out.push([a, b]); } return out.length ? out : undefined; }
// 已经全亮就熄掉，否则点亮
export function flipLit(hl, a, b, len) { hl ??= []; return hl.some(([s, e]) => s <= a && e >= b) ? tidyLit(hl.flatMap(([s, e]) => [[s, Math.min(e, a)], [Math.max(s, b), e]]), len) : tidyLit([...hl, [a, b]], len); }
// 一段字切成亮和不亮的几截
export function cutLit(t, hl) { const out = []; let at = 0; for (const [a, b] of tidyLit(hl, t.length) ?? []) { if (a > at) out.push([t.slice(at, a)]); out.push([t.slice(a, b), true]); at = b; } if (at < t.length) out.push([t.slice(at)]); return out; }
const flat = (s) => String(s ?? '').replace(/\s*\n\s*/g, ' ').trim();
export const pickOf = (from, xs) => from === 'note' ? xs.filter((x) => x.note?.trim()) : from?.startsWith('ch:') ? xs.filter((x) => x.chapter === from.slice(3)) : xs;
const card = (x) => ({ id: x.id, q: x.quote, note: x.note || '', src: [x.title && `《${x.title}》`, x.chapter].filter(Boolean).join(' ') });

// 每个节点：ins 每个端口接进来的材料，out 传出去的。xOf(节点) 那张卡片；all 这本书排好序的摘录
export function feed(m, xOf, all) {
  const by = new Map(m.nodes.map((n) => [n.id, n])), to = new Map(m.nodes.map((n) => [n.id, []])), done = new Map(), busy = new Set();
  for (const l of m.links) if (by.has(l.a) && to.has(l.b)) to.get(l.b).push(l);
  const get = (id) => {
    if (done.has(id)) return done.get(id); if (busy.has(id)) return { ins: [], out: [] }; busy.add(id);
    const n = by.get(id), k = kOf(n), ins = KINDS[k].ins.map(() => []);
    for (const l of to.get(id)) { const got = get(l.a).out; if (ins.length) ins[Math.min(ins.length - 1, l.i ?? 0)].push(...(l.t && got.length ? [{ ...got[0], rel: l.t }, ...got.slice(1)] : got)); }
    const t = n.t?.trim(), h = k === 'note' && !n.g ? n.h?.trim() : '', lead = (n.t ?? '').length - (n.t ?? '').trimStart().length, hl = t && n.hl ? tidyLit(n.hl.map(([a, b]) => [a - lead, b - lead]), t.length) : undefined, under = k === 'arg' ? [...ins[0], ...ins[1].map((i) => ({ ...i, rel: i.rel ?? '反驳' }))] : ins.flat(), said = (more) => t || h ? [{ id, t: t || '', ...(h && { h }), ...(hl && { hl }), ...more, under }] : under;
    const v = { ins, out: k === 'out' ? [] : k === 'pile' ? pickOf(n.from, all).map(card) : k === 'ask' ? n.a ? [{ id, t: n.a, ai: true }] : [] : k === 'ex' ? n.ex ? [{ ...card(xOf(n)), under }] : under : said(n.g && { head: true }) };
    busy.delete(id); done.set(id, v); return v;
  };
  for (const n of m.nodes) get(n.id); return done;
}
// 从 a 往下游走，能不能走到 b
export function reaches(links, a, b) { const seen = new Set(), st = [a]; while (st.length) { const i = st.pop(); if (i === b) return true; if (seen.has(i)) continue; seen.add(i); for (const l of links) if (l.a === i) st.push(l.b); } return false; }

// 摊成一段段文字。同一条材料从两路过来，只写一次
export function blocks(items) {
  const out = [], seen = new Set();
  const walk = (list) => { for (const i of list) {
    if (seen.has(i.id)) continue; seen.add(i.id); const rel = i.rel && !i.head ? i.rel : '';
    if (i.q) { out.push({ k: 'q', id: i.id, text: i.q.trim(), src: i.src, rel }); if (i.note) out.push({ k: 'p', text: i.note.trim() }); } else { if (i.h) out.push({ k: 'h', text: i.h, rel }); if (i.t) out.push({ k: i.head ? 'h' : 'p', text: i.t.trim(), rel: i.h ? '' : rel, ai: i.ai, ...(i.hl && { hl: i.hl }) }); }
    if (i.under?.length) walk(i.under);
  } };
  walk(items); return out;
}
export function article(title, items) {
  const said = blocks(items).map((b) => b.k === 'h' ? `## ${b.rel ? `（${b.rel}）` : ''}${flat(b.text)}` : b.k === 'q' ? `${b.rel ? `（${b.rel}）\n\n` : ''}${b.text.split('\n').map((l) => '> ' + l).join('\n')}${b.src ? `\n>\n> —— ${b.src}` : ''}` : `${b.rel ? `（${b.rel}）` : ''}${b.hl ? cutLit(b.text, b.hl).map(([s, on]) => on ? s.replace(/[^\n]*\S[^\n]*/g, (x) => x.replace(/^(\s*)(.*?)(\s*)$/, '$1**$2**$3')) : s).join('') : b.text}${b.ai ? '（AI 讲的）' : ''}`);
  return (title?.trim() ? `# ${flat(title)}\n\n` : '') + said.join('\n\n') + '\n';
}
// 发给 AI 的材料：编了号，注明哪句是原文、哪句是读者自己的话
export function material(items, most = 8000) {
  let n = 0, text = '', left = 0; const seen = new Set();
  const walk = (list, d) => { for (const i of list) { if (seen.has(i.id)) continue; seen.add(i.id); const s = `${'　'.repeat(d)}${++n}. ${i.rel ? `〔${i.rel}〕` : ''}${i.q ? `原文“${flat(i.q)}”${i.src ? `（${i.src}）` : ''}${i.note ? `；读者批注：${flat(i.note)}` : ''}` : `${i.ai ? 'AI 先前讲的' : '读者写的'}：${i.h ? `【${flat(i.h)}】` : ''}${flat(i.t)}${i.hl ? `（其中标亮：${cutLit(i.t, i.hl).filter((x) => x[1]).map((x) => flat(x[0])).join('；')}）` : ''}`}\n`; if (text.length + s.length > most) left++; else text += s; if (i.under?.length) walk(i.under, Math.min(3, d + 1)); } };
  walk(items, 0); return { text, n, left };
}
export const mark = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };

// 现成的几张。give：这本书排好序的摘录
export const READY = [
  ['拆一段论证', '卡片当前提，写下结论，留一处给反驳'], ['两段对着看', '左右各一段，写下同在哪、异在哪'], ['读完写一篇', '一章一组摘录，每组写一句，合成一篇'], ['问过再写', '摘录先让 AI 串一遍，再写自己的'], ['一张概念图', '中间一个词，四边各伸一支', 'free'],
];
export function ready(name, xs, uid) {
  const nodes = [], links = [], add = (n) => { n = { id: uid(), t: '', ...n }; nodes.push(n); return n; }, tie = (a, b, i) => links.push({ id: uid(), a: a.id, b: b.id, ...(i ? { i } : {}) }), slot = (x) => add({ k: 'ex', ...(x && { ex: x.id }) });
  if (name === '拆一段论证') { const a = slot(), b = slot(), c = slot(), g = add({ k: 'arg' }), o = add({ k: 'out' }); tie(a, g); tie(b, g); tie(c, g, 1); tie(g, o); }
  if (name === '两段对着看') { const a = slot(), b = slot(), v = add({ k: 'vs' }), o = add({ k: 'out' }); tie(a, v); tie(b, v, 1); tie(v, o); }
  if (name === '读完写一篇') { const chs = [...new Set(xs.map((x) => x.chapter).filter(Boolean))].slice(0, 12), ns = (chs.length ? chs.map((c) => 'ch:' + c) : ['']).map((from) => { const p = add({ k: 'pile', from }), n = add({ k: 'note' }); tie(p, n); return n; }), o = add({ k: 'out' }); for (const n of ns) tie(n, o); }
  if (name === '问过再写') { const p = add({ k: 'pile', from: '' }), a = add({ k: 'ask', way: '串起来' }), n = add({ k: 'note' }), o = add({ k: 'out' }); tie(p, a); tie(a, n); tie(n, o); }
  if (name === '一张概念图') { const c = add({ k: 'note', tone: 'dark', x: 0, y: 0 }); for (const [x, y, sa, sb] of [[250, 0, , ,], [0, 170, 'b', 't'], [-250, 0, 'l', 'r'], [0, -170, 't', 'b']]) { const n = add({ k: 'note', x, y }); tie(c, n); Object.assign(links.at(-1), sa && { sa, sb }); } }
  // 只给关系图的小图用
  if (name === '关系图') { const c = add({ k: 'note', tone: 'dark', x: 0, y: 0 }), l = [[190, -120], [260, 70], [-20, 190], [-250, 90], [-200, -130]].map(([x, y]) => add({ k: 'note', x, y })); for (const n of [l[0], l[1], l[3], l[4]]) tie(c, n); tie(l[1], l[2]); tie(l[2], l[3]); for (const k of links) k.sa = 'r'; }
  return { nodes, links };
}
