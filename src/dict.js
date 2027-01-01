// 英汉词典，不联网。数据是 scripts/dict.py 整理的 ECDICT：一行一个词，按小写排好，查的时候折半找。
// 头一回用到才解开，放在内存里约 21 MB
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const DIR = path.join(__dirname, '..', 'vendor', 'ecdict'), SEP = '\x1f';
const TAGS = ['中考', '高考', '四级', '六级', '考研', '雅思', '托福', 'GRE'];
// 水平：这几类考纲里的词算认得；词频排在前多少名的也算认得
const LEVELS = { gk: [0b11, 3000], cet4: [0b111, 4500], cet6: [0b11111, 7000], ielts: [0b1111111, 10000], gre: [0b11111111, 16000] };
const HOW = { p: '过去式', d: '过去分词', i: '现在分词', 3: '第三人称单数', r: '比较级', t: '最高级', s: '复数' };

let buf, at, roots, loading;
function load() {
  return loading ??= new Promise((res, rej) => zlib.gunzip(fs.readFileSync(path.join(DIR, 'words.tsv.gz')), (e, b) => {
    if (e) { loading = null; return rej(new Error('词典打不开，重新装一次应用试试')); }
    const l = [0]; for (let i = b.indexOf(10); i >= 0; i = b.indexOf(10, i + 1)) l.push(i + 1); l.push(b.length + 1);
    roots = JSON.parse(fs.readFileSync(path.join(DIR, 'roots.json'), 'utf8')); at = Uint32Array.from(l); buf = b; res();
  }));
}
function row(i) {
  const [k, w, phon = '', t = '', d = '', tags = '', rank = '', syn = '', root = '', of = ''] = buf.toString('utf8', at[i], at[i + 1] - 1).split('\t');
  return { k, w: w || k, phon, t: t ? t.split(SEP) : [], d: d ? d.split(SEP) : [], tags: +tags, rank: +rank, syn: syn ? syn.split(SEP).map((s) => s ? s.split(',') : []) : [], root: root ? root.split(',').map(Number) : [], of: of ? of.split('|').map((s) => { const j = s.lastIndexOf(':'); return [s.slice(0, j), s.slice(j + 1)]; }) : [] };
}
function find(key) {
  const k = Buffer.from(key); let a = 0, b = at.length - 2;
  while (a < b) { const m = (a + b) >> 1, end = buf.indexOf(9, at[m]), e = end < 0 || end >= at[m + 1] ? at[m + 1] - 1 : end; if (buf.compare(k, 0, k.length, at[m], e) < 0) a = m + 1; else b = m; }
  const out = []; for (let i = a; i < at.length - 1; i++) { const r = row(i); if (r.k !== key) break; out.push(r); } return out;
}

// 书里的字先收拾干净：连字、弯引号、软连字符、所有格
const tidy = (s) => String(s ?? '').normalize('NFKC').replace(/\u00ad/g, '').replace(/[’‘ʼ]/g, "'").replace(/[‐‑]/g, '-').replace(/\s+/g, ' ').replace(/^[^A-Za-zÀ-ɏ]+|[^A-Za-zÀ-ɏ.]+$/g, '').replace(/\.+$/, '').trim();
const bare = (w) => w.replace(/'s?$/i, '');
const uses = (r) => r.rank || 1e6;
// 英式、美式换着找；词典没有的派生词，退回它的本词
function near(w) {
  const l = []; if (/is(e|ed|es|ing|ation|ations)$/.test(w)) l.push(w.replace(/is(e|ed|es|ing|ation|ations)$/, 'iz$1')); if (/iz(e|ed|es|ing|ation|ations)$/.test(w)) l.push(w.replace(/iz(e|ed|es|ing|ation|ations)$/, 'is$1'));
  if (w.includes('our')) l.push(w.replace('our', 'or')); if (w.includes('ae') || w.includes('oe')) l.push(w.replace(/[ao]e/, 'e')); if (w.includes('-')) l.push(w.replaceAll('-', ''), w.replaceAll('-', ' '));
  const plain = w.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); if (plain !== w) l.push(plain);
  if (/ies$/.test(w)) l.push(w.slice(0, -3) + 'y'); if (/es$/.test(w)) l.push(w.slice(0, -2)); if (/[^s]s$/.test(w)) l.push(w.slice(0, -1)); if (/(ed|ing)$/.test(w)) { const s = w.replace(/(ed|ing)$/, ''); l.push(s, s + 'e', s.replace(/(.)\1$/, '$1')); }
  return l;
}
const DERIVED = [[/^(un|non-?|re-?)(?=[a-z]{4})/, ''], [/ily$/, 'y'], [/ally$/, 'al'], [/ly$/, ''], [/ly$/, 'le'], [/iness$/, 'y'], [/ness$/, ''], [/less$/, ''], [/like$/, '']];
const derived = (w) => DERIVED.map(([a, b]) => w.replace(a, b)).filter((x) => x !== w && x.length > 2);

