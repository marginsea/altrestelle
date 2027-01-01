// 书友之间的加密：身份是一对签名钥匙加一对收信钥匙，只存在本机；中转那边只看得到密文
const crypto = require('crypto');
const b64 = (key, type) => key.export({ format: 'der', type }).toString('base64');
const priv = (s) => crypto.createPrivateKey({ key: Buffer.from(s, 'base64'), format: 'der', type: 'pkcs8' });
const pub = (s) => crypto.createPublicKey({ key: Buffer.from(s, 'base64'), format: 'der', type: 'spki' });

function newIdentity() {
  const sign = crypto.generateKeyPairSync('ed25519'), box = crypto.generateKeyPairSync('x25519'), signPub = b64(sign.publicKey, 'spki');
  return { id: crypto.createHash('sha256').update(signPub).digest('hex').slice(0, 32), signPub, signPriv: b64(sign.privateKey, 'pkcs8'), pub: b64(box.publicKey, 'spki'), priv: b64(box.privateKey, 'pkcs8') };
}
// 开头这几个字是“贴一下”中转认的格式，不能改
const signHello = (me, nonce) => crypto.sign(null, Buffer.from(`tieyixia-hello|${nonce}|${me.pub}`), priv(me.signPriv)).toString('base64');
function sharedKey(me, peer) {
  const secret = crypto.diffieHellman({ privateKey: priv(me.priv), publicKey: pub(peer.pub) });
  return Buffer.from(crypto.hkdfSync('sha256', secret, [me.id, peer.id].sort().join('|'), 'reader-friends/v1', 32));
}
function seal(me, peer, mid, obj) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', sharedKey(me, peer), iv);
  c.setAAD(Buffer.from(`${me.id}|${peer.id}|${mid}`));
  const data = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}
function open(me, peer, mid, body) {
  const buf = Buffer.from(body, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', sharedKey(me, peer), buf.subarray(0, 12), { authTagLength: 16 });
  d.setAAD(Buffer.from(`${peer.id}|${me.id}|${mid}`)); d.setAuthTag(buf.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8'));
}
// 两边看到的一样，中间就没有被人换过
function safety(me, peer) {
  const h = crypto.createHash('sha256').update([me.pub, peer.pub].sort().join('|')).digest();
  return `${String(h.readUInt32BE(0) % 10000).padStart(4, '0')} ${String(h.readUInt32BE(4) % 10000).padStart(4, '0')}`;
}
module.exports = { newIdentity, signHello, seal, open, safety };
