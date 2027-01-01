// 换字体：正文和界面分开，中文和英文分开。静默，不连外网。用法：electron test/e2e-type.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-type-')), shots = process.argv[2];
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
const MAC = process.platform === 'darwin'; const OWN = require('fs').existsSync(require('path').join(__dirname, '../ui/fonts/own/hemgjord.otf')); // 公开的版本里没有这一夹字体
app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 60000);
  const step = async (f) => { try { await f(); } catch (e) { bad++; console.log('  ✗', e.message); } };
  w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1500, 940); w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
  await until('window.app?.ready', '界面'); const b = makeBooks(dir), D = require('../scripts/samples.json');
  await js(`await app.addBooks(await window.api.add([${JSON.stringify(b.epub)}]));const B=[...S.books.values()].find(b=>b.title==='野草');window.B=B.id;await app.openBook(B.id)`); await until('S.reader?.here', '翻开'); await z(400);
  const face = (sel, doc = 'document') => js(`const e=${doc}.querySelector(${JSON.stringify(sel)});return getComputedStyle(e).fontFamily`);
  const tap = (name) => js(`const b=$$('#plates .tys button').find(b=>b.querySelector('small').textContent===${JSON.stringify(name)});if(!b)throw Error('没有 ${name}');b.click()`.replace('${name}', name));
  await step(async () => {
    console.log('正文'); await js(`$('#lookBtn')?.click()`); if (await js(`return $('#look').hidden`)) await click('版式', '#bar'); await until(`!$('#look').hidden`, '版式'); await snap('1-版式'); await js(`$('#look .fnow').click()`); await until(`$('#plates').open`, '字体弹层'); await js(`await document.fonts.ready`); await z(1200); await snap('2-正文字体');
    ok(await js(`return $$('#plates .tys:not(.en) button').length`) >= (OWN ? 14 : 13), '中文有十几款'); ok(await js(`return $$('#plates .tys.en button').length`) >= (OWN ? 17 : 9) - (MAC ? 0 : 4), '英文有好些款');
    const bad1 = await js(`const o=[];for(const s of $$('#plates .tys span')){const f=getComputedStyle(s).fontFamily.split(',')[0].replaceAll('"','').trim(),l=await document.fonts.load('23px "'+f+'"',s.textContent).catch(()=>null);if(/^(Cn|En)-/.test(f)&&!l?.length)o.push(f)}return o`); ok(!bad1.length, '每款字体文件都装得上 ' + bad1.join(' '));
    await tap('龙藏体'); await tap(MAC ? 'Iowan Old Style' : 'Palatino'); ok((MAC ? /^"?En-iowan/ : /^"?En-palatino/).test(await face('p', 'D()')) && /Cn-longcang/.test(await face('p', 'D()')), '书里换成了龙藏体加英文那款'); ok(!/longcang/.test(await face('body')), '界面没跟着变');
    ok(await js(`return !/Eq-/.test(getComputedStyle(D().querySelector('p')).fontFamily)`), '中文书的引号还是中文的');
    await click('好了', '#plates'); await z(700); await snap('3-书里'); ok(/龙藏体，(Iowan|Palatino)/.test(await js(`return $('#look .fnow').textContent`)), '版式里写着现在是哪款'); await click('换回原来的', '#look'); ok(/^"?Noto/.test(await face('p', 'D()')), '换回原来的');
  });
  await step(async () => {
    console.log('界面'); await js(`cmd.shelf?.()`); for (const [cn, en, n] of [['霞鹜文楷', OWN ? 'Last Chapter' : 'IM Fell', '4'], ['京華老宋', MAC ? 'Baskerville' : 'Palatino', '5'], ['鸿雷拙书', OWN ? 'Fountain Pen' : 'Georgia', '6']]) { await js(`document.querySelector('#moreBtn').click()`); await click('字体', '#pop'); await until(`$('#plates').open`, '字体弹层'); await tap(cn); await tap(en); await z(500); if (n === '4') await snap('4a-界面字体'); await click('好了', '#plates'); await z(300); await snap(n + '-书架'); }
    ok(/Cn-zhuoshu/.test(await face('body')) && (OWN ? /^"?En-pen/ : /^"?En-georgia/).test(await face('body')), '界面换成鸿雷拙书加英文'); ok((await js(`return (await window.api.state()).settings.uiFont`)) === 'zhuoshu', '记得住');
  });
  const e = errors.filter((m) => !/Content Security Policy|Failed to load|ERR_|ResizeObserver loop/i.test(m)); ok(!e.length, '没有意外报错 ' + e.slice(0, 2).join(' | '));
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch { /* 还有文件在写，临时文件夹留给系统清 */ } console.log(bad ? `${bad} 处不对` : '都对'); app.exit(bad ? 1 : 0);
});