// 一个词 → 该看的条目，要紧的在前。ran 看 run；left 既是 leave 又是“左边”，两条都给
function resolve(text, mid) {
  const w = bare(text), k = w.toLowerCase(); let own = find(k), from = w; if (!own.length && k !== text.toLowerCase()) own = find(text.toLowerCase());
  if (!own.length) for (const n of near(k)) if ((own = find(n)).length) { from = own[0].w; break; }
  if (!own.length) return [];
  own.sort((a, b) => (mid && b.w === w) - (mid && a.w === w) || uses(a) - uses(b));
  const me = own[0], list = me.t.length ? [{ e: me }] : [], bases = me.of.map(([b, how]) => ({ e: find(b).sort((x, y) => uses(x) - uses(y))[0], how })).filter((b) => b.e?.t.length).sort((a, b) => uses(a.e) - uses(b.e));
  // 像 interesting 这样自己立得住的，先给它自己；found、bore 这样的，谁常用谁在前
  const own1 = list.length && (/(ing|ed|s)$/.test(k) ? me.tags > 0 || !bases.length || uses(me) < uses(bases[0].e) : uses(me) < uses(bases[0]?.e ?? {}));
  return own1 ? [...list, ...bases] : [...bases, ...list].map((x) => ({ ...x, from }));
}
const howOf = (s = '') => { const l = [...s].map((c) => HOW[c]).filter(Boolean); return l.length > 1 && s.includes('d') && s.includes('p') ? '过去式和过去分词' : l[0] ?? ''; };

// ---- 挑一个最短的意思 ----
const KIND = { n: /^(n|pl|pron|num)\.|^<.>n/, v: /^(v|vt|vi|aux|vbl)\./, a: /^(a|adj|s)\./, r: /^(ad|adv)\./ };
const strip = (l) => l.replace(/^(<.>)?\s*[a-z]+\.\s*/, '').replace(/^\[[^\]]{1,6}\]\s*/, '');
const senses = (l) => strip(l).replace(/[（(][^（()）]*[)）]/g, '').split(/[,，;；]/).map((s) => s.replace(/\[[^\]]*\]|<[^>]*>/g, '').trim()).filter(Boolean);
function brief(lines, pos) {
  const l = lines.filter((x) => !x.startsWith('[')), use = l.length ? l : lines, s = senses(use.find((x) => KIND[pos]?.test(x)) ?? use[0] ?? '').slice(0, 4);
  return s.find((x) => x.length <= 7) ?? (s.sort((a, b) => a.length - b.length)[0] ?? '').slice(0, 10);
}

