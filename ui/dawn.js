// 开场：一张白纸，点从底下长起来，聚成一片花。画是真的画，这里只把它打成点。点一下、按个键就过去
import { garden } from './garden.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
// drop：画比窗口高，往下沉多少；rise：长起来用几秒
export const GARDENS = [['garden', '黑白花园', 0], ['cloud', '粉红色的云', .3], ['flower', '春花', 0], ['lily', '睡莲', 0]];
export const WAYS = { hello: '雪山银河和黑白花', all: '花园和花海轮着来', garden: '只放黑白花园', dots: '只放点彩花海' };
// 按喜好和轮到第几回，挑一片；没有字就长不出花园
export const turnOf = (kind, n, words) => { const l = GARDENS.map((_, i) => i).filter((i) => kind === 'garden' ? !i : kind === 'dots' ? i : true).filter((i) => i || words); return (l.length ? l : [1])[n % (l.length || 1)]; };
const LIFE = { rise: 3.1, stay: 1.5, go: .9 };
const V = `attribute vec2 at;attribute vec3 ink;attribute vec4 r;uniform vec2 box,cur;uniform float t,out_,px,dark;varying vec3 c;varying float a;
void main(){float h=1.-at.y/box.y,d=h*1.25+r.x*.75,k=clamp((t-d)/(1.0+r.y*.5),0.,1.),e=1.-pow(1.-k,3.);
vec2 from=vec2(at.x+(r.z-.5)*190.,box.y+30.+r.y*120.),p=mix(from,at,e);p.x+=sin(k*6.283+r.x*6.283)*34.*(1.-e)*(.4+r.w);
p.x+=sin(t*1.1+at.x*.011+at.y*.006)*(1.2+5.*h)*e*h;p.y+=sin(t*.9+r.x*6.283)*.7*e;
vec2 m=p-cur;float q=length(m);p+=m/max(q,1.)*34.*exp(-q*q/5200.)*e;
float g=clamp(out_*1.9-r.x*.5-(1.-h)*.4,0.,1.);p+=vec2((r.z-.5)*60.,-70.-90.*r.w)*g*g;
gl_Position=vec4(p.x/box.x*2.-1.,1.-p.y/box.y*2.,0.,1.);gl_PointSize=max(1.,px*(1.9+2.5*r.w)*(.35+.65*e)*(1.-g));a=min(1.,k*5.)*(1.-g);c=ink;}`;
const F = `precision mediump float;varying vec3 c;varying float a;void main(){float d=length(gl_PointCoord-.5);float s=smoothstep(.5,.36,d)*a;gl_FragColor=vec4(c*s,s);}`;
const rnd = (() => { let s = 20260; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

// off：字占的地方，点到这里稀开
async function dots(name, drop, W, H, off) {
  const m = new Image(); m.src = `art/dawn/${name}.webp`; await m.decode();
  const k = Math.max(W / m.width, name === 'cloud' ? 0 : H * .66 / m.height), w = m.width * k, h = m.height * k, x0 = (W - w) / 2, y0 = H - h * (1 - drop);
  const c = make('canvas', { width: m.width, height: m.height }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m, 0, 0); const p = g.getImageData(0, 0, c.width, c.height).data;
  const s = Math.max(2.9, Math.sqrt(W * H / 105000)), out = [];
  for (let y = -s, row = 0; y < H + s; y += s * .87, row++) for (let x = (row % 2) * s / 2 - s; x < W + s; x += s) {
    const X = x + (rnd() - .5) * s * .9, Y = y + (rnd() - .5) * s * .9, u = Math.floor((X - x0) / k), v = Math.floor((Y - y0) / k); if (u < 0 || v < 0 || u >= c.width || v >= c.height) continue;
    const i = (v * c.width + u) * 4, far = Math.max(0, Math.hypot(Math.max(off.left - X, X - off.right, 0) / 90, Math.max(off.top - Y, Y - off.bottom, 0) / 46)), al = p[i + 3] / 255 * Math.min(1, far * far); if (rnd() > al * 1.04) continue;
    const j = (rnd() - .5) * .10, q = (rnd() - .5) * .07; // 点彩：相邻的点冷暖略有出入
    out.push(X, Y, p[i] / 255 + j + q, p[i + 1] / 255 + j, p[i + 2] / 255 + j - q, rnd(), rnd(), rnd(), rnd() * (.45 + .55 * al));
  }
  return new Float32Array(out);
}

// words: 上面那句话；from: 出处。返回 { skip, done }
export function dawn(el, { which = 0, words = '', from = '' } = {}) {
  const [name, , drop] = GARDENS[which % GARDENS.length]; let raf = 0, leave = 0, over = false, finish; const done = new Promise((f) => { finish = f; });
  const end = () => { if (over) return; over = true; cancelAnimationFrame(raf); removeEventListener('keydown', key, true); el.remove(); finish(); };
  const go = () => { if (!leave) { leave = performance.now(); el.classList.add('going'); setTimeout(end, LIFE.go * 1000 + 250); } };
  const key = (e) => { if (e.metaKey || e.ctrlKey) return go(); e.preventDefault(); e.stopPropagation(); go(); };
  addEventListener('keydown', key, true); el.addEventListener('pointerdown', go);
  const ink = name === 'garden' && words; const c = make('canvas'), text = make('p', { className: words.length > 26 ? 'long' : '' }, ...[...words].map((t, i) => { const s = make('span', { textContent: t }); s.style.animationDelay = `${.7 + Math.min(1.7, words.length * .07) * i / words.length}s`; return s; }));
  el.replaceChildren(c, make('div', { className: 'in' }, text, make('small', { textContent: from }))); el.classList.add('on'); el.classList.toggle('inked', !!ink); el.classList.toggle('dark', document.documentElement.style.colorScheme === 'dark');
  (async () => {
    const W = innerWidth, H = innerHeight, k = Math.min(2, devicePixelRatio || 1); c.width = W * k; c.height = H * k;
    let mx = -999, my = -999, tx = -999, ty = -999; el.addEventListener('pointermove', (e) => { if (tx < -900) { mx = e.clientX; my = e.clientY; } tx = e.clientX; ty = e.clientY; });
    let t0 = 0; const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const roll = (paint, stay) => { const frame = (now) => {
      if (over) return; t0 ||= now; const t = calm ? 9 : dawn.at ?? (now - t0) / 1000; if (dawn.wind) [tx, ty] = dawn.wind; if (mx < -900 && tx > -900) { mx = tx; my = ty; } mx += (tx - mx) * .16; my += (ty - my) * .16;
      paint(t, dawn.out ?? (leave ? (now - leave) / 1000 / LIFE.go : 0), mx, my);
      if (dawn.at == null && !leave && (now - t0) / 1000 > (calm ? 1.6 : stay)) go(); raf = requestAnimationFrame(frame);
    }; raf = requestAnimationFrame(frame); };
    if (ink) { const G = await garden(el, c, { words, W, H, k, seed: dawn.seed }); if (over || !G) return; el.dataset.plants = G.count; return roll(G.draw, 7.6); }
    const g = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }), data = g && await dots(name === 'garden' ? 'cloud' : name, name === 'garden' ? .3 : drop, W, H, text.parentNode.children[0].getBoundingClientRect()); if (!g || over) return go();
    const sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; };
    const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, V)); g.attachShader(p, sh(g.FRAGMENT_SHADER, F)); g.linkProgram(p); g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW);
    [['at', 2, 0], ['ink', 3, 2], ['r', 4, 5]].forEach(([n, l, o]) => { const i = g.getAttribLocation(p, n); g.enableVertexAttribArray(i); g.vertexAttribPointer(i, l, g.FLOAT, false, 36, o * 4); });
    const u = (n) => g.getUniformLocation(p, n), T = u('t'), O = u('out_'), M = u('cur'); g.uniform2f(u('box'), W, H); g.uniform1f(u('px'), k * Math.max(1, Math.sqrt(W * H / 105000) / 2.9)); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.viewport(0, 0, c.width, c.height);
    el.dataset.dots = data.length / 9;
    roll((t, o, x, y) => { g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.uniform1f(T, t); g.uniform1f(O, o); g.uniform2f(M, x, y); g.drawArrays(g.POINTS, 0, data.length / 9); }, LIFE.rise + LIFE.stay);
  })().catch((e) => { console.warn('开场没有画出来', e.message); go(); });
  return { skip: go, end, done };
}
