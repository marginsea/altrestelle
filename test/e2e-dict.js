// 查词、难词、生词本，静默，不连外网。用法：electron test/e2e-dict.js [截图目录] [只跑 book 或 pdf]
const fs = require('fs'), os = require('os'), path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-dict-')), shots = process.argv[2], only = process.argv[3];
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_SAVE_TO: dir });
const { app, BrowserWindow } = require('electron'); let w, bad = 0;
const real = globalThis.fetch; globalThis.fetch = (u, o) => { console.log('  ✗ 想连外网', String(u)); bad++; return Promise.reject(new Error('外网')); };
require('../src/main'); const { makeEnglish } = require('./english'), z = (t) => new Promise((r) => setTimeout(r, t));
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],{S,lexis,hints,words,panes,cmd}=window.app,D=()=>S.reader.pages?document:S.reader.view.renderer.getContents()[0].doc,F=()=>S.reader.pages?{x:0,y:0}:D().defaultView.frameElement.getBoundingClientRect(),H=()=>[...(S.reader.view?.renderer.getContents()[0].overlayer.element.querySelectorAll('g.hints text')??[])],V=()=>H().filter(e=>{const r=e.getBoundingClientRect(),p=$('#page').getBoundingClientRect();return r.left>=p.left&&r.right<=p.right&&r.top>=p.top&&r.bottom<=p.bottom});${s}})()`);
const until = async (s, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await z(40)) { const v = await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); };
const snap = async (n) => { if (!shots) return; await z(450); fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
const press = (t, scope = '#pop') => js(`const b=$$(${JSON.stringify(scope)}+' button').find(b=>b.textContent===${JSON.stringify(t)}&&b.offsetParent);if(!b)throw Error('没有按钮 ${t}：'+$$(${JSON.stringify(scope)}+' button').map(b=>b.textContent));b.click()`);
// 一个词在屏幕上的位置：真的用鼠标去点
const spot = (t, nth = 0) => js(`const d=D(),root=S.reader.pages?$('.pdf'):d.body,w=d.createTreeWalker(root,4),p=$('#page').getBoundingClientRect(),f=F();let n,k=0;while(n=w.nextNode()){if(n.parentElement.closest('style,script,.hintbox'))continue;for(let i=n.data.indexOf(${JSON.stringify(t)});i>=0;i=n.data.indexOf(${JSON.stringify(t)},i+1)){const r=d.createRange();r.setStart(n,i);r.setEnd(n,i+${t.length});const q=r.getClientRects()[0];if(!q)continue;const x=q.left+q.width/2+f.x,y=q.top+q.height/2+f.y;if(x>p.left&&x<p.right&&y>p.top+4&&y<p.bottom-4&&k++===${nth})return{x:Math.round(x),y:Math.round(y)}}}return null`);
const click = async ({ x, y }, n = 1) => { for (const type of ['mouseDown', 'mouseUp']) w.webContents.sendInputEvent({ type, x, y, button: 'left', clickCount: n }); };
const tap = async (t, nth) => { if (await js(`return !$('#pop').hidden`)) { await js(`S.reader.clear();S.sel=null;$('#pop').hidden=true`); await z(750); } const p = await spot(t, nth); if (!p) throw new Error('眼前没有 ' + t); await click(p); await until(`!$('#pop').hidden&&$('#pop').className==='dict'&&lexis.sel===S.sel&&S.sel.quote.includes(${JSON.stringify(t)})`, '词典卡 ' + t); };
const card = () => js(`return $('#pop').innerText`);

app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 56000);
  try {
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1320, 860); const errors = []; w.webContents.on('console-message', (e) => { if (e.level === 'error') !/ResizeObserver loop/.test(e.message) && errors.push(e.message); });
    await until('window.app?.ready', '界面'); const b = await makeEnglish(dir, only); await js(`await window.app.addBooks(await window.api.add(${JSON.stringify([b.epub, b.pdf].filter(Boolean))}))`);
    if (only !== 'pdf') {
      await js(`await window.app.openBook([...S.books.values()].find(b=>b.ext==='epub').id)`); await until('S.reader?.here', '翻开'); await until('S.book.en', '认出是英文书');
      console.log('点词就查'); const text0 = await js('return D().body.textContent');
      await tap('supplanted'); let t = await card(); ok(/supplant/.test(t) && /排挤/.test(t) && /supplanted 是 supplant 的过去式/.test(t), '点一下就出本词、音标和意思'); ok(await js(`const p=$('#pop').getBoundingClientRect();return p.left>=0&&p.right<=innerWidth&&p.top>=0&&p.bottom<=innerHeight`), '卡片不出窗口'); ok(await js(`return S.sel.quote`) === 'supplanted', '词是选中的'); await snap('d1-点词');
      const cost = await js(`const t=performance.now();for(let i=0;i<20;i++)await window.api.look('fragmentary','','');return (performance.now()-t)/20`); ok(cost < 30, `查一次 ${cost.toFixed(1)} 毫秒`);
      await click(await spot('supplanted')); await z(300); ok(await js(`return $('#pop').hidden`), '再点同一个词，收起来');
      await tap('off'); t = await card(); ok(/take off/.test(t), `隔着变化认出词组`); await snap('d2-词组'); await js(`$('#pop').hidden=true`);
      await tap('homicide'); if (await js(`return !$('#pop .deep').offsetParent`)) await press('词根'); await z(100); t = await card(); ok(/人/.test(t) && /切，杀/.test(t), '词根有中文'); await snap('d3-词根');
      await tap('ubiquitous'); ok(await js(`return !!$('#pop .deep').offsetParent`) && /omnipresent/.test(await card()), '展开过一次，下次还是展开的；近义词在里面'); await js(`$('#pop .deep').hidden=true`);
      await js(`$$('#pop .sense').find(b=>/无所不在/.test(b.textContent)).click()`); await until(`S.book.glosses?.length===1`, '注在下面'); ok(await js(`return D().querySelector('x-gloss').dataset.t`) === '无所不在的' && await js(`return $('#pop').hidden`), '点一个意思，就写在词下面，没用 AI'); ok(await js('return D().body.textContent') === text0, '书里的字没动');
      await tap('ubiquitou'); ok(await js(`return S.sel.quote`) === 'ubiquitous', '注过的词再点，还是整个词'); await js(`$('#pop').hidden=true;S.reader.clear();S.sel=null`);
      await tap('fragmentary'); await press('更多'); await until(`$('#pop').className!=='dict'`, '平常那一条'); ok(await js(`return $$('#pop button').map(b=>b.textContent).includes('写想法')`), '“更多”里是平常那些'); await js(`S.reader.clear();S.sel=null;$('#pop').hidden=true`);
      const blank = await js(`const p=$('#page').getBoundingClientRect();return{x:Math.round(p.left+p.width/2),y:Math.round(p.top+p.height/2)}`); await click(blank); await z(300); ok(await js(`return $('#pop').hidden`), '点空白处不查');
      console.log('难词'); ok(await js(`return H().length`) === 0, '没挑水平就不注'); await js(`cmd.look()`); ok(await js(`return $$('#look .r span').some(e=>e.textContent==='难词')`), '英文书的“版式”里有难词这一行'); await snap('d4-版式');
      await press('六级', '#look'); await until('H().length>4', '难词写出来'); await js(`$('#look').hidden=true`); await z(300); const got = await js(`return V().map(e=>e.textContent)`); console.log('   ', got.join(' ')); ok(got.length > 4, `眼前注了 ${got.length} 个`); ok(!(await js(`return hints.doc.hits.map(h=>h.w)`)).some((x) => /^(the|father|Virgil|Homer|Ennius)$/.test(x)), '常见词和人名不注');
      ok(await js(`const l=V().map(e=>e.getBoundingClientRect());return l.every((a,i)=>l.every((b,j)=>i>=j||a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+3||b.bottom<=a.top+3))`), '互不压着'); await snap('d5-难词');
      ok(await js(`const f=F(),d=D(),r=d.createRange(),t=[],w=d.createTreeWalker(d.body,4);let n;while(n=w.nextNode()){if(!n.data.trim()||n.parentElement.closest('style,script'))continue;r.selectNodeContents(n);for(const k of r.getClientRects())t.push({l:k.left+f.x,r:k.right+f.x,m:k.top+f.y+k.height*.5,h:k.height})}return V().every(e=>{const a=e.getBoundingClientRect(),y=(a.top+a.bottom)/2;return t.every(k=>a.right<=k.l||a.left>=k.r||Math.abs(y-k.m)>k.h*.42)})`), '不压正文'); ok(await js('return D().body.textContent') === text0, '书里的字没动');
      const n0 = await js(`return hints.doc.hits.length`); await js(`S.reader.clear();S.sel=null`); await tap('archaic'); await press('认识了'); await until(`hints.doc.hits&&hints.doc.hits.length<${n0}`, '认识了就不注'); ok(await js(`return !hints.doc.hits.some(h=>h.k==='archaic')`), '标了“认识了”，这个词不再注');
      await js(`cmd.next()`); await z(700); ok(await js(`return V().length`) > 0, '翻页后接着注'); await snap('d6-翻页'); await js(`window.app.setLook({size:25})`); await z(500); ok(await js(`return V().length`) > 0, '换字号后重画'); await js(`window.app.setLook({size:19,paper:'night'})`); await z(300); await snap('d7-夜色'); await js(`window.app.setLook({flow:'scroll'})`); await z(600); ok(await js(`return V().length`) > 0, '滚动读也有'); await snap('d8-滚动'); await js(`window.app.setLook({flow:'page',paper:'white'})`); await z(400); await js(`await S.reader.goFraction(0)`); await z(400);
      console.log('生词本'); ok(await js(`return S.words.size`) === 0 || !(await js(`return [...S.words.keys()]`)).includes('archaic'), '点一下马上走的不收'); await tap('laudatory'); await until(`S.words.has('laudatory')`, '看了一会儿的收进来', 4000); ok(/在生词本里/.test(await card()), '卡片上写着在生词本里');
      const s = await js(`return S.words.get('laudatory').spots[0]`); ok(/^[A-Z“]/.test(s.a.trim()) && /[.!?]”?$/.test(s.b.trim()) && s.w === 'laudatory', `带着整句：${s.a}【${s.w}】${s.b}`);
      for (const x of ['fragmentary', 'disparagement', 'canonical', 'eclipsed']) { await tap(x); await press('收进生词本').catch(() => {}); await until(`S.words.size&&$('#pop .save').getAttribute('aria-pressed')==='true'`, x); }
      await js(`cmd.words()`); await until(`S.at==='words'`, '生词本'); ok(await js(`return $$('#wordList .word').length`) === 5, '五个词都在'); await snap('d9-生词本'); await press('遮住意思', '#words'); await z(200); await snap('d10-遮住'); await press('遮住意思', '#words');
      await js(`await cmd.wordsOut()`); const out = fs.readFileSync(path.join(dir, '生词本.txt'), 'utf8').split('\n'); ok(out[2].startsWith('#columns') && out.filter((l) => l.includes('\t') && !l.startsWith('#')).length === 5 && /The <b>laudatory<\/b> tone/.test(out.join()), '导出的文字 Anki 认得');
      await js(`$$('#wordList .word').find(e=>e.dataset.k==='laudatory').querySelector('footer button').click()`); await until(`S.at==='read'&&S.reader?.here`, '回到书里'); await z(400); ok(!!await spot('laudatory'), '回到那一句'); await js(`cmd.words()`); await until(`S.at==='words'`, '再开'); await js(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await until(`S.at==='read'`, 'Esc 回到书里'); ok(true, 'Esc 回到刚才那本书');
    }
    if (only !== 'book') {
      console.log('PDF'); await js(`await window.app.openBook([...S.books.values()].find(b=>b.ext==='pdf').id)`); await until(`$('.pdf .textLayer span')`, 'PDF'); await until('S.book.en', '认出是英文'); await js(`window.app.setLook({hint:'cet6'})`); await until(`$$('.hintbox span').length>3`, '页边的意思'); await z(300);
      console.log('   ', (await js(`return $$('.hintbox span').slice(0,14).map(e=>e.textContent)`)).join(' | ')); ok(await js(`const l=$$('.hintbox span').map(e=>e.getBoundingClientRect());return l.every((a,i)=>l.every((b,j)=>i>=j||a.right<=b.left||b.right<=a.left||a.bottom<=b.top+1||b.bottom<=a.top+1))`), '互不压着');
      ok(await js(`const t=$$('.textLayer span').map(e=>e.getBoundingClientRect()).filter(r=>r.width>2);return $$('.hintbox span').every(e=>{const a=e.getBoundingClientRect();return a.right<=$('.pdf').getBoundingClientRect().right&&t.every(k=>a.right<=k.left+1||a.left>=k.right-1||a.bottom<=k.top+1||a.top>=k.bottom-1)})`), '不压正文，不出边'); await snap('p1-难词');
      await tap('supplanted'); ok(/排挤/.test(await card()), 'PDF 里点词也查'); await snap('p2-点词'); await js(`$('#pop').hidden=true;S.sel=null;S.reader.clear()`);
      const cut = await spot('disparage-'); if (cut) { await click(cut); await until(`!$('#pop').hidden&&$('#pop').className==='dict'`, '断开的词'); ok(await js(`return S.sel.quote`) === 'disparagement', '行尾断成两截的词接得上'); await snap('p3-断行'); } else ok(false, '样张里没有断行的词');
      await js(`$('#pop').hidden=true;S.sel=null;S.reader.clear();window.app.setLook({hint:0})`); await z(300); ok(await js(`return $$('.hintbox > *').length`) === 0, '关掉就干净');
    }
    ok(!errors.length, '没有报错 ' + errors.slice(0, 3).join(' ; '));
  } catch (e) { bad++; console.log('  ✗', e.message); await snap('坏').catch(() => {}); }
  fs.rmSync(dir, { recursive: true, force: true }); console.log(bad ? `${bad} 处不对` : '都对'); setTimeout(() => process.kill(process.pid, 'SIGKILL'), 2500); app.exit(bad ? 1 : 0);
});
