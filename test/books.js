// 造测试用的书。文字用已进入公版的鲁迅《野草》与奥斯汀
const fs = require('fs'), path = require('path');
// 转成老编码 GB18030，倒着查系统的解码表，不靠 iconv 命令
const toGB = (t) => { const d = new TextDecoder('gb18030'), map = new Map(); for (let a = 0x81; a < 0xff; a++) for (let b = 0x40; b < 0xff; b++) if (b !== 0x7f) { const c = d.decode(Uint8Array.of(a, b)); if (c.length === 1 && !map.has(c)) map.set(c, [a, b]); } return Buffer.from([...t].flatMap((c) => c < '\x80' ? [c.charCodeAt()] : map.get(c) ?? [63])); };
const A = ['当我沉默着的时候，我觉得充实；我将开口，同时感到空虚。', '过去的生命已经死亡。我对于这死亡有大欢喜，因为我借此知道它曾经存活。死亡的生命已经朽腐。我对于这朽腐有大欢喜，因为我借此知道它还非空虚。', '生命的泥委弃在地面上，不生乔木，只生野草，这是我的罪过。', '野草，根本不深，花叶不美，然而吸取露，吸取水，吸取陈死人的血和肉，各各夺取它的生存。', '我自爱我的野草，但我憎恶这以野草作装饰的地面。', '地火在地下运行，奔突；熔岩一旦喷出，将烧尽一切野草，以及乔木，于是并且无可朽腐。', '但我坦然，欣然。我将大笑，我将歌唱。'];
const B = ['在我的后园，可以看见墙外有两株树，一株是枣树，还有一株也是枣树。', '这上面的夜的天空，奇怪而高，我生平没有见过这样的奇怪而高的天空。'];
const E = 'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.';
const p = (l, n = 1) => Array(n).fill(l.map((t) => `<p>${t}</p>`).join('')).join('');
function makeBooks(dir) {
  const e = path.join(dir, 'e'); fs.mkdirSync(path.join(e, 'META-INF'), { recursive: true });
  const w = (f, s) => fs.writeFileSync(path.join(e, f), s);
  const x = (t, b) => `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>${t}</title></head><body>${b}</body></html>`;
  w('mimetype', 'application/epub+zip');
  w('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="b.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  w('b.opf', `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="i"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="i">x</dc:identifier><dc:title>野草</dc:title><dc:creator>鲁迅</dc:creator><dc:language>zh-CN</dc:language></metadata><manifest><item id="n" href="n.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/><item id="s" href="s.js" media-type="text/javascript"/></manifest><spine><itemref idref="a"/><itemref idref="b"/><itemref idref="c"/></spine></package>`);
  w('n.xhtml', x('目录', '<nav epub:type="toc"><ol><li><a href="a.xhtml">题辞</a></li><li><a href="b.xhtml">秋夜</a></li><li><a href="c.xhtml">Pride</a></li></ol></nav>'));
  w('a.xhtml', x('题辞', `<h2>题辞</h2><script>parent.hacked=1</script><script src="s.js"></script><img src="x" onerror="parent.hacked=3" alt=""/><style>p{text-indent:2em;margin:0}</style>${p(A)}`));
  w('s.js', 'parent.hacked=2'); w('b.xhtml', x('秋夜', `<h2>秋夜</h2><style>p{text-indent:2em;margin:0}</style>${p(B, 30)}`)); w('c.xhtml', x('Pride', `<h2>Pride and Prejudice</h2><p id="f">Austen<a id="r1" epub:type="noteref" href="#n1">1</a> wrote it. <a id="go" href="a.xhtml">See the preface</a></p>${p([E], 12)}<aside epub:type="footnote" id="n1"><p>简·奥斯汀，英国小说家。</p></aside>`));
  const epub = path.join(dir, '野草.epub'); require('./zip')(e, epub);
  const txt = path.join(dir, '枣树.txt'), gb = path.join(dir, 'u8'); fs.writeFileSync(gb, `第一章 后园\n　　${B.join('\n　　')}\n第二章 天空\n　　${A.join('\n　　')}\n`); fs.writeFileSync(txt, toGB(fs.readFileSync(gb, 'utf8')));
  const bad = path.join(dir, '坏书.epub'); fs.writeFileSync(bad, '这不是书');
  return { epub, txt, bad, html: `<html lang="zh"><title>后园笔记</title><style>body{font:16px/1.9 "Songti SC"}p{text-indent:2em}</style><h2>后园笔记</h2>${p(A, 9)}<p>${E}</p>` };
}
module.exports = { makeBooks };
