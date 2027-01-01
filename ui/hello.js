// 头一回打开的欢迎页。两套，文案、画面、主题色绑在一起：浅色是黑白花，深色是雪山银河；停在这里，点“进入”才进去。pass：往后每次打开放一遍，没有按钮，放完自己走，点一下或按个键也走
import { garden } from './garden.js';
import { snow } from './snow.js';
import { tongueBtn } from './lang.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const FACE = { light: 'En-last, Eq-last, "IM Fell French Canon", Palatino, serif', dark: 'En-bold, Eq-bold, "IM Fell French Canon", Palatino, serif' }, HAN = 'Huiwen, "Noto Serif SC", "Songti SC", serif';
export const SAYINGS = {
  light: [['l\u2019amor che move il sole e l\u2019altre stelle', '是爱也，动太阳而移群星'], garden],
  dark: [['Per aspera ad astra', '循此苦旅，以达繁星'], snow],
};
const STAY = { light: 7600, dark: 8600 };
export function hello({ night = false, pass = false, pick = () => {} } = {}) {
  const el = make('div', { id: 'hello', tabIndex: -1 }); if (pass) { el.className = 'pass'; el.ariaHidden = 'true'; } else el.setAttribute('role', 'dialog'); let now, cur, raf = 0, run = 0, leave = 0, finish; const done = new Promise((f) => { finish = f; }), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const words = make('div', { className: 'said' }), scene = make('div', { className: 'scene' }), go = () => { if (leave) return; leave = performance.now(); el.classList.add('going'); setTimeout(() => { cancelAnimationFrame(raf); removeEventListener('resize', again); removeEventListener('keydown', key, true); clearTimeout(end); cur?.drop?.(); el.remove(); finish(now); }, 950); };
  const kinds = [['light', '浅色'], ['dark', '深色']].map(([k, t]) => make('button', { textContent: t, onclick: () => k !== now && show(k) })), enter = make('button', { className: 'solid', textContent: '进入', onclick: go });
  let end = 0; const key = (e) => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); } go(); }; let mx = -999, my = -999, wait = 0; el.addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; }); const again = () => { clearTimeout(wait); wait = setTimeout(() => leave || show(now, true), 250); };
  function show(k, still) {
    now = k; const me = ++run, [say, paint] = SAYINGS[k]; el.classList.toggle('dark', k === 'dark'); el.style.colorScheme = k; kinds.forEach((b, i) => b.setAttribute('aria-pressed', (i ? 'dark' : 'light') === k)); if (!still) pick(k === 'dark'); delete el.dataset.grown;
    words.replaceChildren(...say.map((t, i) => make('p', { textContent: t, lang: i === say.length - 1 ? 'zh-CN' : k === 'dark' ? 'la' : 'it' }))); words.dataset.own = ''; words.classList.remove('plain'); const c = make('canvas', { ariaHidden: 'true' }), old = scene.lastChild; scene.append(c);
    (async () => {
      const W = innerWidth, H = innerHeight, z = Math.min(2, devicePixelRatio || 1); c.width = W * z; c.height = H * z; const G = await paint(el, c, { say: say.map((t, i) => ({ t, ...(i === say.length - 1 ? { font: HAN, z: k === 'dark' ? .8 : 1.06 } : { font: FACE[k], z: 1, art: k === 'dark' ? 'bold' : 'last' }) })), words: say.join(''), foot: .76, W, H, k: z, seed: hello.seed }); if (me !== run || !G) { G?.drop?.(); return c.remove(); } old?.remove(); cur?.drop?.(); cur = G; el.dataset.grown = G.count; if (pass && !end) end = setTimeout(go, calm ? 1800 : STAY[k]); let t0 = 0, x = -999, y = -999;
      const frame = (n) => { if (me !== run || !el.isConnected) return; t0 ||= n; if (x < -900) { x = mx; y = my; } x += (mx - x) * .16; y += (my - y) * .16; G.draw(calm || still ? 9 + (n - t0) / 1000 : hello.at ?? (n - t0) / 1000, leave ? (n - leave) / 900 : 0, x, y); raf = requestAnimationFrame(frame); }; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    })().catch((e) => { console.warn('欢迎页没有画出来', e.message); c.remove(); if (me === run) { old?.remove(); words.classList.add('plain'); if (pass) end = setTimeout(go, 1500); } });
  }
  el.append(scene, words, make('small', { className: 'cred', textContent: 'ESO/S. Brunier' })); if (pass) { el.addEventListener('pointerdown', go); addEventListener('keydown', key, true); } else el.append(tongueBtn(), make('div', { className: 'low' }, make('div', { className: 'kinds' }, ...kinds), enter)); document.body.append(el); addEventListener('resize', again); show(night ? 'dark' : 'light'); if (!pass) enter.focus({ preventScroll: true });
  return { el, show, go, skip: go, done };
}
