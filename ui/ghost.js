// 拎出主窗口的那一页：照主窗口说的，换上小图、边的颜色和一句话
window.api.on('out:view', (g) => { const [i, s] = [document.querySelector('i'), document.querySelector('span')]; i.style.setProperty('--a', g.a); i.style.backgroundImage = g.face ? `url(${JSON.stringify(g.face)})` : ''; document.documentElement.style.setProperty('--tint', g.tint); s.textContent = g.word; });
