# 英文里的撇号（dove’s）：中文字体把 ’ 画成一个字宽，夹在英文里就空出一块。
# 给每款另做一份只有英文字母的小字体，加一条规则：前后是英文才收窄，中文的 ‘……’ 照旧一个字宽。
# 用法：python3 scripts/apos.py（要 fonttools、brotli），写出 ui/fonts/apos/*.woff2，并改好 ui/fonts.css 末尾那一段
import os
from multiprocessing import Pool
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables import otTables as ot
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../ui/fonts/'); OUT = F + 'apos/'; os.makedirs(OUT, exist_ok=True)
LETTERS = [*range(0x30, 0x3a), *range(0x41, 0x5b), *range(0x61, 0x7b), *(c for c in range(0xc0, 0x180) if c not in (0xd7, 0xf7))]
LATIN = [*range(0x20, 0x7f), *range(0xa0, 0x180)]

def cut(f, cps):
    o = Options(); o.layout_features = ['*']; o.notdef_outline = True; o.hinting = False; t = TTFont(f); [t.__delitem__(k) for k in ('morx', 'feat', 'FFTM') if k in t]; s = Subsetter(o); s.populate(unicodes=cps); s.subset(t); return t
def strokes(t, name):  # 字形拆成一笔一笔
    p = DecomposingRecordingPen(t.getGlyphSet()); t.getGlyphSet()[name].draw(p); l = []
    for op in p.value:
        if op[0] == 'moveTo': l.append([])
        l[-1].append(op)
    return l
def draw(l, dx):
    g = TTGlyphPen(None); p = TransformPen(g, (1, 0, 0, 1, dx, 0))
    for c in l:
        for n, a in c: getattr(p, n)(*a)
    return g.glyph()
def put(t, name, glyph, wide):
    t['glyf'][name] = glyph; glyph.recalcBounds(t['glyf']); t['hmtx'][name] = (round(wide), glyph.xMin)
    if 'vmtx' in t and name not in t['vmtx'].metrics: t['vmtx'][name] = (t['head'].unitsPerEm, 0)
def graft(t, fea):  # 把新规则接在原有的后面，原来的都留着
    old = t['GSUB'].table if 'GSUB' in t and t['GSUB'].table.LookupList else None
    if old is None: addOpenTypeFeaturesFromString(t, fea, tables=['GSUB']); return
    n = TTFont(); n.setGlyphOrder(t.getGlyphOrder()); addOpenTypeFeaturesFromString(n, fea, tables=['GSUB']); new = n['GSUB'].table; base = len(old.LookupList.Lookup)
    for l in new.LookupList.Lookup:
        for s in l.SubTable:
            s = getattr(s, 'ExtSubTable', s)
            for r in [*(getattr(s, 'SubstLookupRecord', None) or []), *(x for rs in (getattr(s, 'ChainSubRuleSet', None) or getattr(s, 'ChainSubClassSet', None) or []) if rs for ru in (getattr(rs, 'ChainSubRule', None) or getattr(rs, 'ChainSubClassRule', None) or []) for x in ru.SubstLookupRecord)]: r.LookupListIndex += base
        old.LookupList.Lookup.append(l)
    old.LookupList.LookupCount = len(old.LookupList.Lookup); mine = [i + base for i in new.FeatureList.FeatureRecord[0].Feature.LookupListIndex]
    recs = old.FeatureList.FeatureRecord; tail = len(recs); r = ot.FeatureRecord(); r.FeatureTag = 'rclt'; r.Feature = ot.Feature(); r.Feature.FeatureParams = None; r.Feature.LookupListIndex = mine; r.Feature.LookupCount = len(mine); recs.append(r)
    order = sorted(range(len(recs)), key=lambda i: (recs[i].FeatureTag, i)); to = {o: n for n, o in enumerate(order)}; old.FeatureList.FeatureRecord = [recs[i] for i in order]; old.FeatureList.FeatureCount = len(recs)
    for s in old.ScriptList.ScriptRecord:
        for g in [s.Script.DefaultLangSys, *(x.LangSys for x in s.Script.LangSysRecord)]:
            if g: g.FeatureIndex = sorted(to[i] for i in [*g.FeatureIndex, tail]); g.FeatureCount = len(g.FeatureIndex); g.ReqFeatureIndex = to.get(g.ReqFeatureIndex, 0xffff)

