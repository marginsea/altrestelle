// 主题：底色、字体、行距、行长、标题、段落、边框是一整套，一点就换。字号不在里面，各人眼睛不一样
// 底色：名字、纸、墨、选中、是不是夜里用的
export const PAPERS = {
  white: ['白', '#fcfbfa', '#26222a', '#cbd6e6'], ivory: ['牙', '#f4eedf', '#33291d', '#dccfab'], sand: ['沙', '#e8dcc6', '#37291b', '#ccb88f'], rose: ['藕', '#f5eaea', '#38252f', '#dcc6d6'],
  sage: ['苔', '#e6ebe0', '#28302a', '#c3cfb9'], mist: ['青灰', '#e8edef', '#25313a', '#bccddb'], night: ['夜', '#1c1a21', '#cbc5c6', '#4a4660', true], navy: ['靛', '#18212f', '#c2c8d1', '#3b4d68', true], coal: ['墨', '#101011', '#aaa7a3', '#3f3f44', true],
};
export const isNight = (k) => !!PAPERS[k]?.[4];
// 主题管的几样，也是一本书能自己单独一套的几样（再加上字号）
export const SUIT = ['paper', 'font', 'fontEn', 'leading', 'width', 'leaf', 'head', 'para', 'frame'];
const suit = (name, paper, font, leading, width, more = {}) => ({ name, paper, font, fontEn: '', leading, width, leaf: false, head: '', para: '', frame: false, ...more });
export const THEMES = [
  suit('素纸', 'white', 'song', 1.95, 34), suit('诗集', 'ivory', 'old', 1.95, 34, { leaf: true }), suit('藏书', 'sage', 'jinghua', 2, 32, { head: 'mid', frame: true }), suit('沙', 'sand', 'kai', 1.95, 34, { head: 'rule' }),
  suit('雾', 'mist', 'hei', 1.9, 34, { head: 'big', para: 'gap' }), suit('藕', 'rose', 'song', 2.1, 30, { head: 'mid' }), suit('靛夜', 'navy', 'song', 2, 32, { head: 'mid', frame: true }), suit('墨', 'coal', 'hei', 1.9, 34, { head: 'big', para: 'gap' }),
];
export const HEADS = [['', '照原书'], ['mid', '居中'], ['big', '大字'], ['rule', '细线']], PARAS = [['', '缩进'], ['gap', '空行']];
export const suitOf = (s) => Object.fromEntries(SUIT.map((k) => [k, s[k] ?? '']));
export const wears = (s, t) => SUIT.every((k) => (s[k] || '') === (t[k] || ''));
// 书里的样子
export const headCss = (h) => ({
  mid: 'h1, h2, h3 { text-align: center !important; text-indent: 0 !important; font-weight: 400 !important; letter-spacing: .06em; } h1, h2 { font-size: 1.7em !important; margin-block: 1em 1.3em !important; } h3 { font-size: 1.25em !important; margin-block: 1.6em 1.2em !important; }',
  big: 'h1, h2, h3 { text-align: start !important; text-indent: 0 !important; font-weight: 900 !important; } h1, h2 { font-size: 2.1em !important; line-height: 1.25 !important; margin-block: .5em .9em !important; } h3 { font-size: 1.35em !important; margin-block: 1.5em .8em !important; }',
  rule: 'h1, h2, h3 { text-align: start !important; text-indent: 0 !important; font-weight: 700 !important; } h1, h2 { font-size: 1.5em !important; margin-block: .8em 1.1em !important; padding-block-end: .55em !important; border-block-end: 1px solid color-mix(in srgb, currentColor 40%, #0000) !important; } h3 { font-size: 1.2em !important; margin-block: 1.5em .9em !important; }',
})[h] ?? '';
export const paraCss = (p) => p === 'gap' ? 'p { text-indent: 0 !important; margin-block: 0 .95em !important; }' : '';
