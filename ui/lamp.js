// 一盏小探照灯：挂在窗口右上，别处暗下来，光只落在要紧的那一处。现在只有扉页签名用
const still = matchMedia('(prefers-reduced-motion: reduce)'), TAU = Math.PI * 2, soft = (u) => (1 - u * u * (3 - 2 * u)) ** .8;
export class Lamp {
  // host 盖在谁上面；aim() → { x, y, rx, ry } 照哪儿（窗口里的位置）；perch() → [x, y] 灯挂在哪
  constructor(host, aim, perch) { this.host = host; this.aim = aim; this.perch = perch; this.lit = this.want = this.warm = this.glow = 0; this.c = Object.assign(document.createElement('canvas'), { className: 'lamp' }); this.c.setAttribute('aria-hidden', 'true'); this.g = this.c.getContext('2d'); this.b = document.createElement('canvas'); this.dust = Array.from({ length: 34 }, () => ({ t: Math.random(), u: Math.random() * 2 - 1, s: .4 + Math.random() * .8, v: .3 + Math.random() * .7 })); }
  on() { clearTimeout(this.t); this.want = 1; this.glow = 0; this.host.classList.add('lit'); if (!this.c.isConnected) { this.cur = null; this.lit = this.warm = 0; this.host.append(this.c); } if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame((n) => this.frame(n)); } }
  // 签好了：光转暖、张开一点，停一停再灭
  bow(ms = 1900) { if (!this.want) return; this.glow = 1; clearTimeout(this.t); this.t = setTimeout(() => this.off(), ms); }
  off() { clearTimeout(this.t); this.want = 0; this.host.classList.remove('lit'); }
  drop() { this.off(); cancelAnimationFrame(this.raf); this.raf = 0; this.lit = 0; this.c.remove(); }
  frame(now) {
    this.raf = 0; if (!this.c.isConnected) return; const dt = Math.min(.1, (now - this.last) / 1000), ease = (v, to, k) => still.matches ? to : v + (to - v) * Math.min(1, dt * k); this.last = now;
    this.lit = ease(this.lit, this.want, this.want ? 3.2 : 2.4); this.warm = ease(this.warm, this.glow, 2.4); if (!this.want && this.lit < .006) return this.drop();
    const t = this.aim(); if (t) { if (!this.cur) this.cur = { ...t }; for (const k in t) this.cur[k] = ease(this.cur[k], t[k], k === 'x' || k === 'y' ? 9 : 3); } if (this.cur) this.draw(now, dt); this.raf = requestAnimationFrame((n) => this.frame(n));
  }
  draw(now, dt) {
    const w = innerWidth, h = innerHeight, D = Math.min(2, devicePixelRatio || 1), { c, g, lit, warm } = this, { x, y, rx, ry } = this.cur, [ax, ay] = this.perch(), ang = Math.atan2(y - ay, x - ax), len = Math.hypot(x - ax, y - ay), col = `255,${Math.round(222 - warm * 18)},${Math.round(172 - warm * 44)}`;
    if (c.width !== Math.round(w * D) || c.height !== Math.round(h * D)) { c.width = Math.round(w * D); c.height = Math.round(h * D); } g.setTransform(D, 0, 0, D, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
    let q = g.createRadialGradient(x, y, rx * .7, x, y, Math.hypot(w, h) * .8); q.addColorStop(0, `rgba(34,23,14,${.62 * lit})`); q.addColorStop(.4, `rgba(26,18,12,${.76 * lit})`); q.addColorStop(1, `rgba(14,11,10,${.88 * lit})`); g.fillStyle = q; g.fillRect(0, 0, w, h);
    const pool = (k, a, rgb) => { g.save(); g.translate(x, y); g.scale(rx * k, ry * k); const p = g.createRadialGradient(0, 0, 0, 0, 0, 1); for (let i = 0; i <= 10; i++) p.addColorStop(i / 10, `rgba(${rgb},${a * soft(i / 10)})`); g.fillStyle = p; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); };
    g.globalCompositeOperation = 'destination-out'; pool(1.35, .97 * lit, '0,0,0'); this.beam(ax, ay, ang, len, rx, ry, '0,0,0', .42 * lit);
    g.globalCompositeOperation = 'lighter'; this.beam(ax, ay, ang, len, rx, ry, col, .26 * lit); pool(1.3, (.13 + warm * .1) * lit, col);
    if (!still.matches) for (const p of this.dust) { p.t = (p.t + dt * .014 * p.v) % 1; const r = 60 + p.t * (len - 90), s = p.u * ry * .6 * r / len + Math.sin(now * .0004 * p.v + p.u * 9) * 5; g.fillStyle = `rgba(${col},${.36 * lit * Math.sin(p.t * Math.PI) * (1 - Math.abs(p.u) * .7)})`; g.beginPath(); g.arc(ax + Math.cos(ang) * r - Math.sin(ang) * s, ay + Math.sin(ang) * r + Math.cos(ang) * s, p.s, 0, TAU); g.fill(); }
    g.globalCompositeOperation = 'source-over'; this.body(ax, ay, ang, col);
  }
  // 一束光：两边软，越远越淡，到落点就化进那一圈里
  beam(ax, ay, ang, len, rx, ry, rgb, a) {
    const w = innerWidth, h = innerHeight, z = .5, { b } = this, g = b.getContext('2d'); if (b.width !== Math.ceil(w * z) || b.height !== Math.ceil(h * z)) { b.width = Math.ceil(w * z); b.height = Math.ceil(h * z); } g.setTransform(z, 0, 0, z, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
    const half = Math.atan2(Math.hypot(rx * Math.sin(ang), ry * Math.cos(ang)) * 1.1, len), sx = ax + Math.cos(ang) * 4, sy = ay + Math.sin(ang) * 4, q = g.createConicGradient(ang - Math.PI, sx, sy); for (let i = 0; i <= 16; i++) { const u = i / 8 - 1; q.addColorStop(.5 + u * half / TAU, `rgba(${rgb},${(1 - u * u) ** 1.6})`); } g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in'; const d = g.createRadialGradient(sx, sy, 0, sx, sy, len * 1.14); for (const [at, v] of [[0, 0], [16 / len, 0], [26 / len, 2], [.4, 1.25], [.76, .9], [1, 0]]) d.addColorStop(Math.min(1, at), `rgba(0,0,0,${Math.min(1, a * v)})`); g.fillStyle = d; g.fillRect(0, 0, w, h); this.g.drawImage(b, 0, 0, w, h);
  }
  body(ax, ay, ang, col) {
    const { g, lit } = this, mix = (a, b) => Math.round(a + (b - a) * Math.min(1, lit * 1.4)), come = Math.min(1, lit * 3); g.save(); g.globalAlpha = come; g.translate(0, (come - 1) * 40);
    g.strokeStyle = '#2b2723'; g.lineWidth = 3; g.beginPath(); g.moveTo(ax, -44); g.lineTo(ax, ay - 8); g.stroke(); g.translate(ax, ay); g.rotate(ang);
    let q = g.createLinearGradient(0, -17, 0, 17); for (const [k, v] of [[0, '#14110f'], [.24, '#5d554c'], [.36, '#8b8073'], [.5, '#3b352f'], [1, '#100e0c']]) q.addColorStop(k, v); g.fillStyle = q; g.beginPath(); g.moveTo(-19, -9); g.quadraticCurveTo(-25, 0, -19, 9); g.lineTo(-6, 12); g.lineTo(18, 16); g.lineTo(18, -16); g.lineTo(-6, -12); g.closePath(); g.fill();
    g.strokeStyle = '#0d0b0a88'; g.lineWidth = 1; for (const x of [-13, -9, -5]) { g.beginPath(); g.moveTo(x, -10.5); g.lineTo(x, 10.5); g.stroke(); }
    g.save(); g.translate(18, 0); g.scale(.36, 1); g.fillStyle = '#1a1613'; g.beginPath(); g.arc(0, 0, 16.5, 0, TAU); g.fill(); q = g.createRadialGradient(0, 0, 0, 0, 0, 13.5); q.addColorStop(0, `rgb(${mix(90, 255)},${mix(82, 246)},${mix(72, 222)})`); q.addColorStop(.6, `rgb(${mix(62, 255)},${mix(56, 214)},${mix(49, 150)})`); q.addColorStop(1, `rgb(${mix(34, 190)},${mix(30, 118)},${mix(26, 52)})`); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 13.5, 0, TAU); g.fill(); g.restore();
    g.globalCompositeOperation = 'lighter'; q = g.createRadialGradient(20, 0, 0, 20, 0, 62); q.addColorStop(0, `rgba(${col},${.6 * lit})`); q.addColorStop(.25, `rgba(${col},${.2 * lit})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.beginPath(); g.arc(20, 0, 62, 0, TAU); g.fill(); g.restore();
  }
}
