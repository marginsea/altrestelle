// 装好的应用开起来看一眼：node scripts/look.js <应用的可执行文件> <截图.png>。用一个空的书架，不碰真的
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const [exe, shot] = process.argv.slice(2), home = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-look-')), z = (t) => new Promise((r) => setTimeout(r, t));
(async () => {
  const p = spawn(exe, ['--remote-debugging-port=9333'], { env: { ...process.env, READER_HOME: home }, stdio: 'inherit' }); let gone = null; p.on('exit', (c) => { gone = c ?? -1; });
  let page; for (let i = 0; i < 90 && !page; i++) { if (gone != null) throw Error('一开就退了 ' + gone); await z(1000); page = (await fetch('http://127.0.0.1:9333/json').then((r) => r.json()).catch(() => [])).find((x) => x.url.startsWith('reader://app/ui/index.html')); }
  if (!page) throw Error('窗口没有出来');
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; }); let id = 0; const wait = new Map(); ws.onmessage = (e) => { const m = JSON.parse(e.data); wait.get(m.id)?.(m.result); }; const ask = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (s) => (await ask('Runtime.evaluate', { expression: s, awaitPromise: true, returnByValue: true })).result?.value, snap = async (f) => fs.writeFileSync(f, Buffer.from((await ask('Page.captureScreenshot')).data, 'base64'));
  for (let i = 0; i < 60 && !await js(`+document.querySelector('#hello')?.dataset.grown>=3`); i++) await z(500);
  const hello = await js(`document.querySelectorAll('#hello .said p').length`); await z(4000); await snap(shot); await js(`[...document.querySelectorAll('#hello button')].find(b=>b.textContent==='进入')?.click()`); await z(2500);
  const at = await js(`window.app?.S.at`); await snap(shot.replace(/\.png$/, '-书架.png')); console.log('欢迎页', hello, '进去以后在', at, await js('navigator.platform+" "+document.documentElement.className')); if (process.env.LOOK_STAY) await z(+process.env.LOOK_STAY); ws.close(); p.kill(); process.exit(hello === 2 && at === 'shelf' ? 0 : 1);
})().catch((e) => { console.log('没开起来：', e.message); process.exit(1); });
