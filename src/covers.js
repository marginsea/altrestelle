// 微信读书的封面：由主进程去取，不带密钥和登录信息，存一份在本机。界面只看得到 reader://app/cover/<书>
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const HOSTS = /(^|\.)(weread\.qq\.com|qqmail\.com|myqcloud\.com|qpic\.cn|qlogo\.cn)$/;
const TEST = process.env.READER_GATE; // 测试时才许从本机的假接口取图

function clean(u) {
  try {
    const x = new URL(u);
    if (TEST && x.origin === new URL(TEST).origin) return x.href;
    if (!/^https?:$/.test(x.protocol) || !HOSTS.test(x.hostname) || x.port) return null;
    x.protocol = 'https:'; return x.href;
  } catch { return null; }
}
// 书架给的是 70 像素宽的小图，同一张有 428 像素的
const sizes = (u) => { const big = u.replace(/\/(?:s|t\d)_(?=[^/]+$)/, '/t9_'); return big === u ? [u] : [big, u]; };
const kind = (b) => b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b.toString('latin1', 1, 4) === 'PNG' ? 'image/png' : b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : b.toString('latin1', 0, 3) === 'GIF' ? 'image/gif' : null;

let busy = 0; const line = [], going = new Map(), missed = new Map();
const turn = async (fn) => { if (busy >= 6) await new Promise((r) => line.push(r)); busy++; try { return await fn(); } finally { busy--; line.shift()?.(); } };

async function grab(url) {
  for (const u of sizes(url)) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(12000), redirect: 'error', credentials: 'omit' });
      if (!r.ok || Number(r.headers.get('content-length')) > 4e6) continue;
      const b = Buffer.from(await r.arrayBuffer());
      if (b.length < 4e6 && kind(b)) return b;
    } catch { /* 换下一张 */ }
  }
  return null;
}
// 返回 { body, type }，没有就是 null
async function cover(dir, raw) {
  const url = clean(raw);
  if (!url) return null;
  const f = path.join(dir, crypto.createHash('sha1').update(url).digest('hex').slice(0, 20));
  if (fs.existsSync(f)) { const body = fs.readFileSync(f); return { body, type: kind(body) }; }
  if (Date.now() - (missed.get(f) ?? 0) < 60000) return null;
  if (!going.has(f)) going.set(f, turn(() => grab(url)).then((body) => {
    if (!body) { missed.set(f, Date.now()); return null; }
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f + '.tmp', body); fs.renameSync(f + '.tmp', f);
    return { body, type: kind(body) };
  }).finally(() => going.delete(f)));
  return going.get(f);
}
// 豆瓣的封面：搬的时候从它网页上已经显示的那份存下来，这里只读本机的，从不去要
const mine = (dir, sid) => path.join(dir, 'db' + sid);
function keep(dir, sid, b) { if (b.length < 500 || b.length > 4e6 || !kind(b)) return false; fs.mkdirSync(dir, { recursive: true }); const f = mine(dir, sid); fs.writeFileSync(f + '.tmp', b); fs.renameSync(f + '.tmp', f); return true; }
const kept = (dir, sid) => { try { const body = fs.readFileSync(mine(dir, sid)); return { body, type: kind(body) }; } catch { return null; } };
module.exports = { keep, kept, cover, clean, sizes };
