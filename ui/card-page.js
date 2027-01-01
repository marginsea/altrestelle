import { face } from './cards.js';
import { posterOf } from './posters.js';
import { MapCanvas } from './map.js';
import { Board } from './board.js';
import { keepOres } from './ores.js';
import { spot } from './spot.js';
import { Essay } from './essay.js';
import { speak } from './lang.js';
// 存图固定 1080 像素宽，和屏幕倍率无关
let done, fail; window.ready = new Promise((r, no) => { done = r; fail = no; }); window.ready.catch(() => {}); // 出了错要说出来，不能让等着存的人一直等
addEventListener('error', (e) => e.message && fail(new Error(e.message))); addEventListener('unhandledrejection', (e) => fail(e.reason));
keepOres(await window.api.ores());
const what = decodeURIComponent(location.hash.slice(1));
const zoom = 2 / devicePixelRatio, box = document.getElementById('c');
document.body.style.zoom = zoom;
// 文章不是一张图，是分页的纸：不缩放，按 A4 走
const essay = what.startsWith('essay:') ? await window.api.essay(what.slice(6)) : null;
if (essay) { document.documentElement.className = 'print'; document.body.style.zoom = 1; box.append(Object.assign(document.createElement('div'), { id: 'essayPane' })); new Essay(box.firstChild, { flat: true, ex: (i) => essay.ex[i], list: () => [] }).open(essay); }
const map = what.startsWith('map:') ? await window.api.map(what.slice(4)) : null;
if (!map && !essay) box.append(what === 'poster' ? posterOf(await window.api.poster().then((p) => (speak(p?.lang), p))) : face((await window.api.excerpt(what)).excerpt));
await Promise.all([...document.querySelectorAll('.art')].map((a) => { const i = new Image(); i.src = getComputedStyle(a).backgroundImage.slice(5, -2); return i.decode().catch(() => {}); }));
await Promise.all([...document.querySelectorAll('img')].map((i) => i.decode().catch(() => i.remove())));
await document.fonts.ready;
// 导图多大就存多大，太大的整张缩小
if (map) { document.body.style.zoom = 1; const xs = new Map(), all = map.all.sort(spot); for (const n of map.nodes) if (n.ex) xs.set(n.ex, (await window.api.excerpt(n.ex)).excerpt);
  const s = new (map.what === 'board' ? Board : MapCanvas)(box, { flat: true, all: () => all, ex: (i) => xs.get(i) }).still(map, 2 / devicePixelRatio, 7000 / devicePixelRatio); await new Promise((r) => setTimeout(r, 120)); done(s); }
else done(box.getBoundingClientRect().height);
