import { artFor, pickOf } from './arts.js';
import { oreOf, allOre } from './ores.js';
import { grayFor } from './grays.js';
// 版式：[名字, 最多放多少字]。放不下的，画的时候换成清样，不硬挤
export const LOOKS = { leaf: ['书页', 300], ore: ['色卡', 200], gray: ['灰笺', 160], both: ['连原文', 260], pic: ['画在上', 400], full: ['满幅', 300], big: ['大字', 70], sky: ['书签', 34], vert: ['直排', 100], stamp: ['邮票', 90], wall: ['挂画', 220], stub: ['票根', 130], post: ['明信片', 90], index: ['目录卡', 420], plain: ['清样', 1e9] };
export const PLATES = Object.keys(LOOKS);
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
// 短句放大，长段收小：宽字符算一个，西文算半个
export const weight = (s) => { let n = 0; for (const c of s) n += c.codePointAt(0) > 0x2e7f ? 1 : .5; return n; };
export const fits = (x, p) => weight(x.quote) <= LOOKS[p][1] && (!['vert', 'sky', 'post'].includes(p) || !x.quote.includes('\n'));
const POOL = [[26, ['leaf', 'both', 'both', 'full', 'sky', 'vert', 'stamp', 'big', 'pic', 'stub', 'post']], [60, ['leaf', 'leaf', 'both', 'both', 'vert', 'full', 'stamp', 'wall', 'pic', 'stub', 'post']], [90, ['leaf', 'leaf', 'both', 'wall', 'pic', 'full', 'stub']], [200, ['leaf', 'leaf', 'wall', 'index', 'both', 'plain']]];
export const autoPlate = (x) => { const n = weight(x.quote), l = (POOL.find(([m]) => n <= m)?.[1] ?? ['index', 'plain']).filter((p) => fits(x, p) && (p !== 'both' || x.before || x.after)); return l.length ? l[pickOf(x, l.length)] : 'plain'; };
export const plateOf = (x) => PLATES.includes(x.plate) ? fits(x, x.plate) ? x.plate : 'plain' : allOre(x) && fits(x, 'ore') ? 'ore' : autoPlate(x);
const SCALE = {
  gray: [[30, 5], [70, 4.6], [160, 4.1]],
  ore: [[16, 6.6], [40, 5.7], [90, 5], [200, 4.4]], leaf: [[40, 5.1], [110, 4.6], [300, 4.1]],
  big: [[10, 13], [18, 10.5], [32, 8.2], [70, 6.4]], pic: [[12, 9.4], [24, 7.6], [50, 6], [100, 5], [220, 4.3]], full: [[12, 11], [24, 8.6], [50, 6.2], [100, 5], [220, 4.2]], plain: [[60, 5.2], [160, 4.4], [360, 3.9]],
  both: [[14, 7.4], [28, 6.2], [60, 5.2], [120, 4.5]], sky: [[14, 6.6], [24, 5.8], [34, 5]], vert: [[12, 10], [24, 8], [44, 6.6], [70, 5.6], [100, 4.8]], stamp: [[14, 7.4], [30, 6], [60, 5], [90, 4.5]], wall: [[30, 4.8], [90, 4.2], [220, 3.7]], stub: [[14, 9], [30, 7], [60, 5.6], [130, 4.6]], post: [[16, 6.4], [36, 5], [60, 4.3], [90, 3.8]], index: [[60, 5], [160, 4.5], [420, 4]],
};
const sizeOf = (p, n) => (SCALE[p].find(([max]) => n <= max) ?? [0, p === 'big' ? 5 : 3.5])[1];
const make = (tag, cls = '', ...kids) => { const e = document.createElement(tag); e.className = cls; e.append(...kids); return e; };
// 短句按标点断行，不把一个小句拆开
// 竖排里英文的 ’ 会立起来变成 」，换成样子一样、跟着字母躺倒的那个
export const standing = (t) => t.replace(/(?<=[A-Za-zÀ-ɏ])’(?=[A-Za-zÀ-ɏ])/g, 'ʼ');
const quoteOf = (x, whole, up) => { const q = make('q'); q.append(...(!whole && weight(x.quote) <= 40 ? x.quote.split(/(?<=[，。；！？、：\n])/).map((t) => make('span', '', t)) : [up ? standing(x.quote) : x.quote])); return q; };

