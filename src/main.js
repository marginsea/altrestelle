const { app, BrowserWindow, WebContentsView, protocol, ipcMain, dialog, shell, session, safeStorage, nativeTheme, clipboard, ClipboardItem, Menu, Tray, nativeImage, screen, systemPreferences, Notification } = require('electron');
const { Douban } = require('./douban'); let douban;
const path = require('path'), fs = require('fs');
const { Store, toMarkdown, toAnki, KINDS } = require('./store'), dict = require('./dict');
const weread = require('./weread'), covers = require('./covers'), ai = require('./ai'), glass = require('./glass'), { Friends } = require('./friends'), { Club, ics } = require('./club'), { Logs } = require('./club-log'), { Outs } = require('./outs');

const QUIET = process.env.READER_QUIET === '1';
if (process.env.READER_HOME) app.setPath('userData', process.env.READER_HOME);
// 测试时绝不弹报错框：收尾删了临时文件夹、正好还要存一次，不算错；别的错写出来，让测试没通过
if (QUIET) process.on('uncaughtException', (e) => { if (e.code === 'ENOENT' && process.env.READER_HOME && e.path?.startsWith(process.env.READER_HOME) && !fs.existsSync(path.dirname(e.path))) return; console.log('  ✗ 主进程出错', e.stack); app.exit(1); });
if (QUIET) { app.dock?.hide(); app.commandLine.appendSwitch('use-mock-keychain'); app.commandLine.appendSwitch('force-prefers-no-reduced-motion'); app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion'); } // 测的是动起来的样子，不管这台电脑关没关动画
if (process.platform !== 'darwin') app.commandLine.appendSwitch('enable-features', 'OverlayScrollbar,FluentOverlayScrollbar'); // 滚动条像 Mac 上那样细，没有两头的小箭头
const ROOT = path.join(__dirname, '..');
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', json: 'application/json' };
// 书里可能夹带脚本：只许运行应用自己的脚本，书页里的内联脚本和外网请求都不放行
const CSP = "default-src 'none'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline' blob:; img-src 'self' blob: data:; font-src 'self' blob: data:; media-src blob: data:; connect-src 'self' blob: data:; frame-src blob:; base-uri 'none'; form-action 'none'";

protocol.registerSchemesAsPrivileged([{ scheme: 'reader', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let win, store, friends, club, view, viewBook = null;
const talks = new Map(); // 正在讲的，随时能停
let gathering = null, poster = null; // 正在收的划线；正要存图的海报
const kept = new Map(); // 从微信读书取来的书籍资料，半小时内不重复取
let glassWin = null, glassLeft = 0, tray = null, heading = null, quitting = false; // 玻璃看板；点了它以后要去的地方
const MAC = process.platform === 'darwin', BOOKS = /\.(epub|pdf|txt|mobi|azw3|fb2|cbz)$/i, given = (argv) => argv.slice(1).filter((a) => BOOKS.test(a) && fs.existsSync(a)); // Windows 上双击的书写在启动命令里
const waiting = MAC ? [] : given(process.argv); // 从访达双击或拖到图标上的书，等界面来取
app.on('open-file', (e, f) => { e.preventDefault(); waiting.push(f); if (win) { if (!QUIET) win.show(); tell('files'); } else if (store) createWindow(); });

function serve(req) {
  const u = new URL(req.url), p = decodeURIComponent(u.pathname);
  const send = (file, type) => new Response(fs.readFileSync(file), { headers: { 'Content-Type': type, 'Content-Security-Policy': CSP, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' } });
  if (u.host !== 'app') return new Response('', { status: 404 });
  const book = p.match(/^\/book\/([0-9a-f]{16})$/);
  if (book) {
    const f = store.bookFile(book[1]);
    return f && fs.existsSync(f) ? send(f, 'application/octet-stream') : new Response('', { status: 404 });
  }
  const small = p.match(/^\/face\/([0-9a-f]{16})$/);
  if (small) { const f = store.faceFile(small[1]); return fs.existsSync(f) ? send(f, 'image/webp') : new Response('', { status: 404 }); }
  const pic = p.match(/^\/pic\/([^/]+)$/);
  if (pic) { const f = store.picFile(pic[1]); return f && fs.existsSync(f) ? send(f, TYPES[path.extname(f).slice(1)]) : new Response('', { status: 404 }); }
  const face = p.match(/^\/cover\/(w[ra][\w-]+|db\d+)$/);
  if (face) return (face[1].startsWith('db') ? Promise.resolve(covers.kept(path.join(store.dir, 'covers'), face[1].slice(2))) : covers.cover(path.join(store.dir, 'covers'), store.data.books[face[1]]?.cover)).catch(() => null).then((c) => c ? new Response(c.body, { headers: { 'Content-Type': c.type, 'Cache-Control': 'max-age=86400', 'X-Content-Type-Options': 'nosniff' } }) : new Response('', { status: 404 }));
  const file = path.normalize(path.join(ROOT, p));
  const inside = ['ui', 'vendor'].some((d) => file.startsWith(path.join(ROOT, d) + path.sep));
  if (!inside || !fs.existsSync(file) || !fs.statSync(file).isFile()) return new Response('', { status: 404 });
  return send(file, TYPES[path.extname(file).slice(1)] ?? 'application/octet-stream');
}

const prefs = { preload: path.join(__dirname, 'preload.js'), sandbox: true, contextIsolation: true };

function createWindow() {
  win = new BrowserWindow({
    width: 1240, height: 840, minWidth: 760, minHeight: 560, show: false, title: '阅读器', autoHideMenuBar: true,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default', trafficLightPosition: { x: 18, y: 18 },
    backgroundColor: '#fcfbfa', webPreferences: { ...prefs, backgroundThrottling: !QUIET },
  });
  if (!QUIET || process.env.READER_SEEN) win.once('ready-to-show', () => { win.show(); if (QUIET) win.focus(); }); // READER_SEEN：在没人用的 Windows 机器上测，窗口要亮着，藏着的它不怎么刷新
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  // 只有共读的那一块能拿到单独的窗口去：浮在别的软件上面，边做别的边看得见人
  win.webContents.setWindowOpenHandler(({ url, frameName, features }) => {
    // 一张脸单独一个小窗
    if (url === 'reader://app/ui/club.html' && /^clubface-[0-9a-f]{32}$/.test(frameName)) { const n = (k) => { const v = +(features.match(new RegExp(`(?:^|,)${k}=(-?\\d{1,5})(?:,|$)`))?.[1] ?? NaN); return Number.isFinite(v) ? v : undefined; }; return { action: 'allow', overrideBrowserWindowOptions: { width: Math.max(100, Math.min(1600, n('width') ?? 200)), height: Math.max(75, Math.min(1200, n('height') ?? 150)), ...(n('left') != null && n('top') != null ? { x: n('left'), y: n('top') } : {}), minWidth: 100, minHeight: 75, show: !QUIET, frame: !MAC, autoHideMenuBar: true, ...(process.platform === 'darwin' ? { titleBarStyle: 'customButtonsOnHover' } : {}), alwaysOnTop: true, fullscreenable: false, backgroundColor: paper, webPreferences: { ...prefs, backgroundThrottling: false } } }; }
    if (url === 'reader://app/ui/club.html') return { action: 'allow', overrideBrowserWindowOptions: { width: 340, height: 640, minWidth: 270, minHeight: 380, show: !QUIET, title: '共读', autoHideMenuBar: true, titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default', trafficLightPosition: { x: 12, y: 11 }, alwaysOnTop: true, fullscreenable: false, backgroundColor: paper, webPreferences: { ...prefs, backgroundThrottling: false } } };
    openOut(url); return { action: 'deny' };
  });
  win.webContents.on('did-create-window', (w) => { w.webContents.on('will-navigate', (e) => { if (e.url !== 'reader://app/ui/club.html') e.preventDefault(); }); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); });
  win.on('closed', () => { club?.leave(false); win = null; outs.clear(); view = null; viewBook = null; if (process.platform !== 'darwin') glassWin?.destroy(); });
  win.loadURL('reader://app/ui/index.html');
}
function openOut(url) { if (/^(https?|mailto):/i.test(url) && !QUIET) shell.openExternal(url); }
// 约好的快到点了，用系统的通知说一声：应用在后面也看得见。点它就到那一场
function remind(r) {
  if (QUIET || !Notification.isSupported()) return; const m = Math.round((r.when - Date.now()) / 60e3), n = new Notification({ title: say(m > 0 ? `${m} 分钟后一起读《${r.book.title}》` : `一起读《${r.book.title}》，开始了`), body: r.word || r.people.map((p) => p.name).join('、') });
  n.on('click', () => { if (!win) createWindow(); win.show(); win.focus(); tell('club:go', r.id); }); n.show();
}
const tell = (ch, x) => { if (win && !win.isDestroyed()) win.webContents.send(ch, x); }; // 正在退出时还会有消息来
const outs = new Outs({ main: () => win && !win.isDestroyed() ? win : null, tell, prefs, quiet: QUIET, bye: () => quitting || !win });

// ---- 玻璃看板：点菜单栏的“读”字垂下来，点别处或按 Esc 收回去 ----
function openGlass() {
  if (glassWin?.isVisible()) return glassWin.hide();
  if (Date.now() - glassLeft < 250) return; // 点图标本身会先让它失焦收起，别又弹出来
  const show = () => {
    const w = glassWin, t = tray?.getBounds(), p = t?.width ? { x: t.x + t.width / 2, y: t.y } : screen.getCursorScreenPoint(), { workArea: a } = screen.getDisplayNearestPoint({ x: Math.round(p.x), y: Math.round(p.y) }), width = 408, height = Math.min(680, a.height - 20);
    w.setBounds({ x: Math.round(Math.max(a.x + 10, Math.min(p.x - width / 2, a.x + a.width - width - 10))), y: Math.round(p.y < a.y + a.height / 2 ? a.y + 8 : a.y + a.height - height - 8), width, height });
    w.webContents.send('glass:show'); if (!QUIET) { w.show(); w.focus(); }
  };
  if (glassWin) return show();
  const w = glassWin = new BrowserWindow({ width: 408, height: 680, show: false, frame: false, resizable: false, movable: false, skipTaskbar: true, title: '玻璃看板', alwaysOnTop: true, minimizable: false, maximizable: false, fullscreenable: false, backgroundColor: '#00000000', webPreferences: { ...prefs, backgroundThrottling: !QUIET }, ...(process.platform === 'darwin' ? { type: 'panel', vibrancy: 'popover', visualEffectState: 'active' } : +(require('os').release().split('.')[2] ?? 0) >= 22621 ? { backgroundMaterial: 'acrylic' } : { backgroundColor: '#f4efe4' }) }); // 毛玻璃要较新的 Windows 11，旧的用纸色打底
  w.webContents.on('will-navigate', (e) => e.preventDefault()); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.on('blur', () => { if (!QUIET && w.isVisible()) { glassLeft = Date.now(); w.hide(); } });
  w.on('close', (e) => { if (!quitting) { e.preventDefault(); w.hide(); } }); w.on('closed', () => { if (glassWin === w) glassWin = null; });
  w.webContents.once('did-finish-load', show); w.loadURL('reader://app/ui/glass.html');
}
function makeTray() {
  if (QUIET) return;
  const icon = nativeImage.createFromPath(path.join(ROOT, MAC ? 'ui/trayTemplate.png' : 'ui/tray.ico')); icon.setTemplateImage(true); tray = new Tray(icon); tray.setToolTip(say('阅读器'));
  tray.on('click', openGlass); tray.on('right-click', () => { glassWin?.hide(); tray.popUpContextMenu(Menu.buildFromTemplate([{ label: say('玻璃看板'), click: openGlass }, { label: say('打开阅读器'), click: () => api.glassOpen('') }, { type: 'separator' }, { role: 'quit', label: say('退出') }])); });
}

// ---- 微信读书 ----
// 打开的是它自己的网页，登录和正文都由它负责。这里只在本地把底色换成我们的纸，不注入脚本，不读取页面内容。
const allowed = (url) => { try { const h = new URL(url).hostname; return h === 'weread.qq.com' || h === 'open.weixin.qq.com'; } catch { return false; } };
const paperCSS = (c) => `body.wr_whiteTheme, .wr_whiteTheme .readerChapterContent_container, .wr_whiteTheme .wr_horizontalReader_app_content, .wr_whiteTheme .readerTopBar, .wr_whiteTheme .readerChapterContent, .wr_whiteTheme .app_content { background-color: ${c} !important; box-shadow: none !important; }`;
let cssKey = null, paper = '#fcfbfa';
async function paint() {
  if (!view) return;
  const wc = view.webContents;
  if (cssKey) await wc.removeInsertedCSS(cssKey).catch(() => {});
  cssKey = await wc.insertCSS(paperCSS(paper)).catch(() => null);
}
// 登录一次就留着：微信读书有的 cookie 只管到浏览器关掉，这里改成一年，再马上写进磁盘。退出登录时它自己会删，不拦
function stayIn(part = 'persist:weread', home = /(^|\.)weread\.qq\.com$/) {
  let flushing; const c = session.fromPartition(part).cookies, ours = (d) => home.test(d || '');
  const long = ({ name, value, domain, hostOnly, path: p, secure, httpOnly, sameSite }) => c.set({ url: `https://${domain.replace(/^\./, '')}${p}`, name, value, ...(hostOnly ? {} : { domain }), path: p, secure, httpOnly, sameSite, expirationDate: Date.now() / 1000 + 31536e3 }).catch(() => {});
  c.on('changed', (_e, k, _why, gone) => { if (!ours(k.domain)) return; if (!gone && k.session) long(k); clearTimeout(flushing); flushing = setTimeout(() => c.flushStore().catch(() => {}), 200); });
}
// 连接：打开官方拿密钥的页面。人在页面上点了“复制”，剪贴板里出现 wrk- 开头的一串，就收下。不读页面
let linkTimer = null;
const LINK = 'https://weread.qq.com/r/weread-skills', clipText = async () => String(QUIET ? process.env.READER_CLIP ?? '' : await clipboard.readText()).trim(), isKey = (t) => /^wrk-[\w-]{6,200}$/.test(t);
async function linkStart(bounds) {
  linkEnd(); const was = await clipText(), signed = async () => (await session.fromPartition('persist:weread').cookies.get({ name: 'wr_vid' })).length > 0; openView({ link: LINK }, bounds); let busy = false;
  linkTimer = setInterval(async () => { if (busy) return; busy = true; try { const t = await clipText(); if (!linkTimer || !isKey(t) || t === was && !await signed()) return; linkEnd(); await api.wrSetKey(t); tell('weread:linked'); } finally { busy = false; } }, 500);
}
function linkEnd() { clearInterval(linkTimer); linkTimer = null; }
function openView(book, bounds) {
  if (!view) {
    view = new WebContentsView({ webPreferences: { partition: 'persist:weread', sandbox: true, contextIsolation: true } });
    const wc = view.webContents;
    wc.setUserAgent(wc.getUserAgent().replace(/\s(Electron|reader|阅读器)\/\S+/g, ''));
    wc.session.setPermissionRequestHandler((_w, p, cb) => cb(p === 'clipboard-sanitized-write'));
    wc.on('will-navigate', (e) => { if (!allowed(e.url)) { e.preventDefault(); openOut(e.url); } });
    wc.setWindowOpenHandler(({ url }) => { allowed(url) ? wc.loadURL(url) : openOut(url); return { action: 'deny' }; });
    wc.on('dom-ready', () => { cssKey = null; paint(); });
    wc.on('did-fail-load', (_e, code, _d, _u, main) => { if (main && code !== -3) tell('weread:failed'); });
  }
  if (!win.contentView.children.includes(view)) win.contentView.addChildView(view);
  place(bounds);
  viewBook = book?.id ?? null;
  view.webContents.loadURL(book?.link || 'https://weread.qq.com/').catch(() => {});
}
function place(b) {
  if (!view) return;
  const r = (n) => Math.max(0, Math.round(Number(n) || 0));
  view.setBounds({ x: r(b.x), y: r(b.y), width: r(b.width), height: r(b.height) });
}
function closeView() { if (view) { win?.contentView.removeChildView(view); view.webContents.loadURL('about:blank').catch(() => {}); } viewBook = null; }

// 密钥由系统的钥匙串加密。每次重新打包，系统都当它是新程序，会再问一次；没点允许就读不到、也存不进。
// 读不到就直说；存不进就只放在内存里，这一次照样能用，不写到盘上
const held = {}, SHUT = '系统没让阅读器读存着的密钥。退出重开，' + (MAC ? '钥匙串问的时候点“始终允许”；' : '') + '或者重新填一次';
function openKey(name) {
  if (held[name]) return held[name]; const k = store.data.settings[name]; if (!k) return null;
  try { return safeStorage.decryptString(Buffer.from(k, 'base64')); } catch { throw new Error(SHUT); }
}
function lockKey(name, key) {
  delete held[name]; try { if (!safeStorage.isEncryptionAvailable()) throw 0; store.data.settings[name] = safeStorage.encryptString(key).toString('base64'); }
  catch { held[name] = key; }
}
const wrKey = () => openKey('wrKey');
const book = (id) => { const b = store.data.books[id]; if (b?.kind !== 'weread') throw new Error('这不是微信读书的书'); return b; };
function keep(name, fn) {
  const old = kept.get(name); if (old && Date.now() - old.at < 18e5) return old.v;
  const v = fn(); kept.set(name, { at: Date.now(), v }); v.catch(() => kept.delete(name)); return v;
}
const needKey = () => { const k = wrKey(); if (!k) throw new Error('还没有填微信读书的密钥'); return k; };

// 一年或一个月的报告：微信读书的和自己的书合在一起
async function report(key, y, m) {
  const ym = m && `${y}-${String(m).padStart(2, '0')}`, r = !key ? weread.blank(y, m) : m ? await keep('m' + ym, () => weread.month(key, ym)) : await keep('y' + y, () => weread.year(key, y)), done = [];
  for (let i = 0; i < Math.min(r.doneIds.length, 60); i += 4) done.push(...await Promise.all(r.doneIds.slice(i, i + 4).map(async (w) => {
    const id = 'wr' + w; let b = store.data.books[id];
    // 读完后移出书架的，补一份书名和封面，不摆上书架
    if (!b) { const n = await weread.info(key, { wrId: w }).catch(() => null); if (!n?.title) return null; b = store.data.books[id] ??= { id, source: 'weread', kind: 'weread', wrId: w, title: n.title, author: n.author, cover: n.cover, category: '', link: n.link, bookmarks: [], added: Date.now(), opened: 0, finished: true, removed: true }; store.touch(); }
    return { id, title: b.title, author: b.author };
  })));
  const { mine, ...all } = weread.withLocal(r, store.data.time, store.data.books), theirs = done.filter(Boolean), more = mine.filter((x) => !theirs.some((t) => t.title === x.title));
  const hours = Array(24).fill(0), pre = m ? ym + '-' : y + '-'; for (const [d, h] of Object.entries(store.data.hours ?? {})) if (d.startsWith(pre)) for (const [k, v] of Object.entries(h)) hours[k] += v;
  return { ...all, hours, finished: all.finished + more.length, done: [...more, ...theirs] };
}

// ---- 给界面用的接口 ----
// 画好了哪几张猫
const kittyArt = () => { try { return fs.readdirSync(path.join(__dirname, '..', 'ui', 'art', 'kitty')).map((f) => f.normalize('NFC')).filter((f) => /^(坐|走[1-4]|跑[1-4]|抬爪|拍|拖|睡|滚|晕)\.png$/.test(f)).map((f) => f.slice(0, -4)); } catch { return []; } };
const OWN_FONTS = (() => { try { return fs.readdirSync(path.join(__dirname, '../ui/fonts/own')); } catch { return []; } })(); // 自己取来的字体有哪几款
const publicSettings = () => { const { wrKey: k, aiKey: a, ...s } = store.data.settings; const p = ai.where(s.aiUrl); return { ...s, fonts: OWN_FONTS, quiet: !!QUIET && !process.env.READER_DAWN, met: !!s.met || process.env.READER_DAWN === '1', kitty: kittyArt(), hasKey: !!k || !!held.wrKey, hasAi: !!a || !!held.aiKey || p.local, aiLoose: !!held.aiKey, aiName: p.name, aiDeep: p.deepseek }; };
const api = {
  state: () => ({ books: Object.values(store.data.books), excerpts: Object.values(store.data.excerpts), maps: Object.values(store.data.maps ?? {}), essays: Object.values(store.data.essays ?? {}), duels: Object.values(store.data.duels ?? {}), words: Object.values(store.data.words ?? {}), stacks: Object.values(store.data.stacks ?? {}), clubs: Object.values(store.data.clubs ?? {}), settings: publicSettings() }),
  async pick(pdf) {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [pdf ? { name: 'PDF', extensions: ['pdf'] } : { name: say('书'), extensions: Object.keys(KINDS) }] });
    return r.canceled ? [] : api.add(r.filePaths);
  },
  add: (files) => files.map((f) => { try { return store.import(f); } catch (e) { return { error: e.message, name: path.basename(f) }; } }),
  patchBook: (id, patch) => store.patchBook(id, patch),
  putStack: (s) => store.putStack(s), dropStack: (id) => store.dropStack(String(id)), restoreStack: (s) => store.restoreStack(s), putFace: (id, face, bytes) => store.putFace(String(id), face, bytes),
  stackFolder: (id) => store.folderOf(String(id)), stackFile: (id, file) => store.fromFolder(String(id), file),
  async stackTie(id, off) { if (off) return store.tieStack(String(id), ''); const to = process.env.READER_FOLDER ?? (await dialog.showOpenDialog(win, { properties: ['openDirectory'], buttonLabel: say('跟着它') })).filePaths?.[0]; return to ? store.tieStack(String(id), to) : null; },
  closeWindow: () => win?.close(),
  // 眼前这一页的样子，翻页时盖在上面用；只在内存里，不存
  async shot(r) { const n = (v) => Math.max(0, Math.round(Number(v) || 0)), q = { x: n(r?.x), y: n(r?.y), width: n(r?.width), height: n(r?.height) }; return win && q.width && q.height ? (await win.webContents.capturePage(q)).toJPEG(92) : null; },
  // 拿到单独窗口去的几份
  outOpen: (id, view, at, still) => outs.open(id, view, at ?? {}, !!still), outView: (id, view) => outs.view(id, view), outShut: (id) => outs.shut(id), outFind: (id) => outs.find(id), outPut: (id, at) => outs.put(id, at), outCarry: (g) => g === 'drop' ? outs.drop() : outs.carry(g),
  glassView: () => ({ ...glass.view(store.data, Date.now(), weread.day(Date.now() / 1000)), lang: store.data.settings.lang, font: [store.data.settings.uiFont, store.data.settings.uiEn] }),
  glassCards: (q, seed) => glass.cards(store.data, q, Number(seed) >>> 0),
  glassAdd: (id, text) => { const t = glass.add(store.data, id, text); store.touch(); return t; },
  glassMark: (id, patch) => { glass.mark(store.data, id, patch ?? {}); store.touch(); },
  glassDrop: (id) => { glass.drop(store.data, id); store.touch(); },
  glassBook: (id, patch) => { const b = glass.book(store.data, id, patch ?? {}); store.touch(); if (b) tell('glass:book', { id, finished: !!b.finished, rest: !!b.rest, ended: b.ended }); },
  glassShow: () => openGlass(),
  glassOpen(what, id) {
    heading = what ? { what, id: String(id) } : null; glassWin?.hide();
    if (!win) createWindow(); else { if (win.isMinimized()) win.restore(); if (!QUIET) { win.show(); win.focus(); app.focus({ steal: true }); } if (heading) tell('glass:go'); }
  },
  glassHide: () => glassWin?.hide(), glassWhere: () => { const h = heading; heading = null; return h; },
  async removeBook(id) {
    const b = store.data.books[id];
    if (!b) return;
    if (b.source === 'local') {
      const dir = path.dirname(store.bookFile(id) ?? '');
      if (dir && fs.existsSync(dir)) await shell.trashItem(dir);
    }
    store.patchBook(id, { removed: true });
  },
  bookDays: (id) => store.bookDays(id),
  addTime: (id, sec) => store.addTime(weread.day(Date.now() / 1000), id, sec),
  putExcerpt: (x) => store.putExcerpt(x),
  dropExcerpt: (id) => store.dropExcerpt(id),
  restoreExcerpt: (x) => store.restoreExcerpt(x),
  look: (q, before, after) => dict.look(q, before, after),
  hard: (list, level) => dict.hard(Array.isArray(list) ? list : [], level, Object.keys(store.data.known ?? {}), Object.values(store.data.words ?? {}).filter((w) => !w.known).map((w) => w.k)),
  putWord: (x) => store.putWord(x), knowWord: (k, on) => store.knowWord(String(k), on), dropWord: (k) => store.dropWord(String(k)), restoreWord: (w) => store.restoreWord(w),
  exportWords: (keys) => save('生词本.txt', 'txt', () => toAnki(keys.map((k) => store.data.words?.[k]).filter(Boolean))),
  settings(patch) { const p = { ...patch }; for (const k of ['kitty', 'quiet', 'wrKey', 'aiKey', 'aiUrl', 'aiModel', 'hasKey', 'hasAi', 'aiName', 'aiDeep']) delete p[k]; Object.assign(store.data.settings, p); store.touch(); if ('lang' in p) { menu(); tray?.setToolTip(say('阅读器')); } },
  async exportMd(ids) {
    const list = ids.map((i) => store.data.excerpts[i]).filter(Boolean);
    const name = (new Set(list.map((x) => x.bookId)).size === 1 ? list[0].title : '摘录').replace(/[/\\:]/g, '-').slice(0, 60);
    return save(name + '.md', 'md', () => toMarkdown(list));
  },
  async saveCard(id, copy) {
    const x = store.data.excerpts[id];
    if (!x) return null;
    const png = await shoot(id);
    if (copy) { await copyPng(png); return 'copied'; }
    return save(`${x.title}-${x.quote.slice(0, 12)}`.replace(/[/\\:\n]/g, '-') + '.png', 'png', () => png);
  },
  putMap: (m) => store.putMap(m), dropMap: (id) => store.dropMap(id), map: (id) => { const m = store.data.maps?.[id]; return m ? { ...m, all: Object.values(store.data.excerpts).filter((x) => x.bookId === m.bookId) } : null; },
  async saveMap(id, name) { if (!store.data.maps?.[id]) return null; const png = await shoot('map:' + id); return save(fileName(name) + '.png', 'png', () => png); },
  exportMap: (name, text) => save(fileName(name) + '.md', 'md', () => String(text)),
  putDuel: (d) => store.putDuel(d), dropDuel: (id) => store.dropDuel(id), putEssay: (e) => store.putEssay(e), dropEssay: (id) => store.dropEssay(id), addPic: (b) => store.addPic(b),
  essay: (id) => { const e = store.data.essays?.[id]; return e ? { ...e, ex: Object.fromEntries(e.cards.map((i) => [i, store.data.excerpts[i]]).filter((x) => x[1])) } : null; },
  // 图放在旁边同名的文件夹里，文字里写相对的路径
  async exportEssay(name, text, pics) {
    const to = await save(fileName(name, '文章') + '.md', 'md', () => ''); if (!to) return null;
    const dir = path.basename(to, path.extname(to)) + ' 的图', from = (Array.isArray(pics) ? pics : []).map((s) => [s, store.picFile(String(s).slice(5))]).filter(([, f]) => f && fs.existsSync(f)); let out = String(text);
    if (from.length) { fs.mkdirSync(path.join(path.dirname(to), dir), { recursive: true }); for (const [s, f] of from) { fs.copyFileSync(f, path.join(path.dirname(to), dir, path.basename(f))); out = out.replaceAll(`](${s})`, `](<${dir}/${path.basename(f)}>)`); } }
    fs.writeFileSync(to, out); return to;
  },
  async pdfEssay(id, name) {
    if (!store.data.essays?.[id]) return null; const w = new BrowserWindow({ show: false, width: 794, height: 1123, webPreferences: prefs }); let pdf;
    try { await w.loadURL('reader://app/ui/card.html#' + encodeURIComponent('essay:' + id)); await w.webContents.executeJavaScript('window.ready'); pdf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true }); } finally { w.destroy(); }
    return save(fileName(name, '文章') + '.pdf', 'pdf', () => pdf);
  },
  ores: () => store.data.settings.ore ?? {},
  excerpt: (id) => ({ excerpt: store.data.excerpts[id], book: store.data.books[store.data.excerpts[id]?.bookId] }),
  facePng: async (id) => store.data.excerpts[id] ? 'data:image/png;base64,' + (await shoot(id)).toString('base64') : null,
  copyRich: async (html, text) => { if (!QUIET) await clipboard.write([new ClipboardItem({ 'text/html': new Blob([String(html)], { type: 'text/html' }), 'text/plain': new Blob([String(text)], { type: 'text/plain' }) })]); },
  copyText: (t, html) => QUIET ? undefined : html ? clipboard.write({ text: String(t), html: String(html) }) : clipboard.writeText(String(t)),
  opened: () => api.add(waiting.splice(0)),
  openOut,
  // 密钥只跟着它那一家的地址走：换了地址又没填新密钥，旧的作废，不会发到别处
  aiSet({ key, url, model }) {
    const st = store.data.settings, p = ai.where(url), was = ai.where(st.aiUrl);
    key = String(key ?? '').trim(); model = String(model ?? '').trim().slice(0, 120);
    if (/[^\x21-\x7e]/.test(key)) throw new Error('密钥里有不该有的字，重新复制一次');
    if (!model && !p.deepseek) throw new Error('还没有填模型名');
    const same = p.origin === was.origin;
    if (!key && !p.local && !(same && (st.aiKey || held.aiKey))) throw new Error(same ? '还没有填密钥' : '换了地址，要填那一家的密钥');
    if (!same) { delete st.aiKey; delete held.aiKey; delete st.aiTail; } if (key) { lockKey('aiKey', key); st.aiTail = key.slice(-4); }
    st.aiUrl = String(url ?? '').trim(); st.aiModel = model; store.touch();
    return publicSettings();
  },
  aiTry() { const st = store.data.settings; return ai.probe({ key: ai.where(st.aiUrl).local && !st.aiKey ? null : openKey('aiKey'), url: st.aiUrl, model: st.aiModel }); },
  aiForget() { delete held.aiKey; delete store.data.settings.aiKey; delete store.data.settings.aiTail; store.touch(); return publicSettings(); },
  async aiAsk(req) {
    const st = store.data.settings;
    const local = ai.where(st.aiUrl).local; let key = null; try { key = openKey('aiKey'); } catch (e) { if (!local) throw e; }
    if (!key && !local) throw new Error('还没有填密钥');
    const c = new AbortController(), id = String(req.id); talks.set(id, c);
    try {
      // 勾了“带上这本书的资料”才取、才发
      if (req.withBook) {
        const b = book(req.book);
        try { req = { ...req, more: ai.bookMore(await keep('a' + b.id, () => weread.around(needKey(), b)), Object.values(store.data.excerpts).filter((x) => x.bookId === b.id).sort((x, y) => y.created - x.created)) }; }
        catch (e) { throw new Error(`没取到这本书的资料：${e.message}。去掉勾也能问`); }
      }
      const own = ai.where(st.aiUrl).deepseek && ['deepseek-flash', 'deepseek-v4-pro'].includes(req.model) ? req.model : st.aiModel; // 这个窗口自己挑的模型
      return await ai.ask({ key, url: st.aiUrl, model: own }, req, (text, thinking, steps) => tell('ai', { id, text, thinking, steps }), c.signal);
    } finally { talks.delete(id); }
  },
  // 只在用户点了“讲讲刚复制的”时才读一次剪贴板
  copied: async () => (QUIET ? process.env.READER_CLIP ?? '' : await clipboard.readText()).trim().slice(0, 4000),
  wrGather() {
    if (gathering) throw new Error('已经在收了');
    const key = needKey(), c = gathering = new AbortController();
    return weread.gather(key, store.data, { signal: c.signal, on: (p) => tell('gather', p), saved: () => store.touch(), gap: Number(process.env.READER_GAP ?? 350) }).then((r) => { if (!r.stopped && !r.error) { store.data.settings.wrGathered = Date.now(); store.touch(); } return r; }).finally(() => { gathering = null; });
  },
  wrGatherStop: () => gathering?.abort(),
  wrChapters: (id) => keep('c' + id, () => weread.chapters(needKey(), book(id))),
  wrHot: (id, uid) => keep(`h${id}/${uid || 0}`, () => weread.hot(needKey(), book(id), uid)),
  wrReviews: (id, type, next) => keep(`r${id}/${type || 0}/${next?.from || 0}`, () => weread.reviews(needKey(), book(id), type, next?.from, next?.synckey)),
  wrYear: (y) => report(wrKey(), Number(y)),
  wrMonth: (y, m) => report(wrKey(), Number(y), Math.min(12, Math.max(1, Number(m) || 1))),
  async wrDone(id) {
    const b = store.data.books[id]?.source === 'local' ? store.data.books[id] : book(id), fact = b.source === 'local' ? weread.ownDone(b, store.bookDays(id), Object.values(store.data.excerpts).filter((x) => x.bookId === id).length) : await keep('d' + id, () => weread.readinfo(needKey(), b));
    return { id, title: b.title, author: b.author, ...fact };
  },
  poster: () => poster && { ...poster, lang: store.data.settings.lang },
  async savePoster(data, copy) {
    poster = data;
    const png = await shoot('poster');
    if (copy) { await copyPng(png); return 'copied'; }
    return save(String(data.name).replace(/[/\\:\n]/g, '-').slice(0, 60) + '.png', 'png', () => png);
  },
  // ---- 书友 ----
  frView: () => friends.view(),
  frSetup: (x) => friends.setup(x),
  frInvite: () => friends.invite(), frCard: (fresh, more) => friends.card(fresh === true, more),
  async frJoin({ text, name }) {
    const { server } = Friends.invitation(text);
    if (friends.s.server && friends.s.server !== server && Object.keys(friends.s.peers).length) throw new Error('这份邀请来自另一个中转。你和书友要在同一个中转上');
    friends.setup({ name, server }); return friends.join(text);
  },
  frAnswer: (id, yes) => friends.answer(id, yes === true),
  frUnpair: (id) => friends.unpair(id),
  frSend({ to, excerpt, bookId, word, note, look }) {
    if (excerpt) {
      const x = store.data.excerpts[excerpt]; if (!x) throw new Error('这张卡片不在了');
      // 批注默认不带；AI 讲解从来不带
      return friends.send(to, { word, card: { ...x, ...look, note: note ? [x.theirs, x.note].filter(Boolean).join('\n') : '' } });
    }
    const b = store.data.books[bookId]; if (!b) throw new Error('这本书不在了');
    return friends.send(to, { word, book: { title: b.title, author: b.author, art: look?.art, ...(b.source === 'local' ? { id: b.id, ext: b.ext } : { link: b.link }) } });
  },
  frKeep(id) { const i = friends.s.items[id]; if (i?.dir !== 'in' || i.kind !== 'card') throw new Error('这张卡片不在了'); const x = store.keepGift(i); friends.kept(id); return x; },
  frWant(id) { const i = friends.s.items[id]; if (i?.book?.id && store.bookFile(i.book.id)) { friends.kept(id); return 'had'; } friends.want(id); },
  frSay: (id, t) => friends.say(id, t),
  frRead: (ids) => friends.read(ids),
  frForget: (id) => friends.forget(id),
  // ---- 共读 ----
  clubView: () => club.view(), clubKeep: (r) => new Logs(store).keep(r), clubLog: (id) => new Logs(store).read(id), clubToss: (id) => new Logs(store).toss(id),
  clubOpen({ to, bookId, art, word, when, weekly }) { const b = store.data.books[bookId], f = b?.source === 'local' && store.bookFile(b.id); if (!f || !fs.existsSync(f)) throw new Error('这本书的文件不见了'); return club.open({ to, word, when, weekly, book: { id: b.id, title: b.title, author: b.author, art, size: fs.statSync(f).size } }); },
  clubMore: (to) => club.more(to), clubJoin: (id) => club.join(id), clubState: (s, ask) => club.state(s, ask), clubBeam: (m) => club.beam(m), clubLeave: (alone) => club.leave(alone === true), clubDrop: (id) => club.drop(id), clubSeen: (id) => club.seen(id),
  clubAlter: (id, p) => club.alter(id, p), clubAnswer: (id, go) => { const r = club.room(id); return club.answer(id, go, !!store.data.books[r.book.id] && !store.data.books[r.book.id].removed); },
  // 写一张日历认得的纸条，交给系统的日历去问要不要加
  async clubCal(id) { const r = club.room(id), f = path.join(app.getPath('temp'), `共读-${r.id.slice(0, 8)}.ics`); if (!r.when) return; fs.writeFileSync(f, ics(r)); if (QUIET) return f; const e = await shell.openPath(f); if (e) throw new Error('没有打开日历：' + e); },
  // 白纸存成图片
  clubPicture(name, data) { const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(data).slice(0, 3e7)); if (!m) throw new Error('这张纸没有存下来'); return save(String(name).replace(/[/\\:\n]/g, '-').slice(0, 60) + '.png', 'png', () => Buffer.from(m[1], 'base64')); },
  async clubMedia(kind) {
    if (QUIET || process.platform !== 'darwin' || await systemPreferences.askForMediaAccess(kind === 'cam' ? 'camera' : 'microphone')) return true;
    const n = kind === 'cam' ? '摄像头' : '麦克风'; throw new Error(`系统没让阅读器用${n}。去“系统设置、隐私与安全性、${n}”里打开它`);
  },
  aiStop: (id) => talks.get(String(id))?.abort(),
  wrSetKey(key) {
    key = String(key).trim(); gathering?.abort(); kept.clear();
    if (!key) { delete held.wrKey; delete store.data.settings.wrKey; delete store.data.settings.wrSynced; delete store.data.settings.wrGathered; store.touch(); return; }
    lockKey('wrKey', key); store.touch();
  },
  async wrShelf() {
    const list = await weread.shelf(needKey());
    for (const b of list) store.data.books[b.id] = { bookmarks: [], added: Date.now(), ...store.data.books[b.id], ...b, removed: false };
    const now = new Set(list.map((b) => b.id)); store.data.settings.wrSynced = Date.now();
    for (const b of Object.values(store.data.books)) if (b.source === 'weread' && !now.has(b.id)) b.removed = true;
    store.touch();
    return list.length;
  },
  async wrMarks(id) {
    const b = store.data.books[id], key = needKey();
    if (b?.kind !== 'weread') return null;
    const [list, frac] = await Promise.all([weread.excerpts(key, b), weread.progress(key, b).catch(() => null)]);
    if (frac != null) b.fraction = frac;
    const r = weread.merge(store.data, id, list);
    store.touch();
    return r;
  },
  async wrProgress(id) {
    const b = store.data.books[id];
    if (b?.kind !== 'weread') return null;
    b.fraction = await weread.progress(needKey(), b); store.touch();
    return b.fraction;
  },
  dbState: () => douban.view(), dbStart: () => { douban.start(); }, dbStop: () => douban.stop(), dbFresh: () => douban.fresh(), dbSee: (x) => douban.see(x ?? {}), dbOff: () => douban.off(),
  wrLinkStart: linkStart, wrLinkEnd: linkEnd,
  wrOpen: (id, bounds) => openView(store.data.books[id], bounds),
  wrPlace: (b) => place(b),
  wrClose: closeView,
  // 单子要压在网页上时，先换成眼前这一眼的照片；只在内存里，不存
  wrShot: () => view ? Promise.race([view.webContents.capturePage().then((i) => i.isEmpty() ? null : i.toJPEG(88)).catch(() => null), new Promise((r) => { setTimeout(r, 400, null); })]) : null,
  wrPaper: (c, night) => { nativeTheme.themeSource = night ? 'dark' : 'light'; if (/^#[0-9a-f]{6}$/i.test(c)) { paper = c; return paint(); } },
};
ipcMain.handle('outSay', (e, m) => { if (e.senderFrame?.url !== 'reader://app/ui/out.html') throw new Error('不允许'); return { ok: outs.heard(e.sender, m) }; });
for (const [name, fn] of Object.entries(api)) ipcMain.handle(name, async (e, ...a) => {
  if (!e.senderFrame?.url.startsWith('reader://app/ui/')) throw new Error('不允许');
  try { return { ok: await fn(...a) }; } catch (err) { return { error: err.message }; }
});

const copyPng = async (png) => { if (!QUIET) await clipboard.write([new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) })]); };
async function save(name, ext, make) {
  let to = process.env.READER_SAVE_TO && path.join(process.env.READER_SAVE_TO, name);
  if (!to) {
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), name), filters: [{ name: ext, extensions: [ext] }] });
    if (r.canceled) return null;
    to = r.filePath;
  }
  fs.writeFileSync(to, make());
  return to;
}

