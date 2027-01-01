// 静默端到端：不显示窗口，数据放临时目录。用法：electron test/e2e.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-e2e-')), shots = process.argv[2], PORT = 18000 + process.pid % 20000;
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_SAVE_TO: dir, READER_GATE: `http://127.0.0.1:${PORT}/` });
const { app, BrowserWindow, nativeImage } = require('electron');
let marks = [{ bookmarkId: 'm1', chapterUid: 1, range: '1-9', markText: '一句从微信读书取回来的话', createTime: 1766900000 }], auth = [];
http.createServer((q, r) => { let b = ''; q.on('data', (c) => { b += c; }).on('end', () => {
  const x = JSON.parse(b); auth.push(q.headers.authorization); r.setHeader('content-type', 'application/json');
  if (q.headers.authorization !== 'Bearer wrk-test') { r.statusCode = 401; return r.end('{}'); }
  r.end(JSON.stringify({ '/shelf/sync': { books: [{ bookId: '77', title: '会员书', author: '某人', readerLink: 'https://weread.qq.com/web/reader/x', readUpdateTime: 1 }] }, '/book/bookmarklist': { updated: marks, chapters: [{ chapterUid: 1, chapterIdx: 1, title: '第一章' }] }, '/review/list/mine': { reviews: [], hasMore: 0 }, '/book/getprogress': { book: { progress: 42 } } }[x.api_name] ?? { errcode: -1, errmsg: '没有这个接口' }));
}); }).listen(PORT, '127.0.0.1');
// 测试绝不连外网：主进程只许连本机
const real = globalThis.fetch; globalThis.fetch = (u, o) => new URL(u).hostname === '127.0.0.1' ? real(u, o) : (console.log('  ✗ 想连外网', new URL(u).hostname), bad++, Promise.reject(new Error('外网')));
require('../src/main');
const { makeBooks } = require('./books');
const z = (t) => new Promise((r) => setTimeout(r, t));
let w, bad = 0;
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],{S}=window.app;${s}})()`);
const until = async (s, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await z(40)) { const v = await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); };
const snap = async (n) => { if (!shots) return; await z(700); fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
// 在书页里选中一段字，并补上真实的抬手事件
const select = (word) => js(`const d=S.reader.view.renderer.getContents()[0].doc,t=d.createTreeWalker(d.body,4);let n;while(n=t.nextNode()){const i=n.data.indexOf(${JSON.stringify(word)});if(i>=0&&n.parentElement.localName==='p'){const r=d.createRange();r.setStart(n,i);r.setEnd(n,i+${word.length});const s=d.getSelection();s.removeAllRanges();s.addRange(r);d.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));return 1}}return 0`);
const click = (t, scope = 'body') => js(`const b=$$(${JSON.stringify(scope)}+' button').find(b=>b.textContent===${JSON.stringify(t)}&&b.offsetParent);if(!b)throw Error('没有按钮 ${t}');b.click()`);

app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 100000);
  try {
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1240, 840);
    const errors = []; w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    await until('window.app?.ready', '界面'); await snap('0-空书架');
    const b = makeBooks(dir), pw = new BrowserWindow({ show: false }); await pw.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(b.html));
    b.pdf = path.join(dir, '后园.pdf'); fs.writeFileSync(b.pdf, await pw.webContents.printToPDF({})); pw.destroy();
    const add = (f) => js(`await window.app.addBooks(await window.api.add(${JSON.stringify(f)}));return [...S.books.values()].map(b=>b.title+'/'+b.author)`);

    console.log('加书'); const names = await add([b.txt, b.pdf, b.epub]);
    ok(names.includes('野草/鲁迅'), '读出书名作者 ' + names); ok(await js(`const a=$$('#own .vol .cover').map(e=>e.style.getPropertyValue('--art'));return a.length===3&&new Set(a).size===3`), '三本书三张画'); ok(await js(`return $$('#own .vol').every(e=>e.offsetWidth<=210)`), '书少也不把封面拉大'); ok((await add([b.epub])).length === 3, '同一本不重复'); await snap('1-书架');
    const id = await js(`return [...S.books.values()].find(b=>b.ext==='epub').id`);

    console.log('EPUB'); await js(`await window.app.openBook('${id}')`); await until('S.reader?.here', '翻开'); await z(500);
    ok(!(await js('return window.hacked')), '书里的脚本没有跑');
    ok(await js(`const a=S.reader.view.getBoundingClientRect();return $('#read').classList.contains('bare')&&Math.abs(a.left+a.right-innerWidth)<3`), '还没有摘录时正文居中');
    ok(await select('不生乔木，只生野草'), '选中'); await until('!$("#pop").hidden', '弹条'); await js('S.reader.view.renderer.render()'); await z(300); ok(await js('return !$("#pop").hidden&&!!S.sel'), '重新排版不会收走弹条'); await snap('2-选中');
    await click('划线', '#pop'); await until('$$("#rail .slip").length===1', '页边卡片'); await z(400);
    const pos = await js(`const d=S.reader.view.renderer.getContents()[0].doc,p=[...d.querySelectorAll('p')].find(p=>p.textContent.includes('只生野草'));return Math.abs($('#rail .slip').getBoundingClientRect().top-p.getBoundingClientRect().top)`);
    ok(pos < 90, '卡片落在那一行旁边，差 ' + Math.round(pos));
    await select('我将大笑，我将歌唱'); await until('!$("#pop").hidden', '弹条'); await click('写想法', '#pop'); await until('$$("#rail .slip").length===2', '第二张');
    ok(await js('return document.activeElement.tagName==="TEXTAREA"'), '光标在批注里');
    await js(`const t=document.activeElement;t.value='读到这里停了一下';t.dispatchEvent(new Event('input',{bubbles:true}))`); await z(900);
    ok(await js(`return [...S.ex.values()].some(x=>x.note==='读到这里停了一下')`), '批注自动存下'); await snap('3-页边');
    ok(await js(`const k=$('#rail .card'),id=k.closest('.slip').dataset.id,on=()=>!![...S.reader.marks.values()].find(x=>x.id===id).lit;k.onmouseenter();const a=on();k.onmouseleave();return a&&!on()`), '指着页边的卡片，书里那句跟着亮，移开就灭');
    const before = await js('return S.reader.here'); await js('window.app.cmd.next()'); await until(`S.reader.here!==${JSON.stringify(before)}`, '翻页'); await z(500); await snap('4-下一章');
    ok(await js('return $("#rail").children.length===0'), '翻走后页边清空'); await js('await window.app.cmd.bookmark()'); ok(await js('return $("#ribbon").getAttribute("aria-pressed")==="true"'), '书签');
    await js('window.app.setLook({size:24})'); await z(500); ok(await js('return $("#ribbon").getAttribute("aria-pressed")==="true"'), '换了字号书签还在'); await js('window.app.setLook({size:19})'); await z(500);
    await js(`window.app.drawer('find');$('#q').value='枣树';$('#findForm').requestSubmit()`); await until('$$("#list button").length>=30', '全文找'); ok(true, '全文找到'); await z(500); ok(await js(`const c=S.reader.view.renderer.getContents()[0].doc,f=c.defaultView.frameElement.getBoundingClientRect(),xs=[...c.querySelectorAll('p,h1,h2')].flatMap(p=>[...p.getClientRects()]).map(r=>r.left+f.x).filter(x=>x>=0&&x<innerWidth);return Math.min(...xs)>=$('#drawer').getBoundingClientRect().right`), '查找时侧栏不盖住正文'); await snap('5-找');
    await js('window.app.cmd.closeDrawer();window.app.drawer("toc")'); ok(await js('return $$("#list button").length===3&&$("#list .now")?.textContent==="秋夜"'), '目录标出当前章'); await js('window.app.cmd.closeDrawer()');
    await js(`window.app.setLook({paper:'night',font:'kai',size:22});window.app.cmd.look()`); await z(500); { const i = await w.webContents.capturePage({ x: 30, y: 400, width: 4, height: 4 }); ok(i.toBitmap()[0] < 60, '夜色下书页是暗的'); } await snap('6-夜');
    await js(`window.app.cmd.look();window.app.setLook({flow:'scroll'})`); await z(300); ok(await js('return S.reader.view.renderer.scrolled'), '滚动'); await js(`window.app.setLook({flow:'page',paper:'white',font:'song',size:19})`); await z(300);
    const at = await js('return S.reader.here'); await js('window.app.goShelf()'); await js(`await window.app.openBook('${id}')`); await until('S.reader?.here', '再翻开'); await z(300);
    ok((await js('return S.book.chapter')) === '秋夜', '回到上次的地方'); void at;

    console.log('TXT'); await js(`await window.app.openBook([...S.books.values()].find(b=>b.ext==='txt').id)`); await until('S.reader?.here', '翻开'); await z(300);
    ok(await js(`return S.reader.view.renderer.getContents()[0].doc.body.textContent.includes('两株树')`), '国标码没有乱码'); ok(await js('return S.reader.toc.length===2'), '分出两章');

    console.log('PDF'); await js(`await window.app.openBook([...S.books.values()].find(b=>b.ext==='pdf').id)`); await until('S.reader?.pages?.[0].state?.ready', '画出第一页');
    await js(`const l=$('.textLayer'),r=document.createRange(),t=document.createTreeWalker(l,4);let n,a;while(n=t.nextNode()){if(n.data.includes('委弃')){r.setStart(n,n.data.indexOf('委弃'));a=n;break}}r.setEnd(a,a.data.length);getSelection().removeAllRanges();getSelection().addRange(r);$('.pdf').dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))`);
    await until('!$("#pop").hidden', 'PDF 弹条'); await click('划线', '#pop'); await until('$$("#rail .slip").length===1&&$$(".marks i").length>0', 'PDF 画线和卡片'); ok(true, 'PDF 选字成卡：' + await js('return $("#rail q").textContent')); await snap('7-PDF');
    const pid = await js('return S.book.id');
    await js(`S.reader.goFraction(.24)`); await until('S.reader.pages[0].state?.ready&&S.reader.pages[1].state?.ready', '前两页都画好'); await z(300); // 滚动停稳再选字：翻动会把弹条收走，这是对的
    await js(`const [a,b]=$$('.textLayer'),r=document.createRange(),texts=l=>{const w=document.createTreeWalker(l,4),o=[];let n;while(n=w.nextNode())if(n.data.trim())o.push(n);return o},x=texts(a).at(-1),y=texts(b)[0];r.setStart(x,0);r.setEnd(y,y.data.length);getSelection().removeAllRanges();getSelection().addRange(r);$('.pdf').dispatchEvent(new PointerEvent('pointerup',{bubbles:true}))`);
    await until('!$("#pop").hidden', '跨页弹条'); await click('划线', '#pop'); await z(500);
    ok(await js(`const m=$$('.page').slice(0,2).map(p=>p.querySelectorAll('.marks i').length);return m[0]>0&&m[1]>0`), 'PDF 跨页两边都画线'); await snap('7b-跨页');
    { const at = await js(`const r=$$('.page')[1].querySelector('.marks i').getBoundingClientRect();return [Math.round(r.x+Math.min(20,r.width/2)),Math.round(r.y+r.height/2)]`); for (const type of ['mouseMove', 'mouseDown', 'mouseUp']) w.webContents.sendInputEvent({ type, x: at[0], y: at[1], button: 'left', clickCount: 1 }); await z(400); ok(await js(`return !$('#pop').hidden&&$$('#pop button').some(b=>/^删/.test(b.textContent))`), 'PDF 里真鼠标点划线，也有删掉'); await snap('7c-PDF点划线'); await js(`$('#pop').hidden=true`); }
    { const x = await js(`const x=[...S.ex.values()].find(x=>x.loc?.to);const g=await window.api.dropExcerpt(x.id);S.ex.delete(x.id);S.reader.unmark(x);return $$('.page')[1].querySelectorAll('.marks i').length`); ok(x === 0, '删掉后两边的线都没了'); } await js('S.reader.goFraction(1)'); await z(700); ok(await js('return $("#percent").textContent==="100"'), 'PDF 进度'); 

    console.log('卡片墙'); await js('window.app.openCards()'); ok(await js('return $$("#wall .slip").length===3'), '三张都在'); await snap('8-卡片墙');
    await js(`const x=[...S.ex.values()].find(x=>x.bookId==='${pid}');[...$$('#wall .slip')].find(e=>e.dataset.id===x.id).querySelectorAll('.tools button').forEach(b=>b.textContent==='更多'&&b.click());$$('#pop button').find(b=>b.textContent==='回到书里').click()`); await until(`S.at==='read'&&S.reader?.fraction<.6&&$$('#rail .slip').length===1`, '从卡片回到 PDF 原文'); ok(true, '点卡片回到原文');
    const xs = await js('return [...S.ex.values()].map(x=>x.id)'); const saved = await js(`return [await window.api.saveCard('${xs[0]}'),await window.api.saveCard('${xs[0]}',true),await window.api.exportMd(${JSON.stringify(xs)})]`);
    ok(fs.statSync(saved[0]).size > 20000 && saved[1] === 'copied' && nativeImage.createFromPath(saved[0]).getSize().width === 1080, '存图，宽 1080'); if (shots) fs.copyFileSync(saved[0], path.join(shots, '9-存图.png'));
    ok(fs.readFileSync(saved[2], 'utf8').includes('读到这里停了一下'), '导出文字带批注');
    await js('window.app.openCards()'); await click('删掉', '#wall'); await until('$$("#wall .slip").length===2', '撕'); await click('撤销', '#toast'); await until('$$("#wall .slip").length===3', '撤销'); ok(true, '撕掉能撤销');

    console.log('一处找到'); const type = (t) => js(`const i=$('#go input');i.value=${JSON.stringify(t)};i.dispatchEvent(new Event('input'))`), key = (k) => js(`$('#go input').dispatchEvent(new KeyboardEvent('keydown',{key:'${k}',bubbles:true,cancelable:true}))`);
    await js('window.app.goShelf();window.app.cmd.go()'); ok(await js(`return $('#go').open&&[...$$('.found h3')].map(e=>e.textContent).join()==='接着读,今天重看,做什么'`), '不打字也有用：接着读、今天重看、做什么'); await snap('g0-一处找到');
    await type('坦然不存在的字'); ok(await js(`return !$('.found button')&&$('.found').textContent==='没有找到'`), '找不到直说');
    await type('停了一下'); ok(await js(`return $$('.found button').length===1&&$('.found mark').textContent==='停了一下'`), '批注里的字也找得到'); await snap('g1-找句子'); await key('Enter'); await until(`S.at==='cards'&&!$('#big').hidden`, '展开那张'); ok(true, '回车就展开那张卡片');
    await js('window.app.cmd.go()'); await type('卡片'); await key('ArrowDown'); ok(await js(`return [...$$('.found button')].findIndex(e=>e.classList.contains('on'))===1`), '上下键能挑'); await type('夜'); await js(`[...$$('.found button')].find(b=>b.textContent.startsWith('换'))?.click()`); await z(100); ok(await js(`return ['night','white'].includes(S.set.paper)&&!$('#go').open`), '能直接做事'); await js(`window.app.setLook({paper:'white'})`);
    await js('window.app.cmd.go()'); await type('野草'); await key('Enter'); await until(`S.at==='read'&&S.reader?.here&&S.book.title==='野草'`, '打开书'); ok(true, '回车就翻开那本书');
    console.log('自己的书计时'); await js('for(let i=0;i<8;i++)await window.app.beat(true);window.app.goShelf()'); await js('await window.app.openYear()'); await until(`$('.poster.year')`, '日历');
    ok(await js(`return $$('.days .some').length===1&&$('.about h1').textContent==='2 分钟'&&$('.about dl').textContent.includes('野草')`), '没连微信读书也有日历，自己的书算进去'); await snap('g2-自己的日历');
    { const id = await js(`return [...S.books.values()].find(b=>b.title==='野草').id`); await js(`await window.api.glassBook('${id}',{finished:true});await window.app.openYear(undefined,null,${new Date(Date.now() + 288e5).getUTCMonth() + 1})`); await until(`$('.poster.month')`, '月历'); ok(await js(`return $$('.month .days .some').length===1&&$('.poster .reads').textContent.includes('野草')&&$$('.about .vol').length===1`), '自己的书进月历，读完的也在'); await snap('g3-自己的月历');
      await js(`$('.about .vol').click()`); await until(`$('.poster.done')`, '自己的书的纪念页'); ok(await js(`return $('.poster').textContent.includes('一共 2 分钟')`), '自己的书也有纪念页'); await snap('g4-自己的纪念页'); await js(`await window.api.glassBook('${id}',{finished:false});window.app.goShelf();await window.app.openYear(undefined,null,null)`); await until(`$('.poster.year')`, '回到一年'); } await js('window.app.goShelf()');

    console.log('从访达打开'); app.emit('open-file', { preventDefault() {} }, b.txt); await until(`S.at==='read'&&S.book?.ext==='txt'&&S.reader?.here`, '双击的书直接翻开'); ok(true, '双击的书直接翻开');
    console.log('坏书'); await add([b.bad]); await js(`await window.app.openBook([...S.books.values()].find(b=>b.title==='坏书').id)`); ok(await js('return S.at==="shelf"&&$("#toast").textContent.includes("打不开")'), '坏文件说清楚，回书架');

    console.log('微信读书（假接口）'); ok((await js(`return window.api.wrShelf().catch(e=>e.message)`)).includes('密钥'), '没密钥先说');
    await js(`await window.api.wrSetKey('wrk-wrong')`); ok((await js(`return window.api.wrShelf().catch(e=>e.message)`)).includes('过期'), '密钥错了说清楚');
    await js(`await window.api.wrSetKey('wrk-test');await window.api.wrShelf();await window.api.wrMarks('wr77')`);
    ok(await js(`const s=await window.api.state();return s.settings.wrKey===undefined&&s.settings.hasKey&&s.books.find(b=>b.id==='wr77').fraction===.42&&s.excerpts.some(x=>x.quote.includes('取回来的话'))`), '书架、进度、划线取回，密钥不进界面');
    app.emit('before-quit'); ok(!fs.readFileSync(path.join(dir, 'home/library/library.json'), 'utf8').includes('wrk-test'), '密钥没有明文存盘');
    ok(!errors.filter((e) => !/Content Security Policy|blocked|Refused|ERR_|Failed to load|not supported/i.test(e)).length, '没有意外报错 ' + errors.filter((e) => !/Content Security Policy|Refused|not supported/i.test(e)).slice(0, 3).join(' | ').slice(0, 400));
  } catch (e) { bad++; console.log('  ✗', e.message, await js(`return JSON.stringify({at:S.at,ex:S.ex.size,sel:!!S.sel,slips:$$('#rail .slip').length,marks:$$('.marks i').length,pages:S.reader?.pages?.slice(0,3).map(p=>[!!p.state,!!p.state?.ready,!!p.near]),top:S.reader?.box?.scrollTop,loc:[...S.ex.values()].at(-1)?.loc,toast:$('#toast').textContent})`).catch(() => '')); await snap('出错'); }
  if (!process.env.READER_KEEP) try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch { /* 还有文件在写，临时文件夹留给系统清 */ }
  console.log(bad ? `${bad} 处不对` : '全部通过'); app.exit(bad ? 1 : 0);
});
