// 把一个文件夹装成 EPUB：mimetype 排第一、不压缩。不靠系统的 zip 命令，Windows 上没有
const fs = require('fs'), path = require('path'), zlib = require('zlib');
module.exports = (dir, out) => {
  const names = fs.readdirSync(dir, { recursive: true }).map(String).filter((f) => fs.statSync(path.join(dir, f)).isFile()).map((f) => f.split(path.sep).join('/')).sort((a, b) => (b === 'mimetype') - (a === 'mimetype') || (a < b ? -1 : 1));
  const body = [], list = []; let at = 0;
  for (const n of names) {
    const raw = fs.readFileSync(path.join(dir, n)), keep = n === 'mimetype', data = keep ? raw : zlib.deflateRawSync(raw), name = Buffer.from(n), h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(keep ? 0 : 8, 4); h.writeUInt16LE(0x21, 8); h.writeUInt32LE(zlib.crc32(raw), 10); h.writeUInt32LE(data.length, 14); h.writeUInt32LE(raw.length, 18); h.writeUInt16LE(name.length, 22);
    const tail = Buffer.alloc(14); tail.writeUInt32LE(at, 10); list.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), h, tail, name); body.push(Buffer.from('PK\x03\x04', 'latin1'), h, name, data); at += 30 + name.length + data.length;
  }
  const dirs = Buffer.concat(list), end = Buffer.alloc(22); end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(names.length, 8); end.writeUInt16LE(names.length, 10); end.writeUInt32LE(dirs.length, 12); end.writeUInt32LE(at, 16); fs.writeFileSync(out, Buffer.concat([...body, dirs, end]));
};
