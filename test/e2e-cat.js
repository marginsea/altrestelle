// 跟着鼠标跑的两只猫：自己画的、小黑猫。静默，不连外网。用法：electron test/e2e-cat.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-cat-')), shots = process.argv[2];
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_SAVE_TO: dir, READER_GATE: 'http://127.0.0.1:1/' });
const { app, BrowserWindow } = require('electron'); let w, bad = 0;
globalThis.fetch = () => (console.log('  ✗ 想连外网'), bad++, Promise.reject(new Error('外网')));
require('../src/main'); const { makeBooks } = require('./books'), z = (t) => new Promise((r) => setTimeout(r, t));
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],{S,setLook,cmd}=window.app,V=()=>S.reader.view.renderer,D=()=>V().getContents()[0].doc,M=()=>[...V().heads,...V().feet].map(e=>e.textContent);${s}})()`);
const until = async (s, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await z(40)) { const v = await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); };
const snap = async (n) => { if (!shots) return; await z(500); fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
const errors = [];
app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 70000);
  try {
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1360, 900); w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    let cur = null; w.webContents.on('cursor-changed', (_e, type, image, scale, size, hot) => { cur = { type, size, hot }; });
    await until('window.app?.ready', '界面'); const b = makeBooks(dir);
    await js(`await window.app.addBooks(await window.api.add([${JSON.stringify(b.epub)}]));await window.app.openBook([...S.books.values()][0].id)`); await until('S.reader?.here', '翻开'); await z(300);
    const c = await js(`const r=$('#bar button').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`);
    await js(`setLook({leaf:true,font:'old'});await S.reader.view.goTo(S.reader.toc[1].href)`); await z(600);
    console.log('自己画的猫'); ok(await js(`await cmd.look();const t=$('#look').textContent;$('#look').hidden=true;return S.kitty.includes('坐')===t.includes('我的猫')`), '画了才出现在选项里'); const K = () => js(`const k=window.app.cat.kitty;return {s:k.state,x:Math.round(k.x),y:Math.round(k.y),d:k.d,slow:k.slow}`), mv = (x, y, o = {}) => w.webContents.sendInputEvent({ type: 'mouseMove', x, y, ...o });
    await js(`S.kitty=['坐'];setLook({cat:'mine'});const P=window.app.cat.kitty.pics;for(const k in P)delete P[k];for(const [n,f] of Object.entries({坐:'dot',走1:'dot-hand',走2:'dot',抬爪:'dot-hand',睡:'dot'})){const i=new Image;i.src='/ui/art/cat/'+f+'.png';await i.decode();P[n]=i}`); mv(300, 700); await z(100); ok(await js(`return document.documentElement.classList.contains('kit')&&D().documentElement.classList.contains('kit')&&!!$('canvas.kitty')&&getComputedStyle($('canvas.kitty')).pointerEvents==='none'`), '换上了，不挡点'); await z(700);
    mv(1250, 300); await z(180); const run = await K(); ok(run.s === 'run' && run.d === 1, '跑着追过来 ' + JSON.stringify(run)); await snap('k1-跑'); await z(1500); const sit = await K(); ok(['sit', 'eager'].includes(sit.s) && Math.abs(sit.x - 1250) < 60 && Math.abs(sit.y - 300) < 50, '到了就坐在旁边 ' + JSON.stringify(sit)); await snap('k2-坐');
    mv(Math.round(c[0]), Math.round(c[1])); await z(1500); ok((await K()).s === 'eager', '到按钮上抬爪'); ok(await js(`const k=window.app.cat.kitty;return k.pic()===k.pics['抬爪']&&(k.state='hold',k.pic()===k.pics['坐'])&&[...k.el.getContext('2d').getImageData(0,0,k.el.width,k.el.height).data].some(v=>v)`), '用对了图，没画的拿“坐”顶上'); await snap('k3-按钮');
    const px = await js(`const r=D().querySelector('p').getBoundingClientRect(),f=D().defaultView.frameElement.getBoundingClientRect();return [Math.round(innerWidth*.3),420]`); mv(...px); await z(900); ok(await js(`return window.app.cat.kitty.text`), '知道自己在正文上'); await js(`window.app.cat.kitty.moved-=5`); await z(4200); const foot = await K(); ok(foot.y > 850, '停在字上久了，自己走到页脚 ' + JSON.stringify(foot)); await js(`window.app.cat.kitty.moved-=12`); await z(900); ok((await K()).s === 'sleep', '在页脚睡下'); await snap('k4-页脚睡');
    mv(px[0] + 3, px[1]); await z(1200); ok(await js(`return window.app.cat.kitty.y<600`), '鼠标一动就回来');
    w.webContents.sendInputEvent({ type: 'mouseWheel', x: px[0], y: px[1], deltaX: 0, deltaY: -40 }); await z(120); ok((await K()).s === 'roll', '滚动时缩成球'); await z(900);
    await js(`await S.reader.next()`); for (let i = 0; i < 9; i++) { mv(1250 + (i % 2 ? 40 : -40), 300); await z(25); } await z(100); ok((await K()).s === 'dizzy', '晃晕了'); await snap('k5-晕'); await z(2300);
    await js(`cmd.go?.()`); await z(200); const inTop = await js(`return $('canvas.kitty').matches(':popover-open')`); ok(inTop, '弹窗开着也在最上面'); await js(`for(const d of $$('dialog[open]'))d.close()`);
    await js(`setLook({cat:false})`); await z(200); ok(await js(`const k=window.app.cat.mine;return !$('canvas.kitty')&&!k.raf&&!/kit/.test(document.documentElement.className+D().documentElement.className)`), '换回箭头，猫不再画');
    console.log('小黑猫'); mv(400, 500); await js(`setLook({cat:'purr'})`); await until(`$('.purr canvas')&&window.app.cat.kitty?.cat`, '载入'); mv(420, 500); await z(500);
    const pix = () => js(`const k=window.app.cat.kitty;k.draw();const b=k.board,c=new OffscreenCanvas(b.width,b.height),x=c.getContext('2d');x.drawImage(b,0,0);const d=x.getImageData(0,0,b.width,b.height).data;let n=0;for(let i=3;i<d.length;i+=4)n+=d[i]>200;return n`);
    ok(await pix() > 800, '画出来了'); await js(`$('#look').hidden=true`); mv(1240, 330); await z(160); ok(['run', 'walk'].includes((await K()).s), '追过去 ' + JSON.stringify(await K())); await snap('p1-追'); await z(1500); const p1 = await K(); ok(Math.hypot(p1.x - 1240, p1.y - 330) < 90, '停在点的旁边 ' + JSON.stringify(p1)); await snap('p2-停');
    w.webContents.sendInputEvent({ type: 'mouseDown', x: 1240, y: 330, button: 'left', clickCount: 1 }); await z(120); ok((await K()).s === 'left', '点一下就拍'); w.webContents.sendInputEvent({ type: 'mouseUp', x: 1240, y: 330, button: 'left', clickCount: 1 }); await snap('p3-拍'); await z(600);
    mv(...px); await z(700); await js(`window.app.cat.kitty.moved-=5`); await z(3400); const p2 = await K(); ok(p2.y > 800, '停在正文上久了，走到页脚 ' + JSON.stringify(p2)); await js(`window.app.cat.kitty.cat.handle('perform','sleep')`); await z(2200); ok((await K()).s === 'sleep' && (await K()).slow, '睡着了，画得也慢下来省电'); await snap('p4-睡');
    await js(`setLook({cat:false})`); await z(150); ok(await js(`return !$('.purr')&&!window.app.cat.purr.raf`), '换回箭头，猫不再画');
  } catch (e) { bad++; console.log('  ✗', e.message); await snap('出错').catch(() => {}); }
  const e2 = errors.filter((m) => !/Content Security|Autofill|hacked|Electron Security|ResizeObserver loop|Failed to load resource.*404/i.test(m)); if (e2.length) { bad++; console.log('  ✗ 控制台', e2.slice(0, 5)); }
  console.log(bad ? `有 ${bad} 处不对` : '都对'); app.exit(bad ? 1 : 0);
});
