// 开场动画，静默。用法：electron test/e2e-dawn.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-dawn-')), shots = process.argv[2];
Object.assign(process.env, { READER_QUIET: '1', READER_DAWN: '1', READER_HOME: path.join(dir, 'home'), READER_SAVE_TO: dir });
const { app, BrowserWindow } = require('electron'); require('../src/main'); const { makeBooks } = require('./books');
let w, bad = 0; const z = (t) => new Promise((r) => setTimeout(r, t)), ok = (v, t) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', t); };
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],A=window.app,{S,cmd}=A??{};${s}})()`);
const until = async (s, what, ms = 12000) => { for (const t = Date.now(); Date.now() - t < ms; await z(30)) { const v = await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const snap = async (n) => { if (shots) fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
const click = (t, scope = 'body') => js(`const b=$$(${JSON.stringify(scope)}+' button').find(b=>b.textContent===${JSON.stringify(t)}&&b.offsetParent);if(!b)throw Error('没有按钮 ${t}');b.click()`);
app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 100000);
  try {
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1240, 840); const errors = []; w.webContents.on('console-message', (e) => { if (e.level === 'error' || /开场没有/.test(e.message)) errors.push(e.message); });
    await until('A?.ready', '界面'); await until(`$('#hello.pass')?.dataset.grown`, '新开场'); ok(await js(`return !$('#dawn')&&!$('#hello button')&&!$('#hello').classList.contains('dark')`), '一打开就放黑白花，没有按钮'); await until(`!$('#hello')`, '自己收场', 15000); ok(true, '放完自己让开');
    await js(`S.set.paper='night';A.playDawn()`); await until(`$('#hello.pass.dark')?.dataset.grown`, '夜色'); ok(true, '夜色里放雪山银河'); await z(shots ? 6500 : 200); await snap('d0-每次打开'); await js(`S.hello?.skip();S.dawn.skip()`); await until(`!$('#hello')`, '收场', 3000); await js(`A.playDawn()`); await z(200); await js(`$('#hello').dispatchEvent(new PointerEvent('pointerdown'))`); await until(`!$('#hello')`, '点一下过去', 3000); await js(`A.playDawn()`); await z(200); await js(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'a',bubbles:true}))`); await until(`!$('#hello')`, '按键过去', 3000); ok(true, '点一下、按个键都过去');
    await js(`S.set.paper='white';S.set.dawnWay='all';A.playDawn()`); await until(`+$('#dawn')?.dataset.dots>20000`, '几万个点'); ok(true, '旧的还能放');
    ok(await js(`return !!$('#own')&&S.at==='shelf'`), '书架在底下已经备好'); const t = Date.now(); await until(`!$('#dawn')`, '自己收场'); ok(Date.now() - t < 11000, '放完自己让开');
    const b = makeBooks(dir); await js(`await A.addBooks(await window.api.add([${JSON.stringify(b.epub)}]))`); ok(await js(`return S.set.dawnTurn===1&&(await window.api.state()).settings.dawnTurn===1`), '下回换一片花'); await js(`S.set.dawnWay='dots'`);
    // 摘过的句子会写在上面
    await js(`const b=[...S.books.values()][0],x=await window.api.putExcerpt({bookId:b.id,quote:'不生乔木，只生野草',source:'local'});S.ex.set(x.id,x);A.playDawn()`); await until(`$('#dawn')?.dataset.dots`, '再放'); ok(await js(`return $('#dawn p').textContent==='不生乔木，只生野草'&&$('#dawn small').textContent==='《野草》'`), '写着自己划过的一句'); await z(shots ? 4000 : 200); await snap('d1-划过的一句');
    if (!await js(`return !!$('#dawn')`)) { await js(`A.playDawn()`); await z(100); } await js(`$('#dawn').dispatchEvent(new PointerEvent('pointerdown'))`); await until(`!$('#dawn')`, '点一下就过', 3000); ok(true, '点一下就过去');
    await js(`A.playDawn()`); await z(100); await js(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'a',bubbles:true}))`); await until(`!$('#dawn')`, '按键就过', 3000); ok(true, '按个键也过去');
    await js(`$('#moreBtn').click()`); await click('开场'); await z(100); ok(await js(`return ['看一遍开场','开场的字','以后不放开场'].every(t=>$$('button').some(b=>b.textContent===t&&b.offsetParent))`), '更多里能找到'); await snap('d2-更多');
    await click('只放黑白花园'); await until(`+$('#dawn')?.dataset.plants>=4`, '长出花草'); ok(await js(`return $('#dawn').classList.contains('inked')&&(await window.api.state()).settings.dawnWay==='garden'`), '能只放黑白花园，花草从字里长出来'); await z(shots ? 5000 : 300); await snap('d3-黑白花园');
    await js(`$('#dawn')?.dispatchEvent(new PointerEvent('pointerdown'))`); await until(`!$('#dawn')`, '花园也能点过去', 3000); await js(`$('#moreBtn').click()`); await click('开场'); await z(100);
    await click('开场的字'); await until(`$('#ask').open`, '填字'); await js(`$('#ask input').value='随便一个名字';$('#ask form').requestSubmit($('#ask .solid'))`); await until(`$('#dawn p')?.textContent==='随便一个名字'`, '马上看到'); ok(await js(`return (await window.api.state()).settings.dawnWords==='随便一个名字'`), '字能随时改，也存下了'); await js(`S.dawn.end()`);
    await js(`$('#moreBtn').click()`); await click('开场'); await z(100); await click('以后不放开场'); await js(`location.reload()`).catch(() => {}); await z(300); await until('A?.ready', '重开'); ok(await js(`return !$('#dawn')`), '关了就不再放');
    const e = errors.filter((m) => !/Content Security Policy|Failed to load|ERR_|ResizeObserver loop/i.test(m)); ok(!e.length, '没有意外报错 ' + e.slice(0, 2).join(' | '));
  } catch (e) { bad++; console.log('  ✗', e.message); await snap('d出错'); }
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch { /* 还有文件在写，临时文件夹留给系统清 */ } console.log(bad ? `${bad} 处不对` : '都对'); app.exit(bad ? 1 : 0);
});
