"""黑白花园的花头、花苞和小叶：从 1676 年图谱的铜版画上一朵朵剪下来。
先出灰度图：pdftoppm -f 页 -l 页 -scale-to 2700 -gray plantes.pdf p（坐标按 1800 高量的）
用法：python3 -I scripts/heads.py 灰度图文件夹 蝴蝶版画.jpg
图里三个通道：红=刻线的实墨，绿=晕开的淡墨，蓝=外形"""
import sys, json, os, numpy as np
from PIL import Image
from scipy import ndimage as ndi
K = 1.5
# 名字: 页, 框, 断茎的几点（第一点就是接茎处）, 茎往哪边去, 哪一类
L = {'cy1': (86, (335, 90, 548, 280), [(513, 242)], (545, 280), 'head'), 'cy2': (86, (535, 82, 758, 250), [(613, 243)], (606, 300), 'head'), 'cy3': (86, (815, 78, 1035, 262), [(893, 250)], (860, 300), 'head'),
     'pu1': (96, (78, 160, 245, 330), [(207, 326)], (220, 370), 'head'), 'pu2': (96, (253, 95, 425, 256), [(379, 250)], (392, 300), 'head'), 'pu3': (96, (543, 105, 712, 264), [(603, 258)], (588, 310), 'head'), 'pu4': (96, (848, 106, 1022, 276), [(877, 266)], (840, 315), 'head'),
     'li1': (104, (128, 185, 275, 335), [(270, 243)], (320, 265), 'head'), 'li2': (104, (165, 325, 342, 490), [(304, 441)], (330, 490), 'head'), 'li3': (104, (600, 200, 760, 345), [(612, 316)], (570, 370), 'head'), 'lily': (102, (283, 140, 548, 302), [(433, 299)], (440, 330), 'head'),
     'st1': (110, (658, 92, 788, 190), [(727, 178)], (729, 230), 'head'), 'um1': (66, (346, 70, 503, 257), [(480, 176)], (520, 215), 'head'),
     'bu1': (104, (278, 125, 354, 162), [(351, 146)], (372, 165), 'bud'), 'bu2': (104, (588, 142, 664, 218), [(594, 210)], (560, 240), 'bud'), 'bu3': (86, (200, 245, 272, 304), [(236, 299)], (238, 330), 'bud'), 'bu4': (86, (720, 183, 780, 246), [(742, 240)], (738, 300), 'bud'), 'bu5': (96, (666, 298, 734, 378), [(694, 370)], (688, 400), 'bud'),
     'le1': (114, (752, 668, 876, 735), [(752, 690)], (720, 700), 'leaf'), 'le2': (114, (412, 655, 533, 750), [(530, 744)], (545, 775), 'leaf'), 'le3': (114, (700, 840, 832, 890), [(702, 843)], (690, 830), 'leaf'), 'le4': (114, (718, 552, 808, 612), [(806, 575)], (830, 565), 'leaf'), 'le5': (114, (700, 468, 780, 546), [(702, 487)], (680, 490), 'leaf'), 'le6': (66, (346, 382, 478, 548), [(372, 542)], (366, 580), 'leaf')}
# 边框线、邻居的残叶：在剪好的小图里盖掉的框 (x0, y0, x1, y1)
WIPE = {'cy3': [(0, 0, 58, 24), (0, 0, 128, 21), (128, 0, 400, 24)], 'um1': [(0, 0, 400, 26), (200, 166, 400, 400)], 'li2': [(196, 167, 400, 400)], 'le2': [(98, 0, 400, 48), (112, 0, 400, 72), (128, 0, 400, 92), (146, 0, 400, 104)], 'le6': [(58, 204, 400, 400)], 'le4': [(88, 62, 400, 400)], 'pu1': [(228, 0, 400, 46)]}
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
os.makedirs('ui/art/garden', exist_ok=True); out, page = {}, {}
for name, (p, box, necks, to, kind) in L.items():
    if p not in page: m = np.asarray(Image.open(f'{sys.argv[1]}/p-{p:03d}.pgm')).astype(float); page[p] = m / ndi.zoom(ndi.gaussian_filter(ndi.percentile_filter(ndi.zoom(m, .1, order=1), 92, 25), 4), (m.shape[0] / round(m.shape[0] * .1), m.shape[1] / round(m.shape[1] * .1)), order=1)[:m.shape[0], :m.shape[1]]
    x0, y0, x1, y1 = [round(v * K) for v in box]; ink = 1 - page[p][y0:y1, x0:x1]; a = step(.10, .40, ink)
    yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]
    for nx, ny in necks: a[(xx - nx * K + x0) ** 2 + (yy - ny * K + y0) ** 2 < (6 * K) ** 2] = 0
    n = np.array([necks[0][0] * K - x0, necks[0][1] * K - y0]); d = np.array([to[0] - necks[0][0], to[1] - necks[0][1]], float); d /= np.hypot(*d)
    a[(xx - n[0]) * d[0] + (yy - n[1]) * d[1] > (0 if kind != 'leaf' else 2)] = 0 if kind != 'head' or name in ('cy2', 'cy3', 'pu1', 'pu2', 'pu3', 'pu4', 'st1', 'lily') else a[(xx - n[0]) * d[0] + (yy - n[1]) * d[1] > (0 if kind != 'leaf' else 2)]
    lab, k = ndi.label(ndi.binary_dilation(a > .4, iterations=2), np.ones((3, 3))); size = np.bincount(lab.ravel(), (a > .4).ravel()); size[0] = 0; keep = [i for i in range(1, k + 1) if i == size.argmax() or name.startswith('um') and size[i] > 60]
    a = a * np.isin(lab, keep); ys, xs = np.nonzero(a > .2); X0, X1, Y0, Y1 = max(0, xs.min() - 3), xs.max() + 4, max(0, ys.min() - 3), ys.max() + 4; a = a[Y0:Y1, X0:X1]
    pad = 8; img = np.zeros((a.shape[0] + pad * 2, a.shape[1] + pad * 2)); img[pad:-pad, pad:-pad] = a; h, w = img.shape
    for q in WIPE.get(name, []): img[q[1]:q[3], q[0]:q[2]] = 0
    out[name] = dict(a=img, w=w, h=h, x=round(n[0] - X0 + pad), y=round(n[1] - Y0 + pad), turn=round(float(np.arctan2(d[1], d[0])), 3), kind=kind)
