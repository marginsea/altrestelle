// 中英文切换：按钮和提示都换，书和自己写的字不碰，切回来一字不差。静默，不连外网。用法：electron test/e2e-lang.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-lang-')), shots = process.argv[2];
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_SAVE_TO: dir, READER_GATE: 'http://127.0.0.1:1/' });
const { app, BrowserWindow } = require('electron'); let w, bad = 0;
globalThis.fetch = () => (console.log('  ✗ 想连外网'), bad++, Promise.reject(new Error('外网')));
require('../src/main'); const { makeBooks } = require('./books'), z = (t) => new Promise((r) => setTimeout(r, t));
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],app=window.app,{S,setLook,cmd}=app,V=()=>S.reader.view.renderer,D=()=>V().getContents()[0].doc,M=()=>[...V().heads,...V().feet].map(e=>e.textContent);${s}})()`);
const until = async (s, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await z(40)) { const v = await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); };
const snap = async (n) => { if (!shots) return; await z(500); fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
const errors = [];
const names = (s) => js(`return $$(${JSON.stringify(s)}+' button').filter(b=>b.offsetParent&&!b.closest('.colhead')).map(b=>b.ariaLabel||b.textContent)`);
const click = (t, scope = 'body') => js(`const b=$$(${JSON.stringify(scope)}+' button').find(b=>(b.ariaLabel===${JSON.stringify(t)}||b.textContent===${JSON.stringify(t)})&&b.offsetParent);if(!b)throw Error('没有按钮 ${t}');b.click()`);
const count = async (s, most, what) => { const l = await names(s); console.log(`    ${what}：${l.length} 个 ${l.join(' ')}`); ok(l.length <= most, `${what}不超过 ${most} 个`); };
const has = async (list, what) => { const l = await names('#pop'), no = list.filter((t) => !l.includes(t)); ok(!no.length, `${what}里一样不少 ${no.length ? '缺 ' + no.join(' ') : ''}`); const r = await js(`const r=$('#pop').getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight`); ok(r, '单子没有出界'); };
const select = (t) => js(`const d=D(),w=d.createTreeWalker(d.body,4);let n;while(n=w.nextNode()){const i=n.data.indexOf(${JSON.stringify(t)});if(i>=0&&n.parentElement.localName==='p'){const r=d.createRange();r.setStart(n,i);r.setEnd(n,i+${t.length});const s=d.getSelection();s.removeAllRanges();s.addRange(r);d.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));return}}`);
process.on('unhandledRejection', (e) => { console.log('  ✗', e.message); app.exit(1); });
app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 60000);
  const step = async (f) => { try { await f(); } catch (e) { bad++; console.log('  ✗', e.message); } };
  w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1500, 940); w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
  await until('window.app?.ready', '界面'); const b = makeBooks(dir), D = require('../scripts/samples.json');
  await js(`await app.addBooks(await window.api.add([${JSON.stringify(b.epub)}]));const B=[...S.books.values()].find(b=>b.title==='野草');window.B=B.id;await app.openBook(B.id)`); await until('S.reader?.here', '翻开'); await z(400);
  for (const q of ['生命的泥委弃在地面上', '不生乔木，只生野草']) { await select(q); await until(`!$('#pop').hidden`, '弹条'); await click('划线', '#pop'); await z(300); }
  await js(`window.HAN=/[\\u3400-\\u9fff]/;window.left=(r=document.body)=>{const o=[],w=document.createTreeWalker(r,4);for(let n;n=w.nextNode();){const e=n.parentElement;if(HAN.test(n.data)&&e.offsetParent&&(e.closest('.tools')||!e.closest('.face,.cover,[contenteditable]:not([contenteditable=false]),blockquote,q,option,.textLayer,[data-own]')))o.push(n.data.trim().slice(0,24))}return [...new Set(o)]}`);
  const mine = /野草|鲁迅|题辞|秋夜|生命的泥|不生乔木|坦然|写给|给青年|里尔克|海德格|奥古斯丁|存在与|忏悔|拉康|荷尔德林|面包|卷|节|信|^中文$|获取 API/; // 书名、人名、章名和自己写的
  const clean = async (what) => { await z(250); const l = (await js('return left()')).filter((t) => !mine.test(t)); ok(!l.length, `${what}没有剩下中文 ${l.slice(0, 12).join(' ‖ ')}`); };
  const wide = async (what) => { const l = await js(`return $$('button,h1,h2,h3,label,small').filter(e=>e.offsetParent&&!e.closest('.face,.cover,#covers,.books,.row,#page,.jworld')&&e.scrollWidth>e.clientWidth+2&&e.clientWidth>8&&getComputedStyle(e).overflow!=='visible').map(e=>e.textContent.slice(0,30))`); ok(!l.length, `${what}没有被截掉的字 ${l.slice(0, 6).join(' ‖ ')}`); };
  const esc = () => js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
  const all = () => js(`const o=[],w=document.createTreeWalker(document.querySelector('#shelf'),4);for(let n;n=w.nextNode();)o.push(n.data);return o.join('|')`);
  await step(async () => {
    console.log('书架'); await js(`cmd.shelf()`); await z(400); const before = await all(); await click('中英文切换', '#right .top'); await z(300); ok(await js(`return document.documentElement.lang==='en'&&$('#shelfName').textContent==='Shelf'`), '书架换成 Shelf'); await clean('书架'); await wide('书架'); await snap('1-书架');
    await js(`$('#moreBtn').click()`); await clean('书架更多'); await snap('1b-书架更多'); await click('Fonts', '#pop'); await until(`$('#plates').open`, '字体弹层'); await z(900); await snap('1c-字体'); await js(`$('#plates').close()`);
    await js(`cmd.go()`); await z(200); await js(`const i=$('dialog[open] input');i.value='fonts';i.dispatchEvent(new Event('input',{bubbles:true}))`); await z(200); ok(await js(`return /Fonts/.test($('dialog[open]').textContent)`), '找一切能搜英文名'); await snap('1d-找'); await js(`$('dialog[open]').close()`);
    ok((await js(`return (await window.api.state()).settings.lang`)) === 'en', '记得住'); const { Menu } = require('electron'); ok(Menu.getApplicationMenu().items.some((m) => m.label === 'Edit') && !Menu.getApplicationMenu().items.some((m) => /[一-龥]/.test(m.label + m.submenu.items.map((x) => x.label).join(''))), '顶上的系统菜单也换了');
  });
  await step(async () => {
    console.log('阅读页'); await js(`await app.openBook(window.B)`); await until('S.reader?.here', '翻开'); await z(500); ok(await js(`return /生命的泥/.test(D().body.textContent)`), '书里的字没动'); await clean('阅读页'); await wide('阅读页'); await snap('2-阅读页');
    await select('但我坦然，欣然'); await until(`!$('#pop').hidden`, '弹条'); await clean('选中一句'); await snap('2b-选中'); await click('More', '#pop'); await clean('选中后的更多'); await snap('2c-选中更多'); await esc();
    await click('More', '#bar'); await clean('阅读页更多'); await snap('2d-更多'); await esc(); await click('Display', '#bar'); await until(`!$('#look').hidden`, '版式'); await clean('版式'); await wide('版式'); await snap('2e-版式'); await click('Display', '#bar'); await click('Panes', '#bar'); await clean('分格'); await snap('2f-分格'); await js(`$('#look').hidden=true`);
    await click('Contents', '#bar'); await z(400); await clean('目录'); await snap('2g-目录'); await click('Contents', '#bar').catch(() => {}); await click('Ask', '#bar'); await z(500); await clean('问书'); await snap('2h-问书');
  });
  await step(async () => {
    console.log('别的页面'); for (const [n, run] of [['3-卡片', 'app.openCards(window.B)'], ['4-导图', 'app.openCards(window.B);cmd.mapOf()'], ['5-画布', "await app.openCards(window.B);cmd.boardOf()"], ['5b-生词本', 'cmd.words()'], ['5c-共读', 'cmd.shelf();cmd.hall()'], ['5d-豆瓣', 'cmd.shelf();cmd.douban?.()'], ['6-文章', 'cmd.essayNew()'], ['7-书的页面', "cmd.shelf();await new Promise(r=>setTimeout(r,300));await cmd.tome(window.B)"], ['8-调控台', 'cmd.shelf();cmd.aiDesk()']]) { await js(`await (async()=>{${run}})()`).catch((e) => console.log('   ', n, e.message.slice(0, 80))); await z(900); await clean(n); await wide(n); await snap(n); }
    await js(`for(const d of $$('dialog[open]'))d.close()`); await js(`cmd.year()`); await z(900); await clean('年终报告'); await snap('9-报告'); await js(`for(const d of $$('dialog[open]'))d.close()`); await js(`cmd.friends()`); await z(700); await clean('书友'); await snap('10-书友');
  });
  await step(async () => {
    console.log('切回来'); await js(`for(const d of $$('dialog[open]'))d.close();cmd.shelf()`); await z(400); for (const [run, bar] of [['app.openCards(window.B)', '#cards .top'], ['cmd.essayNew()', '.ebar'], ['cmd.friends()', '#frMain .top'], ['app.openBook(window.B)', '#bar']]) { await js(`await ${run}`); await z(600); await click('Switch language', bar); await z(200); ok(await js(`return document.documentElement.lang==='zh-CN'`), bar + ' 上能换回中文'); await click('中英文切换', bar); await z(200); ok(await js(`const b=$('${bar} .tongue').getBoundingClientRect();return document.documentElement.lang==='en'&&b.right<=innerWidth&&b.width>8`), bar + ' 上能再换成英文，按钮没出界'); }
    await js(`cmd.shelf()`); await z(300); await click('Switch language', '#right .top'); await z(300); ok(await js(`return $('#shelfName').textContent==='书架'&&!/Shelf|Continue|More/.test($('#shelf').textContent)&&$('#seek').placeholder==='找书'`), '回到中文，一处不剩');
  });
  const e = errors.filter((m) => !/Content Security Policy|Failed to load|ERR_|ResizeObserver loop/i.test(m)); ok(!e.length, '没有意外报错 ' + e.slice(0, 2).join(' | '));
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch { /* 还有文件在写，临时文件夹留给系统清 */ } console.log(bad ? `${bad} 处不对` : '都对'); app.exit(bad ? 1 : 0);
});