const fileName = (s, or = '导图') => String(s || or).replace(/[/\\:\n]/g, '-').slice(0, 60);
async function shoot(id) {
  const w = new BrowserWindow({ show: false, width: 1080, height: 1440, frame: false, enableLargerThanScreen: true, webPreferences: { ...prefs, offscreen: true } });
  try {
    await w.loadURL('reader://app/ui/card.html#' + encodeURIComponent(id));
    const h = await w.webContents.executeJavaScript('window.ready');
    w.setContentSize(h.w ?? 1080, Math.floor(h.h ?? h));
    await w.webContents.executeJavaScript('new Promise(r => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(r)), 250))');
    for (let i = 0; ; i++) { // 大图偶尔截不出来（UnknownVizError），等一下再截
      const p = await w.webContents.capturePage().catch((e) => { if (i > 3) throw e; });
      if (p && !p.isEmpty()) return p.toPNG(); if (i > 3) throw new Error('图没有截出来');
      w.webContents.invalidate(); await new Promise((r) => setTimeout(r, 200 * (i + 1)));
    }
  } finally { w.destroy(); }
}

let tongue = null; const say = (t) => store?.data.settings.lang === 'en' && tongue ? tongue.put(t) ?? t : t; // 菜单、通知、文件框跟着界面的语言
function menu() {
  const send = (label, accelerator, cmd) => ({ label: say(label), accelerator, click: (_i, w) => outs.command(w, cmd) || tell('command', cmd) });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ label: say('阅读器'), submenu: [{ role: 'about', label: say('关于阅读器') }, { type: 'separator' }, { role: 'hide', label: say('隐藏') }, { role: 'quit', label: say('退出') }] }] : []),
    { label: say('书'), submenu: [send('找书、找句子、做事', 'CmdOrCtrl+K', 'go'), { type: 'separator' }, send('加书…', 'CmdOrCtrl+O', 'add'), send('回书架', 'CmdOrCtrl+Shift+B', 'shelf'), send('这本书的页面', 'CmdOrCtrl+I', 'tome'), send('这本书的笔记', 'CmdOrCtrl+L', 'note'), send('所有卡片', 'CmdOrCtrl+Shift+K', 'cards'), send('文章', 'CmdOrCtrl+Shift+E', 'essays')] },
    { label: say('编辑'), submenu: [{ role: 'undo', label: say('撤销') }, { role: 'redo', label: say('重做') }, { type: 'separator' }, { role: 'cut', label: say('剪切') }, { role: 'copy', label: say('拷贝') }, { role: 'paste', label: say('粘贴') }, { role: 'selectAll', label: say('全选') }] },
    { label: say('阅读'), submenu: [send('再开一份 PDF', 'CmdOrCtrl+Shift+O', 'moreOne'), send('下一份', 'Ctrl+Tab', 'tabNext'), send('上一份', 'Ctrl+Shift+Tab', 'tabPrev'), send('并排看两份', 'CmdOrCtrl+\\', 'pair'), send('换到另一边', 'CmdOrCtrl+Shift+\\', 'otherHalf'), send('拿到单独的窗口', 'CmdOrCtrl+Shift+N', 'takeOut'), send('摊开', 'CmdOrCtrl+Shift+D', 'desk'), { type: 'separator' }, send('目录', 'CmdOrCtrl+T', 'toc'), send('在书里找', 'CmdOrCtrl+F', 'find'), send('问这本书', 'CmdOrCtrl+J', 'askBook'), send('导图', 'CmdOrCtrl+Shift+M', 'map'), send('画布', 'CmdOrCtrl+Shift+L', 'board'), send('加或去掉书签', 'CmdOrCtrl+D', 'bookmark'), { type: 'separator' }, send('字大一点', 'CmdOrCtrl+=', 'bigger'), send('字小一点', 'CmdOrCtrl+-', 'smaller'), { type: 'separator' }, { role: 'togglefullscreen', label: say('全屏') }] },
    { label: say('窗口'), submenu: [{ label: say('玻璃看板'), accelerator: 'CmdOrCtrl+Shift+G', click: () => openGlass() }, { type: 'separator' }, { role: 'minimize', label: say('最小化') }, { label: say('关闭'), accelerator: 'CmdOrCtrl+W', click: (_i, w) => w && w !== win ? w.close() : tell('command', 'shut') }] },
  ]));
}

