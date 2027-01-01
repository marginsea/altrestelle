// 翻法：滑动、覆盖、掀页、直接、滚动；PDF 一页一页翻。静默，不连外网。用法：electron test/e2e-turn.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-turn-')), shots = process.argv[2];
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_SAVE_TO: dir, READER_GATE: 'http://127.0.0.1:1/' });
const { app, BrowserWindow } = require('electron'); let w, bad = 0;
globalThis.fetch = () => (console.log('  ✗ 想连外网'), bad++, Promise.reject(new Error('外网')));
require('../src/main'); const { makeBooks } = require('./books'), z = (t) => new Promise((r) => setTimeout(r, t));
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],{S,setLook,cmd,panes}=window.app,R=e=>(typeof e==='string'?$(e):e).getBoundingClientRect();${s}})()`);
const until = async (s, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await z(40)) { const v = await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); };
const snap = async (n) => { if (!shots) return; await z(450); fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
const pick = async (t) => { await js(`if($('#look').hidden)await cmd.look();[...$$('#look button')].find(b=>b.textContent==='${t}').click();$('#look').hidden=true`); await z(500); };
// 翻的时候中间那张盖着的画，存下来看
const mid = async (n) => { if (!shots) return; const u = await js(`const c=$('canvas.turning');if(!c)return '';const o=new OffscreenCanvas(c.width,c.height),g=o.getContext('2d');g.fillStyle='#cfd8d0';g.fillRect(0,0,o.width,o.height);g.drawImage(c,0,0);const b=await o.convertToBlob();return new Promise(r=>{const f=new FileReader;f.onload=()=>r(f.result);f.readAsDataURL(b)})`); if (u) fs.writeFileSync(path.join(shots, n + '.png'), Buffer.from(u.split(',')[1], 'base64')); };
const errors = [];
app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 80000);
  try {
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1240, 800); w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    await until('window.app?.ready', '界面'); const b = makeBooks(dir);
    await js(`await window.app.addBooks(await window.api.add(${JSON.stringify([b.epub, path.join(__dirname, 'papers/a.pdf')])}));window.A=[...S.books.values()].find(b=>b.kind!=='pdf').id;window.P=[...S.books.values()].find(b=>b.kind==='pdf').id;await window.app.openBook(A)`); await until('S.reader?.here', '翻开');
    await js(`await S.reader.view.goTo(S.reader.toc[1].href)`); await z(600);
    console.log('书'); await js('await cmd.look()'); ok(await js(`const r=$$('#look .r').find(r=>r.textContent.startsWith('翻法'));return r.textContent==='翻法滑动覆盖掀页直接滚动'&&[...r.querySelectorAll('button')].every(b=>R(b).height<30&&R(b).right<=R('#look').right)`), '五种翻法，一行放得下'); await snap('t0-版式');
    for (const [t, n] of [['覆盖', 'cover'], ['掀页', 'curl']]) {
      await pick(t); const a = await js('return S.reader.here'); await js('window.W=S.reader.next();0'); await until(`$('canvas.turning')`, t + '盖上了'); await until(`S.reader.here!==${JSON.stringify(a)}`, '翻过去'); await z(n === 'curl' ? 190 : 110); await mid(`t1-${n}`); await js('await window.W'); ok(await js(`return !$('canvas.turning')`), t + '：翻过去，盖着的收走了');
      await js('await S.reader.prev()'); await z(150); ok(await js('return S.reader.here') === a, t + '：翻得回来');
      const c = await js(`S.reader.next();await new Promise(r=>setTimeout(r,260));S.reader.next();await new Promise(r=>setTimeout(r,1000));return [S.reader.here,!$('canvas.turning')]`); ok(c[0] !== a && c[1], t + '：连着翻不卡'); await js(`await S.reader.view.goTo(S.reader.toc[1].href)`); await z(300);
    }
    await pick('直接'); ok(await js(`const a=S.reader.here;await S.reader.next();return S.reader.here!==a&&!S.reader.view.renderer.hasAttribute('animated')`), '直接换'); await pick('滑动'); ok(await js(`return S.reader.view.renderer.hasAttribute('animated')`), '滑动还在');
    await js(`await S.reader.goFraction(1)`); await z(400); await pick('覆盖'); ok(await js(`const a=S.reader.here;await S.reader.next();return S.reader.here===a&&!$('canvas.turning')`), '翻到底了，不空翻');
    await pick('滚动'); ok(await js(`return S.set.flow==='scroll'`), '滚动');
    console.log('PDF'); await js(`await window.app.openBook(P)`); await until(`$('.page .ink canvas')`, '画出来'); await z(400); ok(await js(`return S.set.pturn==='scroll'&&!$('.pdf').classList.contains('flip')`), 'PDF 照旧是滚动');
    const whole = `const v=R('.pdf'),p=$$('.page').map(R).filter(r=>r.bottom>v.top+1&&r.top<v.bottom-1);return p.length+':'+p.every(r=>r.top>=52&&r.bottom<=v.bottom-50)`, page = () => js('return S.book.loc.page');
    await pick('滑动'); ok(await js(whole) === '1:true', '一屏正好一整页'); await snap('t2-一页'); await js('cmd.next()'); await z(900); ok(await page() === 1 && await js(whole) === '1:true', '翻到第二页，还是摆正的'); await js('cmd.next();0'); await z(60); await js('cmd.prev();0'); await z(900); ok(await page() === 1, '翻过去又翻回来');
    const wheel = `$('.pdf').dispatchEvent(new WheelEvent('wheel',{deltaY:60,bubbles:true,cancelable:true}));`; await js(`for(let i=0;i<8;i++){${wheel}}`); await z(900); ok(await page() === 2, '滑一下只翻一页');
    await pick('掀页'); await js('cmd.prev();0'); await until(`$('canvas.turning')`, '盖上了'); await z(260); await mid('t3-PDF 往前掀'); await until(`!$('canvas.turning')`, '收走'); ok(await page() === 1, 'PDF 也能掀');
    await pick('直接'); await js('await cmd.next()'); await z(200); ok(await page() === 2, '直接换'); await js('await cmd.next()'); await z(150); ok(await page() === 2, '末页不动');
    await pick('双页'); ok(await js(whole).then((s) => s.endsWith('true')), '双页也摆正'); await js(`await S.reader.goToc({loc:{page:1,y:.4}})`); await z(300); ok(await js(whole) === '2:true', '跳到右边那页，两页都整着'); await snap('t4-双页一翻'); await js('await cmd.next()'); await z(200); ok(await page() === 2, '一次翻两页');
    await pick('单页'); await js(`await S.reader.goToc({loc:{page:0,y:0}});setLook({size:30})`); await z(700); const y0 = await js(`return $('.pdf').scrollTop`); await js('await cmd.next()'); await z(500); ok(await page() === 0 && await js(`return $('.pdf').scrollTop`) > y0 + 60, '放大了先把这一页看完'); for (let i = 0; i < 4 && await page() === 0; i++) { await js('await cmd.next()'); await z(400); } ok(await page() === 1, '看完再翻');
    await js('setLook({size:19})'); await z(400); w.setContentSize(1240, 640); await z(700); ok(await js(whole) === '1:true', '窗口矮了，页面跟着缩'); w.setContentSize(1240, 800); await pick('滚动'); ok(await js(`return !$('.pdf').classList.contains('flip')`) && await page() === 1, '换回滚动，还在原来那页');
  } catch (e) { bad++; console.log('  ✗', e.message); await snap('出错').catch(() => {}); }
  const e2 = errors.filter((m) => !/Content Security|Refused|Autofill|hacked|Electron Security|ResizeObserver loop|Failed to load/i.test(m)); if (e2.length) { bad++; console.log('  ✗ 控制台', e2.slice(0, 5)); }
  console.log(bad ? `有 ${bad} 处不对` : '都对'); app.exit(bad ? 1 : 0);
});