// ---- 词组 ----
const WHOSE = /^(my|your|his|her|its|our|their|\w+'s)$/, SELF = /^(my|your|him|her|it|our|them)sel(f|ves)$/, OBJ = /^(it|him|her|them|me|us|you|this|that)$/;
const wordsOf = (s) => s.match(/[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'-]*/g) ?? [];
const heads = (w) => { const e = find(w)[0]; return [...new Set([w, ...(e?.of.map(([b]) => b) ?? [])])]; };
function phraseOf(toks) {
  const t = toks.map((x) => x.toLowerCase()), tries = [t]; if (t.some((x) => WHOSE.test(x))) tries.push(t.map((x) => WHOSE.test(x) ? "one's" : x)); if (t.some((x) => SELF.test(x))) tries.push(t.map((x) => SELF.test(x) ? 'oneself' : x));
  // took it off → take off
  if (t.length === 3 && OBJ.test(t[1])) tries.push([t[0], t[2]]);
  for (const l of tries) for (const h of heads(l[0])) for (const z of l.length === 2 ? heads(l[1]) : [l.at(-1)]) { const r = find([h, ...l.slice(1, -1), z].join(' '))[0]; if (r?.t.length) return r; }
  return null;
}
// 选中的词落在哪个词组里：越长越先，标点那头不去够
function around(word, before, after) {
  const a = wordsOf(tidyEdge(before).split(/[.,;:!?()[\]"“”—–\n]/).at(-1)).slice(-4), b = wordsOf(tidyEdge(after).split(/[.,;:!?()[\]"“”—–\n]/)[0]).slice(0, 4), all = [...a, word, ...b], i = a.length;
  for (let n = 5; n > 1; n--) for (let s = Math.max(0, i - n + 1); s <= i && s + n <= all.length; s++) { const r = phraseOf(all.slice(s, s + n)); if (r && r.k !== word.toLowerCase()) return { w: r.w, t: r.t, said: all.slice(s, s + n).join(' ') }; }
  return null;
}
const tidyEdge = (s) => String(s ?? '').normalize('NFKC').replace(/\u00ad/g, '').replace(/[’‘]/g, "'");

// ---- 查 ----
const entry = ({ e, how }) => ({ w: e.w, k: e.k, phon: e.phon, how: howOf(how), t: e.t, d: e.d.map((l, i) => ({ t: l.slice(2), k: { s: 'a' }[l[0]] ?? l[0], syn: e.syn[i] ?? [] })), tags: TAGS.filter((_, i) => e.tags >> i & 1), rank: e.rank });
function rootsOf(list) {
  const seen = new Set(), out = []; for (const { e } of list) for (const i of e.root) { if (seen.has(i)) continue; seen.add(i); const [name, t, part, from, ex] = roots[i]; out.push({ name, t, part, from, ex: ex.filter((w) => w.toLowerCase() !== e.k).map((w) => ({ w, r: find(w.toLowerCase())[0] })).filter((x) => x.r?.t.length).sort((a, b) => uses(a.r) - uses(b.r)).slice(0, 6).map((x) => ({ w: x.w, t: brief(x.r.t) })) }); }
  return out.sort((a, b) => 'prs'.indexOf(a.part) - 'prs'.indexOf(b.part));
}
async function look(text, before = '', after = '') {
  await load(); const w = tidy(text), n = w.split(' ').length; if (!w || w.length > 60 || n > 6) return null;
  if (n > 1) { const r = phraseOf(w.split(' ')); return r ? { said: w, list: [entry({ e: r })], roots: [], phrase: null, key: r.k } : null; }
  const list = resolve(w, /[a-z,;]["'”’)]*\s*$/.test(before)); if (!list.length) return { said: w, list: [], roots: [], phrase: around(w, before, after), key: w.toLowerCase() };
  return { said: w, list: list.slice(0, 3).map(entry), roots: rootsOf(list.slice(0, 1)), phrase: around(w, before, after), key: list[0].e.k };
}

// ---- 难词 ----
function easy(e, [mask, top]) { return !!(e.tags & mask) || e.rank > 0 && e.rank <= top; }
// 给一批词，挑出比这个水平难的，各带几种词性的短意思；learn 里的（生词本）不管难不难都给，knows 里的都不给
async function hard(list, level, knows = [], learn = []) {
  const lv = LEVELS[level]; if (!lv) return {}; await load(); const no = new Set(knows), yes = new Set(learn), out = {};
  for (const raw of new Set(list.slice(0, 40000))) {
    const w = tidy(raw).toLowerCase(); if (w.length < 3) continue; const l = resolve(w); if (!l.length) continue; const e = l[0].e, want = l.some((x) => yes.has(x.e.k));
    if (l.some((x) => no.has(x.e.k)) || !want && (w.length < 4 || l.some((x) => easy(x.e, lv)))) continue;
    if (!want && (!e.rank && !e.tags && (!e.phon || e.t[0].startsWith('[')) || derived(e.k).some((d) => find(d).some((x) => easy(x, lv))) || e.w !== e.k)) continue;
    const s = { '': brief(e.t) }; if (!s['']) continue; for (const p in KIND) if (e.t.some((x) => KIND[p].test(x))) s[p] = brief(e.t, p);
    out[raw] = { k: e.k, s, ...(/[pdi3]/.test(l[0].how ?? '') ? { p: 'v' } : l[0].how === 's' && s.n && !s.v ? { p: 'n' } : {}) };
  }
  return out;
}

module.exports = { look, hard, load, brief, tidy, LEVELS };
