// 共读的门厅，静默：先自己进房间，再拿名片把还不是书友的人请进来。两个真的应用，中转在本机，摄像头和麦克风是假的。用法：electron test/e2e-hall.js [截图目录]
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-hall-')), shots = process.argv[2];
Object.assign(process.env, { READER_QUIET: '1', READER_HOME: path.join(dir, 'home'), READER_SAVE_TO: dir, READER_GATE: 'http://127.0.0.1:9/' });
const { app, BrowserWindow } = require('electron'); app.commandLine.appendSwitch('use-fake-device-for-media-stream');
let w, bad = 0; globalThis.fetch = (u) => { console.log('  ✗ 想连外网', String(u)); bad++; return Promise.reject(new Error('外网')); };
let over = false; process.on('uncaughtException', (e) => { if (over) return; console.log('  ✗ 主进程出错', e.stack); bad++; }); // 接住，别弹报错框；收尾时临时文件夹没了，存不进去不算
require('../src/main');
const { makeBooks } = require('./books'), { createRelay } = require(path.join(process.env.RELAY_DIR ?? path.join(__dirname, '../../便利贴/relay'), 'server.js'));
const z = (t) => new Promise((r) => setTimeout(r, t)), ok = (v, what) => { if (!v) bad++; console.log(v ? '  ✓' : '  ✗', what); }, errors = [];
const wrap = (s) => `(async()=>{const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],{S,pals,club,panes}=window.app,box=club.box,btn=(t,at=document)=>{const b=[...at.querySelectorAll('button')].find(b=>b.textContent.startsWith(t));if(!b)throw Error('没有按钮 '+t);b.click()};${s}})()`;
const me = (s) => w.webContents.executeJavaScript(wrap(s));
// 小林那台电脑
let pal, n = 0; const waits = new Map();
function start() {
  pal = spawn(process.execPath, [path.join(__dirname, 'pal.js')], { env: { ...process.env, READER_HOME: path.join(dir, 'pal'), PAL_W: '980' }, stdio: ['pipe', 'pipe', 'ignore'] }); let buf = '';
  pal.stdout.setEncoding('utf8').on('data', (d) => { buf += d; const l = buf.split('\n'); buf = l.pop(); for (const x of l) { if (x[0] !== '\u0001') continue; const m = JSON.parse(x.slice(1)); if (m.err) { errors.push('小林：' + m.err); continue; } const [y, no] = waits.get(m.id); waits.delete(m.id); m.no ? no(new Error('小林：' + m.no)) : y(m.ok); } });
}
const tell = (m) => new Promise((y, no) => { waits.set(++n, [y, no]); pal.stdin.write(JSON.stringify({ id: n, ...m }) + '\n'); }), lin = (s) => tell({ js: wrap(s) });
const until = async (who, s, what, ms = 9000) => { let e; for (const t = Date.now(); Date.now() - t < ms; await z(40)) { const v = await who(`return ${s}`).catch((x) => { e = x; }); if (v) return v; } throw new Error('等不到：' + what + (e ? ' ' + e.message : '')); };
const snap = async (k) => { if (!shots) return; await z(700); fs.writeFileSync(path.join(shots, k + '-我.png'), (await w.webContents.capturePage()).toPNG()); await tell({ shot: path.join(shots, k + '-小林.png') }); };
const select = (word) => `const d=S.reader.view.renderer.getContents()[0].doc,t=d.createTreeWalker(d.body,4);let n;while(n=t.nextNode()){const i=n.data.indexOf(${JSON.stringify(word)});if(i>=0&&n.parentElement.localName==='p'){const r=d.createRange();r.setStart(n,i);r.setEnd(n,i+${word.length});const s=d.getSelection();s.removeAllRanges();s.addRange(r);d.dispatchEvent(new PointerEvent('pointerup',{bubbles:true}));return true}}return false`;
const page = 'S.book?.loc?.cfi', same = async (what) => { for (const t = Date.now(); Date.now() - t < 6000; await z(60)) { const [a, b] = await Promise.all([me(`return S.book.loc.cfi`), lin(`return S.book.loc.cfi`)]); if (await lin(`return S.reader.holds({cfi:${JSON.stringify(a)}})`)) return true; } console.log('    没跟上', what); return false; };

