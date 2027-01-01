import { compare } from '/vendor/foliate-js/epubcfi.js';
// 摘录按书里的先后排
export const spot = (a, b) => { const p = a.loc, q = b.loc; try { if (p?.cfi && q?.cfi) return compare(p.cfi, q.cfi); } catch { /* 位置认不出，按时间 */ } return p?.page != null && q?.page != null ? p.page - q.page || (p.start ?? 0) - (q.start ?? 0) : p?.range != null && q?.range != null ? p.chapter - q.chapter || parseInt(p.range) - parseInt(q.range) || a.created - b.created : a.created - b.created; };
