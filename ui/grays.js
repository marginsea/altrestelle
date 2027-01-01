// 灰笺用的老照片：短名 → 灰条放哪（上、下、再低一点，避开人脸和主体）。出处见 art/SOURCES.md
import { ARTS } from './arts.js';
const PUT = Object.fromEntries(`window down
arbor down
walk down
readers down
winter up
orchard down
julia down
autumn down
feather down
rowing low
wherries down
sail low
bridge down
marsh down
may down
jackson low
muse down
sun up
lilies up
sceaux down
street down
water up
forest up
castle down
arch down
tower down
sierra up
pond up
snow down
rest up
dunes up
path up
sky up
saqqara down
venice up
shore up`.split('\n').map((l) => l.split(' ')));
const ids = Object.keys(PUT), hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
// 卡片上记的画名是 g- 开头就用那张照片；记的是别的画，就按卡片和那幅画定一张
export const grayFor = (x) => { const k = x.art?.startsWith?.('g-') && x.art.slice(2) in PUT ? x.art.slice(2) : ids[hash((x.id ?? x.quote) + (x.art in ARTS ? x.art : '')) % ids.length]; return { id: 'g-' + k, url: `/ui/art/gray/${k}.webp`, put: PUT[k] }; };
export const nextGray = (id) => 'g-' + ids[(ids.indexOf(id.slice(2)) + 1) % ids.length];
