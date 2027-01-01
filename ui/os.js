// 在哪种电脑上：Mac 左上角留着红绿灯的位置，快捷键写 ⌘；别的系统不留，写 Ctrl
export const mac = /Mac/.test(globalThis.navigator?.platform ?? 'Mac');
export const inKeys = (s) => s.replace(/⌘/g, 'Ctrl+').replace(/⇧(?=[A-Z\\])/g, 'Shift+').replace(/⇧/g, 'Shift').replace('钥匙串问的时候点“始终允许”；', '');
export const keys = (s) => mac || typeof s !== 'string' ? s : inKeys(s);
if (globalThis.document) { document.documentElement.classList.add(mac ? 'mac' : 'pc'); if (!mac) for (const e of document.querySelectorAll('[title*="⌘"]')) e.title = keys(e.title); }
