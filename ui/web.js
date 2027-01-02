// 关系图：把 AI 理出来的几个名字和它们之间的关系，摆成中间一个、四周一圈。只算，不碰界面
export const WEB = `把上面材料里最要紧的人物或概念挑出来，理清它们之间的关系，画成一张关系图。只照材料里有的说，材料里没有的关系不要补。
只回一段 JSON，前后不要别的字：{"nodes":[{"n":"名字","d":"在这份材料里是什么，二十个字以内"}],"links":[["名字","名字","关系，六个字以内"]]}
名字 5 到 12 个，最核心的放第一个。关系从前一个指向后一个，念起来要通：前一个“关系”后一个。每个名字至少连着一条，同样两个名字之间只写一条。`;
const str = (v, n) => typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, n) : '';
export function parse(text) {
  const a = text.indexOf('{'), b = text.lastIndexOf('}'); let j; try { j = JSON.parse(text.slice(a, b + 1)); } catch { return null; }
  const nodes = [], by = new Map(), links = [], seen = new Set();
  for (const x of Array.isArray(j?.nodes) ? j.nodes : []) { const n = str(x?.n ?? x, 30); if (!n || by.has(n) || nodes.length > 15) continue; by.set(n, nodes.length); nodes.push({ n, d: str(x?.d, 80) }); }
  for (const l of Array.isArray(j?.links) ? j.links : []) { const p = by.get(str(l?.[0], 30)), q = by.get(str(l?.[1], 30)), k = Math.min(p, q) + '-' + Math.max(p, q); if (p == null || q == null || p === q || seen.has(k)) continue; seen.add(k); links.push([p, q, str(l[2], 12)]); }
  return nodes.length > 1 && links.length ? { nodes, links } : null;
}
// size：每个的宽高。连得最多的在中间，其余绕一圈，有关系的挨着；太多就分两圈。返回每个的中心
export function spread(n, links, size) {
  const near = Array.from({ length: n }, () => new Set()); for (const [a, b] of links) { near[a].add(b); near[b].add(a); }
  let mid = 0; for (let i = 1; i < n; i++) if (near[i].size > near[mid].size) mid = i;
  const at = Array(n); at[mid] = { x: 0, y: 0 }; if (n < 2) return at;
  // 一圈上的次序：接着上一个的邻居往下排
  const left = new Set([...Array(n).keys()].filter((i) => i !== mid)), ring = []; while (left.size) { const last = ring.at(-1), pick = [...left].sort((a, b) => (near[b].has(last) - near[a].has(last)) || (near[b].has(mid) - near[a].has(mid)) || a - b)[0]; ring.push(pick); left.delete(pick); }
  const W = Math.max(...size.map((s) => s.w)), H = Math.max(...size.map((s) => s.h)), k = ring.length, rx = Math.max(W + 150, k * 58), ry = Math.max(H + 90, k * 38);
  ring.forEach((i, j) => { const t = -Math.PI / 2 + j / k * Math.PI * 2, far = k > 8 && j % 2 ? 1.5 : 1; at[i] = { x: Math.cos(t) * rx * far, y: Math.sin(t) * ry * far }; });
  // 还压着的互相推开，中间那个不动
  for (let r = 0; r < 200; r++) { let hit = false; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const dx = at[b].x - at[a].x, dy = at[b].y - at[a].y, ox = (size[a].w + size[b].w) / 2 + 56 - Math.abs(dx), oy = (size[a].h + size[b].h) / 2 + 44 - Math.abs(dy); if (ox <= 0 || oy <= 0) continue; hit = true;
    const [u, v] = ox < oy ? [(dx < 0 ? -1 : 1) * ox, 0] : [0, (dy < 0 ? -1 : 1) * oy], fa = a === mid ? 0 : b === mid ? 1 : .5; at[a].x -= u * fa; at[a].y -= v * fa; at[b].x += u * (1 - fa); at[b].y += v * (1 - fa);
  } if (!hit) break; }
  return at.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
}
// 线从哪一边出、从哪一边进：看对方在哪个方向
export const sides = (a, b, sa, sb) => { const dx = (b.x - a.x) / (sa.w + sb.w), dy = (b.y - a.y) / (sa.h + sb.h); return Math.abs(dx) >= Math.abs(dy) ? dx > 0 ? ['r', 'l'] : ['l', 'r'] : dy > 0 ? ['b', 't'] : ['t', 'b']; };
