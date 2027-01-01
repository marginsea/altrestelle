// 每份 PDF 停着的那一页，存一张小图。标签底下、摊开、书架上的一摞都用它；过时了就在后台重画，画好自己换上
import { desk } from './read-pdf.js';

const kept = new Map(), url = (b) => `/face/${b.id}?${b.face.at}`;
const WIDE = 560, going = new Map(); let line = Promise.resolve(), h = { fetch: null, save: null };
export const faces = {
  use(hooks) { h = hooks; },
  page: (b) => Math.max(0, b?.loc?.page | 0),
  stale: (b) => !b.face || b.face.p !== faces.page(b),
  // 一张会自己更新的纸
  pic(b) { const i = document.createElement('i'); i.dataset.face = b.id; dress(i, b); if (faces.stale(b)) faces.renew(b); return i; },
  // 先把图读进来，纸飞起来时上面就有字
  warm(list) { const l = list.filter((b) => b?.face).map((b) => url(b)); for (const k of kept.keys()) if (!l.includes(k)) kept.delete(k); return Promise.all(l.map((u) => { let i = kept.get(u); if (!i) { i = new Image(); i.src = u; kept.set(u, i); } return i.decode().catch(() => {}); })); },
  renew(b) {
    const p = faces.page(b), had = going.get(b.id); if (had === p) return line; going.set(b.id, p);
    return line = line.then(async () => { if (going.get(b.id) !== p) return; try { const n = await draw(b, p); if (n) for (const i of document.querySelectorAll(`[data-face="${b.id}"]`)) dress(i, n); } catch (e) { console.warn('小图没画成', e?.message); } finally { if (going.get(b.id) === p) going.delete(b.id); desk.rest(); } });
  },
};
function dress(i, b) { i.style.setProperty('--a', b.face?.a ?? .707); i.style.backgroundImage = b.face ? `url(${url(b)})` : ''; }
async function draw(b, p) {
  const pdf = await desk.pdf(b.id, () => h.fetch(b)), page = await pdf.getPage(Math.min(p, pdf.numPages - 1) + 1), base = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: WIDE / Math.max(base.width, base.height * .72) }), c = document.createElement('canvas');
  c.width = Math.round(vp.width); c.height = Math.round(vp.height); await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  const bytes = await new Promise((r) => c.toBlob(r, 'image/webp', .88)); return bytes && h.save(b, { p, a: base.width / base.height }, new Uint8Array(await bytes.arrayBuffer()));
}
