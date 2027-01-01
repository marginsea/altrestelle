// 纯文本：认编码、分章，做成阅读引擎认得的书
const HEAD = /^[\s　]*(第[〇零一二两三四五六七八九十百千0-9０-９]{1,9}[章节回卷部集篇折][^\n]{0,40}|序[章言幕]?|楔子|前言|引子|自序|题辞|后记|尾声|番外[^\n]{0,30}|(?:chapter|part)\s+[\divxlc]+[^\n]{0,60})[\s　]*$/i;
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

export function decode(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('gb18030').decode(b); }
}

export function split(text, title) {
  const parts = [{ title: '', lines: [] }];
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/^[\s　]+|[\s　]+$/g, '');
    if (!line) continue;
    if (HEAD.test(line)) parts.push({ title: line, lines: [] });
    // 没有章节标题的长文也要分段装，不然一次排几十万字会卡
    else { if (parts.at(-1).lines.length >= 600) parts.push({ title: '', lines: [] }); parts.at(-1).lines.push(line); }
  }
  const out = parts.filter((p) => p.title || p.lines.length);
  return out.length ? out : [{ title, lines: ['（这本书里没有字）'] }];
}

export async function makeTxt(file, title) {
  const parts = split(decode(await file.arrayBuffer()), title), urls = new Map();
  const html = (p) => `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${esc(p.title)}</title></head><body class="txt">${p.title ? `<h2>${esc(p.title)}</h2>` : ''}${p.lines.map((l) => `<p>${esc(l)}</p>`).join('')}</body></html>`;
  return {
    metadata: { title, language: 'zh-CN' }, dir: 'ltr', rendition: { layout: 'reflowable' },
    toc: parts.map((p, i) => ({ label: p.title, href: String(i) })).filter((t) => t.label),
    sections: parts.map((p, i) => ({
      id: i, size: p.lines.reduce((n, l) => n + l.length, 1), linear: 'yes',
      load() { if (!urls.has(i)) urls.set(i, URL.createObjectURL(new Blob([html(p)], { type: 'text/html' }))); return urls.get(i); },
      unload() { URL.revokeObjectURL(urls.get(i)); urls.delete(i); },
      createDocument: () => new DOMParser().parseFromString(html(p), 'text/html'),
    })),
    resolveHref: (h) => ({ index: Number(h), anchor: () => 0 }),
    splitTOCHref: (h) => [Number(h), null], getTOCFragment: (doc) => doc.documentElement, isExternal: () => false,
    destroy() { for (const u of urls.values()) URL.revokeObjectURL(u); },
  };
}
