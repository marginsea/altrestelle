// Windows 用的图标：electron scripts/ico.js → ui/tray.ico，安装包和右下角的小图标都用它
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path');
app.dock?.hide(); app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: 1024, height: 1024, useContentSize: true, frame: false, transparent: true, enableLargerThanScreen: true, webPreferences: { offscreen: { deviceScaleFactor: 1 } } });
  await w.loadFile(path.join(__dirname, 'icon.html')); await w.webContents.executeJavaScript('document.fonts.load(\'900 168px "Noto Serif SC"\', "读").then(() => new Promise((r) => setTimeout(r, 500)))');
  const img = (await w.webContents.capturePage()).crop({ x: 76, y: 76, width: 872, height: 872 }), sizes = [16, 20, 24, 32, 48, 64, 128, 256], pngs = sizes.map((n) => img.resize({ width: n, height: n, quality: 'best' }).toPNG());
  const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4); let at = head.length;
  sizes.forEach((n, i) => { const o = 6 + 16 * i; head[o] = head[o + 1] = n & 255; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(pngs[i].length, o + 8); head.writeUInt32LE(at, o + 12); at += pngs[i].length; });
  fs.writeFileSync(path.join(__dirname, '../ui/tray.ico'), Buffer.concat([head, ...pngs])); app.exit(0);
});
