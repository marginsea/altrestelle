// PDF 里拖着选字：底色一行一条、不碎不跳，松手划成线。真鼠标，静默，不连外网。用法：electron test/e2e-pdfsel.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-ps-')), shots = process.argv[2];
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_GATE: 'http://127.0.0.1:1/' });
const { app, BrowserWindow } = require('electron');
require('../src/main'); const { makeBooks } = require('./books');
const z = (t) => new Promise((r) => setTimeout(r, t)); let w, bad = 0;
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],{S}=window.app;${s}})()`);
const until = async (s, what, ms = 9000) => { for (const t = Date.now(); Date.now() - t < ms; await z(40)) { const v = await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); };
const snap = async (n) => { if (!shots) return; await z(120); fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
const mouse = (type, x, y, down) => w.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1, ...(down ? { modifiers: ['leftButtonDown'] } : {}) });
// 从一处拖到另一处，一步步走；每一步记下选中了多少字、底色有几条
const drag = async (a, b, mid) => { const seen = []; mouse('mouseMove', ...a); mouse('mouseDown', ...a); for (let i = 1; i <= 24; i++) { mouse('mouseMove', a[0] + (b[0] - a[0]) * i / 24, a[1] + (b[1] - a[1]) * i / 24, true); await z(24); seen.push(await js(`return getSelection().toString().length`)); } if (mid) await mid(); mouse('mouseUp', ...b); await z(200); return seen; };
const bars = () => js(`return $$('.sweep i').filter(e=>e.offsetParent).map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(n=>Math.round(n*10)/10)})`);
// 从上到下排好的几行字：每行左端、右端、中线
const rows = (n) => js(`const o=[];for(const s of S.reader.pages[${n}].el.querySelectorAll('.textLayer span')){const r=s.getBoundingClientRect();if(r.width<3||!s.textContent.trim())continue;const l=o.find(l=>Math.abs(l.y-(r.top+r.bottom)/2)<r.height*.4&&r.left-l.right<30&&l.left-r.right<30);if(l){l.left=Math.min(l.left,r.left);l.right=Math.max(l.right,r.right)}else o.push({left:r.left,right:r.right,y:(r.top+r.bottom)/2,h:r.height})}return o.sort((a,b)=>a.y-b.y)`);

app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 60000);
  try {
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1360, 900); const errors = []; w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    await until('window.app?.ready', '界面'); makeBooks(dir);
    await js(`await app.addBooks(await window.api.add(${JSON.stringify([path.join(__dirname, 'papers/a.pdf'), path.join(__dirname, 'papers/c.pdf')])}));await app.openBook([...S.books.values()].find(b=>b.title==='a'||b.path?.endsWith('a.pdf')).id)`); await until('S.reader?.pages?.[0]?.state?.ready', '翻开'); await js(`$('#toast').hidden=true`); await z(400);
    const l = (await rows(0)).filter((r) => r.right - r.left > 200 && r.y > 90 && r.y < 860); console.log('    行数', l.length); let A, B; const wide = l.findIndex((r, i) => l[i + 5] && l.slice(i, i + 6).every((q) => Math.abs(q.left - r.left) < 24)); const aim = async () => { const q = (await rows(0)).filter((r) => r.right - r.left > 200 && r.y > 90 && r.y < 860); A = q[Math.max(0, wide)]; B = q[Math.max(0, wide) + 5]; return q; }; await aim(); // 划完线右边多出卡片，版面会挪，每回重新瞄
    let held; console.log('拖过六行'); const jumps = await drag([A.left + 60, A.y], [B.left + 120, B.y], async () => { held = await bars(); await snap('1-拖着'); }); console.log('    每步字数', jumps.join());
    ok(jumps.every((n, i) => !i || n - jumps[i - 1] < 260 && jumps[i - 1] - n < 60), '一步步变长，不会忽然跳一大片'); await snap('2-松手');
    ok(held.length === 6, `六行六条，${held.length} 条`); ok(held.every((b, i) => !i || b[1] - held[i - 1][3] >= 1 && b[1] - held[i - 1][3] < 6), '行和行之间一道细缝，不叠'); { const mid = held.slice(0, -1); ok(Math.max(...mid.map((b) => b[2])) - Math.min(...mid.map((b) => b[2])) < 4, '右边齐的 ' + mid.map((b) => b[2]).join()); }
    ok(await js(`return !$('#pop').hidden`), '松手弹出按钮'); const text = await js('return S.sel.quote'); await js(`$$('#pop button').find(b=>b.textContent==='划线').click()`); await until('S.ex.size===1', '划线'); await z(300); ok(await js(`return [...S.ex.values()][0].quote`) === text && !/\n/.test(text), '摘下来的字对'); await snap('3-划好');
    ok((await bars()).length === 0 && await js(`return $$('.marks i').length`) === 6, '底色撤掉，留下六条线');
    console.log('滑进空白'); await z(500); const q = await aim(), G = q[Math.max(0, wide) + 5]; const blank = await drag([A.left + 40, A.y], [G.left + 150, G.y + G.h * 1.4], () => snap('4-滑进空白')); console.log('    每步字数', blank.join()); ok(blank.every((n, i) => !i || Math.abs(n - blank[i - 1]) < 260), '滑进空白也不乱跳'); await js(`S.reader.clear();S.sel=null;$('#pop').hidden=true`); await z(100); ok((await bars()).length === 0, '收起选区，底色也没了');
    console.log('往回拖'); await drag([B.left + 120, B.y], [A.left + 60, A.y], async () => { held = await bars(); }); ok(held.length === 6, '从下往上拖也一样'); await js(`S.reader.clear();$('#pop').hidden=true`);
    console.log('夜里'); await js(`window.app.setLook({paper:'night'})`); await z(500); await aim(); await drag([A.left + 60, A.y], [B.left + 120, B.y], () => snap('5-夜里')); ok(await js(`return getComputedStyle($('.sweep')).mixBlendMode==='lighten'`), '夜里底色提亮，不压字'); await js(`S.reader.clear();$('#pop').hidden=true;window.app.setLook({paper:'white'})`);
    ok(!errors.length, '没有报错 ' + errors.slice(0, 2).join(' | '));
  } catch (e) { bad++; console.log('  ✗', e.message); await snap('出错').catch(() => {}); }
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch { /* 还有文件在写，留给系统清 */ }
  console.log(bad ? `${bad} 处不对` : '全部通过'); app.exit(bad ? 1 : 0);
});
