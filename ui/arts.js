// 每张画配三个颜色：淡（纸）、深（字）、线（画线）
export const ARTS = Object.fromEntries(`coral ecdcd7 43323a a8685f
lake dcdfea 2f3350 6a74a6
haze e6e7e8 34393d 71818a
dusk e3e4e4 3a3d49 a87559
sea e7e3dc 35324a 7d719c
dune dde5e8 2f3f45 5f8590
rays ece6d6 433d33 92794a
bay dfe1e1 373c3f 74838a
winter e4e6e8 353b47 6b7f9b
moon d5dcd8 2b3835 5a7a71
cloud dfe2ee 2e3452 6b78b0
plain d9ded9 2c3a33 587964
tide d0dcdd 22363c 4c7a83
gust ebe2da 44362f a57353
mist e6dcd6 41373a 977069
ridge dfe4ea 2f3a45 64809a
lily e3e2d9 383930 7f795a
night d3dbe2 1f2f3e 48708f
cape dde3e6 2f3b41 628093
wild dfdbd2 33302a 80755c`.split('\n').map((l) => { const [id, a, b, c] = l.split(' '); return [id, { id, pic: id, tint: '#' + a, deep: '#' + b, line: '#' + c, url: `/ui/art/${id}.webp` }]; }));
const ids = Object.keys(ARTS);
// 纯色：代号、名字、淡、深、线、搭哪幅画（海报、手帐那些非要有画的地方用），深色的另写封面色和字色。不列进 ARTS 的清单，免得卡片也抽到
export const FLATS = `xuan 宣纸 f1eee5 38342d 8f8064 rays
rice 米灰 e6e0d4 403a30 8a7751 bay
oat 燕麦 d9cfbe 41382b 7f6a3f gust
sage 灰绿 d6dbd2 333b32 667f5f plain
moss 苔灰 b8bfae 2c3329 4c5a44 tide
fog 雾蓝 d4dce1 2d3a45 5c788c winter
slate 石青 aab8c0 26333d 3f5a69 moon
rose 灰粉 e5d9d4 443533 97635a coral
lotus 藕灰 dbd7dd 38343d 756a80 cloud
abyss 深海 cfd8de 2a3947 4f7289 night 2f3d48 e4e6e3`.split('\n').map((l) => { const [id, name, a, b, c, pic, f = a, k = b] = l.split(' '); return { id, name, pic, tint: '#' + a, deep: '#' + b, line: '#' + c, flat: '#' + f, ink: '#' + k, url: `/ui/art/${pic}.webp` }; });
for (const f of FLATS) Object.defineProperty(ARTS, f.id, { value: f });
const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
export const artOf = (book) => ARTS[book?.art] ?? FLATS[hash(book?.id ?? '') % FLATS.length];
// 新书先用纯色，挑书架上还没人用的
export const freeArt = (book, used) => { const at = hash(book?.id ?? '') % FLATS.length; for (let i = 0; i < FLATS.length; i++) { const { id } = FLATS[(at + i) % FLATS.length]; if (!used.has(id)) return id; } return FLATS[at].id; };
// 卡片各配各的画，同一本书的卡片摆在一起也不重样
export const artFor = (x) => ARTS[x.art] ?? ARTS[ids[hash(x.id ?? x.quote) % ids.length]];
export const pickOf = (x, n) => hash('v' + (x.id ?? x.quote)) % n;
export const nextArt = (id) => ids[(ids.indexOf(id) + 1) % ids.length];

// 画名。馆藏资料见 art/SOURCES.md
export const CREDIT = { coral: '霍德勒《朝霞里的日内瓦湖与勃朗峰》\n1918', lake: '霍德勒《晨光里的日内瓦湖与勃朗峰》\n1918', sea: '霍德勒《日出前的日内瓦湖与勃朗峰》\n1918', haze: '特瓦克特曼《马颈溪》\n1890', dusk: '霍德勒《日内瓦湖日落》\n1914', dune: '霍德勒《奥奈的路》\n约 1890', rays: '霍德勒《从谢布尔看日内瓦湖》\n1911', bay: '西斯莱《圣马梅，卢万运河》\n1885', winter: '霍德勒《从洛桑看日内瓦湖》\n1912', moon: '惠斯勒《夜曲：蓝与银，克雷莫恩的灯火》\n1872', cloud: '霍德勒《清晨的山峰》\n1915', plain: '特瓦克特曼《阿尔克拉巴塔耶》\n1885', tide: '惠斯勒《夜曲：蓝与金，老巴特西桥》\n1872', gust: '特瓦克特曼《芝加哥世博会的荣誉庭》\n1893', mist: '瓦洛东《莱芒湖》\n约 1892', ridge: '特瓦克特曼《春天》\n1884', lily: '霍尔瑟《阳光下的早餐》\n二十世纪初', night: '惠斯勒《夜曲：蓝与银，博格诺》\n1871', cape: '布丹《索姆河畔圣瓦莱里港》\n1891', wild: '哈默休伊《斯特兰街，阳光》\n约 1906' };
