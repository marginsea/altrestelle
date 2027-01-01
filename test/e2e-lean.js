// 按钮少而不缺：平时露着几个，收进“更多”的都还在、都点得动。静默，不连外网。用法：electron test/e2e-lean.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-lean-')), shots = process.argv[2];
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
  for (const t of ['生命的泥委弃在地面上', '不生乔木，只生野草']) { await select(t); await until(`!$('#pop').hidden`, '弹条'); await click('划线', '#pop'); await z(300); }
  await js(`let k=0;for(const [t,v] of ${JSON.stringify(Object.entries(D))})for(const [c,s,n] of v.q.slice(0,2)){const x=await window.api.putExcerpt({bookId:window.B,quote:s,chapter:c,note:n,source:'local',created:Date.now()-++k*864e5});S.ex.set(x.id,x)}`);
  await step(async () => {
    console.log('阅读页'); await js(`$('#rail .slip').classList.add('on')`); await snap('2-阅读页'); await count('#bar', 11, '顶上'); await count('#rail .slip:first-child .tools', 3, '页边卡片');
    await select('但我坦然，欣然'); await until(`!$('#pop').hidden`, '弹条'); await snap('3-选中一句'); await count('#pop', 5, '选中一句'); await click('更多', '#pop'); await snap('3b-选中一句更多'); await has(['释义', '换笔', '写在页边'], '选中后的更多'); await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
    await click('更多', '#bar'); await snap('2b-阅读页更多'); await has(['在书里找', '文章', '时间'], '阅读页更多'); await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await click('画布', '#bar'); await until(`!$('#boardPane').hidden`, '画布'); ok(await js(`return $('#boardBtn').getAttribute('aria-pressed')==='true'`), '开着的有记号'); await click('画布', '#bar'); await until(`$('#boardPane').hidden`, '再点一次收起'); ok(true, '再点一次收起');
    await click('更多', '#bar'); await click('在书里找', '#pop'); await until(`!$('#drawer').hidden&&!$('#findForm').hidden`, '找'); await js('cmd.closeDrawer()'); await z(500); await click('分格', '#bar'); await until(`!$('#look').hidden&&$('#look').classList.contains('cells')`, '分格'); await js(`$('#look').hidden=true`); ok(true, '找、分格都打得开');
    await click('更多', '#rail .slip:first-child'); await snap('2c-页边更多'); await has(['版型', '换画', '拷贝卡片图', '存成图片', '写进文章', '连到文章', '送给书友'], '页边卡片更多');
  });
  await step(async () => {
    console.log('书架'); await js('app.goShelf()'); await z(700); await snap('1-书架'); await count('#right .top', 5, '书架顶上'); await count('#lead .acts', 2, '左页');
    await click('更多', '#right .top'); await snap('1b-书架更多'); await has(['阅读报告', '书友', '开场', '微信读书网页版', '微信读书密钥', 'AI 调控台'], '书架更多'); await click('更多', '#lead'); await snap('1c-左页更多'); await has(['这本书的页面', '读完签名', '送给书友', '换封面', '拿走'], '左页更多');
    ok(await js(`return $('#lead').classList.contains('pure')&&!!$('#lead .art .cover.pure i')`), '新书先用纯色'); await js(`[...$$('#pop button')].find(b=>b.textContent==='换封面').click()`); await until(`$$('#plates .faces button').length===30`, '十种纯色、二十幅画'); await z(900); await snap('1d-换封面');
    await js(`$('#plates .faces [title*="春天"]').click()`); await until(`$('#lead .art').offsetHeight&&!$('#lead').classList.contains('pure')`, '换成画'); await z(500); await snap('1e-换成画'); ok(await js(`return S.books.get(S.lead).art==='ridge'&&!$('#lead .art .cover')`), '换封面记住了');
  });
  await step(async () => {
    console.log('卡片'); await js('app.openCards(window.B)'); await until(`$$('#wall .slip').length>5`, '卡片墙'); await z(500); await js(`$('#wall .slip').classList.add('on')`); await snap('4-卡片墙'); await count('#cards > .top', 4, '卡片页顶上'); await count('#wall .slip.on .tools', 4, '墙上卡片');
    await js(`$('#wall .card').click()`); await z(800); await snap('5-展开卡片'); await count('#big .tools', 5, '展开卡片'); await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await z(700); await js(`$('#wall .slip').classList.add('on')`);
    await click('更多', '#cards > .top'); await snap('4b-卡片页更多'); await has(['导图', '画布', '导出文字'], '卡片页更多'); await click('更多', '#wall .slip.on'); await snap('4c-墙上更多'); await has(['回到书里', '版型', '存成图片'], '墙上更多');
    await js(`$('#wall .card').click()`); await z(800); await click('更多', '#big'); await snap('5b-展开更多'); await has(['拷贝卡片图', '存成图片', '写进文章', '连到文章', '送给书友'], '展开更多'); await click('存成图片', '#pop'); for (let i = 0; i < 60 && !fs.readdirSync(dir).some((f) => f.endsWith('.png')); i++) await z(100); ok(fs.readdirSync(dir).some((f) => f.endsWith('.png')), '从单子里存图');
    await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await z(600);
  });
  await step(async () => {
    console.log('导图、画布、文章'); await js(`app.openCards(window.B)`); await z(300); await js('cmd.mapOf()'); await until(`S.at==='map'&&!$('#mapPane').hidden`, '导图'); await js(`app.canvas.create?.(true)`); await z(700); await snap('6-导图'); await count('#mapPane .mbar', 3, '导图'); await click('更多', '#mapPane'); await snap('6b-导图更多'); await has(['撤销', '改竖排', '改名', '存图', '导出文字', '删掉'], '导图更多');
    await js(`$('#pop').hidden=true;cmd.essayNew()`); await until(`S.at==='essay'&&$('.ebar')`, '文章'); await z(600); await snap('7-文章'); await count('.ebar', 7, '文章');
  });
  const e = errors.filter((m) => !/Content Security Policy|Failed to load|ERR_|ResizeObserver loop/i.test(m)); ok(!e.length, '没有意外报错 ' + e.slice(0, 2).join(' | '));
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch { /* 还有文件在写，临时文件夹留给系统清 */ } console.log(bad ? `${bad} 处不对` : '都对'); app.exit(bad ? 1 : 0);
});
