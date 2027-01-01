// 色卡的十四组颜色：八组颜料，六组自然色。一本书固定一组，按书名定；想换就整本一起换，记在设置里（ore：书名 → { id, all }）
// 自动只在头八组里定，后来加的要自己挑，这样加了新颜色，原来的书也不会变色
export const ORES = Object.fromEntries(`zhusha 朱砂 Cinnabar 96503f
shiqing 石青 Azurite 42596f
shilv 石绿 Malachite 6f8877
zheshi 赭石 Ochre 855c43
cihuang 雌黄 Orpiment b7914f
qingjin 青金 Lapis 444d6c
ziying 紫英 Amethyst 6e5d6b
xuanshi 玄石 Magnetite 4f5253
luanshi 卵石 Pebble 83847c
wanxia 晚霞 Afterglow a86c68
yumao 羽毛 Feather 667b87
taixian 苔藓 Moss 727850
haiwu 海雾 Seafog 77969a
maisui 麦穗 Wheat b89a62`.split('\n').map((l) => { const [id, name, latin, c] = l.split(' '); return [id, { id, name, latin, color: '#' + c, url: `/ui/art/ore/${id}.webp` }]; }));
const ids = Object.keys(ORES), kept = new Map();
export const keepOres = (o) => { kept.clear(); for (const [k, v] of Object.entries(o ?? {})) kept.set(k, v); };
export const oresKept = () => Object.fromEntries(kept);
export const setOre = (x, p) => { kept.set(x.title, { ...kept.get(x.title), ...p }); };
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
export const oreOf = (x) => ORES[kept.get(x.title)?.id] ?? ORES[ids[hash(x.title ?? '') % 8]];
export const allOre = (x) => !!kept.get(x.title)?.all;
export const oreKey = (x) => { const k = kept.get(x.title); return k ? (k.id ?? '') + (k.all ? '+' : '') : ''; };
