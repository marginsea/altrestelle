// 能换的字体：正文一套、界面一套，各自分中文和英文。字的来源见 fonts.css
import { mac } from './os.js';
const SONG = '"Noto Serif SC", "Songti SC", SimSun, serif';
export const CN = {
  song: ['思源宋体', SONG], old: ['旧铅字', 'Huiwen, ' + SONG], jinghua: ['京華老宋', 'Jinghua, ' + SONG], xiaowei: ['站酷小薇', 'Xiaowei, ' + SONG],
  kai: ['霞鹜文楷', '"LXGW WenKai", "Kaiti SC", KaiTi, serif'], hei: ['苹方黑体', '"PingFang SC", "Microsoft YaHei", sans-serif'],
  zhuoshu: ['鸿雷拙书', 'Cn-zhuoshu, "LXGW WenKai", "Kaiti SC", KaiTi, serif'],
  xingshu: ['鸿雷行书', 'Cn-xingshu, "LXGW WenKai", "Kaiti SC", KaiTi, serif'],
  longcang: ['龙藏体', 'Cn-longcang, "LXGW WenKai", "Kaiti SC", KaiTi, serif'],
  zhimang: ['志莽行书', 'Cn-zhimang, "LXGW WenKai", "Kaiti SC", KaiTi, serif'],
  maocao: ['流江毛草', 'Cn-maocao, "LXGW WenKai", "Kaiti SC", KaiTi, serif'],
  mashan: ['马善政楷书', 'Cn-mashan, "LXGW WenKai", "Kaiti SC", KaiTi, serif'],
  foxi: ['佛系体', 'Cn-foxi, "LXGW WenKai", "Kaiti SC", KaiTi, serif'],
  hutu: ['胡涂体', 'Cn-hutu, "LXGW WenKai", "Kaiti SC", KaiTi, serif'],
};
export const EN = { '': '跟着中文', fell: 'IM Fell', caslon: 'Libre Caslon', last: 'Last Chapter', lasti: 'Last Italic', pen: 'Fountain Pen', bold: 'Flourish', memo: 'Memo', loose: 'Loose', thin: 'Thin Pen', chunky: 'Marker', crayon: 'Crayon', iowan: 'Iowan Old Style', palatino: 'Palatino', basker: 'Baskerville', hoefler: 'Hoefler Text', georgia: 'Georgia', avenir: 'Avenir Next' };
// 拼成一串字体名。quotes：引号破折号也用英文那款，只给英文书和英文界面
export const stackOf = (cn, en, quotes) => { const c = (CN[cn] ?? CN.song)[1]; return en && EN[en] ? `En-${en}, ${quotes ? `Eq-${en}, ` : ''}${c}` : c; };
export const nameOf = (cn, en) => [cn === 'book' ? '原书' : (CN[cn] ?? CN.song)[0], en && cn !== 'book' && EN[en]].filter(Boolean).join('，');
// 有几款字原作者不许再分发，要各人自己去取，放在 fonts/own（见 fonts/手写字.md）；没放的那几款不列出来
const OWN = { hutu: 'hutu.woff2', last: 'last-chapter.woff2', lasti: 'last-chapter-italic.woff2', pen: 'another-shabby.ttf', bold: 'hemgjord.otf', memo: 'memogaki.woff2', loose: 'zenjido.woff2', thin: 'eriji.woff2', crayon: 'crayon.woff2' };
export function prune(have, ...sets) { for (const [k, f] of Object.entries(OWN)) if (!have.includes(f)) for (const s of sets) delete s[k]; }
// 这几款是 Mac 自带的，别的电脑上没有就不列
export async function missing() { if (mac) return; CN.hei[0] = '微软雅黑'; await Promise.all(['iowan', 'palatino', 'basker', 'hoefler', 'georgia', 'avenir'].map((k) => document.fonts.load(`20px En-${k}`, 'a').then((l) => { if (!l.length || l.some((f) => f.status === 'error')) throw 0; }).catch(() => { delete EN[k]; }))); }
