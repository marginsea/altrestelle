// 欢迎页，静默。用法：electron test/e2e-hello.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-hello-')), shots = process.argv[2];
Object.assign(process.env, { READER_QUIET: '1', READER_DAWN: 'hello', READER_HOME: path.join(dir, 'home'), READER_SAVE_TO: dir });
const { app, BrowserWindow } = require('electron'); require('../src/main');
let w, bad = 0; const z = (t) => new Promise((r) => setTimeout(r, t)), ok = (v, t) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', t); };
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],A=window.app,{S,cmd}=A??{};${s}})()`);
const until = async (s, what, ms = 12000) => { for (const t = Date.now(); Date.now() - t < ms; await z(30)) { const v = await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const snap = async (n) => { if (shots) fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
const click = (t, scope = 'body') => js(`const b=$$(${JSON.stringify(scope)}+' button').find(b=>b.textContent===${JSON.stringify(t)}&&b.offsetParent);if(!b)throw Error('没有按钮 ${t}');b.click()`);
app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 100000);
  try {
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1240, 840); const errors = []; w.webContents.on('console-message', (e) => { if (e.level === 'error' || /没有画出来/.test(e.message)) errors.push(e.message); }); const wait = shots ? 6500 : 400;
    await until(`+$('#hello')?.dataset.grown>=4`, '欢迎页'); ok(await js(`return !$('#dawn')&&!$('#hello').classList.contains('dark')&&S.set.paper==='white'&&$$('#hello .said p').map(p=>p.textContent).join('|')==='l\u2019amor che move il sole e l\u2019altre stelle|是爱也，动太阳而移群星'`), '头一回打开是浅色，原文在上，中文在下'); await z(wait); await snap('h1-花海');
    await z(1500); ok(await js(`return !!$('#hello')&&!S.hello.el.classList.contains('going')`), '一直停着'); await js(`document.body.click();document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'a',bubbles:true}))`); await z(300); ok(await js(`return !$('#hello').classList.contains('going')`), '点空白、按键都不会跳过');
    await click('深色', '#hello'); await until(`$('#hello').classList.contains('dark')&&+$('#hello').dataset.grown>=3`, '星海'); ok(await js(`return S.set.paper==='night'&&$$('#hello .said p').map(p=>p.textContent).join('|')==='Per aspera ad astra|循此苦旅，以达繁星'&&$$('#hello canvas').length===1`), '换成深色，软件也跟着换夜色'); await z(wait); await snap('h2-星海');
    await js(`$('#hello .tongue').click()`); await z(200); ok(await js(`return $$('#hello .low button').map(b=>b.textContent).join()==='Light,Dark,Enter'&&$$('#hello .said p')[1].textContent==='循此苦旅，以达繁星'`), '能换英文，那两句不动'); await js(`$('#hello .tongue').click()`); await z(200);
    if (shots) { w.setContentSize(820, 620); await z(1500); await snap('h3-小窗'); await click('浅色', '#hello'); await z(6500); await snap('h4-小窗浅色'); w.setContentSize(1240, 840); await click('深色', '#hello'); await z(500); }
    await click('进入', '#hello'); await until(`!$('#hello')`, '进去'); await z(shots ? 1200 : 200); if (shots) await w.webContents.capturePage(); ok(await js(`return S.at==='shelf'&&S.set.paper==='night'&&(await window.api.state()).settings.met===true`), '点进入才到书架，记住见过了'); await snap('h5-进来');
    await js(`location.reload()`).catch(() => {}); await z(300); await until('A?.ready', '重开'); ok(await js(`return !$('#hello')||$('#hello').classList.contains('pass')`), '下次不再停住'); await js(`$('#hello')?.dispatchEvent(new PointerEvent('pointerdown'))`); await until(`!$('#hello')&&!$('#dawn')`, '开场过去'); await js(`$('#moreBtn').click()`); await click('开场'); await z(100); await click('欢迎页'); await until(`$('#hello')?.dataset.grown`, '再看'); ok(await js(`return $('#hello').classList.contains('dark')`), '想看能再看');
    ok(!errors.length, '没有报错 ' + errors.join(' | ').slice(0, 400));
  } catch (e) { bad++; console.log('  ✗', e.stack); await snap('错').catch(() => {}); } app.exit(bad ? 1 : 0);
});
