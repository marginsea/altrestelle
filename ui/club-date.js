// 约时间：把时刻说成人话，和挑日子、挑钟点的那几行
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };
const two = (n) => String(n).padStart(2, '0'), WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()), gap = (a, b) => Math.round((day0(a) - day0(b)) / 864e5);
export const sayDay = (when, now = Date.now()) => { const d = new Date(when), t = new Date(now), n = gap(d, t); return n === 0 ? '今天' : n === 1 ? '明天' : n > 1 && n < 7 ? WEEK[d.getDay()] : n === 7 ? '下' + WEEK[d.getDay()] : `${d.getFullYear() === t.getFullYear() ? '' : d.getFullYear() + ' 年 '}${d.getMonth() + 1} 月 ${d.getDate()} 日`; };
export const sayTime = (when) => { const d = new Date(when); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
export const sayWhen = (when, now) => `${sayDay(when, now)} ${sayTime(when)}`;
export const weekday = (when) => WEEK[new Date(when).getDay()];

// 挑时间。could 为真时多一项“现在”；at、weekly 是原来约的。get() 给 { when, weekly }，when 为空就是现在
export function whenRows({ now: could = false, at = null, weekly = false } = {}) {
  const base = at ? new Date(at) : (() => { const d = new Date(); d.setHours(20, 0, 0, 0); if (d - Date.now() < 30 * 60e3) d.setDate(d.getDate() + 1); return d; })();
  let on = !could, day = day0(base), far = gap(base, new Date()) > 7, every = weekly;
  const time = make('input', { type: 'time', value: sayTime(base), ariaLabel: '几点', required: true }), date = make('input', { type: 'date', ariaLabel: '哪一天', hidden: !far });
  const iso = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; date.min = iso(new Date()); date.value = iso(day);
  const days = make('div', { className: 'pick' }), mode = make('div', { className: 'pick' }), said = make('p', { className: 'clwhen', role: 'status' }), more = make('div', { className: 'cltime' }), body = make('div', { className: 'cldate' }, days, more, said), all = [body];
  const chip = (t, v, f) => { const b = make('button', { type: 'button', textContent: t, onclick: () => { f(); draw(); } }); b.setAttribute('aria-pressed', v); return b; };
  const get = () => { if (!on) return { when: null, weekly: false }; const [h, m] = time.value.split(':').map(Number); return { when: Number.isFinite(h) && Number.isFinite(m) && !Number.isNaN(+day) ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m).getTime() : NaN, weekly: every }; };
  function draw() {
    body.hidden = !on; const today = new Date(), l = Array.from({ length: 8 }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + i));
    if (could) mode.replaceChildren(chip('现在', !on, () => { on = false; }), chip('约个时间', on, () => { on = true; }));
    days.replaceChildren(...l.map((d) => chip(sayDay(+d), !far && +d === +day, () => { day = d; far = false; date.value = iso(d); })), chip('别的日子', far, () => { far = true; })); date.hidden = !far;
    const ev = chip('每周都这样', every, () => { every = !every; }); more.querySelector('button')?.remove(); more.append(ev); tell();
  }
  function tell() {
    const { when } = get(), ok = !on || Number.isFinite(when) && when > Date.now(); said.textContent = !on ? '' : !Number.isFinite(when) ? '还没有挑好时间' : !ok ? '这个时间已经过了' : `${every ? '每' + weekday(when) : sayDay(when) + (/日$/.test(sayDay(when)) ? ` ${weekday(when)}` : '')} ${sayTime(when)}${every ? `，从${sayDay(when)}开始` : ''}`;
    said.classList.toggle('bad', !ok); const go = said.closest('form')?.querySelector('.solid'); if (go) { go.disabled = !ok; if (could) go.textContent = on ? '约好' : '开始'; }
  }
  time.oninput = tell; date.oninput = () => { const [y, m, d] = date.value.split('-').map(Number); day = new Date(y, m - 1, d); tell(); };
  more.append(date, time); if (could) all.unshift(mode); draw(); queueMicrotask(tell); return { nodes: all, get };
}
