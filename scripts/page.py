# 下载页（docs/）要用的东西：星海的画法和画从软件里搬，字体只留页面上用到的字。改了 docs/index.html、AGENTS.md 或 ui/snow.js 就跑一遍：python3 scripts/page.py（要先 pip install fonttools brotli pillow）
import re, os, glob, shutil
from fontTools import subset
from fontTools.ttLib import TTFont
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); D = R + '/docs'; O = D + '/site/'
for f in glob.glob(O + '*.woff2'): os.remove(f)
for f in ['garden.js', 'snow.js', 'art/dawn/words.json', 'art/dawn/words.webp']: os.makedirs(os.path.dirname(f'{D}/{f}'), exist_ok=True); shutil.copyfile(f'{R}/ui/{f}', f'{D}/{f}')
shutil.copyfile(R + '/AGENTS.md', D + '/ai.txt')  # 下载页上那句 AI 指令指向它
from PIL import Image
for n, w in (('galaxy', 2200), ('peak', 2000)): m = Image.open(f'{R}/ui/art/dawn/{n}.webp'); m.thumbnail((w, 9999)); m.save(f'{D}/art/dawn/{n}.webp', quality=78, method=6)
text = set(re.sub(r'<style>.*?</style>|(?s:<script type="module">.*)', '', open(D + '/index.html').read(), flags=re.S)) | set('0123456789'); css = []
def cut(src, out, chars):
    ft = TTFont(src); o = subset.Options(); o.flavor = 'woff2'; s = subset.Subsetter(o); s.populate(text=''.join(chars)); s.subset(ft); ft.flavor = 'woff2'; ft.save(O + out)
for w in (400, 600):
    n = 0
    for b in re.findall(r'@font-face\s*{[^}]+}', open(f'{R}/ui/fonts/song/{w}.css').read()):
        p = f'{R}/ui/fonts/song/' + re.search(r'url\(([^)]+)\)', b)[1].strip('\'"'); r = set()
        for u in re.search(r'unicode-range:\s*([^;}]+)', b)[1].replace('U+', '').split(','): x = u.strip().split('-'); r |= set(range(int(x[0], 16), int(x[-1], 16) + 1))
        have = sorted({chr(c) for c in TTFont(p).getBestCmap() if c in r} & text)
        if not have: continue
        n += 1; cut(p, f's{w}-{n}.woff2', have); css.append(f"@font-face {{ font-family: Song; font-weight: {w}; font-display: swap; src: url(s{w}-{n}.woff2); unicode-range: {', '.join('U+%X' % ord(h) for h in have)}; }}")
cut(R + '/ui/fonts/cn/huiwen.woff2', 'huiwen.woff2', '循此苦旅，以达繁星'); css.append('@font-face { font-family: Huiwen; src: url(huiwen.woff2); }')
open(O + 'font.css', 'w').write('\n'.join(css) + '\n')