app.whenReady().then(async () => {
  setTimeout(() => { console.log('超时'); pal?.kill(); app.exit(2); }, 75000); let relay; const t0 = Date.now();
  try {
    relay = await createRelay({ port: 0, host: '127.0.0.1' }); const url = `ws://127.0.0.1:${relay.port}`; start();
    w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1240, 840); w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); }); await until(me, 'window.app?.ready', '界面'); await until(lin, 'window.app?.ready', '小林的界面', 20000);
    const b = makeBooks(dir), load = (f) => `await window.app.addBooks(await window.api.add(${JSON.stringify([f])}))`; await me(load(b.epub)); const id = await me(`return [...S.books.values()][0].id`);
    const A = `$('#ask')`, fill = (o) => Object.entries(o).map(([k, v]) => `{const i=[...${A}.querySelectorAll('.field')].find(l=>l.textContent===${JSON.stringify(k)}).querySelector('input');i.value=${JSON.stringify(v)}}`).join('');
    console.log('自己先进去'); await me(`window.app.cmd.club()`); await until(me, `S.at==='hall'&&$('#hallMine h1')`, '门厅'); ok(await me(`return $('.mycard.none')&&$('#hallMine').textContent.includes('进房间')`), '还没有书友也进得来，旁边是做名片'); await snap('h0-门厅');
    await me(`btn('进房间',$('#hallMine'))`); await until(me, `${A}.open`, '先做名片'); await me(fill({ 名字: '阿树', 一句话: '在读鲁迅', 中转地址: url }) + `btn('存下',${A})`); await until(me, `club.on&&S.at==='read'&&S.reader?.here&&box.querySelector('.seat')`, '进了房间', 15000); ok(await me(`return box.textContent.includes('等人来')&&!club.here().length`), '一个人先进去，不用先挑人');
    console.log('请人进来'); await me(`btn('邀请',box)`); await until(me, `box.querySelector('.clmore:not([hidden])')`, '邀请'); await snap('h1-邀请'); await me(`btn('拷贝邀请',box)`); await until(me, `$('#toast').textContent==='拷好了，发给朋友'`, '拷好'); const { text } = await me(`return window.api.frCard(false,'正在一起读《野草》')`);
    await lin(`window.app.cmd.friends()`); await lin(`btn('加书友',$('#frWho'))`); await until(lin, `${A}.open`, '粘贴'); await lin(fill({ 你的名字: '小林', 对方的名片: text.replace(/\n/g, ' ') }) + `btn('加上',${A})`);
    await until(me, `[...box.querySelectorAll('.cline.note')].some(x=>x.textContent.startsWith('小林想进来'))`, '有人敲门'); ok(true, '在房间里看得见谁想进来'); await snap('h2-敲门'); await me(`btn('让进来',box)`); await until(me, `box.textContent.includes('让进来了')&&club.room.people.length===2`, '请进来了');
    await until(lin, `club.v.rooms.length===1`, '小林收到'); await lin(`window.app.cmd.club()`); await until(lin, `S.at==='hall'&&$('#rooms .room')`, '小林的门厅'); ok(await lin(`return $('#rooms').textContent.includes('阿树正在读')`), '小林的门厅里，看得见我开着'); ok(await lin(`const r=$('#rooms .room');return r.children[0].firstChild.getBoundingClientRect().right<=r.children[1].getBoundingClientRect().left`), '封面不压着字'); await snap('h3-小林的门厅');
    await lin(`btn('进去',$('#rooms'))`); await until(lin, `${A}.open`, '要一份书'); await lin(`btn('进去',${A})`); await until(me, `club.here().length===1`, '到了'); ok(true, '一点就进来，成了书友，也在一间房里'); ok(await me(`return pals.v.peers.length===1`), '以后也是书友');
    console.log('回到门厅'); await me(`window.app.openHall()`); await until(me, `$('#hallMine').textContent.includes('你和小林在里面')`, '写着谁在'); ok(await me(`return $('#clubPill').hidden&&club.on`), '门厅里写着谁在里面，没有断'); await snap('h4-人在里面'); await me(`btn('离开',$('#hallMine'))`); await until(me, `!club.on&&$('#hallMine').textContent.includes('进房间')`, '离开'); ok(true, '离开就回到能再开的样子');
    w.setContentSize(760, 620); await z(400); ok(await me(`return document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#hallMine .low button')].every(b=>{b.scrollIntoView({block:'nearest'});return b.getBoundingClientRect().right<=innerWidth})`), '小窗口也放得下'); await snap('h5-小窗');
    const odd = errors.filter((e) => !/Content Security Policy|Refused|not supported|ResizeObserver loop/i.test(e)); ok(!odd.length, '没有意外报错 ' + odd.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { bad++; console.log('  ✗', e.message, e.stack.split('\n').find((l) => l.includes('e2e-hall')) ?? ''); for (const [k, f] of [['我', me], ['小林', lin]]) console.log('   ', k, await Promise.race([z(2000), f(`return JSON.stringify({at:S.at,on:club.on,follow:club.follow,lead:club.lead,ask:$('#ask').open&&$('#ask').textContent.slice(0,80),toast:$('#toast').textContent,box:box.textContent.slice(0,400)})`)]).catch((x) => x.message)); console.log(errors.slice(0, 6).join('\n')); await Promise.race([snap('c-出错'), z(3000)]); }
  over = true; pal?.kill('SIGKILL'); await relay?.close(); if (!process.env.READER_KEEP) try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch { /* 留给系统清 */ }
  console.log(bad ? `${bad} 处不对` : '全部通过', Math.round((Date.now() - t0) / 1000) + ' 秒'); app.exit(bad ? 1 : 0);
});
