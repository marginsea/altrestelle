// 从左到右（或从上到下）的排布，导图和流程画布都用，和导出成文字的提纲。只算，不碰界面。
// 几个前提推出一个结论时，结论排在所有前提后面；绕回去的线照画，但不参与排布
export function tree(nodes, links) {
  const ids = nodes.map((n) => n.id), out = new Map(ids.map((i) => [i, []])), state = new Map(), on = [];
  for (const l of links) if (l.a !== l.b && out.has(l.a) && out.has(l.b)) out.get(l.a).push(l);
  // 不用递归，长链也不会爆栈
  const visit = (id) => { const st = [[id, 0]]; state.set(id, 1); while (st.length) { const top = st.at(-1), l = out.get(top[0])[top[1]++]; if (!l) { state.set(top[0], 2); st.pop(); on.unshift(top[0]); } else if (state.get(l.b) === 1) l._back = true; else { l._back = false; if (!state.get(l.b)) { state.set(l.b, 1); st.push([l.b, 0]); } } } };
  for (const i of ids) if (!state.get(i)) visit(i); // 绕成圈的，先写下的那个当开头
  const fwd = links.filter((l) => l._back === false), parent = new Map(), kids = new Map(ids.map((i) => [i, []])), ups = new Map(ids.map((i) => [i, []])), rank = new Map(ids.map((i) => [i, 0])), after = new Map(ids.map((i) => [i, []]));
  for (const l of links) delete l._back;
  for (const l of fwd) { ups.get(l.b).push(l.a); after.get(l.a).push(l.b); if (!parent.has(l.b)) { parent.set(l.b, l); kids.get(l.a).push(l.b); } }
  for (const i of on) for (const k of after.get(i)) rank.set(k, Math.max(rank.get(k), rank.get(i) + 1));
  return { roots: ids.filter((i) => !parent.has(i)), kids, parent, ups, rank, order: on };
}
export function under(id, kids) { const all = [], st = [id]; while (st.length) { const i = st.pop(); all.push(i); st.push(...kids.get(i)); } return all; }

// size：每个节点的宽高；dir：r 往右排，c 往下排。返回每个节点左上角的位置
export function place(nodes, links, size, dir = 'r', gap = 64) {
  const t = tree(nodes, links), row = dir !== 'c', main = (i) => row ? size.get(i).w : size.get(i).h, side = (i) => row ? size.get(i).h : size.get(i).w, near = row ? 16 : 24, far = row ? 40 : 56;
  const deep = []; for (const n of nodes) { const r = t.rank.get(n.id); deep[r] = Math.max(deep[r] ?? 0, main(n.id)); }
  const col = [0]; deep.forEach((w, i) => { col[i + 1] = col[i] + w + gap; });
  const span = new Map(), mid = new Map(), sum = (k) => k.reduce((s, i) => s + span.get(i), 0) + near * Math.max(0, k.length - 1);
  // 先后代后祖先地量，再从祖先往下摆
  const down = t.roots.flatMap((r) => { const l = [], st = [r]; while (st.length) { const i = st.pop(); l.push(i); st.push(...[...t.kids.get(i)].reverse()); } return l; });
  for (const i of [...down].reverse()) span.set(i, Math.max(side(i), sum(t.kids.get(i))));
  const from = new Map(); let at = 0; for (const r of t.roots) { from.set(r, at); at += span.get(r) + far; }
  for (const i of down) { const k = t.kids.get(i); let y = from.get(i) + (span.get(i) - sum(k)) / 2; for (const c of k) { from.set(c, y); y += span.get(c) + near; } }
  for (const i of [...down].reverse()) { const k = t.kids.get(i), lo = from.get(i) + side(i) / 2, hi = from.get(i) + span.get(i) - side(i) / 2; mid.set(i, k.length ? Math.min(hi, Math.max(lo, (mid.get(k[0]) + mid.get(k.at(-1))) / 2)) : from.get(i) + span.get(i) / 2); }
  // 有好几个来处的，挪到它们正中间；挪过去会压着别人就不挪
  for (const i of t.order) {
    const ups = t.ups.get(i); if (ups.length < 2) continue;
    const by = ups.reduce((s, u) => s + mid.get(u), 0) / ups.length - mid.get(i), mine = new Set(under(i, t.kids)); if (Math.abs(by) < 1) continue;
    const clash = [...mine].some((m) => nodes.some((o) => !mine.has(o.id) && t.rank.get(o.id) === t.rank.get(m) && Math.abs(mid.get(o.id) - mid.get(m) - by) < (side(o.id) + side(m)) / 2 + near));
    if (!clash) for (const m of mine) mid.set(m, mid.get(m) + by);
  }
  return new Map(nodes.map((n) => { const a = Math.round(col[t.rank.get(n.id)]), b = Math.round(mid.get(n.id) - side(n.id) / 2); return [n.id, row ? { x: a, y: b } : { x: b, y: a }]; }));
}