export function face(x, as) {
  const p = as ?? plateOf(x), a = artFor(x), d = new Date(x.created || Date.now()), el = make('div', 'card ' + p), title = `《${x.title}》`;
  el.style.cssText = `--tint:${a.tint};--deep:${a.deep};--line:${a.line};--art:url(${a.url});--q:${sizeOf(p, weight(x.quote))}`;
  const art = make('div', 'art', make('i')), when = make('div', 'when', make('span', 'day', String(d.getDate())), make('span', 'mon', MONTHS[d.getMonth()] + ' ' + d.getFullYear()));
  const from = make('div', 'from', [title, x.author].filter(Boolean).join(' ')), text = [x.theirs, x.note].filter(Boolean).join('\n'), note = text ? [make('div', 'note', text)] : [], q = quoteOf(x, ['vert', 'sky', 'index', 'plain', 'wall'].includes(p), p === 'vert' || p === 'sky');
  const body = make('div', 'body'), f = make('div', 'face'); el.append(f);
  if (p === 'both') { // 上面是原文，摘的那句画了线；下面是画，压着这一句和批注
    // 前后文各留一两句，断在标点上，卡片才不会太高
    const N = 56, head = (s) => s.length <= N ? s : s.slice(-N).replace(/^[^，。；！？、,.;!?]*[，。；！？、,.;!?]”?\s*(?=\S)/, ''), tail = (s) => s.length <= N ? s : s.slice(0, N).replace(/([，。；！？、,.;!?]”?)[^，。；！？、,.;!?]*$/, '$1');
    body.append(q, ...note); f.append(make('div', 'passage', make('p', '', head(x.before ?? ''), make('u', '', x.quote), tail(x.after ?? '')), from), make('div', 'mount', make('div', 'sheet', art, body)));
  } else if (p === 'leaf') { // 照着诗集的一页：书眉、居中的题目、右边的作者、齐左的正文，批注用楷体沉在下面，页码在外角
    const own = x.chapter && x.chapter !== x.title; f.append(make('div', 'run', x.title, ...(x.author ? [make('small', '', '▶' + x.author)] : [])), make('div', 'name', own ? x.chapter : x.title), ...(x.author ? [make('div', 'by', x.author)] : []), body, make('div', 'no', `${d.getMonth() + 1}.${d.getDate()}`)); body.append(q, ...(own ? [make('div', 'from', `选自${title}。`)] : []), ...note);
  } else if (p === 'ore') { // 底是矿物颜料，上面只放一张色卡：上半一整块颜色，下半是这句话。同一本书同一组颜色
    const o = oreOf(x), n = weight(x.quote) + weight(text) * .7; el.style.setProperty('--art', `url(${o.url})`); el.style.setProperty('--ore', o.color); el.style.setProperty('--b', n <= 50 ? 56 : n <= 110 ? 40 : 26);
    body.append(q, ...note, make('div', 'from', make('span', '', (x.author ?? '') + title), make('i', '', `${d.getMonth() + 1}.${d.getDate()}`))); f.append(art, make('div', 'name', o.name, make('i', '', o.latin)), make('div', 'chip', make('b'), body));
  } else if (p === 'gray') { // 满幅黑白老照片，横一条灰蓝纸，左边顶到头。句子用旧铅字，小字是批注（暗红）或章名，纸背的字反着透过来一点
    const g = grayFor(x), own = x.chapter && x.chapter !== x.title ? x.chapter : ''; el.style.setProperty('--art', `url(${g.url})`); el.classList.add('g-' + g.put, ...(pickOf(x, 5) < 3 ? ['g-end'] : [])); const back = x.quote.replace(/\s+/g, ' ').slice(0, 44);
    body.append(make('div', 'g-back', back), q, make('div', 'g-foot', make('div', 'g-by', '/' + (x.author || x.title)), ...(note.length ? note : [make('div', 'from', [x.author ? title : '', own].filter(Boolean).join('　'))]))); body.firstChild.ariaHidden = 'true'; f.append(art, body);
  } else if (p === 'big') { body.append(q, ...note, from); f.append(when, art, body); }
  else if (p === 'sky') { body.append(make('div', 'strip', q), ...note, from); f.append(art, body); }
  else if (p === 'stamp') { body.append(q, ...note, from); f.append(make('div', 'gum', art), body); }
  else if (p === 'wall') { body.append(make('div', 'name', make('b', '', x.title), x.author ?? ''), q, ...note); f.append(make('div', 'frame', art), body); }
  else if (p === 'stub') { body.append(q, ...note, from); f.append(make('div', 'upper', art, when), body); }
  else if (p === 'post') { body.append(make('div', 'left', q, ...note), make('div', 'right', make('div', 'gum', art), make('div', 'lines', make('span', '', x.title), make('span', '', x.author || ' '), make('span', 'mon', `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`)))); f.append(body); }
  else if (p === 'index') { body.append(make('div', 'head', make('b', '', x.author || x.title), make('span', 'mon', `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`)), make('div', 'title', [title, x.chapter].filter(Boolean).join('　')), q, ...note, make('i', 'hole')); f.append(body); }
  else { body.append(when, q, ...note, from); f.append(art, body); }
  return el;
}
