"""灰笺用的老照片：裁掉装裱的边，统一成黑白竖幅 900×1190，存进 ui/art/gray
用法：python3 -I scripts/gray.py 原图文件夹 输出文件夹。原图是克利夫兰美术馆的公开图（CC0），文件名是短名.jpg"""
import sys, os
import numpy as np
from PIL import Image, ImageOps
Image.MAX_IMAGE_PIXELS = None
src, dst = sys.argv[1:3]
# 短名: 横向取景, 纵向取景, 四边再裁掉多少（左上右下，比例）
CUT = dict(l.split(':') for l in """window:.3 .5 .02 .02 .04 .02
arbor:.5 .1 .01 .01 .01 .01
walk:.42 .3 .06 .05 .06 .05
readers:.5 .2 .02 .03 .02 .02
winter:.7 .5 .02 .02 .02 .02
orchard:.5 .1 .02 .02 .02 .02
julia:.5 .1 .02 .02 .02 .02
autumn:.5 .3 .02 .02 .02 .02
feather:.3 .1 .02 .02 .02 .02
rowing:.5 .5 .02 .04 .02 .04
wherries:.3 .5 .02 .03 .02 .03
sail:.5 .5 .02 .02 .02 .02
bridge:.6 .5 .02 .02 .02 .02
marsh:.72 .5 .02 .02 .02 .02
may:.5 .1 .02 .02 .02 .02
jackson:.5 .3 .02 .02 .02 .02
muse:.5 .1 .02 .02 .02 .02
sun:.62 .5 .02 .04 .02 .04
lilies:.5 .5 .02 .02 .02 .02
sceaux:.5 .3 .05 .05 .05 .05
street:.4 .5 .02 .02 .02 .02
water:.25 .5 .02 .02 .02 .02
forest:.3 .5 .02 .02 .02 .02
castle:.6 .5 .02 .02 .02 .02
arch:.5 .5 .02 .02 .02 .02
tower:.5 .2 .02 .02 .02 .02
sierra:.6 .5 .02 .03 .02 .03
pond:.5 .5 .04 .04 .04 .04
snow:.5 .4 .06 .06 .06 .06
rest:.5 .7 .03 .04 .03 .03
dunes:.85 .5 .02 .04 .02 .04
path:.7 .7 .02 .1 .02 .02
sky:.6 .5 .02 .03 .02 .03
saqqara:.3 .5 .02 .03 .02 .03
venice:.72 .5 .02 .03 .02 .03
shore:.9 .5 .02 .03 .02 .03""".split('\n'))
W, H = 900, 1190
for k, v in CUT.items():
    fx, fy, l, t, r, b = map(float, v.split()); im = ImageOps.exif_transpose(Image.open(f'{src}/{k}.jpg')).convert('RGB'); w, h = im.size
    im = im.crop((int(w * l), int(h * t), int(w * (1 - r)), int(h * (1 - b)))); w, h = im.size; q = W / H
    if w / h > q: n = int(h * q); x = int((w - n) * fx); im = im.crop((x, 0, x + n, h))
    else: n = int(w / q); y = int((h - n) * fy); im = im.crop((0, y, w, y + n))
    a = np.asarray(im.resize((W, H), 3), float) @ [.3, .55, .15]; lo, hi = np.percentile(a, [.6, 99.4]); a = np.clip((a - lo) / (hi - lo), 0, 1)
    m = np.median(a); g = np.clip(np.log(.42) / np.log(np.clip(m, .05, .95)), .68, 1.6); a = a ** g; a = a + .03 * np.sin((a - .5) * 2 * np.pi)  # 暗的提一点、亮的压一点，再加些反差
    a = 16 + np.clip(a, 0, 1) * 222; Image.fromarray(np.dstack([a * .985, a * .99, a * 1.012]).clip(0, 255).astype('uint8')).save(f'{dst}/{k}.webp', quality=78, method=6)