// 摘录自己长进导图：书 → 章 → 卡片，按书里的先后。xs 是排好序的摘录；has(id) 这条摘录还在不在。
// 已经在的节点一个也不挪；人删掉的不再长回来；撕掉的卡片，底下没挂东西就跟着走
export function grow(m, xs, title, has, uid) {
  const seen = new Set(m.seen ?? []), was = JSON.stringify([m.nodes.length, seen.size]), nth = new Map(xs.map((x, i) => [x.id, i])), chNth = new Map(); xs.forEach((x, i) => { if (x.chapter && !chNth.has(x.chapter)) chNth.set(x.chapter, i); });
  const gone = new Set(m.nodes.filter((n) => n.ex && !has(n.ex) && !m.links.some((l) => l.a === n.id)).map((n) => n.id));
  if (gone.size) { for (const n of m.nodes) if (gone.has(n.id)) seen.delete(n.ex); m.nodes = m.nodes.filter((n) => !gone.has(n.id)); m.links = m.links.filter((l) => !gone.has(l.b)); }
  const by = new Map(m.nodes.map((n) => [n.id, n])), rankOf = (n) => n.ex ? nth.get(n.ex) : n.g?.startsWith('ch:') ? chNth.get(n.g.slice(3)) : undefined;
  const hang = (n, up, at) => { m.nodes.push(n); by.set(n.id, n); if (!up) return; const l = { id: uid(), a: up.id, b: n.id }, i = m.links.findIndex((k) => k.a === up.id && rankOf(by.get(k.b)) > at); i < 0 ? m.links.push(l) : m.links.splice(i, 0, l); };
  const here = new Set(m.nodes.map((n) => n.ex).filter(Boolean)), fresh = xs.filter((x) => !seen.has(x.id) && !here.has(x.id));
  let root = m.nodes.find((n) => n.g === 'book'); if (!root && fresh.length && !seen.has('book')) { root = { id: uid(), t: title, g: 'book' }; hang(root); seen.add('book'); }
  for (const x of fresh) {
    const g = 'ch:' + x.chapter; let up = x.chapter && m.nodes.find((n) => n.g === g);
    if (!up && x.chapter && !seen.has(g)) { up = { id: uid(), t: x.chapter, g }; hang(up, root, chNth.get(x.chapter)); seen.add(g); }
    hang({ id: uid(), ex: x.id }, up || root, nth.get(x.id)); seen.add(x.id);
  }
  m.seen = [...seen]; return gone.size > 0 || was !== JSON.stringify([m.nodes.length, seen.size]);
}

const flat = (s) => String(s ?? '').replace(/\s*\n\s*/g, ' ').trim();
export const said = (n) => n.q ? `“${flat(n.q)}”${n.note ? ` ${flat(n.note)}` : ''}` : flat(n.t);
export const titleOf = (m) => m.name || flat(m.nodes[0] ? m.nodes[0].t || m.nodes[0].q : '').slice(0, 18) || '空白导图';
export function outline(m, ex = () => null) {
  m = { ...m, nodes: m.nodes.map((n) => { const x = n.ex && ex(n.ex); return x ? { ...n, q: x.quote, note: x.note } : n; }) };
  const t = tree(m.nodes, m.links), by = new Map(m.nodes.map((n) => [n.id, n])), out = [`# ${titleOf(m)}`, ''], extra = m.links.filter((l) => by.has(l.a) && by.has(l.b) && t.parent.get(l.b) !== l);
  const st = [...t.roots].reverse().map((r) => [r, 0]);
  while (st.length) { const [i, d] = st.pop(), l = t.parent.get(i); out.push(`${'  '.repeat(d)}- ${l?.t ? `（${flat(l.t)}）` : ''}${said(by.get(i))}`); st.push(...[...t.kids.get(i)].reverse().map((k) => [k, d + 1])); }
  if (extra.length) out.push('', '另外连着的：', '', ...extra.map((l) => `- ${said(by.get(l.a))} →${l.t ? `（${flat(l.t)}）` : ''} ${said(by.get(l.b))}`));
  return out.join('\n') + '\n';
}
// 几行字认层级：# 号、圆点、数字、缩进。认不出层级就给 null
export function lines(t) {
  const l = t.split('\n').filter((s) => s.trim()).slice(0, 400); if (l.length < 2) return null; let head = 0, marked = false;
  const out = l.map((s) => { const h = /^\s*(#{1,6})\s+(.*)$/.exec(s); if (h) { marked = true; head = h[1].length; return [head, h[2].trim().slice(0, 2000)]; } const [, pad, sign, body] = /^(\s*)((?:[-*+•·]|\d{1,3}[.、)])\s*)?(.*)$/.exec(s), w = [...pad].reduce((n, c) => n + (c === '\t' || c === '\u3000' ? 2 : 1), 0); if (sign || w) marked = true; return [10 + head + w, body.trim().slice(0, 2000)]; }).filter((x) => x[1]);
  return marked && out.length > 1 ? out : null;
}
