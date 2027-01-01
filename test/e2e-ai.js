// 讲解，静默，用假的 DeepSeek 接口，不连外网、不花钱。用法：electron test/e2e-ai.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-ai-')), shots = process.argv[2], PORT = 18000 + process.pid % 20000;
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_SAVE_TO: dir, READER_CLIP: '  刚从书里复制的一句\n', READER_GATE: `http://127.0.0.1:${PORT}/gate`, READER_AI: `http://127.0.0.1:${PORT}/chat/completions` });
const { app, BrowserWindow, session } = require('electron');
const z = (t) => new Promise((r) => setTimeout(r, t));
const A = '他说自己这一生像委弃在地上的泥，没有长出成材的乔木，只长了些野草。乔木是人人看得见的功业，野草是没人在意的短文章，这里先把自己放低了。\n\n“这是我的罪过”一句，话说得谦卑，下文却立刻转去写野草怎样夺取生存。**认罪之中带着自负**，这是我的理解，原文没有明说。<img src=x onerror="window.hacked=1">';
const THINK = ['先看这句话在问什么。乔木和野草并排放着，不是在讲植物，是在讲自己写下的东西。\n\n', '接着看“不生”和“只生”。一个否定，一个限定，语气先往下压，读者会以为他在认错。\n\n', '再看下文。野草根本不深，花叶不美，却吸取露，吸取水，各各夺取它的生存。夺取这个词很硬。\n\n', '所以谦词里藏着自负，不过这是推出来的，原文没有直说，回答时要分清。'];
const TIP = '\n\n<线索>\n问｜他为什么说自己只生野草\n因｜乔木是功业，野草是没人在意的短文章\n故｜他先把自己放低，说这是罪过\n转｜下文却写野草夺取生存，语气变硬\n故｜认罪之中带着自负\n词｜乔木｜人人看得见的功业\n词｜野草｜他写下的那些短文章\n疑｜自负是我的理解，原文没有明说\n</线索>';
let mode = 'ok', got = [], hung = 0;
const tried = []; const serve = http.createServer((q, r) => { let b = ''; q.on('data', (c) => { b += c; }).on('end', async () => {
  if (q.url === '/gate') { r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify({ books: [{ bookId: '77', title: '会员书', author: '某人', readerLink: 'https://weread.qq.com/web/reader/x' }], updated: [], chapters: [], reviews: [], book: {} })); }
  if (JSON.parse(b).messages[0].content === '回一个字：好') { tried.push(q.headers.authorization); r.statusCode = +mode || 200; return r.end('{}'); }
  got.push({ auth: q.headers.authorization, path: q.url, ...JSON.parse(b) });
  if (mode === 401 || mode === 402) { r.statusCode = mode; return r.end('{"error":{"message":"x"}}'); }
  r.setHeader('content-type', 'text/event-stream'); const send = (x) => r.write(`data: ${JSON.stringify(x)}\n\n`), last = got.at(-1);
  r.write(': keep-alive\n\n'); if (last.thinking?.type === 'enabled') { for (const t of THINK) { send({ choices: [{ delta: { reasoning_content: t } }] }); await z(200); } await z(shots ? 1500 : 200); }
  if (mode === 'other') send({ choices: [{ delta: { content: '<think>心里话' } }] }), send({ choices: [{ delta: { content: '</think>' } }] });
  const text = Buffer.from(`data: ${JSON.stringify({ choices: [{ delta: { content: A.slice(0, 20) } }] })}\n\n`); r.write(text.subarray(0, 60)); await z(30); r.write(text.subarray(60)); // 故意从一个汉字中间断开
  if (mode === 'hang') { r.on('close', () => { hung++; }); return; }
  for (let i = 20; i < A.length; i += 24) { send({ choices: [{ delta: { content: A.slice(i, i + 24) } }] }); await z(8); }
  for (let i = 0; i < TIP.length; i += 7) { send({ choices: [{ delta: { content: TIP.slice(i, i + 7) } }] }); await z(3); }
  send({ choices: [{ delta: {}, finish_reason: 'stop' }] }); send({ choices: [], usage: { total_tokens: 1832 } }); r.end('data: [DONE]\n\n');
}); });
serve.listen(PORT, '127.0.0.1'); const OTHER = PORT + 20000; http.createServer((q, r) => serve.emit('request', q, r)).listen(OTHER, '127.0.0.1');
// 测试绝不连外网：主进程只许连本机
const real = globalThis.fetch; globalThis.fetch = (u, o) => new URL(u).hostname === '127.0.0.1' ? real(u, o) : (console.log('  ✗ 想连外网', new URL(u).hostname), bad++, Promise.reject(new Error('外网')));
require('../src/main');
const { makeBooks } = require('./books');
let w, bad = 0;
const js = (s) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],{S,talk}=window.app;${s}})()`);
const until = async (s, what, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await z(30)) { const v = await js(`return ${s}`).catch(() => 0); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); };
const snap = async (n) => { if (!shots) return; await z(600); fs.writeFileSync(path.join(shots, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
const click = (t, scope = 'body') => js(`const b=$$(${JSON.stringify(scope)}+' button').find(b=>b.textContent===${JSON.stringify(t)}&&b.offsetParent);if(!b)throw Error('没有按钮 ${t}');b.click()`);
const select = (word) => js(`const d=S.reader.view.renderer.getContents()[0].doc,t=d.createTreeWalker(d.body,4);let n;while(n=t.nextNode()){const i=n.data.indexOf(${JSON.stringify(word)});if(i>=0&&n.parentElement.localName==='p'){const r=d.createRange();r.setStart(n,i);r.setEnd(n,i+${word.length});const s=d.getSelection();s.removeAllRanges();s.addRange(r);d.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));return 1}}return 0`);
const say = (t) => js(`talk.input.value=${JSON.stringify(t)};talk.input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
const done = (n) => until(`!talk.busy&&talk.turns.length===${n}`, `第 ${n} 个回答`);

