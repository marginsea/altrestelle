# 撕纸的边：算出几种撕口。lip 是露出来的白纸茬，ink 是画还留着的部分。用法：python3 scripts/tear.py
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as blur, zoom
from pathlib import Path
from PIL import ImageDraw
out = Path(__file__).parent.parent / 'ui/art/tear'; K = 1000
def noise(h, w, cell, r):
    g = r.standard_normal((int(h / cell) + 4, int(w / cell) + 4)); z = zoom(g, cell, order=3)[:h, :w]; return z / z.std()
def make(name, w, h, pts, seed, lip):
    r = np.random.default_rng(seed); im = Image.new('L', (w, h), 0); ImageDraw.Draw(im).polygon([(x * w, y * h) for x, y in pts], fill=255); a = np.array(im) > 0
    sd = blur(edt(a) - edt(~a), 5)
    big = noise(h, w, 95, r) * 7 + noise(h, w, 34, r) * 3.4; fine = noise(h, w, 11, r) * 1.2 + noise(h, w, 4, r) * .7 + r.standard_normal((h, w)) * .35
    outer = sd + big + fine
    # 纸茬有的地方宽，有的地方几乎没有；朝下和朝右的一边露得多
    gy, gx = np.gradient(blur(sd, 14)); side = np.clip(.62 - .5 * gy - .3 * gx, .16, 1.3)
    wide = np.clip(lip * side * (1 + .55 * noise(h, w, 120, r)) + noise(h, w, 30, r) * 1.6, 1.2, lip * 2.6)
    inner = outer - wide + noise(h, w, 9, r) * .8 + noise(h, w, 3, r) * .55
    A = np.clip(outer / 1.3 + .5, 0, 1); B = np.clip(inner / 1.6 + .5, 0, 1)
    # 纸茬不平，斜着受光
    hgt = noise(h, w, 16, r) * .5 + noise(h, w, 5, r) * .7 + noise(h, w, 3, r) * .5; dy, dx = np.gradient(blur(hgt, .8)); lum = np.clip(246 + (dx + dy) * 9 - np.clip(5 - outer, 0, 5) * 3.2, 196, 255)
    rgb = np.stack([lum, lum * .984, lum * .95], -1)
    Image.fromarray(np.dstack([rgb, A * 255]).astype('uint8'), 'RGBA').save(out / f'{name}-lip.webp', quality=72, alpha_quality=88, method=6)
    Image.fromarray(np.dstack([np.zeros((h, w, 3)), B * 255]).astype('uint8'), 'RGBA').save(out / f'{name}-ink.webp', quality=20, alpha_quality=88, method=6)
out.mkdir(exist_ok=True)
make('wide', K, 680, [(.03, .09), (.34, .04), (.62, .07), (.97, .03), (.95, .42), (.975, .9), (.66, .95), (.4, .915), (.05, .965), (.035, .5)], 3, 13)
make('tall', 820, K, [(.05, .035), (.5, .06), (.955, .03), (.94, .36), (.965, .7), (.93, .955), (.55, .93), (.24, .97), (.045, .94), (.065, .5)], 11, 13)
make('band', 1400, 480, [(.01, .12), (.3, .07), (.6, .13), (.99, .06), (.985, .9), (.68, .86), (.35, .93), (.015, .87)], 7, 14)
make('bit', 700, 560, [(.06, .1), (.55, .05), (.95, .16), (.92, .6), (.95, .93), (.4, .9), (.05, .95), (.08, .5)], 19, 14)
# 纸条的下边、胶带的两头
r = np.random.default_rng(5); w, h = 1200, 44; y = np.arange(h)[:, None]; line = 25 + noise(2, w, 90, r)[0] * 4 + noise(2, w, 26, r)[0] * 2.4 + noise(2, w, 7, r)[0] * 1.2 + r.standard_normal(w) * .4
Image.fromarray(np.dstack([np.zeros((h, w, 3)), np.clip(line - y + .5, 0, 1) * 255]).astype('uint8'), 'RGBA').save(out / 'edge.webp', quality=20, method=6)
w, h = 640, 96; x = np.arange(w)[None, :]; saw = lambda: np.abs((np.arange(h) / 9 + r.random()) % 1 - .5) * 9 + r.standard_normal(h) * .3; a = np.clip(x - saw()[:, None] - 3, 0, 1) * np.clip(w - 3 - saw()[:, None] - x, 0, 1)
Image.fromarray(np.dstack([np.zeros((h, w, 3)), a * 255]).astype('uint8'), 'RGBA').save(out / 'tape.webp', quality=20, method=6)
