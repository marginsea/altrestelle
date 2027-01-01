// 要联网：看微信读书的公开页能不能在窗口里打开。不登录，不用密钥。用法：electron test/weread-live.js
const fs = require('fs'), os = require('os'), path = require('path'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-live-'));
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: dir });
const { app, BrowserWindow } = require('electron'); require('../src/main'); const z = (t) => new Promise((r) => setTimeout(r, t));
setTimeout(() => { console.log('超时'); app.exit(2); }, 35000);
process.on('unhandledRejection', (e) => { console.log('出错', e.message); app.exit(1); });
app.whenReady().then(async () => {
  await z(1500); const w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1240, 840);
  await w.webContents.executeJavaScript(`window.app.setLook({paper:'rose'});window.app.cmd.wrWeb()`); await z(3500);
  const v = w.contentView.children.find((c) => c.webContents && c.webContents !== w.webContents), wc = v.webContents;
  const link = await wc.executeJavaScript(`[...document.querySelectorAll('a[href*="/web/reader/"]')][3]?.href`); console.log('首页有书', !!link);
  await wc.loadURL(link); await z(8000);
  const read = () => wc.executeJavaScript(`JSON.stringify({white:document.body.classList.contains('wr_whiteTheme'),bg:getComputedStyle(document.body).backgroundColor,page:getComputedStyle(document.querySelector('.readerChapterContent')).backgroundColor,canvas:document.querySelectorAll('canvas').length})`);
  console.log('打开时', await read());
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Windows 不让删还开着的，留给系统清 */ } app.exit();
});
