// 书友，静默：界面这边是“我”，另一边是同一份收发代码，中转在本机。用法：electron test/e2e-friends.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-pal-')), shots = process.argv[2];
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_SAVE_TO: dir, READER_GATE: 'http://127.0.0.1:9/' });
const { app, BrowserWindow } = require('electron');
let w, bad = 0; globalThis.fetch = (u) => { console.log('  ✗ 想连外网', String(u)); bad++; return Promise.reject(new Error('外网')); };
require('../src/main');
const { makeBooks } = require('./books'), { Friends } = require('../src/friends'), { Store } = require('../src/store'), { createRelay } = require(path.join(process.env.RELAY_DIR ?? path.join(__dirname, '../../便利贴/relay'), 'server.js'));
const z = (t) => new Promise((r) => setTimeout(r, t));
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],{S,pals}=window.app;${s}})()`);
const until = async (s, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await z(30)) { const v = typeof s === 'function' ? s() : await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); };
const snap = async (n) => { if (!shots) return; await z(650); fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
const click = (t, scope = 'body') => js(`const b=$$(${JSON.stringify(scope)}+' button').find(b=>b.textContent.startsWith(${JSON.stringify(t)})&&b.offsetParent);if(!b)throw Error('没有按钮 ${t}');b.click()`);
const fill = (o) => js(`const l=$$('#ask .field');for(const [k,v] of Object.entries(${JSON.stringify(o)}))l.find(e=>e.textContent===k).querySelector('input').value=v`);
function person(name) { const d = path.join(dir, name), store = new Store(d), f = new Friends(d, { bookFile: (id) => store.bookFile(id), landed: (x, b) => store.import(x, b), lock: (t) => t, unlock: (t) => t }); return { store, f, items: () => Object.values(f.s.items) }; }

app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 60000); let relay; const pals = [];
  try {
    relay = await createRelay({ port: 0, host: '127.0.0.1' }); const url = `ws://127.0.0.1:${relay.port}`;
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1240, 840); const errors = []; w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    await until('window.app?.ready', '界面'); const b = makeBooks(dir); await js(`await window.app.addBooks(await window.api.add(${JSON.stringify([b.txt, b.epub].filter(Boolean))}))`);
    ok(await js(`return $('#frBtn').hidden`), '没有来往时，书架上不多一个按钮'); await js('window.app.cmd.friends()'); await snap('f0-还没有书友');
    console.log('配对'); const lin = person('林'), zhou = person('周'); pals.push(lin, zhou); for (const [p, n] of [[lin, '小林'], [zhou, '老周']]) p.f.setup({ name: n, server: url });
    await click('加书友', '#frWho'); await click('拷贝我的名片', '#ask'); await until(`$('#ask h2').textContent==='我的名片'`, '填名字'); await fill({ 名字: '我', 一句话: '在读鲁迅', 中转地址: 'file:///x' }); await click('存下', '#ask'); await until(`$('#ask .wrong')`, '地址不对'); ok(true, '地址写错当场说');
    await fill({ 中转地址: url }); await click('存下', '#ask'); await until(`$('.mycard h2')?.textContent==='我'`, '名片'); await until(`$('#toast').textContent==='拷好了，发给朋友'`, '拷好'); ok(true, '名片做好就拷好了'); const { text } = await js(`return window.api.frCard()`); ok(text.startsWith('我的名片，在读鲁迅\n') && /#[0-9A-Z]{12}$/.test(text), '名片是一段能发的字'); await snap('f1-名片');
    await lin.f.join(text); await until(`$('.req')`, '有人来'); await snap('f2-有人来'); await click('答应', '#frWho'); await until(`$('#frWho h1')?.textContent==='小林'`, '加上了'); ok(true, '邀请、答应，成了书友');
    const inv = await zhou.f.invite(); await click('加书友', '#frWho'); await fill({ 对方的名片: '乱写的' }); await click('加上', '#ask'); await until(`$('#ask .wrong')?.textContent.includes('不是书友的名片')`, '认出乱写的');
    await fill({ 对方的名片: inv.text }); await click('加上', '#ask'); await until(() => zhou.f.s.requests.length, '请求'); await zhou.f.answer(zhou.f.s.requests[0].id, true); await until(`$$('.who button').length===3`, '两个书友'); ok(true, '也能粘贴别人的邀请');

    console.log('送卡片'); const book = Object.values((await js('return window.api.state()')).books).find((x) => x.ext === 'txt') ?? (await js('return window.api.state()')).books[0];
    await js(`const x=await window.api.putExcerpt({bookId:'${book.id}',quote:'一株是枣树，还有一株也是枣树。',note:'只给自己看的批注',source:'local'});S.ex.set(x.id,x);window.app.openCards()`);
    const gift = async () => { await click('更多', '#wall'); await click('送给书友', '#pop'); await until(`$('#ask').open`, '送出框'); };
    await gift(); await click('小林', '#ask .pick'); await js(`$('#ask input').value='看到这句想起你'`); await snap('f3-送卡片'); await click('送出', '#ask'); const c1 = await until(() => lin.items()[0], '小林收到');
    ok(c1.word === '看到这句想起你' && !c1.card.note && !JSON.stringify(c1).includes('只给自己看'), '批注默认不带'); ok(await js(`const e=$('#wall .card');return e.classList.contains('${c1.card.plate}')&&e.style.cssText.includes('/${c1.card.art}.webp')`), '对方看到的和墙上是同一张'); ok(!zhou.items().length, '没选的人收不到');
    await gift(); await click('老周', '#ask .pick'); await click('带上批注', '#ask'); await click('送出', '#ask'); ok((await until(() => zhou.items()[0], '老周收到')).card.note === '只给自己看的批注', '点了才带批注');

    console.log('收到'); await js('window.app.goShelf()'); const me = Object.keys(lin.f.s.peers)[0], src = path.join(dir, '呼兰河传.txt'); fs.writeFileSync(src, '第一章\n\n严冬一封锁了大地的时候，则大地满地裂着口。\n\n'.repeat(26000)); const his = lin.store.import(src).book;
    lin.f.send([me], { word: '你会喜欢这个开头', card: { quote: '严冬一封锁了大地的时候，则大地满地裂着口。', note: '<img src=x onerror="window.hacked=1">冷得真好', title: '呼兰河传', author: '萧红', art: 'winter', plate: 'pic' } });
    await until(`!$('#frBtn').hidden`, '有新来的'); await snap('f4-书架上知道'); lin.f.send([me], { word: '整本也送你', book: { id: his.id, ext: 'txt', title: '呼兰河传', author: '萧红', art: 'winter' } }); await until(`$('#frBtn').textContent==='书友 2'`, '两件'); ok(true, '有新来的，书架上才出现“书友 2”');
    await js(`$('#frBtn').click()`); await until(`$$('.gift').length===4`, '来往'); await until(`$('#frBtn').hidden`, '看过了'); ok(await js(`return !window.hacked&&!$('.gift img[src=x]')`), '对方写的当字看，不当代码'); await snap('f5-来往');
    await js(`$$('.gift:not(.mine) button').find(b=>b.textContent==='收进卡片').click()`); await until(`[...S.ex.values()].some(x=>x.source==='friend')`, '收进来'); ok(await js(`const x=[...S.ex.values()].find(x=>x.source==='friend');return x.theirs.startsWith('小林：')&&x.title==='呼兰河传'`), '收进自己的卡片，写着谁送的');
    await js(`const i=$('.gift:not(.mine) input');i.focus();i.value='开头真冷';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`); await until(() => lin.items().some((i) => i.said.some((s) => s.text === '开头真冷')), '回话到了'); ok(true, '回一句，对方收到');
    await click('收下，', '#gifts'); await until(`S.books.has('${his.id}')&&$$('.gift button').some(b=>b.textContent==='翻开')`, '书到了', 15000); await until(`$('#toast').hidden`, '提示收起', 5000).catch(() => {}); await snap('f6-书到了');
    ok(await js(`const b=S.books.get('${his.id}');return b.title==='呼兰河传'&&b.author==='萧红'&&b.art==='winter'`), '整本书到了，书名、作者、画都在'); await click('翻开', '#gifts'); await until(`S.at==='read'&&S.reader?.here`, '翻开'); ok(true, '点一下就翻开'); await js('window.app.goShelf()');
    console.log('送书'); await js(`S.lead='${book.id}';window.app.goShelf()`); await click('更多', '#lead'); await click('送给书友', '#pop'); await click('老周', '#ask .pick'); await click('送出', '#ask'); const g = await until(() => zhou.items().find((i) => i.kind === 'book'), '书目'); zhou.f.want(g.id); await until(() => g.state === 'done', '送到'); await js('window.app.cmd.friends()'); await until(`$('#gifts').textContent.includes('对方收下了')`, '知道对方收下了'); ok(true, '送整本书，知道对方收下了');
    w.setContentSize(800, 600); await z(200); ok(await js(`return $('#gifts').scrollWidth<=$('#gifts').clientWidth&&$('#frSide').scrollWidth<=$('#frSide').clientWidth`), '小窗不溢出'); await snap('f7-小窗');
    app.emit('before-quit'); const disk = fs.readFileSync(path.join(dir, 'home/library/friends.json'), 'utf8'); ok(!disk.includes('signPriv'), '身份钥匙没有明文存盘');
    const odd = errors.filter((e) => !/Content Security Policy|Refused|not supported/i.test(e)); ok(!odd.length, '没有意外报错 ' + odd.slice(0, 2).join(' | ').slice(0, 300));
  } catch (e) { bad++; console.log('  ✗', e.message, await js(`return JSON.stringify({at:S.at,ask:$('#ask').open&&$('#ask').textContent.slice(0,80),toast:$('#toast').textContent,gifts:$$('.gift').length})`).catch(() => '')); await snap('f-出错'); }
  for (const p of pals) p.f.quit(); await relay?.close(); if (!process.env.READER_KEEP) try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch { /* 还有文件在写，临时文件夹留给系统清 */ }
  console.log(bad ? `${bad} 处不对` : '全部通过'); app.exit(bad ? 1 : 0);
});
