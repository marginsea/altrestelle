// 玻璃看板。静默，不连外网，看板不显示出来。用法：electron test/e2e-glass.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-glass-')), shots = process.argv[2];
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_SAVE_TO: dir, READER_GATE: 'http://127.0.0.1:1/' });
const { app, BrowserWindow, Menu, nativeTheme } = require('electron'); let w, p, bad = 0; const errors = [];
globalThis.fetch = () => (console.log('  ✗ 想连外网'), bad++, Promise.reject(new Error('外网')));
const S = require('../scripts/samples.json'), H = 36e5, now = Date.now(), lib = path.join(dir, 'home/library');
const { makeBooks } = require('./books'), z = (t) => new Promise((r) => setTimeout(r, t));
fs.mkdirSync(lib, { recursive: true });
const books = {}, excerpts = {}, want = { '给青年诗人的信': [.62, 2, '第七封信', 'lily'], '存在与时间': [.34, 26, '第二十七节', 'night'], '忏悔录': [.18, 80, '卷四', 'wild'], 'Écrits': [.07, 200, 'La Lettre volée', 'cloud'] };
let n = 0; process.on('uncaughtException', (e) => { console.log('  ✗', e.stack); app.exit(1); });
for (const [title, s] of Object.entries(S)) { const b = { title, author: s.author }; const [fraction, ago, chapter, art] = want[b.title] ?? [.5, 300, '', 'sea'], id = String(++n).padStart(16, '0'); books[id] = { id, title: b.title, author: b.author, source: 'local', kind: 'book', ext: 'epub', parsed: true, bookmarks: [], fraction, chapter, art, opened: now - ago * H, added: now };
  for (const [i, [ch, quote, note]] of s.q.entries()) { const e = `s${n}-${i}`; excerpts[e] = { id: e, bookId: id, title: b.title, author: b.author, quote, chapter: ch, note: note ?? '', created: now - (i + n) * 9 * H }; } }
