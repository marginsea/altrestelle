// 把欢迎页那两句外文按词印成图：electron scripts/words.js。字体不许随软件分发，印出来的这两句可以；没装字体的电脑用图
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path'), ui = path.join(__dirname, '../ui');
app.whenReady().then(async () => {
  app.dock?.hide(); setTimeout(() => app.exit(2), 30000); const w = new BrowserWindow({ show: false }), Z = 300, f = (n) => 'data:font/otf;base64,' + fs.readFileSync(path.join(ui, 'fonts/own', n)).toString('base64');
  await w.loadURL('about:blank'); const r = await w.webContents.executeJavaScript(`(async () => {
    const Z = ${Z}, L = { last: ['l\u2019amor che move il sole e l\u2019altre stelle', ${JSON.stringify(f('last-chapter.woff2'))}, '116%'], bold: ['Per aspera ad astra', ${JSON.stringify(f('hemgjord.otf'))}, '136%'] }, out = {}, all = [];
    for (const [k, [t, u, s]] of Object.entries(L)) { const a = new FontFace('W' + k, 'url(' + u + ')', { sizeAdjust: s }); document.fonts.add(await a.load()); }
    const cv = document.createElement('canvas'), g = cv.getContext('2d'); let x = 0, y = 0; const H = Math.round(Z * 2.3), pad = Math.round(Z * .5), W = 3000;
    for (const [k, [t]] of Object.entries(L)) { g.font = Z + 'px W' + k; out[k] = { space: g.measureText(' ').width / Z, words: {} }; for (const c of new Set(t.split(' '))) { const n = g.measureText(c).width, b = Math.ceil(n + pad * 2); if (x + b > W) { x = 0; y += H; } out[k].words[c] = [x, y, b, H, n / Z]; all.push([k, c, x, y]); x += b; } }
    cv.width = W; cv.height = y + H; for (const [k, c, X, Y] of all) { g.font = Z + 'px W' + k; g.fillText(c, X + pad, Y + pad + Z); }
    return [{ Z, pad, ...out }, cv.toDataURL('image/webp', .9)]; })()`);
  fs.writeFileSync(path.join(ui, 'art/dawn/words.json'), JSON.stringify(r[0])); fs.writeFileSync(path.join(ui, 'art/dawn/words.webp'), Buffer.from(r[1].split(',')[1], 'base64')); console.log('印好了'); app.exit(0);
});
