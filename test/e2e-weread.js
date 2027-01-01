// 微信读书书架，静默，全用假接口，不连外网。用法：electron test/e2e-weread.js [截图目录] [真书名和封面.json]
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-wr-')), shots = process.argv[2], demo = process.argv[3] && JSON.parse(fs.readFileSync(process.argv[3]));
const PORT = 18000 + process.pid % 20000, GATE = `http://127.0.0.1:${PORT}/`;
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_GATE: GATE });
const { app, BrowserWindow, session, nativeImage } = require('electron');
const plate = (w, h) => nativeImage.createFromBitmap(Buffer.alloc(w * h * 4, 170), { width: w, height: h }).toPNG(); // 方的和矮的封面
const art = fs.readdirSync(path.join(__dirname, '../ui/art')).filter((f) => f.endsWith('.webp')).map((f) => fs.readFileSync(path.join(__dirname, '../ui/art', f)));
const day = 86400, now = Math.floor(Date.now() / 1000), cates = ['文学-现代小说', '历史-中国史', '哲学宗教-西方哲学', '艺术-绘画', '计算机-编程'];
const books = Array.from({ length: 320 }, (_, i) => ({
  bookId: String(1000 + i), title: demo?.[i]?.title ?? `第${i}本书${i % 3 ? '' : '，书名特别长长到要折成两行才放得下'}`, author: demo?.[i]?.author ?? `作者${i % 7}`, cover: i === 3 ? '' : i === 4 ? GATE + 'c/404' : i === 5 ? 'https://evil.example/x.jpg' : demo?.[i]?.cover ?? `${GATE}c/${i}`,
  category: cates[i % 5], readerLink: `https://weread.qq.com/web/reader/b${i}`, readUpdateTime: i < 200 ? now - i * 6 * day : 0, updateTime: now, finishReading: i < 200 && i % 4 === 2 ? 1 : 0, isTop: i === 7 ? 1 : 0,
}));
const albums = [1, 2].map((i) => ({ albumInfo: { albumId: 'a' + i, name: `有声书${i}`, authorName: '演播', cover: `${GATE}c/${i}`, trackCount: 40 + i }, albumInfoExtra: { lectureReadUpdateTime: now - i * day } }));
let covers = 0, shelfCalls = 0, leaked = 0, list = books;
http.createServer((q, r) => {
  if (q.url.startsWith('/c/')) { covers++; if (q.headers.authorization || q.headers.cookie) leaked++; const n = +q.url.slice(3); if (q.url.endsWith('404')) { r.statusCode = 404; return r.end(); } return setTimeout(() => r.end(n === 8 ? plate(300, 300) : n === 9 ? plate(300, 390) : art[n % art.length]), 15); }
  let b = ''; q.on('data', (c) => { b += c; }).on('end', () => { const x = JSON.parse(b); if (x.api_name === '/shelf/sync') shelfCalls++; r.setHeader('content-type', 'application/json');
    r.end(JSON.stringify({ '/shelf/sync': { books: list, albums, mp: { x: 1 } }, '/book/bookmarklist': { updated: [{ bookmarkId: 'm' + x.bookId, chapterUid: 1, range: '1-9', markText: '一句从微信读书取回来的话', createTime: now }], chapters: [] }, '/review/list/mine': { reviews: [], hasMore: 0 }, '/book/getprogress': { book: { progress: 42 } } }[x.api_name] ?? { errcode: -1 })); });
}).listen(PORT, '127.0.0.1');
// 测试绝不连外网：主进程只许连本机
const real = globalThis.fetch; globalThis.fetch = (u, o) => new URL(u).hostname === '127.0.0.1' ? real(u, o) : (console.log('  ✗ 想连外网', new URL(u).hostname), bad++, Promise.reject(new Error('外网')));
require('../src/main');
const z = (t) => new Promise((r) => setTimeout(r, t));
let w, bad = 0;
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],{S}=window.app;${s}})()`);
const until = async (s, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await z(40)) { const v = await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); };
const snap = async (n) => { if (!shots) return; await z(demo ? 2500 : 600); fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
const click = (t, scope = 'body') => js(`const b=$$(${JSON.stringify(scope)}+' button').find(b=>b.textContent.startsWith(${JSON.stringify(t)})&&b.offsetParent);if(!b)throw Error('没有按钮 ${t}');b.click()`);

app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 60000);
  const asked = []; session.fromPartition('persist:weread').webRequest.onBeforeRequest((d, cb) => { asked.push(d.url); cb({ cancel: true }); });
  try {
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1240, 840);
    const errors = []; w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    await until('window.app?.ready', '界面');
    ok(await js(`return $('#stack').hidden&&!$('#wrLink').hidden`), '没连的时候只有自己的书，旁边能连'); await snap('w0-没连');
    await js('window.app.cmd.wrKey()'); await until('$("#ask").open', '对话框'); await js(`$('#ask input').value='wrk-test';$('#ask form').requestSubmit($('#ask .solid'))`);
    await until(`$$('.vol').length>=90`, '书架');
    ok(await js(`return $$('#states button').map(b=>b.textContent).join()`) === '全部 322,在读 11,翻过 139,没翻开 120,读完 50,有声书 2', '各类数目对：' + await js(`return $$('#states button').map(b=>b.textContent).join()`));
    const heads = await js(`return $$('#covers h2').map(h=>h.firstChild.data)`), years = heads.filter((h) => /^\d/.test(h));
    ok(heads[0] === '置顶' && years.length && years.every((y, i) => !i || +y < +years[i - 1]), '置顶在前，年份往回排 ' + heads);
    await until(`$$('.vol .cover.in').length>=12`, '封面'); await z(400);
    ok(covers < 200, `封面只取快要看见的，取了 ${covers} 张`); ok(!leaked, '取封面不带密钥'); await until(`$('#lead .num')?.textContent==='42percent'`, '进度'); ok(true, '进度取回'); { const v = await js(`const r=$$('.vol')[3].getBoundingClientRect();return [r.x+50,r.y+60]`); w.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(v[0]), y: Math.round(v[1]) }); await z(500); } await snap('w1-书架'); { const p=await js(`const r=$('#split').getBoundingClientRect();return [r.x,r.y+300]`),m=(type,x)=>w.webContents.sendInputEvent({type,x:Math.round(x),y:Math.round(p[1]),button:'left',buttons:1,clickCount:1,modifiers:['leftButtonDown']}); m('mouseDown',p[0]); for(let i=1;i<9;i++){m('mouseMove',p[0]+i*15);await z(16);} m('mouseUp',p[0]+120); await z(200); ok(await js(`return Math.abs($('#split').getBoundingClientRect().x-${p[0]}-120)<4&&S.set.half>0`),'中间的线能拖'); await js(`$('#split').ondblclick()`); ok(await js(`return Math.abs($('#split').getBoundingClientRect().x-${p[0]})<2`),'双击还原'); }
    ok(await js(`const e=id=>$('.vol[data-id="'+id+'"] .cover');return ['wr1003','wr1004','wr1005'].every(i=>!e(i).classList.contains('in')&&getComputedStyle(e(i).querySelector('b')).visibility==='visible')`), '没封面、坏封面、外站封面都换成画');
    ok(await js(`const c=id=>$('.vol[data-id='+id+'] .cover').getBoundingClientRect(),s=c('wr1008'),t=c('wr1009'),b=e=>$('.vol[data-id='+e+'] .stand').getBoundingClientRect().bottom;return Math.abs(s.width/s.height-1)<.02&&Math.abs(t.width/t.height-300/390)<.02&&Math.abs(s.bottom-b('wr1008'))<1&&Math.abs(t.bottom-b('wr1009'))<1`), '方的矮的封面按原样摆，底边站齐');
    ok(await js(`return $('#right').scrollWidth<=$('#right').clientWidth&&$('#covers').scrollWidth<=$('#covers').clientWidth`), '没有横向溢出'); ok(await js(`return $('#lead').offsetHeight===innerHeight&&$('#lead .solid').getBoundingClientRect().bottom<innerHeight`), '左页不被书撑高');
    for (let i = 0; i < 12 && await js(`return $$('.vol').length`) < 322; i++) { await js(`$('#covers').scrollTop=1e6`); await z(150); } ok(await js(`return $$('.vol').length`) === 322, '滚到底，一本不少'); await snap('w2-没翻开');
    await click('读完', '#states'); ok(await js(`return $$('.vol').length===50&&$$('.vol small').length===50`), '只看读完'); await click('全部', '#states');
    await js(`$('#cate').value='艺术';$('#cate').dispatchEvent(new Event('change'))`); ok(await js(`return S.cate==='艺术'&&$$('.vol').length===64`), '按分类看'); await js(`$('#cate').value='';$('#cate').dispatchEvent(new Event('change'))`);
    await js(`$('#seek').value='有声书2';$('#seek').dispatchEvent(new Event('input'))`); ok(await js(`return $$('.vol').length===1&&$('#lead').textContent.includes('手机')&&!$('#lead .solid')`), '找得到，有声书说明去哪听'); await snap('w3-有声书'); await js(`$('#seek').value='';$('#seek').dispatchEvent(new Event('input'))`);
    await js(`$('.vol[data-id=wr1060]').scrollIntoView();$('.vol[data-id=wr1060]').click()`); await click('更多', '#lead'); await click('取回划线', '#pop'); await until(`$('#lead blockquote')`, '划线'); ok(await js(`return $('#lead').textContent.includes('1 张卡片')`), '划线变成卡片');
    const y = await js(`return $('#covers').scrollTop`); ok(y > 200, '能往下滚');
    await click('接着读', '#lead'); await until(`S.at==='read'&&S.reader?.web`, '打开书'); await z(300); ok(asked.some((u) => u.endsWith('/web/reader/b60')), '打开的是这本书的官方页面');
    await js('window.app.goShelf()'); ok(await js(`return Math.abs($('#covers').scrollTop-${y})<4&&$('.vol[aria-current=true]').dataset.id==='wr1060'`), '回来还在原处');
    const c = shelfCalls; await js('window.app.cmd.cards();window.app.goShelf()'); await z(200); ok(shelfCalls === c, '十分钟内不重复取'); list = books.slice(1); await click('更多', '#right'); await click('刷新', '#pop'); await until(`$$('#states button')[0].textContent==='全部 321'`, '刷新'); ok(true, '那边移出书架，这边跟着少');
    await js(`['野草','呐喊','查拉图斯特拉如是说','存在与时间','沉思录'].forEach((t,i)=>S.books.set('aaaaaaaaaaaaaa0'+i,{id:'aaaaaaaaaaaaaa0'+i,title:t,author:'某人',source:'local',kind:'book',opened:Date.now()-i*1e6,fraction:i*.17}));S.lead=null;$('#covers').scrollTop=0;window.app.goShelf()`); await z(600); await snap('w5-两栏');
    ok(await js(`return $$('#own .vol').length===5&&$$('#covers .vol').length>=90&&$$('#cols [aria-current=true]').length===1&&$('#own .vol').getAttribute('aria-current')==='true'`), '两边的书在同一个书架，刚读的那本摆在左页'); await js(`$('#own').scrollTop=$('#covers').scrollTop=0`); ok(await js(`const R1=q=>$(q).getBoundingClientRect().top,m=q=>{const r=$(q).getBoundingClientRect();return [r.width,r.height,r.y].map(Math.round).join()};return m('#own .stand').split(',').slice(0,2).join()===m('#covers .stand').split(',').slice(0,2).join()&&R1('#own h2')===R1('#covers h2')`), '两栏封面一样大，站在同一条线上 ' + await js(`const m=q=>{const r=$(q).getBoundingClientRect();return [r.width,r.height,r.y].map(Math.round).join()};return ['#own .stand','#covers .stand','#own h2','#covers h2'].map(m).join(' ')`)); await js(`$('#covers .vol').click()`); ok(await js(`return $$('#cols [aria-current=true]').length===1&&$('#covers .vol').getAttribute('aria-current')==='true'&&$('#lead').classList.contains('wr')`), '点哪边都行，只选中一本');
    await js(`$('#seek').value='存在';$('#seek').oninput()`); ok(await js(`return $$('#own .vol').length===1&&$('#lead h1').textContent==='存在与时间'`), '一次找两边'); await js(`$('#seek').value='';$('#seek').oninput()`);
    w.setContentSize(760, 620); await z(300); ok(await js(`return document.documentElement.scrollWidth<=innerWidth&&$('#right .top').scrollWidth<=$('#right .top').clientWidth`), '小窗口不溢出'); ok(await js(`return $$('#right .top button').filter(b=>b.offsetParent).every(b=>b.offsetHeight<34)`), '小窗口导航不折行'); await snap('w4-小窗');
    ok(!errors.filter((e) => !/Failed to load|ERR_/.test(e)).length, '没有意外报错 ' + errors.filter((e) => !/Failed to load|ERR_/.test(e)).slice(0, 2).join(' | '));
  } catch (e) { bad++; console.log('  ✗', e.message); await snap('w出错'); }
  if (!process.env.READER_KEEP) try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch { /* 还有文件在写，临时文件夹留给系统清 */ }
  console.log(bad ? `${bad} 处不对` : '全部通过'); app.exit(bad ? 1 : 0);
});
