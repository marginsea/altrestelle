// 收齐划线、热门划线、点评、阅读日历，静默，全用假接口，不连外网。用法：electron test/e2e-more.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-more-')), shots = process.argv[2];
const PORT = 18000 + process.pid % 20000, GATE = `http://127.0.0.1:${PORT}/`;
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_GATE: GATE, READER_AI: GATE + 'chat/completions', READER_SAVE_TO: dir, READER_GAP: '25' });
const { app, BrowserWindow, session } = require('electron');
const art = fs.readdirSync(path.join(__dirname, '../ui/art')).filter((f) => f.endsWith('.webp')).map((f) => fs.readFileSync(path.join(__dirname, '../ui/art', f)));
const now = Math.floor(Date.now() / 1000), Y = new Date(Date.now() + 288e5).getUTCFullYear(), at = (y, m, d) => Date.UTC(y, m - 1, d) / 1000 - 28800; // 北京时间零点
const NAMES = ['野草', '呼兰河传', '瓦尔登湖', '边城', '湘行散记', '人间词话'];
const books = Array.from({ length: 12 }, (_, i) => ({ bookId: String(100 + i), title: NAMES[i] ?? `第${i}本`, author: ['鲁迅', '萧红', '梭罗', '沈从文', '沈从文', '王国维'][i] ?? '某人', cover: `${GATE}c/${i}`, category: '文学', readerLink: `https://weread.qq.com/web/reader/b${i}`, readUpdateTime: now - i * 9000, finishReading: i % 2 ? 1 : 0 }));
let notes = Array.from({ length: 60 }, (_, i) => ({ bookId: String(100 + i), book: { title: NAMES[i] ?? `旧书${i}`, author: '某人', cover: `${GATE}c/${i}` }, sort: 9000 - i, noteCount: i === 59 ? 0 : 2, reviewCount: 0, bookmarkCount: 1 }));
const seen = [], sentAi = []; let empty = '', limit = false;
const daily = {}; for (let m = 1; m <= 12; m++) for (let d = 1; d <= 28; d++) if ((d * 7 + m * 3) % 5 < 3) daily[at(Y, m, d)] = (d * 7 + m) % 4 === 0 ? 5400 : 1500;
const quote = (id, k) => k ? '生命的泥委弃在地面上，不生乔木，只生野草' : `第 ${id} 本里划过的一句话`;
const reply = (x) => ({
  '/shelf/sync': () => ({ books, albums: [] }), '/book/getprogress': () => ({ book: { progress: 42 } }), '/review/list/mine': () => ({ reviews: [], hasMore: 0 }),
  '/user/notebooks': () => { const l = notes.filter((n) => x.lastSort == null || n.sort < x.lastSort).slice(0, 25); return { books: l, hasMore: l.at(-1)?.sort > notes.at(-1).sort ? 1 : 0 }; },
  '/book/bookmarklist': () => ({ chapters: [{ chapterUid: 1, chapterIdx: 1, title: '题辞' }], updated: x.bookId === empty ? [] : [0, 1].map((k) => ({ bookmarkId: `m${x.bookId}-${k}`, chapterUid: 1, range: `${k}-9`, markText: quote(x.bookId, k), createTime: now - k })) }),
  '/book/info': () => ({ bookId: x.bookId, title: '移出书架的书', author: '某人', intro: '这是简介', cover: '' }),
  '/book/chapterinfo': () => ({ chapters: [{ chapterUid: 1, title: '题辞', level: 1 }, { chapterUid: 2, title: '秋夜', level: 1 }] }),
  '/book/bestbookmarks': () => ({ chapters: [{ chapterUid: 1, title: '题辞' }, { chapterUid: 2, title: '秋夜' }], items: (x.chapterUid ? ['我不知道那些花草真叫什么名字'] : ['当我沉默着的时候，我觉得充实；我将开口，同时感到空虚。', '在我的后园，可以看见墙外有两株树，一株是枣树，还有一株也是枣树。']).map((t, i) => ({ markText: t, totalCount: 12345 - i * 3000, chapterUid: i + 1 })) }),
  '/review/list': () => ({ synckey: 5, reviewsHasMore: x.maxIdx ? 0 : 1, reviews: Array.from({ length: 3 }, (_, i) => ({ idx: x.maxIdx + i + 1, review: { review: { content: `<img src=x onerror="window.hacked=1">第 ${x.maxIdx + i + 1} 条，类型 ${x.reviewListType}。` + (i ? '' : '写得很长。'.repeat(60)), star: 80, author: { name: '不该出现的昵称' } } } })) }),
  '/readdata/detail': () => x.mode === 'monthly' && new Date(x.baseTime * 1000).getUTCFullYear() === Y ? { totalReadTime: 90000, readDays: 17, readTimes: Object.fromEntries(Object.entries(daily).filter(([t]) => new Date(t * 1000 + 288e5).getUTCMonth() === new Date(x.baseTime * 1000).getUTCMonth())), registTime: at(Y - 2, 5, 1), shareInfo: { hadReadingCount: 6, finishReadingCount: 1, finishReadingBookIds: ['101'] }, readLongest: [{ book: { bookId: '101', title: '呼兰河传' }, readTime: 40000 }, { book: { bookId: '102', title: '瓦尔登湖' }, readTime: 21000 }, { book: { bookId: '103', title: '边城' }, readTime: 9000 }], preferCategory: [{ categoryTitle: '文学', readingTime: 80000 }] } : x.mode === 'annually' ? new Date(x.baseTime * 1000).getUTCFullYear() < Y ? { totalReadTime: 9000, readDays: 2, registTime: at(Y - 2, 5, 1), shareInfo: { finishReadingCount: 0 } } : { totalReadTime: 1483200, readDays: 201, dailyReadTimes: daily, registTime: at(Y - 2, 5, 1), preferTimeWord: '偏好夜间阅读', shareInfo: { hadReadingCount: 31, finishReadingCount: 3, finishReadingBookIds: ['101', '103', '999'] }, readLongest: [{ book: { title: '呼兰河传' }, readTime: 90000 }, { albumInfo: { name: '一套有声书' }, readTime: 50000 }], preferAuthor: [{ name: '沈从文', count: 4 }], preferCategory: [{ categoryTitle: '文学', readingTime: 700000 }] }
    : { readTimes: new Date(x.baseTime * 1000).getUTCMonth() === 2 ? { [at(Y - 1, 3, 5)]: 4000 } : {} },
  '/book/readinfo': () => ({ readingBookDate: at(Y, 3, 4), finishedDate: at(Y, 4, 18) + 3600, readingTime: 47000, underlineCount: 23, readDetail: { data: [{ readDate: at(Y, 4, 12), readTime: 8100 }, { readDate: at(Y, 4, 13), readTime: 1200 }], totalReadDay: 21, longestReadingDate: at(Y, 4, 12), longestReadingTime: 8100 } }),
}[x.api_name]?.() ?? { errcode: -1, errmsg: '没有这个接口' });
http.createServer((q, r) => {
  if (q.url.startsWith('/c/')) return r.end(art[+q.url.slice(3) % art.length]);
  let b = ''; q.on('data', (c) => { b += c; }).on('end', () => {
    const x = JSON.parse(b);
    if (q.url === '/chat/completions') { sentAi.push(b); r.setHeader('content-type', 'text/event-stream'); return r.end(`data: ${JSON.stringify({ choices: [{ delta: { content: '讲完了' }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`); }
    seen.push(x); if (limit && x.api_name === '/book/bookmarklist') { r.statusCode = 429; return r.end('{}'); }
    r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(reply(x)));
  });
}).listen(PORT, '127.0.0.1');
// 测试绝不连外网：主进程只许连本机
const real = globalThis.fetch; globalThis.fetch = (u, o) => new URL(u).hostname === '127.0.0.1' ? real(u, o) : (console.log('  ✗ 想连外网', new URL(u).hostname), bad++, Promise.reject(new Error('外网')));
require('../src/main');
const z = (t) => new Promise((r) => setTimeout(r, t));
let w, bad = 0;
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],{S,talk}=window.app;${s}})()`);
const until = async (s, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await z(30)) { const v = await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); };
const snap = async (n) => { if (!shots) return; await z(600); fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
const click = (t, scope = 'body') => js(`const b=$$(${JSON.stringify(scope)}+' button').find(b=>b.textContent.startsWith(${JSON.stringify(t)})&&b.offsetParent);if(!b)throw Error('没有按钮 ${t}');b.click()`);
const more = async (t) => { await click('更多', '#right'); await click(t, '#pop'); };
const count = (n) => seen.filter((x) => x.api_name === n).length;

app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 60000);
  session.fromPartition('persist:weread').webRequest.onBeforeRequest((_d, cb) => cb({ cancel: true }));
  try {
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1240, 840);
    const errors = []; w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    await until('window.app?.ready', '界面'); ok(await js(`return $('#gatherBtn').hidden&&$$('#right .top button').filter(b=>b.offsetParent).length===5`), '平时顶上只有五个按钮');
    await js(`await window.api.wrSetKey('wrk-test');S.hasKey=true;await window.app.cmd.wrSync()`); await until(`$$('.vol').length===12`, '书架');

    // 自己收：连着就收，停过就不再自己收
    ok(count('/user/notebooks') === 0, '测试里平时不自己收'); await js(`S.soaks=true;S.gathered=0;window.app.goShelf()`); await until(`S.gather?.total===59`, '自己收起来了'); await click('停下'); await until(`!S.gather`, '停下'); const auto = count('/user/notebooks'); await js(`window.app.goShelf()`); await z(300); ok(await js(`return !S.gather`) && count('/user/notebooks') === auto, '按过停下，这次就不再自己收'); await js(`S.soaks=false`);
    // 收齐划线
    await more('收齐划线'); await until(`/收到 [3-9]\\//.test($('#gatherBtn').textContent)`, '进度'); await snap('m0-收划线'); await click('停下'); await until(`!S.gather`, '停下');
    const part = await js('return S.ex.size'), used = count('/book/bookmarklist'); ok(part > 0 && part < 118, `能停，已收的留着（${part} 张）`);
    await more('收齐划线'); await until(`!S.gather&&S.ex.size===118`, '收完', 15000); ok(count('/book/bookmarklist') === 59, `接着收，没有重复取（先 ${used} 本，共 59 本）`);
    ok(count('/user/notebooks') >= 4 && seen.filter((x) => x.api_name === '/user/notebooks').every((x) => !x.params && !('offset' in x)), '按文档翻页');
    ok(await js(`return $$('.vol').length===12&&[...S.books.values()].filter(b=>b.removed).length===47`), '移出书架的旧书，卡片收下，书不摆出来');
    await more('收齐划线'); await until(`$('#toast').textContent.includes('都收齐了')`, '没有新的'); ok((await js(`return (await window.api.state()).settings.wrGathered`)) > Date.now() - 60000, '记下收过的时间'); ok(count('/book/bookmarklist') === 59, '再点只看有没有变化');
    notes[3].noteCount = 3; empty = '103'; await more('收齐划线'); await until(`$('#toast').textContent.includes('1 本没取到')`, '取空'); ok(await js('return S.ex.size===118'), '那边忽然给空的，不会把卡片删掉');
    empty = ''; notes[4].noteCount = 3; notes[5].noteCount = 3; limit = true; const n0 = count('/book/bookmarklist'); await more('收齐划线'); await until(`$('#toast').textContent.includes('歇一会儿')`, '限速'); ok(count('/book/bookmarklist') === n0 + 1, '说太快就马上停'); limit = false;

    // 卡片的动态
    const mouse = (type, x, y) => w.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), ...(type !== 'mouseMove' && { button: 'left', clickCount: 1 }) });
    await js('window.app.openCards()'); await until(`$$('#wall .slip').length===60`, '卡片墙'); await z(900); await snap('p0-墙');
    const c = await js(`const r=$('#wall .card').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}`); mouse('mouseMove', c.x + c.w * .8, c.y + c.h * .3); await z(60); mouse('mouseMove', c.x + c.w * .82, c.y + c.h * .3); await z(450);
    ok(await js(`const k=$('#wall .card');return k.matches(':hover')&&parseFloat(k.style.getPropertyValue('--ry'))>1&&getComputedStyle(k.querySelector('.face'),'::after').opacity==='1'`), '指上去会抬起、侧身、有光'); await snap('p1-悬停');
    mouse('mouseMove', 600, 20); await z(80); ok(await js(`return !$('#wall .card').style.getPropertyValue('--ry')`), '移开就复原');
    mouse('mouseDown', c.x + c.w / 2, c.y + c.h / 2); mouse('mouseUp', c.x + c.w / 2, c.y + c.h / 2); await until(`!$('#big').hidden&&$('#big .card')`, '展开'); await z(700);
    ok(await js(`const r=$('#big .card').getBoundingClientRect();return r.width>380&&r.top>=0&&$('#big textarea').offsetParent&&$$('#wall .card')[0].style.visibility==='hidden'`), '点一下从墙上飞出来放大'); await snap('p2-展开');
    const b0 = await js('return S.big'); await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))`); ok(await js('return S.big') !== b0, '左右键换下一张');
    const b1 = await js('return S.big'); await js(`const t=$('#big textarea');t.focus();t.value='展开时写的';t.dispatchEvent(new Event('input'));document.activeElement.blur()`); await until(`S.ex.get(${JSON.stringify(b1)}).note==='展开时写的'`, '批注'); await until(`$('#wall .slip[data-id="${b1}"] .note')?.textContent==='展开时写的'`, '墙上同步'); ok(true, '展开时写的批注，墙上跟着变');
    await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await until(`$('#big').hidden`, '合上'); ok(await js(`return S.at==='cards'&&$$('#wall .card').every(k=>k.style.visibility!=='hidden')`), 'Esc 合上，飞回墙上，不留空位');
    await js(`$('#wall').scrollTop=700`); const top = await js(`return $('#wall').scrollTop`); await js(`$$('#wall .slip').find(e=>{const r=e.getBoundingClientRect();return r.top>80&&r.top<620}).querySelectorAll('.tools button').forEach(b=>b.textContent==='删掉'&&b.click())`); await until(`$$('.ghost').length===2`, '撕成两半'); await z(260); if (shots) fs.writeFileSync(path.join(shots, 'p3-撕掉.png'), (await w.webContents.capturePage()).toPNG()); await until(`!$$('.ghost').length&&$$('#wall .slip').length===59`, '落完');
    ok(Math.abs(await js(`return $('#wall').scrollTop`) - top) < 60, '撕完还在原处'); await click('撤销', '#toast'); await until(`S.ex.size===118`, '撤销'); ok(Math.abs(await js(`return $('#wall').scrollTop`) - top) < 60, '撤销也不跳回顶上');
    await js(`$$('#wall .card')[2].click()`); await z(500); await click('删掉', '#big'); await until(`$('#big').hidden&&S.ex.size===117`, '展开时撕'); await click('撤销', '#toast'); await until('S.ex.size===118', '撤销'); ok(true, '展开时也能撕、能撤销');

    // 热门划线、点评
    await js(`await window.app.openBook('wr100')`); await until(`S.reader?.web&&$('#wrTabs').offsetParent`, '右侧栏'); await click('热门划线', '#wrTabs'); await until(`$$('.hot').length===2`, '热门划线'); await snap('m1-热门划线');
    await click('收成卡片', '.hot'); await until(`$('.hot button').textContent==='收下了'`, '收下'); ok(await js(`return [...S.ex.values()].some(x=>x.bookId==='wr100'&&x.quote.startsWith('当我沉默')&&x.chapter==='题辞')`), '热门划线一点就成卡片');
    await js(`const s=$('#wrRail select');s.value='2';s.dispatchEvent(new Event('change'))`); await until(`$$('.hot').length===1`, '按章看'); ok(seen.at(-1).chapterUid === 2, '能按章节看');
    await click('点评', '#wrTabs'); await until(`$$('.said1').length===3`, '点评'); await snap('m2-点评'); ok(await js(`return !document.body.textContent.includes('不该出现的昵称')&&!window.hacked&&!$('.said1 img')`), '点评不带别人的昵称，里面的代码只当文字');
    await click('再看一些', '#wrRail'); await until(`$$('.said1').length===6`, '翻页'); ok(await js(`return $('.morebtn').hidden`), '点评能往下翻'); await click('不行', '#wrRail'); await until(`$('.said1 p')?.textContent.includes('类型 2')`, '只看不行'); ok(true, '能按态度筛');
    await click('我的', '#wrTabs'); await until(`$$('#wrRail .slip').length===3`, '我的'); ok(true, '切回自己的卡片');

    // 问书带不带资料由用户定
    await js(`await window.api.aiSet({key:'sk-test',url:'',model:''});await window.app.reload()`); await click('问书'); ok(await js(`return !$('#talk .with input').checked&&$('#talk .with').textContent.includes('划线')`), '默认不带，写明会发什么');
    const say = async (t, n) => { await js(`$('#talk textarea').value=${JSON.stringify(t)};$('#talk textarea').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`); await until(`talk.turns.length===${n}&&!talk.busy`, '回答'); };
    await say('讲什么的', 1); ok(!/秋夜|枣树|第 100 本/.test(sentAi.at(-1)), '不勾就不发'); await js(`await window.api.putExcerpt({id:'wr-m100-0',bookId:'wr100',quote:'第 100 本里划过的一句话',note:'私密批注'});$('#talk .with input').click()`);
    await say('再问', 2); const m = sentAi.at(-1); ok(['这是简介', '秋夜', '枣树', '第 100 本里划过的一句话', '4 星'].every((t) => m.includes(t)), '勾了就带上简介、目录、热门划线、自己的划线和点评'); ok(!m.includes('私密批注') && !m.includes('不该出现的昵称'), '批注不发，别人的昵称也不发'); await snap('m3-问书'); await js('talk.close()');

    // 阅读日历
    await js('window.app.goShelf()'); await click('更多', '#right .top'); await click('阅读报告', '#pop'); await until(`$('.poster.year')&&$('.about h1')`, '日历'); if (!new Date(Date.now() + 288e5).getUTCMonth()) { ok(await js(`return $('.years b').textContent==='${Y - 1}'`), '一月里先看刚过完的一年'); await click('后一年', '.about'); await until(`$('.years b').textContent==='${Y}'`, '今年'); } await z(600); if (shots) { await js(`$('.vol')?.scrollIntoView()`); await js(`$('.about').scrollTop=0`); }
    ok(await js(`return $$('.days i').length===${Y % 4 ? 365 : 366}&&$('.about h1').textContent==='412 小时'`), '一年一天不少，时长对'); const d1 = Object.keys(daily).length; ok(await js(`return $$('.days .some,.days .much').length===${d1}`), `读书的日子都标对了（${d1} 天）`);
    ok(await js(`return $$('.days')[0].children[0].style.gridColumnStart==='${(new Date(Date.UTC(Y, 0, 1)).getUTCDay() + 6) % 7 + 1}'`), '星期对得上'); ok(await js(`return $$('.about .vol').length===3&&$('.about').textContent.includes('移出书架的书')`), '读完的书都在，移出书架的也补上');
    ok(await js(`const p=$('.poster').getBoundingClientRect();return p.bottom<innerHeight&&p.top>=60&&document.documentElement.scrollWidth<=innerWidth&&$('.poster .face').scrollHeight<=$('.poster .face').clientHeight+1`), '海报完整放得下'); await snap('m4-日历');
    await click('存图', '.stage'); const f1 = path.join(dir, `${Y} 年终报告.png`); for (let i = 0; i < 100 && !fs.existsSync(f1); i++) await z(60); ok(fs.existsSync(f1) && fs.readFileSync(f1).readUInt32BE(16) === 1080, '日历能存成图'); if (shots && fs.existsSync(f1)) fs.copyFileSync(f1, path.join(shots, 'm5-日历图.png'));
    await js(`$$('.about .vol')[0].click()`); await until(`$('.poster.done')`, '纪念页'); ok(await js(`const t=$('.poster').textContent;return ['呼兰河传','3.4','4.18','21 天','13 小时','23 句','第 101 本里划过的一句话'].every(x=>t.includes(x))`), '纪念页内容对，日期按北京时间：' + await js(`return $('.poster').textContent`)); await snap('m6-纪念页');
    const a0 = await js(`return $('.poster').style.cssText`); await click('换画', '.stage'); ok(await js(`return $('.poster').style.cssText`) !== a0, '能换画'); await click('存图', '.stage'); const f2 = path.join(dir, '呼兰河传，读完.png'); for (let i = 0; i < 100 && !fs.existsSync(f2); i++) await z(60); ok(fs.existsSync(f2), '纪念页能存成图'); if (shots && fs.existsSync(f2)) fs.copyFileSync(f2, path.join(shots, 'm7-纪念图.png'));
    await click('回到这一年', '.stage'); console.log('月历报告'); await js(`$$('.months h3')[0].click()`); await until(`$('.poster.month')&&$('.years b').textContent==='${Y}.1'`, '点月份翻到那个月'); await z(600);
    ok(await js(`const t=$('#yearIn').textContent;return $$('.month .days i').length===31&&['25 小时','读了 17 天','呼兰河传','瓦尔登湖','读完 1 本'].every(k=>t.includes(k))&&$$('.about .vol').length===1`), '月历：天数、时长、每本书、读完的书'); ok(await js(`const p=$('.poster').getBoundingClientRect();return p.bottom<innerHeight&&p.top>=60&&$('.poster .face').scrollHeight<=$('.poster .face').clientHeight+1`), '月历海报放得下'); await snap('m6b-月历');
    await click('存图', '.stage'); const f3 = path.join(dir, `${Y} 年 1 月 月历报告.png`); for (let i = 0; i < 100 && !fs.existsSync(f3); i++) await z(60); ok(fs.existsSync(f3), '月历能存成图'); if (shots && fs.existsSync(f3)) fs.copyFileSync(f3, path.join(shots, 'm6c-月历图.png'));
    await click('前一月', '.about'); await until(`$('.years b').textContent==='${Y - 1}.12'`, '跨年往前'); await click('后一月', '.about'); await until(`$('.years b').textContent==='${Y}.1'`, '再回来'); ok(true, '月份能跨年翻');
    await click('瓦尔登湖', '.about dl'); await until(`S.at==='tome'&&$$('.when3 .much').length`, '那本书的页面'); ok(await js(`return $$('.when3 .much').length===1&&$('.when3').textContent.includes('读了 21 天')`), '微信读书的书也看得见哪天读了'); await snap('m6d-书的页面'); await js('window.app.openYear(undefined,null,null)'); await until(`$('.poster.year')`, '年终');
    await click('前一年', '.about'); await until(`$('.years b')?.textContent==='${Y - 1}'`, '前一年'); ok(await js(`return $$('.days .much').length===1&&$$('.days')[2].querySelector('.much').textContent==='5'`), '那年没给每天的，就一个月一个月补'); 
    w.setContentSize(760, 620); await z(300); ok(await js(`return document.documentElement.scrollWidth<=innerWidth&&$('.stage .acts').getBoundingClientRect().bottom<=innerHeight`), '小窗口也放得下'); ok(await js(`const r=[...$('.years').children].map(e=>e.getBoundingClientRect());return r[0].right<=r[1].left&&r[1].right<=r[2].left`), '前一年、年份、后一年不叠'); await snap('m8-小窗');
    await js('window.app.goShelf()'); ok(await js(`return $('#sift').scrollWidth<=$('#sift').clientWidth`), '小窗口书架不溢出');
    const err = errors.filter((e) => !/Failed to load|ERR_/.test(e)); ok(!err.length, '没有意外报错 ' + err.slice(0, 2).join(' | '));
  } catch (e) { bad++; console.log('  ✗', e.message, await js(`return $('#toast').textContent+' '+S.at`).catch(() => '')); await snap('m出错'); }
  if (!process.env.READER_KEEP) try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch { /* 还有文件在写，临时文件夹留给系统清 */ }
  console.log(bad ? `${bad} 处不对` : '全部通过'); app.exit(bad ? 1 : 0);
});
