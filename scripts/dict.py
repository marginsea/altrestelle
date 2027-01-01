# 把 ECDICT 整理成随应用带的词典：python3 -I scripts/dict.py 放着原始文件的文件夹
# 原始文件：ecdict.csv、lemma.en.txt、wordroot.txt，来自 https://github.com/skywind3000/ECDICT（MIT）
# 写出 vendor/ecdict/words.tsv.gz（一行一个词，按小写排好，查的时候折半找）和 roots.json
import csv, gzip, json, os, re, sys
from collections import defaultdict

src, here = sys.argv[1], os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(here, 'vendor', 'ecdict'); os.makedirs(out, exist_ok=True)
TAGS = ['zk', 'gk', 'cet4', 'cet6', 'ky', 'ielts', 'toefl', 'gre']
num = lambda v: int(v) if v and v.isdigit() else 0
SEP = '\x1f'
WORD = re.compile(r"^[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'’.\-]*$")
PHRASE = re.compile(r"^[A-Za-z][A-Za-z'\-]*( [A-Za-z'\-]+){1,4}$")
SKIP = re.compile(r'的?(过去式|过去分词|现在分词|复数|第三人称|三单|比较级|最高级)')

def sound(p):
    p = p.replace('ә', 'ə').replace('^', 'ɡ').replace('g', 'ɡ').replace(':', 'ː').replace("'", 'ˈ').replace('ˊ', 'ˈ').strip()
    p = re.sub(r'^\.|,(?=\S)', 'ˌ', p)
    return re.sub(r'\s*[,;]\s+', '，', p)

def lines(t, forms):
    got = []
    for l in t.split('\\n'):
        l = re.sub(r'\s+', ' ', l.replace('\\r', '').replace('\t', ' ')).strip().strip(';；,，').strip()
        if not l or l in got or (forms and len(l) < 40 and SKIP.search(l)): continue
        l = re.sub(r'^([a-z]+)\s*\.\s*', lambda m: m[1] + '. ', l)
        got.append(l)
    real = [l for l in got if not l.startswith('[网络]')]
    plain = [l for l in real if not l.startswith('[')]
    return (plain + [l for l in real if l.startswith('[')])[:9] if real else []

rows = list(csv.DictReader(open(os.path.join(src, 'ecdict.csv'), encoding='utf-8')))
rank = lambda r: num(r['frq']) or num(r['bnc'])
known = {r['word'].lower() for r in rows if rank(r) or r['tag']}

# 词形：谁是谁的哪种变化。一个词可以是两个词变来的（leaves：leave、leaf）
of = defaultdict(dict)
def form(f, base, k):
    f, base = f.strip().lower(), base.strip().lower()
    if f and base and f != base and base in known and WORD.match(f): of[f].setdefault(base, set()).update(k)
for r in rows:
    x = dict(p.split(':', 1) for p in r['exchange'].split('/') if ':' in p)
    if '0' in x: form(r['word'], x['0'], x.get('1', '').replace('dp', 'dp'))
    elif rank(r) or r['tag']:
        for k in 'pdi3rts':
            if k in x: form(x[k], r['word'], k)
LOOSE = set('i he she it we you they not have be do will would can could may might shall should must this that these those who'.split())
for l in open(os.path.join(src, 'lemma.en.txt'), encoding='utf-8'):
    if l.startswith(';') or '->' not in l: continue
    base, fs = l.split('->'); base = base.split('/')[0].strip().lower()
    for f in fs.split(','):
        f = f.strip().lower()
        if base not in LOOSE and len(f) > 3 and len(base) > 2 and f[:1] == base[:1] and f not in of and f not in known: form(f, base, '')
for f, b in {'was': 'be', 'were': 'be', 'been': 'be', 'is': 'be', 'are': 'be', 'am': 'be', 'being': 'be', 'did': 'do', 'done': 'do', 'does': 'do', 'had': 'have', 'has': 'have', 'having': 'have'}.items(): of[f].setdefault(b, set())

# 近义词：英文解释一字不差的，在 WordNet 里就是同一组
gloss = lambda l: re.sub(r'^[a-z]{1,4}\.?\s+', '', l).strip()
same = defaultdict(list)
for r in rows:
    w = r['word']
    if not r['definition'] or ' ' in w or not WORD.match(w) or not rank(r) or w.lower() in of and not r['tag']: continue
    for l in r['definition'].split('\\n'):
        g = gloss(l)
        if len(g) > 14: same[l[:1] + g].append((rank(r), w))

roots, back = [], defaultdict(list)
cn = dict(l.rstrip('\n').split('\t') for l in open(os.path.join(here, 'scripts', 'roots-cn.tsv'), encoding='utf-8'))
for k, v in json.load(open(os.path.join(src, 'wordroot.txt'), encoding='utf-8')).items():
    name = re.sub(r'(?<=[a-z])\d', '', k); part = 'p' if v['class'] == 'prefix' else 'r' if v['class'] == 'root' else 's'
    ex = [w for w in dict.fromkeys(e.strip() for e in v['example']) if w.lower() in known]
    for w in ex: back[w.lower()].append(len(roots))
    roots.append([name, cn[k], part, re.sub(r'\s*,?\s+and\b.*', '', v['origin']).strip(), ex[:60]])

put = []
for r in rows:
    w = r['word'].strip(); k = w.lower(); tags = r['tag'].split(); n = rank(r); many = ' ' in w
    if many:
        if not PHRASE.match(w) or re.match(r'(the|an) ', k): continue
    elif not WORD.match(w): continue
    t = lines(r['translation'], k in of)
    if many:
        if not t or t[0].startswith('[') or not re.search(r'[\u4e00-\u9fff]', t[0]): continue
    elif not (n or tags or r['phonetic'] and t or k in of): continue
    if not t and k not in of: continue
    d, syn = [], []
    if (n or tags) and not many:
        for l in r['definition'].split('\\n'):
            g = gloss(l)
            if not g or len(d) >= 6: continue
            d.append(l[:1] + ' ' + g[:200])
            s = [x for _, x in sorted(same.get(l[:1] + g, [])) if x.lower() != k][:6]
            syn.append(','.join(s))
    put.append((k, '' if w == k else w, sound(r['phonetic']) if not many else '', SEP.join(t), SEP.join(d), str(sum(1 << TAGS.index(x) for x in tags if x in TAGS) or ''), str(n or ''), SEP.join(syn).rstrip(SEP), ','.join(map(str, back.get(k, []) if not many else []))))
have = {p[0] for p in put}
for f in of:
    if f not in have: put.append((f, '', '', '', '', '', '', '', ''))
put.sort(key=lambda p: (p[0].encode(), p[1]))
body = '\n'.join('\t'.join((*p, '|'.join(f'{b}:{"".join(sorted(s))}' for b, s in of.get(p[0], {}).items()))).rstrip('\t') for p in put)
with open(os.path.join(out, 'words.tsv.gz'), 'wb') as f:
    with gzip.GzipFile(fileobj=f, mode='wb', compresslevel=9, mtime=0) as z: z.write(body.encode())
json.dump(roots, open(os.path.join(out, 'roots.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(put), '条，词组', sum(' ' in p[0] for p in put), '，有近义词的', sum(bool(p[7]) for p in put), '，有词根的', sum(bool(p[8]) for p in put), '，解开', len(body.encode()) // 1024, 'KB，压缩', os.path.getsize(os.path.join(out, 'words.tsv.gz')) // 1024, 'KB')
