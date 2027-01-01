# 书和卡片配的画：裁掉边和签名，出两份，ui/art/ 里 960 宽，full/ 里原大（手帐用）。用法：python3 scripts/full-art.py 原图文件夹（原图见 ui/art/SOURCES.md，存成 代号.jpg）
import sys, os
from PIL import Image
S = sys.argv[1]; R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../ui/art')
# 左 上 右 下 各裁掉的比例
C=dict(coral=(.015,.02,.015,.07),lake=(.015,.02,.015,.04),sea=(.015,.02,.015,.05),haze=(.02,.03,.02,.06),dusk=(.02,.02,.02,.07),dune=(.02,.12,.02,.33),rays=(.02,.02,.05,.05),bay=(.03,.03,.03,.09),winter=(.015,.12,.03,.05),moon=(.02,.03,.05,.1),cloud=(.02,.02,.02,.07),plain=(.03,.04,.03,.04),tide=(.03,.02,.03,.4),gust=(.02,.15,.14,.1),mist=(.02,.02,.02,.46),ridge=(.02,.03,.02,.02),lily=(.02,.05,.02,.2),night=(.02,.03,.03,.05),cape=(.02,.03,.02,.03),wild=(.02,.02,.02,.04))
for n, (l, t, r, b) in C.items():
    im = Image.open(f'{S}/{n}.jpg').convert('RGB'); w, h = im.size; im = im.crop((round(w * l), round(h * t), round(w * (1 - r)), round(h * (1 - b))))
    im.save(f'{R}/full/{n}.webp', quality=84, method=6); im.thumbnail((960, 960), Image.LANCZOS); im.save(f'{R}/{n}.webp', quality=82, method=6)