app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 60000);
  session.fromPartition('persist:weread').webRequest.onBeforeRequest((_d, cb) => cb({ cancel: true }));
  try {
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1240, 840);
    const errors = []; w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    await until('window.app?.ready', '界面'); const b = makeBooks(dir);
    await js(`await window.app.addBooks(await window.api.add([${JSON.stringify(b.epub)}]));await window.app.openBook([...S.books.values()][0].id)`); await until('S.reader?.here', '翻开'); await z(500);
    ok(got.length === 0, '没点之前什么都不发');

    await select('不生乔木，只生野草'); await until('!$("#pop").hidden', '弹条'); await click('讲讲', '#pop'); await until('talk.open', '侧页');
    ok(await js(`return $$('#talk .ways button').map(b=>b.textContent).join()==='精读,问题,论证,概念,来路,展开'&&!$('#talk .ways [title]')&&!$('#talk .said').textContent.includes('慢慢走一遍')`), '只有一排名字，不自动发问'); await snap('a0-按钮');
    await click('精读', '#talk'); await until('$("#aiDesk").open', '要密钥');
    ok(await js(`return /会发到这个地址，费用/.test($('#aiDesk').textContent)`), '填密钥时说清楚发什么'); await snap('a0-密钥');
    await click('算了', '#aiDesk'); await z(150); ok(got.length === 0 && await js('return talk.open&&!talk.busy'), '不填就不发，也不卡住');
    await click('精读', '#talk'); await until('$("#aiDesk").open', '再要密钥'); await js(`const k=$('#aiDesk input[type=password]');k.value='sk-test';k.dispatchEvent(new Event('input'));$('#aiDesk .solid').click()`); await done(1);
    const r = got[0], sys = r.messages[0].content;
    ok(r.auth === 'Bearer sk-test' && r.model === 'deepseek-flash' && r.thinking.type === 'disabled' && r.stream, '请求按官方格式');
    ok(sys.includes('选中的句子：不生乔木，只生野草') && sys.includes('过去的生命已经死亡') && sys.includes('根本不深') && sys.includes('鲁迅') && r.messages[1].content.startsWith('陪我把这段慢慢走一遍'), '带上了提示词、书名作者和前后文');
    ok(sys.includes('先看它是什么体裁') && !sys.includes('两三段、两三百字以内'), '共用的底子跟着发');
    ok(await js(`const {PROMPTS,FIRST:first,promptsOf}=await import('./talk.js');return first.map(p=>p.name).join()==='精讲,分析,逻辑拆解'&&promptsOf(first)===null&&promptsOf(first.slice(1)).length===2&&promptsOf(undefined)===null&&PROMPTS.length===6`), '没改过的旧三套跟着换新，改过的留着');
    ok(await js(`return talk.turns[0].a.length===${A.length}&&!$('#talk').textContent.includes('\\ufffd')&&$('#talk .a b')?.textContent==='认罪之中带着自负'`), '回答完整，汉字没有断坏');
    ok(await js(`return !window.hacked&&!$('#talk img')`), '回答里的网页代码只当文字');
    ok(await js(`const p=S.reader.view.renderer.getContents()[0].doc,f=p.defaultView.frameElement.getBoundingClientRect(),xs=[...p.querySelectorAll('p')].flatMap(e=>[...e.getClientRects()]).map(r=>[r.left+f.x,r.right+f.x]).filter(r=>r[0]>=0&&r[0]<innerWidth);return Math.max(...xs.map(r=>r[1]))<=$('#talk').getBoundingClientRect().left`), '讲解不盖住正文'); await snap('a1-讲解');

    await click('论证', '#talk'); await until(`$('#talk .wait')?.textContent.startsWith('接着看')`, '在想'); ok(await js(`return /正在细想　\\d+ 秒/.test($('#talk .ink').textContent)`), '想的时候有墨点、秒数和正在想的那一句'); await snap('m1-在想'); await done(2); ok(got[1].model === 'deepseek-flash' && got[1].thinking.type === 'enabled' && got[1].messages.length === 4, '论证换成会思考的模型，带着上一轮');
    ok(await js(`const m=talk.turns[1].mind;return m.steps.length===4&&m.chain.length===5&&m.words.length===2&&m.doubts.length===1&&m.used===1832&&!talk.turns[1].a.includes('线索')&&!talk.turns[0].mind.steps`), '思考的步骤、逻辑链、词和拿不准的都收下，正文里不露提要');
    await js(`$$('#talk .fold').at(-1).click()`); await z(700); ok(await js(`const m=$$('#talk .mind').at(-1);return m.querySelectorAll('.steps li').length===4&&m.querySelectorAll('.chain li').length===5&&m.querySelector('.inside').offsetHeight>200&&m.querySelector('.fold').textContent.includes('想了')`), '点开能看步骤和逻辑链');
    await js(`$$('#talk .mind').at(-1).scrollIntoView()`); await snap('m2-点开'); await js(`const e=$('#talk .mind.open .words p');e.dispatchEvent(new MouseEvent('mouseenter'));$('#talk .said').scrollTop=1e5`); ok(await js(`return !$('#talk blockquote mark')||$('#talk blockquote mark').textContent==='乔木'`), '词在原文里亮起来');
    await js(`$('#talk .mind.open .cost').scrollIntoView({block:'end'})`); await snap('m3-逻辑链'); await js(`$('#talk .mind.open .words p').dispatchEvent(new MouseEvent('mouseleave'));$('#talk .mind.open .chain li').click()`); ok(await js(`const v=talk.input.value;talk.input.value='';return v.includes('他为什么说自己只生野草')`), '点一步就能接着问'); await js(`$$('#talk .fold').at(-1).click()`); await z(700);
    await js(`$$('#talk .fold')[0].click()`); await z(700); await js(`$$('#talk .mind')[0].scrollIntoView()`); await snap('m4-没先想的'); await js(`$$('#talk .fold')[0].click()`);
    await say('那“委弃”是什么意思？'); await done(3); ok(got[2].messages.at(-1).content.includes('委弃') && got[2].messages.length === 6 && !JSON.stringify(got[2].messages.slice(1)).includes('线索'), '能接着问，提要不跟着发回去'); await snap('a2-追问');
    ok(await js('return S.ex.size===0'), '没点留下来就不存'); await click('留下来', '#talk'); await until('S.ex.size===1&&$("#talk .foot span")?.textContent.includes("留在")', '留下');
    ok(await js(`const x=[...S.ex.values()][0];return x.talk.length===3&&!x.near&&x.quote==='不生乔木，只生野草'`), '这句和讲解一起存成卡片');
    await click('收起', '#talk'); await until('$("#rail .slip .hint2")', '页边有讲解'); await snap('a3-页边');

    const F = '他换了一个问题：**决断**（resolution）之后，人自由吗？\n\n> 不生乔木，只生野草\n\n==最要紧的是**重复**，不是再过一遍。== 而 1 == 1 照旧。\n\n*最后* 一句 ==也亮着==';
    const m = await js(`const {prose,bareOf}=await import('reader://app/ui/talk.js'),t=${JSON.stringify(F)},ps=prose(t),leak=[];for(let i=1;i<=t.length;i++){const x=prose(t.slice(0,i)).map(p=>p.textContent).join('').replace(/1 ==? ?1?/,'').replace('*最后*','').replace(/\\*最?后?$/,'');if(/==|\\*\\*|=$/.test(x))leak.push(x.slice(-14))}return {n:ps.length,hot:ps.flatMap(p=>[...p.querySelectorAll('.aihot')].map(e=>e.textContent)),b:ps.flatMap(p=>[...p.querySelectorAll('b')].map(e=>e.textContent)),en:ps[0].querySelector('.aien')?.textContent,cite:ps[1].className,leak,bare:bareOf(t)}`);
    ok(m.n === 4 && m.hot.join('|') === '最要紧的是重复，不是再过一遍。|也亮着' && m.b.join() === '决断,重复' && m.en === '（resolution）' && m.cite === 'cite', '高亮、加粗、英文、引文都认得 ' + JSON.stringify(m)); ok(!m.leak.length, '边写边出字时不露出记号 ' + JSON.stringify(m.leak)); ok(!/==最|\*\*|^> /m.test(m.bare), '拷走不带记号');
    ok(/==两个等号==/.test(got[0].messages[0].content) && /一字不差/.test(got[0].messages[0].content), '写法写进了系统提示词');
    // AI 调控台
    const type = (sel, v) => js(`const e=$(${JSON.stringify('#aiDesk ' + sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('input',{bubbles:true}))`), desk = async () => { await click('更多', '#bar'); await click('AI 调控台', '#pop'); await until(`$('#aiDesk').open`, '调控台'); };
    await js(`$('#rail .slip .hint2').click()`); await desk(); await z(400); ok(await js(`return $$('#aiDesk .way').map(e=>e.textContent).join()==='精读,问题,论证,概念,来路,展开'&&$('#aiDesk textarea').value.includes('慢慢走一遍')`), '调控台里看得到按钮和提示词'); await snap('a6-调控台');
    await click('加一个按钮', '#aiDesk'); await type('.name', '翻成白话'); await click('存下', '#aiDesk'); ok(await js(`return $('#aiDesk').open&&$('#aiDesk [role=alert]').textContent.includes('翻成白话')`), '没写内容不让存');
    await type('textarea', '把它翻成大白话'); await click('问题', '#aiDesk'); await click('删掉', '#aiDesk'); await click('论证', '#aiDesk'); await click('往后', '#aiDesk'); await z(200); await snap('a6b-自己加的'); await click('存下', '#aiDesk'); await until(`!$('#aiDesk').open`, '存下');
    ok(await js(`return $$('#talk .ways button').map(b=>b.textContent).join()==='精读,概念,论证,来路,展开,翻成白话'&&(await window.api.state()).settings.prompts.length===6&&!$('#talk').textContent.includes('把它翻成')`), '增删、换次序后按钮跟着变，侧页上不出现提示词');
    await desk(); await type('.name', '改乱了'); await click('算了', '#aiDesk'); ok(await js(`return !$('#talk').textContent.includes('改乱了')`), '算了就不改');
    await click('翻成白话', '#talk'); await done(4); ok(got.at(-1).messages.at(-1).content === '把它翻成大白话' && await js(`return $$('#talk .q').at(-1).textContent==='翻成白话'`), '自己写的提示词能用，只显示名字'); await click('收起', '#talk');

    // 正在写批注时存讲解，两样都不能丢
    await js(`const t=$('#rail .slip textarea');t.focus();t.value='我自己的批注';t.dispatchEvent(new Event('input',{bubbles:true}));t.blur()`); await z(300);
    await js(`$('#rail .slip .hint2').click()`); await until('talk.open&&talk.turns.length===4', '重新打开'); await say('再问一句'); await done(5); await click('收起', '#talk'); await z(200);
    await js(`[...$$('#rail .slip .tools button')].find(b=>b.textContent==='更多').click()`); await click('版型', '#pop'); await z(300);
    ok(await js(`const x=[...S.ex.values()][0];return x.note==='我自己的批注'&&x.talk.length===5`), '批注、讲解、版型互不覆盖'); ok(!JSON.stringify(got).includes('我自己的批注'), '批注没有发出去');

    mode = 'hang'; await js(`$('#rail .slip .hint2').click()`); await until('talk.open', '开'); await say('说到一半'); await until(`$$('#talk .a').at(-1).textContent.includes('他说自己')`, '开始讲'); await click('停', '#talk'); await done(6); await z(150);
    ok(hung === 1 && await js(`return $('#talk').textContent.includes('讲到这里停了')`), '随时能停，请求真的断开'); 
    mode = 402; await say('没钱了'); await until(`$('#talk .err')`, '报错'); ok(await js(`return $('#talk .err').textContent.includes('余额不足')&&talk.turns.length===6`), '余额不足说清楚'); await snap('a4-出错');
    mode = 'ok'; await click('再试一次', '#talk'); await done(7); ok(true, '能再试');
    mode = 'hang'; await say('合上'); await until('talk.busy', '在讲'); await z(200); await js('window.app.goShelf()'); await z(300); ok(hung === 2 && await js('return !talk.open&&S.at==="shelf"'), '离开书就停'); mode = 'ok';

    await js(`await window.app.openBook([...S.books.values()][0].id)`); await until('S.reader?.here', '再翻开'); await js('window.app.cmd.askBook()'); await say('这本书写于什么背景？'); await done(1); ok(!got.at(-1).messages[0].content.includes('选中的句子：'), '能问整本书'); await js('talk.close()');
    await js('window.app.openCards()'); await click('看讲解', '#wall'); ok(await js('return talk.open&&talk.turns.length>=7'), '卡片墙上能看'); await snap('a5-卡片墙'); await js('talk.close()');
    // 接别家
    const fill = (o) => js(`const f=[...$$('#aiDesk .field input')],o=${JSON.stringify(o)};['key','url','model'].forEach((k,i)=>{if(k in o){f[i].value=o[k];f[i].dispatchEvent(new Event('input'))}});$('#aiDesk .solid').click()`);
    await js('window.app.openCards()'); await click('看讲解', '#wall'); await js(`window.app.cmd.aiDesk()`); await click('密钥和模型', '#aiDesk'); ok(await js(`return $$('#aiDesk .field').map(e=>e.textContent).join()==='密钥,接口地址,模型名'&&!$('#aiDesk input[type=password]').value`), '有接口地址和模型名两栏，不露出旧密钥'); await z(300); await snap('a7-接口');
    await fill({ url: 'http://x.cn/v1' }); await until(`$('#aiDesk .wrong').textContent`, '提示'); ok(await js(`return $('#aiDesk .wrong').textContent.includes('https://')&&$$('#aiDesk .field input')[1].value==='http://x.cn/v1'`), '不安全的地址不收，填过的字还在');
    await fill({ url: 'https://other.example/v1', model: 'm' }); await until(`$('#aiDesk .wrong').textContent.includes('那一家')`, '要新密钥'); ok(true, '换了一家，要填那一家的密钥');
    await fill({ url: `http://127.0.0.1:${OTHER}/v1`, model: 'my-model' }); await until(`$('#aiDesk .wrong').textContent.includes('连上了')&&S.ai.model==='my-model'`, '存下就试连'); await click('关上', '#aiDesk');
    mode = 'other'; const n = await js('return talk.turns.length'); await say('换一家问'); await done(n + 1); const o = got.at(-1);
    ok(o.path === '/v1/chat/completions' && o.model === 'my-model' && !o.thinking && !('max_tokens' in o), '按别家的格式发'); ok(o.auth === undefined, '旧密钥没有发给新地址');
    ok(await js(`return !talk.turns.at(-1).a.includes('心里话')&&!$('#talk .fine')&&$('#talk .engine').textContent==='my-model'`), '思考过程不混进回答，写明是哪个模型'); mode = 'ok'; await js('talk.close()');

    // 钥匙串不让读
    { const { safeStorage: k } = require('electron'), { decryptString: d, isEncryptionAvailable: a } = k, desk = (v) => js(`await cmd2();async function cmd2(){window.app.cmd.aiDesk();[...$$('#aiDesk button')].find(b=>b.textContent==='密钥和模型').click();const f=[...$$('#aiDesk .field input')],o=${JSON.stringify(v)};['key','url','model'].forEach((k,i)=>{if(k in o){f[i].value=o[k];f[i].dispatchEvent(new Event('input'))}});$('#aiDesk .solid').click()}`);
      await desk({ key: 'sk-old', url: 'https://api.deepseek.com', model: 'deepseek-flash' }); await until(`$('#aiDesk .wrong').textContent.includes('DeepSeek 连上了')`, '连上了'); ok(tried.at(-1) === 'Bearer sk-old' && await js(`const k=$('#aiDesk input[type=password]');return !k.value&&k.placeholder==='已存，尾号 -old'`), '存下以后写明已存和尾号'); await z(300); await snap('a8-连上了'); mode = 401; await click('存下', '#aiDesk'); await until(`$('#aiDesk .wrong').textContent.includes('密钥不对')`, '密钥不对'); ok(true, '密钥不对，当场说'); await snap('a9-不对'); mode = ''; await click('关上', '#aiDesk'); await js(`window.app.openCards()`); await click('看讲解', '#wall'); await js(`talk.input.value='打了一半'`); await click('Flash', '#talk'); await until(`!$('#pop').hidden`, '挑模型'); ok(await js(`return [...$$('#pop button')].map(b=>b.textContent+(b.getAttribute('aria-pressed')==='true'?'*':'')).join()==='DeepSeek Flash*,DeepSeek Pro,填别的'`), '侧页上能挑模型'); await z(250); await snap('b1-换模型'); await click('DeepSeek Pro', '#pop'); await until(`$('#talk .engine').textContent==='Pro'`, '换好'); ok(await js(`return talk.input.value==='打了一半'&&S.hasAi`), '换模型不丢正在打的字，也不用重填密钥'); ok(await js(`return (await window.api.state()).settings.aiModel==='deepseek-v4-pro'`), '记住了'); await js(`talk.input.value='';talk.close()`); k.decryptString = () => { throw new Error('锁着'); }; await js(`window.app.openCards()`); await click('看讲解', '#wall'); await say('锁着能问吗'); await until(`$('#talk .err')`, '说清楚'); ok(await js(`return $('#talk .err').textContent.includes('${process.platform === 'darwin' ? '始终允许' : '重新填一次'}')`), '读不到旧密钥，说清怎么办');
      k.isEncryptionAvailable = () => false; await desk({ key: 'sk-mem' }); await until(`$('#aiDesk .wrong').textContent.includes('连上了')`, '存不进也收'); await click('关上', '#aiDesk'); ok(await js(`return $('#toast').textContent.includes('退出后要再填')`), '说明只管这一次'); const n2 = await js('return talk.turns.length'); await say('重填之后'); await done(n2 + 1); ok(got.at(-1).auth === 'Bearer sk-mem', '重新填的马上能用'); k.decryptString = d; k.isEncryptionAvailable = a; app.emit('before-quit'); ok(!fs.readFileSync(path.join(dir, 'home/library/library.json'), 'utf8').includes('sk-mem'), '没存成的密钥不会明文落盘'); await js('talk.close()'); }

    // 微信读书右侧栏
    await js(`await window.api.wrSetKey('wrk-test');await window.api.wrShelf();await window.app.reload();await window.app.openBook('wr77');window.app.setLook({rail:true})`); await until(`S.reader?.web&&$('#wrTalk').offsetParent`, '微信读书页'); const sent = got.length;
    await click('讲讲刚复制的'); await until('talk.open', '侧页'); ok(await js(`return $('#talk blockquote').textContent==='刚从书里复制的一句'`) && got.length === sent, '认出刚复制的句子，点按钮之前不发');
    await click('精读', '#talk'); await done(1); ok(got.at(-1).messages[0].content.includes('刚从书里复制的一句') && got.at(-1).messages[0].content.includes('会员书'), '带上书名去问'); await snap('a8-微信读书');
    await click('留下来', '#talk'); await until(`$$('#wrRail .slip').length===1`, '右侧卡片'); await click('收起', '#talk'); ok(await js(`return getComputedStyle($('#wrRail .tools')).opacity==='1'&&$('#wrRail .tools button').textContent==='看讲解'`), '右侧卡片上直接看得到讲解'); await snap('a9-右侧栏');
    await click('讲讲刚复制的'); await until('talk.open', '再开'); ok(await js('return talk.turns.length===1'), '同一句再问，接着上次的'); await js('talk.close()');

    const md = await js(`return window.api.exportMd([...S.ex.keys()])`); ok(fs.readFileSync(md, 'utf8').includes('问 AI：'), '导出时标明是 AI 写的');
    ok(await js(`const s=(await window.api.state()).settings;return s.aiKey===undefined&&s.hasAi`), '密钥不进界面'); app.emit('before-quit'); ok(!fs.readFileSync(path.join(dir, 'home/library/library.json'), 'utf8').includes('sk-test'), '密钥没有明文存盘');
    const e = errors.filter((m) => !/Content Security Policy|Failed to load|ERR_|ResizeObserver loop/i.test(m)); ok(!e.length, '没有意外报错 ' + e.slice(0, 2).join(' | '));
  } catch (e) { bad++; console.log('  ✗', e.message); await snap('a出错'); }
  if (!process.env.READER_KEEP) try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch { /* 还有文件在写，临时文件夹留给系统清 */ }
  console.log(bad ? `${bad} 处不对` : '全部通过'); app.exit(bad ? 1 : 0);
});