const ids = Object.keys(books), ask = (b, i, note) => { const e = Object.values(excerpts).filter((x) => x.bookId === ids[b])[i]; e.note = note; e.updated = now - i * H; };
const at = (t) => ids.findIndex((i) => books[i].title === t);
ask(at('给青年诗人的信'), 1, '那写给别人看的算不算？'); ask(at('存在与时间'), 0, '“常人”到底是谁？'); ask(at('存在与时间'), 1, '良知在说，是谁在听？'); 
for (const [t, a, f] of [['论自由', '穆勒', .41], ['沉思录', '马可·奥勒留', .88], ['人间词话', '王国维', .23], ['瓦尔登湖', '梭罗', .55]]) { const id = String(++n).padStart(16, '0'); books[id] = { id, title: t, author: a, source: 'local', kind: 'book', parsed: true, bookmarks: [], fraction: f, opened: now - (100 + n) * 24 * H, added: now }; }
const today = new Date(now + 288e5).toISOString().slice(0, 10); fs.writeFileSync(path.join(lib, 'library.json'), JSON.stringify({ books, excerpts, settings: {}, time: { [today]: { [ids[0]]: 2520 } } }));
require('../src/main');
const wrap = (x, s) => x.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],T=s=>$(s)?.textContent??'';${s}})()`), g = (s) => wrap(p, s), m = (s) => wrap(w, `const {S}=window.app;${s}`);
const until = async (f, s, what) => { for (const t = Date.now(); Date.now() - t < 9000; await z(40)) { const v = await f(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); };
// 毛玻璃是系统画的，截图里拿一张虚掉的画垫在底下
const snap = async (name) => { if (!shots) return; await g(`let b=$('#back');if(!b){b=document.createElement('div');b.id='back';b.style.cssText='position:fixed;inset:-60px;z-index:-1;background:linear-gradient('+(matchMedia('(prefers-color-scheme: dark)').matches?'#1c1c1e99,#1c1c1e99':'#f6f6f68c,#f6f6f68c')+'),url(art/lake.webp) center/cover;filter:blur(38px) saturate(1.3)';document.body.append(b)}`); await z(420); fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, name + '.png'), (await p.webContents.capturePage()).toPNG()); };
const tab = async (k, wait) => { await g(`$('[data-tab=${k}]').click()`); await until(g, `$('[data-tab=${k}]').ariaSelected==='true'`, k); await z(wait ?? 280); };
const row = (t) => `$$('.row').find(r=>r.textContent.includes(${JSON.stringify(t)}))`, sect = (t) => `$$('section').find(s=>s.querySelector('.name')?.textContent===${JSON.stringify(t)})`, hit = (scope, t) => g(`const b=[...(${scope}).querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(t)});if(!b)throw Error('没有按钮 '+${JSON.stringify(t)});b.click();await new Promise(r=>setTimeout(r,160))`);
const write = async (t) => { await g(`$('#text').value=${JSON.stringify(t)};$('#text').dispatchEvent(new Event('input'));$('#add').requestSubmit();await new Promise(r=>setTimeout(r,220))`); };
const RED = '给青年诗人的信', BT = '存在与时间';
app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 58000);
  try {
    w = BrowserWindow.getAllWindows()[0]; await until(m, 'window.app.ready', '界面');
    const item = Menu.getApplicationMenu().items.flatMap((i) => i.submenu?.items ?? []).find((i) => i.label === '玻璃看板'); ok(item, '菜单里有玻璃看板'); item.click();
    for (let i = 0; i < 200 && !p; i++) { p = BrowserWindow.getAllWindows().find((x) => x !== w); await z(30); } p.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    await until(g, 'window.ready', '看板'); await z(500);
    console.log('在读'); ok(await g(`return T('section .name')===${JSON.stringify(RED)}&&T('.strip .num')==='62%'&&T('.where').includes('第七封信')`), '最近读的在最上面，带章节和进度'); ok(await g(`return T('#sub').includes('42 分钟')`), '今天读了多久');
    ok(await g(`return !!${row('是谁在听？')}?.querySelector('.src')`), '批注里的问句自己进来，带着原句'); ok(await g(`return $$('.run button').length===4&&T('.run').includes('沉思录 88%')`), '更早翻过的排成一段');
    ok(await g(`const s=$('.strip').getBoundingClientRect(),c=$('.cover').getBoundingClientRect();return Math.abs((c.left-s.left)/s.width-.62)<.03`), '纸撕开到读到的地方'); ok(await g(`return document.documentElement.scrollWidth<=innerWidth&&$$('main *').every(e=>e.getBoundingClientRect().right<=innerWidth+1)`), '没有东西伸出去');
    await write('查里尔克写这封信时在哪'); await write('第七封重读一遍，抄下关于爱的那段'); await g(`$('#to').value=[...$('#to').options].find(o=>o.text===${JSON.stringify(BT)}).value;$('#to').dispatchEvent(new Event('change'))`); await write('对照英译本看“沉沦”'); await write('  ');
    ok(await g(`return !!${sect(BT)}.textContent.includes('沉沦')&&${sect(RED)}.querySelectorAll('.row').length===3&&!$('#text').value.trim()`), '记在选好的书下面，空的不收'); await g(`$('#list').scrollTop=0`); await snap('1-在读');
    console.log('勾、放、拿回来'); await g(`${row('写这封信时')}.querySelector('.tick').click();await new Promise(r=>setTimeout(r,250))`); ok(await g(`return ${row('写这封信时')}.classList.contains('done')&&[...${sect(RED)}.querySelectorAll('.row')].indexOf(${row('写这封信时')})===1`), '勾掉的先留在原地'); await g(`${row('常人')}.querySelector('.tick').click();await new Promise(r=>setTimeout(r,250))`); await snap('2-勾掉');
    await hit(row('沉沦'), '先放放'); ok(await g(`return !${row('沉沦')}`), '放一放就收走'); await hit(sect('忏悔录'), '搁着'); ok(await g(`return !${sect('忏悔录')}`), '整本书也能搁着'); await hit(sect('Écrits'), '读完了'); ok(await m(`return [...S.books.values()].find(b=>b.title==='Écrits').finished===true`), '书架那边同时标成读完');
    await tab('rest'); ok(await g(`return !!${row('沉沦')}&&!!${sect('忏悔录')}`), '都在“搁着”里'); await snap('3-搁着'); await hit(sect('忏悔录') + `.querySelector('.head')`, '拿回来'); await hit(row('沉沦'), '拿回来'); ok(await g(`return T('.none')==='没有搁着的'`), '拿回来就空了');
    await tab('done'); ok(await g(`return !!${row('写这封信时')}&&!!${row('常人')}&&T('main').includes('读完，今天')`), '做完的和读完的书'); await snap('4-做完的'); await hit(row('写这封信时'), '擦掉'); ok(await g(`return !${row('写这封信时')}`), '擦掉自己记的'); await g(`${row('常人')}.querySelector('.tick').click();await new Promise(r=>setTimeout(r,250))`); await tab('open'); ok(await g(`return !!${row('常人')}&&!!${sect('忏悔录')}`), '去掉勾，问题回到书下面');
    console.log('句子'); await tab('line', 700); ok(await g(`return T('.say').length>5&&$$('.slip').length>8&&$('#who').hidden`), '一幅画、一句话，下面是最近的'); await snap('5-句子'); const was = await g(`return T('.say')`); let moved = false; for (let i = 0; i < 6 && !moved; i++) { await hit(`$('article')`, '换一句'); moved = await g(`return T('.say')`) !== was; } ok(moved, '换一句');
    await g(`$('#text').value='孤独';$('#text').dispatchEvent(new Event('input'));await new Promise(r=>setTimeout(r,450))`); ok(await g(`return !$('article')&&$$('.slip').length>0&&$$('.slip p').some(p=>p.textContent.includes('孤独'))`), '能搜');
    await tab('open'); await g(`$('#list').scrollTop=9999`); await snap('7-翻到底'); await tab('line'); console.log('夜里'); await g(`$('#back')?.remove()`); nativeTheme.themeSource = 'dark'; await tab('open'); await z(300); await snap('6-夜里'); nativeTheme.themeSource = 'light';
    console.log('去书里'); const b = makeBooks(dir); await m(`await window.app.addBooks(await window.api.add([${JSON.stringify(b.epub)}]));const id=[...S.books.values()].find(b=>b.title==='野草').id;const x=await window.api.putExcerpt({bookId:id,quote:'当我沉默着的时候',note:'为什么是沉默？'});S.ex.set(x.id,x);window.app.goShelf()`); item.click(); await until(g, `!!${sect('野草')}`, '新书'); ok(await g(`return !!${row('为什么是沉默？')}`), '刚写的问题已经在了');
    await hit(sect('野草'), '野草'); await until(m, `S.at==='read'&&S.reader?.here`, '翻开'); ok(await m(`return S.book.title==='野草'`), '点书名就翻到那本'); await m(`window.app.goShelf()`); await g(`${row('为什么是沉默？')}.querySelector('.src').click()`); await until(m, `S.at==='read'&&S.reader?.here`, '那一句'); ok(true, '点原句回到书里'); ok(!await g(`return (await window.api.glassWhere())`), '去过就清掉');
    await z(600); const file = JSON.parse(fs.readFileSync(path.join(lib, 'library.json'))); ok(Object.values(file.todos).length === 2 && Object.values(file.todos).every((t) => !t.rest), '记下的事都存在本机');
    const odd = errors.filter((e) => !/Content Security Policy|ERR_/i.test(e)); ok(!odd.length, '没有意外报错 ' + odd.slice(0, 3).join(' | ').slice(0, 300));
  } catch (e) { bad++; console.log('  ✗', e.message); await snap('x-出错').catch(() => {}); }
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch { /* 还有文件在写，临时文件夹留给系统清 */ } console.log(bad ? `${bad} 处不对` : '都对'); app.exit(bad ? 1 : 0);
});
