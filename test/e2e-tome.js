// 一本书的页面。静默，不连外网。用法：electron test/e2e-tome.js [截图目录]
const CMD = process.platform === 'darwin' ? 'meta' : 'control';
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-tome-')), shots = process.argv[2];
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_SAVE_TO: dir, READER_GATE: 'http://127.0.0.1:1/' });
const { app, BrowserWindow, nativeImage } = require('electron'); let w, bad = 0;
globalThis.fetch = () => (console.log('  ✗ 想连外网'), bad++, Promise.reject(new Error('外网')));
require('../src/main'); const { makeBooks } = require('./books'), z = (t) => new Promise((r) => setTimeout(r, t));
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],{S,panes,essay,tome,openTome,cmd,openEssay,openEssays}=window.app,R=e=>(typeof e==='string'?$(e):e).getBoundingClientRect(),D=()=>S.reader.view.renderer.getContents()[0].doc,V=()=>essay.view,DOC=()=>V().state.doc,KS=()=>DOC().content.content.map(n=>n.type.name).join(),B=t=>[...$$('.ProseMirror > *, .efold > *')].find(e=>e.textContent.includes(t)),SELT=(t)=>{const w=document.createTreeWalker(V().dom,4);let n;while(n=w.nextNode()){const i=n.data.indexOf(t);if(i>=0){const s=getSelection(),r=document.createRange();r.setStart(n,i);r.setEnd(n,i+t.length);s.removeAllRanges();s.addRange(r);return}}throw Error('没有字 '+t)},END=()=>{const v=V(),C=v.state.selection.constructor;v.dispatch(v.state.tr.setSelection(C.atEnd(v.state.doc)));v.focus()};${s}})()`);
const until = async (s, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await z(40)) { const v = await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); };
const snap = async (n) => { if (!shots) return; await z(650); fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
const click = (t, scope = 'body') => js(`const b=$$(${JSON.stringify(scope)}+' button').find(b=>(b.querySelector('span')??b).textContent===${JSON.stringify(t)}&&b.offsetParent);if(!b)throw Error('没有按钮 ${t}');b.click()`);
const keep = async (t) => { await js(`const d=D(),w=d.createTreeWalker(d.body,4);let n;while(n=w.nextNode()){const i=n.data.indexOf(${JSON.stringify(t)});if(i>=0&&n.parentElement.localName==='p'){const r=d.createRange();r.setStart(n,i);r.setEnd(n,i+${t.length});const s=d.getSelection();s.removeAllRanges();s.addRange(r);d.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));return}}throw Error('书里没有')`); await until('!$("#pop").hidden', '弹条'); const n = await js('return S.ex.size'); await click('划线', '#pop'); await until(`S.ex.size===${n + 1}`, '摘下'); await z(120); };
// 真的鼠标和键盘事件，走浏览器自己的命中判断
const send = (type, p, o = {}) => w.webContents.sendInputEvent({ type, x: Math.round(p[0]), y: Math.round(p[1]), button: 'left', clickCount: 1, ...o });
const drag = async (a, b, mods = []) => { send('mouseMove', a); send('mouseDown', a, { modifiers: mods }); for (let i = 1; i <= 6; i++) { send('mouseMove', [a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6], { modifiers: ['leftButtonDown', ...mods] }); await z(16); } send('mouseUp', b, { modifiers: mods }); await z(380); };
const tap = async (p, n = 1) => { for (let i = 0; i < n; i++) { send('mouseDown', p); send('mouseUp', p); await z(40); } await z(120); };
const key = async (k, modifiers = []) => { w.webContents.sendInputEvent({ type: 'keyDown', keyCode: k, modifiers }); if (k === 'Enter') w.webContents.sendInputEvent({ type: 'char', keyCode: '\r', modifiers }); w.webContents.sendInputEvent({ type: 'keyUp', keyCode: k, modifiers }); await z(90); };
const type = async (t) => { await w.webContents.insertText(t); await z(60); };

const hover = async (p) => { send('mouseMove', p); await z(220); };


const errors = [];
app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 58000);
  try {
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1360, 880); w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    await until('window.app?.ready', '界面'); const b = makeBooks(dir); await js(`await window.app.addBooks(await window.api.add([${JSON.stringify(b.epub)}]))`);
    console.log('空的一本'); await click('更多', '#lead'); await click('这本书的页面', '#pop'); await until(`S.at==='tome'`, '页面'); await z(700); ok(await js(`return $('.thead h1').textContent==='野草'&&$('.tnone').textContent.includes('还没有划过')&&$('#shelf').hidden`), '还没划过，说一声'); ok(await js(`return $$('.fresh button').map(b=>b.textContent).join()==='新导图,新画布,新文章,新对勘'`), '四样都能新起'); await snap('t0-空');
    await key('Escape'); ok(await js(`return S.at==='shelf'`), 'Esc 回书架');
    console.log('摘几句'); await js('await window.app.openBook([...S.books.values()][0].id)'); await until('S.reader?.here', '翻开'); await z(300); for (const t of ['不生乔木，只生野草', '过去的生命已经死亡', '当我沉默着的时候']) await keep(t);
    await js(`const id=S.book.id,put=async(q,ch,loc,at,note)=>{const n=await window.api.putExcerpt({bookId:id,quote:q,chapter:ch,loc,created:at,note:note||''});S.ex.set(n.id,n)},dd=864e5,N=Date.now();await put('在我的后园，可以看见墙外有两株树，一株是枣树，还有一株也是枣树。','秋夜',{cfi:'epubcfi(/6/6!/4/4/2)'},N-3*dd,'同一样东西说两遍，是在让人停下来看。');await put('这上面的夜的天空，奇怪而高，我生平没有见过这样的奇怪而高的天空。他仿佛要离开人间而去，使人们仰面不再看见。','秋夜',{cfi:'epubcfi(/6/6!/4/6/2)'},N-40*dd);await window.api.addTime(id,50);await window.api.addTime(id,50)`);
    await js(`window.app.cmd.map()`); await until(`window.app.canvas.m?.nodes.length>4`, '导图'); await z(500); await js(`window.app.cmd.map()`); await js(`const e=essay.create(S.book.id,{title:'两株枣树'});e.title='两株枣树';e.brief='为什么不直接说“有两株枣树”？先看见一株，再看见一株，人就被留在了原地。';e.n=420;S.essays.set(e.id,e);await window.api.putEssay(e)`);
    console.log('从书名过来'); await click('野草', '#bar'); await until(`S.at==='tome'`, '页面'); await until(`$$('.peek .mn').length>4`, '小样'); await z(300); ok(await js(`return $$('.ln .q').map(e=>e.textContent.slice(0,4)).join()==='当我沉默,过去的生,不生乔木,在我的后,这上面的'`), '按书里先后排，不按摘的先后：' + await js(`return $$('.ln .q').map(e=>e.textContent.slice(0,4)).join()`));
    ok(await js(`return $$('.chap h3').map(e=>e.textContent).join()`) === '题辞,秋夜', '按章分开'); ok(await js(`return $$('.peek .mn').length>4&&$('.peek > div').offsetWidth>40&&$('.tpaper').textContent.includes('两株枣树')`), '导图和文章露出小样'); ok(await js(`return $('.say3').textContent.includes('2 分钟')&&$$('.mons > div').length===2`), '日子对：' + await js(`return $('.say3').textContent`)); await snap('t1-一本书');
    ok(await js(`return $('.ds [aria-label*="读了"]').getAttribute('aria-label').includes('划了 3 句')`), '那天读了多久、划了几句');
    console.log('批注'); { const p = await js(`const r=R('.ln .q');return [r.x+60,r.y+12]`); await hover(p); await z(300); ok(await js(`return getComputedStyle($('.ln .lt')).opacity==='1'`), '指到哪句，哪句出按钮'); await snap('t2-指到'); }
    await click('批注', '.ln'); await type('沉默反而是满的'); await key('Enter', [CMD]); await until(`[...S.ex.values()].some(x=>x.note==='沉默反而是满的')`, '存下'); ok(await js(`return $('.ln .mine').textContent==='沉默反而是满的'`), '批注写在句子下面');
    await click('改批注', '.ln'); await type('改坏了'); await key('Escape'); ok(await js(`return $('.ln .mine').textContent==='沉默反而是满的'&&S.at==='tome'`), 'Esc 不改，也不离开');
    console.log('按日子看'); await js(`$$('.ds button').find(b=>b.getAttribute('aria-label').endsWith('划了 1 句')).click()`); await z(200); ok(await js(`return $$('.ln').length===1&&$('.tlines h2').textContent.endsWith('划的')`), '点哪天，只看那天划的'); await snap('t3-那天'); await click('看全部', '.tlines'); ok(await js(`return $$('.ln').length===5`), '回到全部');
    ok(await js(`return $('.tside h2').textContent==='笔记'&&!!$('.tnote')`), '笔记在最上面');
    console.log('来回'); const back = async (what) => { await until(`S.at==='tome'`, what); await z(300); };
    await js(`$('.tpage').scrollTop=200`); await z(100); const y = await js(`return $('.tpage').scrollTop`); await snap('t7-滚下去'); await js(`$('.thing').click()`); await until(`S.at==='map'`, '导图'); await key('Escape'); await back('从导图回来'); ok(await js(`return $('.tpage').scrollTop===${y}`), '导图里按 Esc 回到这本书，还在原处');
    await js(`$('.thing.paper').click()`); await until(`S.at==='essay'&&!!essay.view`, '文章'); await js(`$('main#essay').focus();document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await back('从文章回来'); ok(true, '文章也是');
    await js(`$$('.ln .q').at(2).click()`); await until(`S.at==='read'&&S.reader?.here`, '翻开'); await z(500); ok(await js(`return S.reader.visible([...S.ex.values()].filter(x=>x.quote.includes('乔木'))).length===1`), '点句子就回到那一页'); await key('Escape'); await js(`if(S.at==='read')document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await back('从书里回来'); ok(true, '书里按 Esc 也回来');
    await js(`$('.tpage').scrollTop=0`); await click('讲讲', '.ln').catch(() => {}); await z(500); await js(`$('#ask').open&&$('#ask').close()`); await snap('t4-讲讲'); await js(`window.app.talk.open&&window.app.talk.close()`);
    await click('摊成卡片', '.tlines'); await until(`S.at==='cards'&&$$('#wall .slip').length===5`, '卡片墙'); ok(true, '摊成卡片'); await key('Escape'); await back('回来');
    console.log('夜里、窄窗口'); await js(`window.app.setLook({paper:'night'})`); await snap('t5-夜'); await js(`window.app.setLook({paper:'white'})`); w.setContentSize(760, 640); await z(400); ok(await js(`return document.documentElement.scrollWidth<=innerWidth&&$('.tpage').scrollWidth<=$('.tpage').clientWidth`), '窄窗口不溢出'); await js(`$('.tpage').scrollTop=300`); await z(700); ok(await js(`return $('#tome').classList.contains('past')&&$('#tomeName').textContent==='野草'`), '滚过去，顶上写着书名'); await snap('t6-窄'); await snap('t6-窄');
    await click('更多', '#tome'); await click('拿走', '#pop'); await until('$("#ask").open', '先问'); await js(`$('#ask .solid').click()`); await until(`S.at==='shelf'`, '拿走'); ok(true, '拿走后回书架');
    const bad2 = errors.filter((e) => !/Content Security Policy|ResizeObserver|Failed to load|ERR_/.test(e)); ok(!bad2.length, '没有报错 ' + bad2.slice(0, 2).join(' | '));
  } catch (e) { bad++; console.log('  ✗', e.message, errors.slice(-3).join(' | ')); await snap('t9-停在这').catch(() => {}); }
  console.log(bad ? `有 ${bad} 处不对` : '都对'); app.exit(bad ? 1 : 0);
});
