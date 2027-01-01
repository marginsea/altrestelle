// 拿出去的那个窗口：只有一份 PDF。画什么由主窗口说了算，停在哪、摘了哪句，说给主窗口去记
import { PdfReader, desk } from './read-pdf.js';
import { speak } from './lang.js';
const $ = (s) => document.querySelector(s), make = (tag, props = {}) => Object.assign(document.createElement(tag), props), say = (kind, m) => window.api.outSay({ kind, ...m }).catch((e) => console.error(e));
desk.want = () => true; document.documentElement.classList.toggle('mac', /Mac/.test(navigator.platform));
let v = null, r = null, sel = null, toastT = 0, told = new Set();

function toast(t) { const e = $('#toast'); clearTimeout(toastT); e.hidden = true; void e.offsetWidth; e.textContent = t; e.hidden = false; toastT = setTimeout(() => { e.hidden = true; }, 2400); }
function pop(at, ...kids) { const p = $('#pop'); p.className = kids[0].localName === 'p' ? 'told' : ''; p.replaceChildren(...kids); p.hidden = false; const w = p.offsetWidth, h = p.offsetHeight, up = at.top - h - 10; p.style.left = Math.max(8, Math.min((at.left + at.right) / 2 - w / 2, innerWidth - w - 8)) + 'px'; p.style.top = (up > 48 ? up : Math.min(at.bottom + 12, innerHeight - h - 8)) + 'px'; }
const hide = () => { $('#pop').hidden = true; }, drop = () => { sel = null; r?.clear(); hide(); };
const keep = () => { if (!sel) return; const { near: _n, ...s } = sel; drop(); say('keep', { sel: s }); toast('摘下来了'); };

// 纸色、大小、白边、画过的线：和主窗口里的那一份一模一样
async function dress(n) {
  const was = v; v = n; speak(n.lang); document.title = n.title; $('#outBar b').textContent = n.title; const s = document.documentElement.style; for (const [k, x] of n.colors) s.setProperty(k, x); s.setProperty('--tint', n.tint); s.setProperty('--deep', n.deep); s.setProperty('--line', n.line); s.colorScheme = n.night ? 'dark' : 'light';
  if (!r?.on) return; r.box.classList.toggle('dark', n.night); r.box.classList.toggle('day', !n.night); r.style(n.settings);
  if (!!n.crop !== !!was?.crop) await crop(); ink();
}
async function crop() { const f = await r.trim(!!v.crop, v.frame ?? null).catch(() => null); if (f && !v.frame) say('frame', { frame: f }); }
function ink() {
  const now = new Set(v.marks.map((x) => x.id)); for (const x of [...r.marks.values()]) if (!now.has(x.id)) r.unmark(x); for (const x of v.marks) if (JSON.stringify(r.marks.get(x.id)) !== JSON.stringify(x)) r.mark(x);
  const g = new Set(v.glosses.map((x) => x.id)); for (const id of [...r.glosses.keys()]) if (!g.has(id)) r.ungloss(id); for (const x of v.glosses) if (JSON.stringify(r.glosses.get(x.id)) !== JSON.stringify(x)) r.gloss(x);
}
window.api.on('out:view', (n) => dress(n)); addEventListener('focus', () => say('look'));
window.api.on('command', (c) => c === 'no' ? toast('放回去就能用这个') : say('size', { by: c === 'bigger' ? 1 : -1 }));

// ---- 抓着上面那条挪窗口：挪到主窗口的标签条上松手，就放回去 ----
const bar = $('#outBar'); $('#outBar button').onclick = () => say('back');
bar.onpointerdown = (d) => {
  if (d.button || d.target.closest('button')) return; bar.setPointerCapture(d.pointerId); const { clientX: x, clientY: y, screenX, screenY } = d; let going = false, next = null, raf = 0; const at = (e) => ({ x: e.screenX - x, y: e.screenY - y, px: e.screenX, py: e.screenY });
  bar.onpointermove = (e) => { if (!going && Math.hypot(e.screenX - screenX, e.screenY - screenY) < 3) return; going = true; next = at(e); raf ||= requestAnimationFrame(() => { raf = 0; if (next) say('drag', next); next = null; }); };
  bar.onpointerup = bar.onpointercancel = (e) => { bar.onpointermove = bar.onpointerup = bar.onpointercancel = null; next = null; if (going) say('drop', at(e)); };
};
$('#pop').addEventListener('pointerdown', (e) => e.preventDefault());
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || !r?.on || e.target.closest?.('button') && [' ', 'Enter'].includes(e.key)) return; const k = e.key;
  if (sel && (k === 's' || k === 'Enter')) keep(); else if (k === 'Escape') drop(); else if (['ArrowRight', 'PageDown'].includes(k) || k === ' ' && !e.shiftKey) r.next(); else if (['ArrowLeft', 'PageUp'].includes(k) || k === ' ') r.prev(); else return; e.preventDefault();
});

async function open() {
  await dress(await window.api.outSay({ kind: 'ready' })); const from = v;
  r = new PdfReader($('#out'), {
    moved: ({ loc, fraction, chapter, reflow }) => { $('#outFoot span').textContent = chapter; $('#outFoot em').textContent = Math.round(fraction * 100) + '%'; if (!reflow) hide(); say('moved', { loc, fraction, chapter, reflow: !!reflow }); },
    select: (s, at) => { sel = s; s ? pop(at, make('button', { textContent: '摘下来', onclick: keep }), make('button', { textContent: '拷贝', onclick: () => { window.api.copyText(sel.quote); drop(); toast('拷好了'); } })) : hide(); },
    mark: (x, at) => { if (x.note) pop(at, make('p', { textContent: x.note })); }, gloss: (id, at) => { const g = v.glosses.find((x) => x.id === id), t = [g?.m, g?.t].filter((x) => x?.trim()).join('\n'); if (t) pop(at, make('p', { textContent: t })); },
    move() {}, drawn: () => { if (!told.has('drawn')) { told.add('drawn'); say('drawn'); } },
  });
  try {
    const res = await fetch(`/book/${v.id}`); if (!res.ok) throw new Error('原来的文件不见了'); await r.open({ id: v.id, title: v.title }, await res.blob()); r.settings = v.settings; if (v.crop) await crop(); await r.start(from.loc); await dress(v); window.reader = r;
  } catch (e) { console.error(e); say('drawn'); $('#out').replaceChildren(make('p', { textContent: '这份打不开，放回去再试一次', style: 'padding: 40px 24px; margin: 0; color: var(--soft)' })); }
}
open();
