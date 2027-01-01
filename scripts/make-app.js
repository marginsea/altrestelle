// 做成能双击的应用：npm run app → dist/阅读器.app。没有开发者签名。
// READER_ELECTRON 指到另一种芯片的 Electron.app，就做那一种；READER_OUT 是放在哪
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync: sh } = require('child_process');
process.noAsar = true; app.dock?.hide(); setTimeout(() => { console.log('超时'); app.exit(2); }, 60000);
const root = path.join(__dirname, '..'), out = path.resolve(process.env.READER_OUT ?? path.join(root, 'dist', '阅读器.app')), pkg = require('../package.json');
app.whenReady().then(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-app-')), made = path.join(tmp, '阅读器.app');
  try {
    const w = new BrowserWindow({ show: false, width: 1024, height: 1024, useContentSize: true, frame: false, transparent: true, enableLargerThanScreen: true, webPreferences: { offscreen: { deviceScaleFactor: 1 } } });
    await w.loadFile(path.join(__dirname, 'icon.html'));
    await w.webContents.executeJavaScript('document.fonts.load(\'900 168px "Noto Serif SC"\', "读").then(() => new Promise((r) => setTimeout(r, 500)))');
    const img = await w.webContents.capturePage(), set = path.join(tmp, 'i.iconset'); fs.mkdirSync(set);
    for (const n of [16, 32, 128, 256, 512]) for (const k of [1, 2]) fs.writeFileSync(path.join(set, `icon_${n}x${n}${k === 2 ? '@2x' : ''}.png`), img.resize({ width: n * k, height: n * k, quality: 'best' }).toPNG());
    sh('cp', ['-Rc', process.env.READER_ELECTRON ?? path.join(root, 'node_modules/electron/dist/Electron.app'), made]);
    const c = path.join(made, 'Contents'), res = path.join(c, 'Resources'), to = path.join(res, 'app');
    sh('iconutil', ['-c', 'icns', set, '-o', path.join(res, 'reader.icns')]);
    fs.rmSync(path.join(res, 'default_app.asar'), { force: true }); fs.rmSync(path.join(res, 'electron.icns'), { force: true }); fs.mkdirSync(to);
    for (const d of ['src', 'ui', 'vendor']) fs.cpSync(path.join(root, d), path.join(to, d), { recursive: true });
    const { name, productName, version, main } = pkg; fs.writeFileSync(path.join(to, 'package.json'), JSON.stringify({ name, productName, version, main }));
    fs.renameSync(path.join(c, 'MacOS/Electron'), path.join(c, 'MacOS/阅读器'));
    const plist = path.join(c, 'Info.plist'), p = JSON.parse(sh('plutil', ['-convert', 'json', '-o', '-', plist], { encoding: 'utf8' }));
    for (const k of Object.keys(p)) if (/UsageDescription$|AsarIntegrity$/.test(k)) delete p[k];
    Object.assign(p, {
      CFBundleName: '阅读器', CFBundleDisplayName: '阅读器', CFBundleExecutable: '阅读器', CFBundleIdentifier: 'local.reader.app', CFBundleIconFile: 'reader.icns',
      NSCameraUsageDescription: '共读时让书友看见你。不点“开摄像头”就不会打开。', NSMicrophoneUsageDescription: '共读时让书友听见你。不点“开麦克风”就不会打开。',
      CFBundleShortVersionString: version, CFBundleVersion: version, LSApplicationCategoryType: 'public.app-category.books',
      // 只出现在“打开方式”里，不抢系统原来的默认应用
      CFBundleDocumentTypes: [{ CFBundleTypeName: '书', CFBundleTypeRole: 'Viewer', LSHandlerRank: 'Alternate', CFBundleTypeExtensions: ['epub', 'pdf', 'txt', 'mobi', 'azw3', 'fb2', 'cbz'], LSItemContentTypes: ['org.idpf.epub-container', 'com.adobe.pdf', 'public.plain-text'] }],
    });
    fs.writeFileSync(plist, JSON.stringify(p)); sh('plutil', ['-convert', 'xml1', plist]);
    sh('codesign', ['--force', '--deep', '-s', '-', made], { stdio: 'pipe' }); sh('codesign', ['--verify', '--deep', '--strict', made], { stdio: 'pipe' });
    fs.mkdirSync(path.dirname(out), { recursive: true }); fs.rmSync(out, { recursive: true, force: true }); sh('mv', [made, out]);
    fs.writeFileSync(path.join(root, 'dist', '图标.png'), img.toPNG());
    console.log('做好了', out);
  } catch (e) { console.log('没做成：', e.stderr?.toString() || e.message); process.exitCode = 1; }
  fs.rmSync(tmp, { recursive: true, force: true }); app.exit(process.exitCode || 0);
});