if (!process.env.READER_HOME && !app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } if (!MAC) { const l = given(argv); if (l.length) { waiting.push(...l); tell('files'); } } });
  app.whenReady().then(() => {
    store = new Store(path.join(app.getPath('userData'), 'library'));
    const safe = safeStorage.isEncryptionAvailable();
    friends = new Friends(path.join(app.getPath('userData'), 'library'), {
      bookFile: (id) => store.bookFile(id), landed: (f, b) => { store.import(f, b); store.flush(); },
      lock: (t) => safe ? 'k' + safeStorage.encryptString(t).toString('base64') : 'p' + t,
      unlock: (t) => t[0] === 'k' ? safeStorage.decryptString(Buffer.from(t.slice(1), 'base64')) : t.slice(1),
    });
    friends.on('change', () => tell('friends', friends.view())); friends.on('book', (id) => tell('friends:book', id));
    club = new Club(friends); club.on('change', (v) => tell('club', v)); club.on('msg', (m) => tell('club:msg', m)); club.on('off', () => tell('club:off')); club.on('re', (m) => tell('club:re', m)); club.on('soon', (r) => { tell('club:soon', r.id); remind(r); }); friends.connect();
    // 摄像头和麦克风只给应用自己的主页面，书页里的东西要不到
    session.defaultSession.setPermissionRequestHandler((wc, p, cb, d) => cb(p !== 'media' || wc === win?.webContents && d.isMainFrame === true && String(d.requestingUrl).startsWith('reader://app/')));
    protocol.handle('reader', serve); stayIn(); stayIn('persist:douban', /(^|\.)douban\.com$/);
    douban = new Douban({ store, keep: (sid, b) => covers.keep(path.join(store.dir, 'covers'), sid, b), quiet: !!QUIET, gap: Number(process.env.READER_DOUBAN && process.env.READER_GAP) || 2600, tell: (x) => tell('douban', x), out: openOut, session: () => session.fromPartition('persist:douban'),
      who: async () => { const c = (await session.fromPartition('persist:douban').cookies.get({ name: 'dbcl2' }))[0]; return c ? /^"?(\d{1,15}):/.exec(c.value)?.[1] ?? '' : null; }, // 没登录是 null，登了认不出是空
      window: () => new BrowserWindow({ width: 1060, height: 780, minWidth: 700, minHeight: 500, show: !QUIET, title: '豆瓣', autoHideMenuBar: true, webPreferences: { partition: 'persist:douban', sandbox: true, contextIsolation: true } }) });
    if (!QUIET) { setTimeout(() => douban.fresh(), 9000); setInterval(() => douban.fresh(), 3 * 36e5); }
    nativeTheme.themeSource = 'light'; import('../ui/lang.js').then((m) => { tongue = m; if (say('书') !== '书') { menu(); tray?.setToolTip(say('阅读器')); } }).catch(() => {}); menu(); makeTray(); createWindow();
    app.on('activate', () => { if (!win) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('before-quit', () => { quitting = true; club?.leave(false); friends?.quit(); store?.flush(); linkEnd(); for (const p of ['persist:weread', 'persist:douban']) session.fromPartition(p).cookies.flushStore().catch(() => {}); });
}
