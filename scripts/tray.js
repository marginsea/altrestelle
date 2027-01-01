// 菜单栏上的“读”字：electron scripts/tray.js → ui/trayTemplate.png、ui/trayTemplate@2x.png
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path');
app.dock?.hide(); app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false, width: 720, height: 720, useContentSize: true, frame: false, transparent: true, webPreferences: { offscreen: { deviceScaleFactor: 1 } } }), ui = path.join(__dirname, '../ui');
  await w.loadFile(path.join(__dirname, 'icon.html')); await w.webContents.executeJavaScript(`document.body.innerHTML='<div style="position:fixed;inset:0;display:grid;place-items:center;font:900 660px/1 Noto Serif SC;color:#000">读</div>';document.fonts.load('900 100px "Noto Serif SC"','读').then(()=>new Promise(r=>setTimeout(r,400)))`);
  const img = await w.webContents.capturePage(); for (const [n, f] of [[18, 'trayTemplate.png'], [36, 'trayTemplate@2x.png']]) fs.writeFileSync(path.join(ui, f), img.resize({ width: n, height: n, quality: 'best' }).toPNG()); app.exit(0);
});
