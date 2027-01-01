// 微信读书登录：只管一次的 cookie 退出后还在；页面上复制密钥就自动接上。静默，不连外网。用法：electron test/e2e-login.js
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const again = process.env.LOGIN_DIR, dir = again || fs.mkdtempSync(path.join(os.tmpdir(), 'reader-login-'));
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_GATE: 'http://127.0.0.1:1/' });
const { app, BrowserWindow, session } = require('electron'); let bad = 0;
const ok = (v, t) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', t); }, z = (t) => new Promise((r) => setTimeout(r, t));
globalThis.fetch = async (_u, o) => { const a = JSON.parse(o.body).api_name; return new Response(JSON.stringify(a === '/shelf/sync' ? { books: [{ bookId: '1', title: '第一本', author: '甲', readerLink: 'https://weread.qq.com/web/reader/b1' }], albums: [] } : {})); };
const WIN = process.platform === 'win32', GONE = '自己退出登录，就真的退出', reopen = (more) => spawnSync(process.execPath, [__filename], { env: { ...process.env, LOGIN_DIR: dir, ...more }, encoding: 'utf8', timeout: 30000 });
const check = (r) => { const l = JSON.parse(r.stdout.split('\n').find((x) => x.startsWith('[')) ?? '[]'), by = Object.fromEntries(l.map((c) => [c[0], c])); ok(by.wr_vid?.[1] === 'v1' && by.wr_skey?.[1] === 'k1' && !by.wr_skey[2], '退出再开，登录还在'); ok(by.wr_vid?.[3] === '.weread.qq.com' && by.wr_skey?.[3] === 'weread.qq.com' && by.wr_skey[4], '原来的范围和保护都没变'); ok(!by.other, '别的网站不管'); };
// Windows 不许两个程序同时开着登录文件：先让一个走完退出，再开一个来看
if (WIN && !again) { const r = reopen({ LOGIN_FIRST: '1' }); process.stdout.write(r.stdout); if (r.status) bad++; const q = reopen(); check(q); ok(q.stdout.includes('退了'), GONE); process.exit(bad ? 1 : 0); }
require('../src/main');
app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); app.exit(2); }, 25000);
  const s = session.fromPartition('persist:weread'), opened = []; s.webRequest.onBeforeRequest((d, cb) => { opened.push(d.url); cb({ cancel: true }); });
  if (again && !process.env.LOGIN_FIRST) { const l = await s.cookies.get({}); console.log(JSON.stringify(l.map((c) => [c.name, c.value, !!c.session, c.domain, c.httpOnly]))); if (WIN) { await s.cookies.remove('https://weread.qq.com/', 'wr_skey'); await z(400); if (!(await s.cookies.get({ name: 'wr_skey' })).length) console.log('退了'); } return app.exit(0); }
  const w = BrowserWindow.getAllWindows()[0], js = (t) => w.webContents.executeJavaScript(`(async()=>{const $=s=>document.querySelector(s),{S,cmd}=window.app;${t}})()`), until = async (t, what) => { for (let i = 0; i < 100; i++, await z(60)) if (await js(`return !!(${t})`).catch(() => 0)) return; throw Error('等不到：' + what); };
  try {
    for (let i = 0; i < 100 && !await w.webContents.executeJavaScript('!!window.app?.ready').catch(() => 0); i++) await z(60);
    process.env.READER_CLIP = 'wrk-old-key-1'; await js(`cmd.wrLink()`); await until(`S.at==='weread'&&S.linking`, '登录页'); await z(700);
    ok(opened.some((u) => u === 'https://weread.qq.com/r/weread-skills'), '在应用里打开官方拿密钥的页面'); ok(await js(`return !S.hasKey&&$('#wrName').textContent.includes('扫码')`), '剪贴板里原来的旧密钥不拿');
    await s.cookies.set({ url: 'https://weread.qq.com/', domain: '.weread.qq.com', name: 'wr_vid', value: 'v1', secure: true }); await s.cookies.set({ url: 'https://weread.qq.com/', name: 'wr_skey', value: 'k1', httpOnly: true, secure: true }); await s.cookies.set({ url: 'https://example.com/', name: 'other', value: 'x' }); await z(100);
    process.env.READER_CLIP = 'wrk-new-key-2'; await until(`S.at==='shelf'&&S.hasKey&&S.books.size===1`, '自动接上'); ok(true, '点了复制就接上，书架也取回来了'); ok(!JSON.stringify(await js('return S.set')).includes('wrk-'), '密钥不进界面');
    await z(600); if (WIN) { await s.cookies.flushStore(); return app.exit(bad ? 1 : 0); } check(reopen()); await s.cookies.remove('https://weread.qq.com/', 'wr_skey'); await z(400); ok(!(await s.cookies.get({ name: 'wr_skey' })).length, GONE);
  } catch (e) { bad++; console.log('  ✗', e.message); }
  console.log(bad ? `有 ${bad} 处不对` : '都对'); app.exit(bad ? 1 : 0);
});
