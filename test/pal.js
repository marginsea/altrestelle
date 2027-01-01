// 另一台电脑：同一个应用再开一份，由 e2e-club.js 牵着走。一行进来一段脚本，一行回去一个结果
const { app, BrowserWindow } = require('electron'), rl = require('readline');
app.commandLine.appendSwitch('use-fake-device-for-media-stream'); globalThis.fetch = () => Promise.reject(new Error('外网'));
require('../src/main'); const fs = require('fs'), say = (m) => process.stdout.write('\u0001' + JSON.stringify(m) + '\n');
process.on('uncaughtException', (e) => { try { say({ err: '主进程 ' + e.stack }); } catch { process.exit(1); } });
app.whenReady().then(() => {
  const w = BrowserWindow.getAllWindows()[0]; w.setContentSize(+process.env.PAL_W || 1240, 840); w.webContents.on('console-message', (e) => { if (e.level === 'error') say({ err: e.message }); });
  rl.createInterface({ input: process.stdin }).on('line', async (l) => { const { id, js, shot, child } = JSON.parse(l), at = child ? BrowserWindow.getAllWindows().find((x) => x !== w) : w; try { say({ id, ok: shot ? fs.writeFileSync(shot, (await at.webContents.capturePage()).toPNG()) : await at.webContents.executeJavaScript(js) ?? null }); } catch (e) { say({ id, no: e.message }); } }).on('close', () => app.exit(0));
});
