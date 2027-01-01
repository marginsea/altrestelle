// 造测试用的英文书和 PDF。文字是自己写的，讲拉丁诗的早期史，难词多
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const P = [
  'Ennius was regarded by the Romans themselves as the father of their poetry. His hexameters supplanted the archaic Saturnian verse, and his great epic remained a canonical schoolbook until it was eclipsed by Virgil.',
  'What survives of him is fragmentary. A few hundred lines have come down to us, most of them because Cicero, a voracious reader and an unabashed admirer, chose to quote them. The laudatory tone of those quotations should not mislead us: Cicero had his own reasons for praising the old poets, and he was seldom disinterested.',
  'When the new poets took off in the fifties, their disparagement of Ennius became ubiquitous. They found him uncouth, long-winded, and hopelessly provincial. He bore the charge badly, or would have done, had he been alive to hear it.',
  'Tragedy was another matter. Pacuvius and Accius wrote of exile, homicide and madness with a solemn grandeur that still held the stage. Their plays were revived again and again; the audience knew whole speeches by heart and would weep at a familiar cadence.',
  'It is tempting to treat these citations as mere ornament. Yet a quotation is never innocent. It summons an absent authority, and it flatters the listener who recognises the line. In the speeches it lends dignity to an indictment; in the dialogues it becomes a form of evidence, as though the poets had been philosophers in disguise.',
  'The reader who wishes to recover the lost poems must therefore reckon with an intermediary who was neither neutral nor meticulous. Cicero misremembers, abridges, and occasionally embellishes. He quotes in terms of what the argument requires, and he makes up his mind about a poet long before he has finished the verse.',
];
const x = (t, b) => `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en"><head><title>${t}</title></head><body>${b}</body></html>`;
async function makeEnglish(dir, only) {
  const out = {}; if (only !== 'pdf') {
    const e = path.join(dir, 'en'); fs.mkdirSync(path.join(e, 'META-INF'), { recursive: true }); const w = (f, s) => fs.writeFileSync(path.join(e, f), s);
    w('mimetype', 'application/epub+zip'); w('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="b.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
    w('b.opf', '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="i"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="i">en</dc:identifier><dc:title>The Old Poets</dc:title><dc:creator>A. Reader</dc:creator><dc:language>en</dc:language></metadata><manifest><item id="n" href="n.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>');
    w('n.xhtml', x('Contents', '<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol><li><a href="a.xhtml">The Father of Roman Poetry</a></li></ol></nav>').replace('<nav xmlns', '<nav xmlns')); w('a.xhtml', x('One', `<h2>The Father of Roman Poetry</h2><style>p{text-indent:1.4em;margin:0}</style>${[...P, ...P.toReversed(), ...P].map((t) => `<p>${t}</p>`).join('')}`));
    out.epub = path.join(dir, 'The Old Poets.epub'); execFileSync('zip', ['-qX0', out.epub, 'mimetype'], { cwd: e }); execFileSync('zip', ['-qrX9', out.epub, '.', '-x', 'mimetype'], { cwd: e });
  }
  if (only !== 'book') {
    const { BrowserWindow } = require('electron'), w = new BrowserWindow({ show: false, webPreferences: { offscreen: true } }), t = P.join('</p><p>').replace('their disparagement of', 'their disparage-<br>ment of'); await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<html lang="en"><title>Old Poets</title><style>@page{size:A5;margin:22mm 20mm}body{font:10.5pt/1.5 "Times New Roman"}p{margin:0;text-indent:1.4em}</style><h2>The Father of Roman Poetry</h2><p>${t}</p><p>${P.toReversed().join('</p><p>')}</p>`));
    out.pdf = path.join(dir, 'Old Poets.pdf'); fs.writeFileSync(out.pdf, await w.webContents.printToPDF({ preferCSSPageSize: true })); w.destroy();
  } return out;
}
module.exports = { makeEnglish };