# 蝴蝶：霍拉 1646 年的蚀刻，三只蝴蝶一只蛾。c 是身子（扇翅膀的轴）或脚（停着时踩在花上）
m = np.asarray(Image.open(sys.argv[2]).convert('L')).astype(float); m = m / np.percentile(m[80:820, 60:1190], 92)
for name, (x0, y0, x1, y1), (cx, cy), kind in [('fly1', (318, 462, 905, 835), (605, 640), 'fly'), ('fly2', (90, 70, 1160, 515), (624, 250), 'fly'), ('sit1', (62, 485, 320, 835), (225, 828), 'sit'), ('sit2', (830, 492, 1165, 830), (985, 815), 'sit')]:
    a = step(.10, .62, 1 - m[y0:y1, x0:x1]); lab, k = ndi.label(ndi.binary_dilation(a > .3, iterations=2), np.ones((3, 3))); size = np.bincount(lab.ravel()); size[0] = 0; a = a * (lab == size.argmax()); f = 300 / max(a.shape) if kind == 'fly' else 200 / max(a.shape)
    pad = 6; b = np.clip(ndi.zoom(a, f, order=1), 0, 1); img = np.pad(b, pad); out[name] = dict(a=img, w=img.shape[1], h=img.shape[0], x=round((cx - x0) * f) + pad, y=round((cy - y0) * f) + pad, turn=0, kind=kind)
# 晕染：边上积墨，往里化淡，中间留白；颗粒是枯笔和纸纹
rng = np.random.default_rng(3); G = ndi.gaussian_filter
def wash(a, kind):
    a = np.pad(a, 10); solid = ndi.binary_fill_holes(ndi.binary_closing(a > .35, iterations=4)); solid = ndi.binary_opening(solid, iterations=1) | (a > .5); inside = ndi.distance_transform_edt(solid); r = max(8., np.percentile(inside[solid], 97))
    n = lambda s: (lambda z: (z - z.mean()) / z.std())(G(rng.standard_normal(a.shape), s)); cloud, mid, fine = n(r * .55), n(2.6), n(.8)
    tone = G(a, 3.4) / np.maximum(G(solid.astype(float), 3.4), .15); lo, hi = np.percentile(tone[solid], [8, 95]); tone = np.clip((tone - lo) / (hi - lo + 1e-6), 0, 1)  # 版画本来的明暗
    rim = np.exp(-inside / (r * .16)) * np.clip(.75 + .55 * cloud, 0, 1.3); wet = np.clip(.12 + .62 * tone ** 2.1 + .62 * rim + .13 * cloud, 0, 1)
    dry = step(.36, .74, wet + .13 * mid + .10 * fine); w = np.clip(.30 * wet ** 1.3 + .80 * dry * wet ** .45, 0, 1) * np.clip(G(solid.astype(float), 1.1), 0, 1)
    bleed = G(np.where(solid, wet, 0) * (cloud > .1), 3.2) * .30 * (1 + .25 * mid); w = np.maximum(w, np.clip(bleed, 0, .3)); vein = np.clip(a - G(a, 2.2), 0, 1) * (.55 if kind != 'leaf' else .3)
    return np.clip(w + vein * .6, 0, 1)[10:-10, 10:-10], np.clip(G(solid.astype(float), .8), 0, 1)[10:-10, 10:-10]
# 拼成一张
W, x, y, rh, items = 1500, 0, 0, 0, []
for k, o in sorted(out.items(), key=lambda t: -t[1]['h']):
    if x + o['w'] > W: x = 0; y += rh; rh = 0
    o['at'] = (x, y); x += o['w']; rh = max(rh, o['h'])
H = y + rh; S = np.zeros((H, W, 3))
for k, o in out.items(): sx, sy = o['at']; S[sy:sy + o['h'], sx:sx + o['w']] = np.dstack([o['a'], *wash(o['a'], o['kind'])]); items.append([k, o['kind'], sx, sy, o['w'], o['h'], o['x'], o['y'], o['turn']])
Image.fromarray((np.clip(S, 0, 1) * 255).astype('uint8')).save('ui/art/garden/sheet.webp', quality=86, method=6)
json.dump([[W, H], items], open('ui/art/garden/sheet.json', 'w')); print(W, H, os.path.getsize('ui/art/garden/sheet.webp'))