def make(name, t, wide=None):
    """wide：单独出现时占几个字宽，不给就照它自己的"""
    u = t['head'].unitsPerEm; cm = t.getBestCmap(); q = cm.get(0x2019)
    l = strokes(t, q); xs = [x for c in l for _, a in c for x, _ in a]; lo, hi = min(xs), max(xs); side = u * .035
    if wide: t['hmtx'][q] = (round(u * wide), t['hmtx'][q][1])
    t.setGlyphOrder([*t.getGlyphOrder(), 'aposthin']); put(t, 'aposthin', draw(l, side - lo), hi - lo + side * 2)
    for s in t['cmap'].tables:
        if s.isUnicode(): s.cmap[0x2bc] = 'aposthin'  # 竖排里 ’ 会立起来变成 」，那里换用这个字，见 cards.js 的 standing
    t['maxp'].numGlyphs = len(t.getGlyphOrder()); cm = t.getBestCmap()
    L = ' '.join(sorted({cm[c] for c in LETTERS if c in cm})); P = ' '.join(sorted({cm[ord(c)] for c in ' .,;:?!)-' if ord(c) in cm})); sp = cm.get(0x20)
    graft(t, f"@L=[{L}];\n" + (f"@P=[{P}];\n" if P else '') + f"lookup thin {{ sub {q} by aposthin; }} thin;\nfeature rclt {{\n sub @L {q}' lookup thin @L;\n" + (f" sub @L {q}' lookup thin @P;\n" if P else '') + (f" sub {sp} {q}' lookup thin @L;\n" if sp else '') + "} rclt;")
    t.flavor = 'woff2'; t.save(OUT + name + '.woff2'); print(name, os.path.getsize(OUT + name + '.woff2') // 1024, 'KB', '收窄到', round((hi - lo + side * 2) / u, 2))

# 霞鹜文楷、行书不用做：它们没有 ’，落到系统的楷体上，本来就窄
def job(n):
    if n.startswith('song'): make(n, TTFont(F + f'song/files/noto-serif-sc-latin-{n[5:]}-normal.woff2'))
    else: make(n, cut(F + f'cn/{n.removesuffix("-m")}.woff2', [*LATIN, 0x2019]), wide=1 if n == 'huiwen-m' else None)
if __name__ == '__main__':
    with Pool(4) as pool: pool.map(job, ['jinghua', 'foxi', 'huiwen', 'huiwen-m', 'xiaowei', 'song-400', 'song-600', 'song-900'], chunksize=1)
    # 写进样式：范围只列文件里真有的字，别的字还走原来那款。这一段要在最后，后写的先用
    def span(f):
        c = sorted(x for x in TTFont(f).getBestCmap() if x >= 0x20); o = []
        for x in c:
            if o and x == o[-1][1] + 1: o[-1][1] = x
            else: o.append([x, x])
        return ', '.join(f'U+{a:X}' + (f'-{b:X}' if b > a else '') for a, b in o)
    face = lambda fam, f, more='': f'@font-face {{ font-family: {fam}; src: url(fonts/apos/{f}.woff2); {more}unicode-range: {span(OUT + f + ".woff2")}; }}'
    rows = [*(face('"Noto Serif SC"', f'song-{w}', f'font-weight: {w}; font-display: swap; ') for w in (400, 600, 900)),
            *(face(a, b, c and f'size-adjust: {c}%; ') for a, b, c in [('Jinghua', 'jinghua', ''), ('Xiaowei', 'xiaowei', ''), ('Foxi', 'foxi', ''), ('Cn-foxi', 'foxi', 108), ('Huiwen', 'huiwen', ''), ('Huiwen-m', 'huiwen-m', '')])]
    lone = [f'@font-face {{ font-family: {n}; src: url(fonts/cn/longcang.woff2); unicode-range: {r}; }}' for n, r in [('Zhuoshu', 'U+2018-2019'), ('Cn-zhuoshu', 'U+2018-2019'), *((n, 'U+2019') for n in ('Memogaki', 'Zenjido', 'Eriji', 'Crayon', 'Chikara', 'Eq-memo', 'Eq-loose', 'Eq-thin', 'Eq-crayon', 'Eq-chunky'))]]
    head = '/* ---- 英文里的撇号（dove’s）不空一块 ----'; css = open(F + '../fonts.css').read().split('\n' + head)[0].rstrip('\n')
    open(F + '../fonts.css', 'w').write('\n'.join([css, '', head, '   由 scripts/apos.py 写出，要改去那里改。夹在英文里才收窄，中文的单引号还占一个字 */', *rows, '/* 日文的几款撇号也占一个字，拙书的是空白，都借龙藏体的 */', *lone, '']))
