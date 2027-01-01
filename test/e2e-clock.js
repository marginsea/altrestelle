// 时间：真鼠标走一遍。静默，不连外网。用法：electron test/e2e-clock.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-clock-')), shots = process.argv[2];
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_SAVE_TO: dir, READER_GATE: 'http://127.0.0.1:1/' });
const { app, BrowserWindow } = require('electron'); let w, bad = 0;
globalThis.fetch = () => (console.log('  ✗ 想连外网'), bad++, Promise.reject(new Error('外网')));
require('../src/main'); const { makeBooks } = require('./books'), z = (t) => new Promise((r) => setTimeout(r, t));
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],app=window.app,{S,setLook,cmd}=app,V=()=>S.reader.view.renderer,D=()=>V().getContents()[0].doc,M=()=>[...V().heads,...V().feet].map(e=>e.textContent);${s}})()`);
const until = async (s, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await z(40)) { const v = await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); };
const snap = async (n) => { if (!shots) return; await z(500); fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
const errors = [];
app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 60000);
  try {
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1360, 900); w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    const mouse = (type, x, y, o = {}) => w.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1, ...o }), press = (k) => js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'${k}',bubbles:true,cancelable:true}))`);
    const drag = async (x0, y0, x1, y1, n = 10, gap = 16) => { mouse('mouseMove', x0, y0); mouse('mouseDown', x0, y0); for (let i = 1; i <= n; i++) { mouse('mouseMove', x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, { modifiers: ['leftButtonDown'] }); await z(gap); } mouse('mouseUp', x1, y1); };
    await until('window.app?.ready', '界面'); const b = makeBooks(dir), mid = (s) => js(`const e=${s},r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.x,r.width]`), btn = (t) => `$$('.ckacts button').find(b=>b.textContent==='${t}')`;
    const click = async (t) => { const [x, y] = await mid(btn(t)); mouse('mouseMove', x, y); mouse('mouseDown', x, y); mouse('mouseUp', x, y); await z(120); }, away = async () => { mouse('mouseMove', 300, 300); await z(450); };
    await js(`await app.addBooks(await window.api.add([${JSON.stringify(b.epub)},${JSON.stringify(b.txt ?? b.epub)}]));const B=[...S.books.values()];window.B=B.map(b=>b.id);await app.openBook(window.B[0])`); await until('S.reader?.here', '翻开'); await z(400);
    ok(await js(`return $('#clock').hidden`), '不开就看不见'); await js(`await cmd.barMore()`); await z(150); await js(`$$('#pop button').find(b=>b.textContent==='时间').click()`); await z(500); ok(await js(`return !$('#clock').hidden&&$('.cknum').textContent==='25分钟'&&$('.ckbook').textContent.startsWith(S.book.title)&&$('.ck').getBoundingClientRect().right<=innerWidth`), '打开就能定时长，写着书名'); await snap('1-定时长');
    const t = await mid("$('.ticks')"); mouse('mouseMove', t[2] + t[3] * .42, t[1]); mouse('mouseDown', t[2] + t[3] * .42, t[1]); for (const k of [.5, .6, .75]) { mouse('mouseMove', t[2] + t[3] * k, t[1], { modifiers: ['leftButtonDown'] }); await z(20); } mouse('mouseUp', t[2] + t[3] * .75, t[1]); await z(100); ok(await js(`return app.clock.mins===45&&(await window.api.state()).settings.clock===45`), '拖刻度定时长，记得住');
    await js(`$('.ticks').focus();$('.ticks').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}))`); ok(await js(`return app.clock.mins===44`), '方向键也能定'); await js(`app.clock.set(25)`);
    const f0 = await js('return S.book.fraction'); await click('开始'); await z(1500); ok(await js(`return app.clock.state==='run'&&/^24:5\\d$/.test($('.cknum').textContent)&&$$('.ticks i').length===26&&!$('#clock').contains(document.activeElement)`), '走起来了，键盘还给书'); await js(`app.clock.gone=8.35;app.clock.draw()`); await away(); await snap('2-读着');
    ok(await js(`const a=$('.ck').getBoundingClientRect(),p=$('#percent').getBoundingClientRect(),n=$('.cknum').getBoundingClientRect();return a.bottom<=innerHeight+1&&n.bottom<=innerHeight&&n.right<=p.left&&getComputedStyle($('.ckmore')).visibility==='hidden'&&$$('.ticks .ckpast').length===8`), '平时只有一小条，不压页码'); const wide = await js(`return $('.ck').offsetWidth`);
    const c = await mid("$('.cknum')"); mouse('mouseMove', c[0], c[1]); await z(500); ok(await js(`return $('.ck').offsetWidth>${wide}+30&&getComputedStyle($('.ckmore')).visibility==='visible'`), '鼠标过去才展开'); await snap('3-展开');
    await click('停一下'); const g = await js('return app.clock.gone'); await z(600); ok(await js(`return app.clock.gone===${g}&&$('.cknum').textContent.includes('停着')`), '停得住'); await click('接着读'); await z(600); ok(await js(`return app.clock.gone>${g}&&app.clock.gone<${g}+.1`), '接着走'); ok(await js(`return S.book.fraction===${f0}`), '点它不会翻页');
    await js(`app.clock.last=Date.now()-36e5`); await z(400); ok(await js(`return app.clock.gone<${g}+.2`), '电脑睡着的那段不算');
    await away(); const mark = await js('return app.clock.gone'); await js(`await app.openBook(window.B[1]??window.B[0])`); await until('S.reader?.here', '换一本'); await z(400); ok(await js(`return app.clock.state==='run'&&app.clock.gone>${mark}&&!$('#clock').hidden`), '换一本书接着走');
    await js(`setLook({paper:'night'})`); mouse('mouseMove', c[0], c[1]); await z(500); ok(await js(`return $('.ckbook b').textContent===S.book.title`), '书名跟着换'); await snap('4-夜里'); await away(); await js(`setLook({paper:'white'})`);
    w.setContentSize(820, 640); await z(700); ok(await js(`const n=$('.ck').getBoundingClientRect(),p=$('#percent').getBoundingClientRect();return n.left>0&&$('.cknum').getBoundingClientRect().right<=p.left&&n.bottom<=innerHeight+1`), '小窗口也放得下'); await snap('5-小窗'); w.setContentSize(1360, 900); await z(500);
    await js(`app.clock.gone=app.clock.mins-.004`); await until(`app.clock.state==='done'`, '到点'); ok(await js(`return $('.cknum').textContent==='读了25分钟'&&!/分钟|番茄/.test($('#toast').textContent)&&$$('dialog[open]').length===0`), '到点了只换一行字，不弹窗'); await z(500); ok(await js(`return $$('.ticks .ckpast').length===26&&!$('.ticks .ckpin')`), '刻度全淡了'); await snap('6-读完');
    const e2 = await mid("$('.cknum')"); mouse('mouseMove', e2[0], e2[1]); await z(450); await click('收起'); ok(await js(`return $('#clock').hidden&&app.clock.state==='off'`), '收得起来');
    const e = errors.filter((m) => !/Content Security Policy|Failed to load|ERR_|ResizeObserver loop/i.test(m)); ok(!e.length, '没有意外报错 ' + e.slice(0, 2).join(' | '));
  } catch (e) { bad++; console.log('  ✗', e.message, errors.slice(-2).join(' | ')); await snap('出错'); }
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch { /* 还有文件在写，临时文件夹留给系统清 */ } console.log(bad ? `${bad} 处不对` : '都对'); app.exit(bad ? 1 : 0);
});
