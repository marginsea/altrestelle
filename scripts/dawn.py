"""开场用的画：真画裁好，留白处变透明，软件里再打成点。用法：python3 scripts/dawn.py 画作原图所在的文件夹"""
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, zoom
S = sys.argv[1]; rng = np.random.default_rng(7)
def load(f, box=None):
    m = Image.open(f'{S}/{f}').convert('RGB'); m = m.crop(box) if box else m
    m = m.resize((1000, round(m.height * 1000 / m.width)), Image.LANCZOS); return np.asarray(m).astype(float) / 255
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(h, w, s): n = G(rng.standard_normal((h, w)), s); return n / np.abs(n).max()
def save(name, rgb, a): Image.fromarray((np.dstack([np.clip(rgb, 0, 1), np.clip(a, 0, 1)]) * 255).astype('uint8')).save(f'ui/art/dawn/{name}.webp', quality=74, method=6, exact=True); print(name, rgb.shape, a.mean().round(2))
def lift(c, g, sat):  # 深色画落在白纸上要提亮，颜色跟着提一点
    l = c.mean(2, keepdims=True); k = np.maximum(l, .012) ** g / np.maximum(l, .012); c = c * k; l = c.mean(2, keepdims=True); return l + (c - l) * sat
# 莫奈《春花》：剪成几丛，有正有反，高高低低铺成一片。花丛里的暗叶子留着衬花，花丛外的暗底化开
c = load('1953.155_web.jpg', (0, 40, 685, 880)); h, w, _ = c.shape; l, s = c.max(2), c.max(2) - c.min(2); y = np.linspace(0, 1, h)[:, None]; x = np.linspace(0, 1, w)[None]
v = np.clip(step(.16, .42, l) * (.3 + step(.03, .10, s)) + step(.10, .24, s) * .6, 0, 1); near = step(.12, .26, G(v, 30))
n = noise(h, w, 22); a = np.maximum(near, v * .9) * step(.27, .40, y + .05 * n) * step(1.0, .93, y) * step(0, .07, x + .03 * n) * step(1, .93, x - .03 * n)
c = lift(c, .60, 1.75); c = c * (1 - .28 * step(.30, .06, l)[..., None] * [1, .35, .9])  # 暗处偏绿
W, H = 1600, 800; R, A = np.zeros((H, W, 3)), np.zeros((H, W))
for size, cx, by, flip in [(.62, 330, 600, 1), (.86, 1130, 690, 0), (.60, 760, 660, 1), (.74, 60, 800, 0), (.70, 1540, 760, 1), (.92, 480, 930, 0), (.68, 1420, 900, 0), (.80, 960, 960, 1), (.60, 40, 960, 1)]:
    cc, aa = zoom(c, (size, size, 1), order=1), zoom(a, size, order=1); cc, aa = (cc[:, ::-1], aa[:, ::-1]) if flip else (cc, aa); ph, pw = aa.shape; x0, y0 = cx - pw // 2, by - ph
    X0, X1, Y0, Y1 = max(0, x0), min(W, x0 + pw), max(0, y0), min(H, by); q = aa[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0]; P = cc[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0]; q3 = q[..., None]
    R[Y0:Y1, X0:X1] = R[Y0:Y1, X0:X1] * (1 - q3) + P * q3; A[Y0:Y1, X0:X1] = A[Y0:Y1, X0:X1] * (1 - q) + q
R = R / np.maximum(A, .02)[..., None]
B = np.dstack([G(R[..., k] * A, 16) / np.maximum(G(A, 16), .05) for k in range(3)]); R = R * A[..., None] + B * (1 - A[..., None]); Y = np.linspace(0, 1, H)[:, None]; A = np.maximum(A, .8 * step(.05, .5, G(A, 16)))  # 空洞用旁边的叶色补上
top = .20 + .13 * noise(H, W, 90) + .07 * noise(H, W, 34) + .05 * noise(H, W, 12); A = A * step(0, .34, Y - top) ** .8  # 上沿参差着化开
save('flower', R, A)
# 克罗斯《粉红色的云》：本来就是一点一点画的，只把天往上化开
c = load('2020.106_web.jpg'); h, w, _ = c.shape; y = np.linspace(0, 1, h)[:, None]; x = np.linspace(-1, 1, w)[None]; warm = step(.03, .13, G(c[..., 0] - c[..., 1], 6)); save('cloud', lift(c, 1.15, 1.2), np.maximum(step(.12, .62, y + .16 * noise(h, w, 24)), warm * step(.02, .2, y) * .96))
# 莫奈《睡莲》
c = load('1960.81_web.jpg'); h, w, _ = c.shape; y = np.linspace(0, 1, h)[:, None]; pads = step(.56, .70, c.max(2)); save('lily', lift(c, .78, 1.25), np.maximum(step(.0, .5, y + .16 * noise(h, w, 20) * step(0, .2, y)), pads * step(.02, .2, y)))
