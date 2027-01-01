// 共读的画面和声音：每两个人之间直接连一条，不经过中转；中转只替他们递第一次见面的话，也是加了密的。
// 每条线上固定一路声音、一路画面，开关只是换上或拿掉，不用重新商量。总由号小的那一边先开口，两边就不会同时抢着说
const QUICK = 4;
export class Calls {
  // hooks: send(to, 话)，changed()，ice() 用哪些打洞的服务器
  constructor(hooks) { this.h = hooks; this.sid = crypto.randomUUID(); this.links = new Map(); this.mine = { cam: null, mic: null }; this.me = ''; this.people = []; }
  get cam() { return !!this.mine.cam; } get mic() { return !!this.mine.mic; }
  // 自己看自己用的
  get self() { return this.mine.cam && (this.view ??= new MediaStream([this.mine.cam])); }

  async turn(kind, on, id) {
    this.mine[kind]?.stop(); this.mine[kind] = null; if (kind === 'cam') this.view = null;
    if (on) {
      const run = this[kind + 'Run'] = {}, which = id ? { deviceId: { exact: id } } : {};
      const s = await navigator.mediaDevices.getUserMedia(kind === 'cam' ? { video: { ...which, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 20, max: 24 } } } : { audio: { ...which, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const t = s.getTracks()[0]; if (this[kind + 'Run'] !== run || this.dead) return t.stop(); // 等的时候又关掉了
      this.mine[kind] = t; t.onended = () => { if (this.mine[kind] === t) { this.mine[kind] = null; if (kind === 'cam') this.view = null; this.#put(); this.h.changed(); } };
    } else this[kind + 'Run'] = null;
    this.#put(); this.sync(this.people); this.h.changed();
  }
  #put() { for (const l of this.links.values()) this.#fill(l); }
  #fill(l) {
    for (const [kind, name] of [['audio', 'mic'], ['video', 'cam']]) l.pc.getTransceivers().find((t) => t.receiver.track.kind === kind)?.sender.replaceTrack(this.mine[name]).catch(() => {});
    // 人多就把每一路收窄些
    const v = l.pc.getSenders().find((s) => s.track?.kind === 'video'); if (v) { const p = v.getParameters(); if (p.encodings?.[0]) { p.encodings[0].maxBitrate = this.people.length > 3 ? 220e3 : 600e3; v.setParameters(p).catch(() => {}); } }
  }
  // 在场的人变了，或者谁开了什么
  sync(people) {
    this.people = people;
    for (const [id, l] of this.links) { const p = people.find((x) => x.id === id); if (!p || p.sid !== l.sid) this.#cut(id); }
    for (const p of people) if (!this.links.has(p.id) && this.me < p.id && (this.cam || this.mic || p.cam || p.mic)) this.#call(p);
  }
  #cut(id) { const l = this.links.get(id); if (!l) return; this.links.delete(id); clearTimeout(l.wait); l.pc.close(); l.ear.srcObject = null; this.h.changed(); }
  #link(id, sid) {
    const pc = new RTCPeerConnection({ iceServers: this.h.ice() }), l = { id, sid, pc, tries: 0, ear: new Audio(), video: null, state: 'new', line: Promise.resolve() }; this.links.set(id, l); l.ear.autoplay = true;
    pc.onicecandidate = (e) => { if (e.candidate) this.#say(l, { ice: e.candidate.toJSON() }); };
    pc.ontrack = (e) => { const s = new MediaStream([e.track]); if (e.track.kind === 'audio') { l.ear.srcObject = s; l.ear.play().catch(() => {}); } else l.video = s; this.h.changed(); };
    pc.onconnectionstatechange = () => {
      l.state = pc.connectionState; if (l.state === 'connected') { l.tries = 0; clearTimeout(l.wait); this.#fill(l); }
      if (l.state === 'failed' && l.tries < QUICK) { l.wait = setTimeout(() => { if (this.links.get(id) !== l) return; l.tries++; this.me < id ? this.#offer(l, true) : this.#say(l, { again: true }); }, 1000 * 2 ** l.tries); }
      this.h.changed();
    };
    return l;
  }
  #say(l, m) { this.h.send(l.id, { ...m, sid: l.sid, mine: this.sid }); }
  #do(l, f) { l.line = l.line.then(() => this.links.get(l.id) === l && f()).catch((e) => console.warn('画面没谈拢', e.message)); return l.line; }
  #call(p) { const l = this.#link(p.id, p.sid); l.pc.addTransceiver('audio', { direction: 'sendrecv' }); l.pc.addTransceiver('video', { direction: 'sendrecv' }); this.#fill(l); this.#offer(l); }
  #offer(l, again) { return this.#do(l, async () => { await l.pc.setLocalDescription(await l.pc.createOffer({ iceRestart: !!again })); this.#say(l, { type: 'offer', sdp: l.pc.localDescription.sdp }); }); }
  heard(from, m) {
    if (m.sid !== this.sid) return; // 说给上一次的我听的
    let l = this.links.get(from); if (m.type === 'offer' && l?.sid !== m.mine) { this.#cut(from); l = this.#link(from, m.mine); } if (!l || l.sid !== m.mine) return;
    this.#do(l, async () => {
      if (m.again) { if (this.me < from) { l.tries++; await l.pc.setLocalDescription(await l.pc.createOffer({ iceRestart: true })); this.#say(l, { type: 'offer', sdp: l.pc.localDescription.sdp }); } return; }
      if (m.ice) return void await l.pc.addIceCandidate(m.ice).catch(() => {});
      await l.pc.setRemoteDescription({ type: m.type, sdp: m.sdp });
      if (m.type === 'offer') { for (const t of l.pc.getTransceivers()) t.direction = 'sendrecv'; this.#fill(l); await l.pc.setLocalDescription(await l.pc.createAnswer()); this.#say(l, { type: 'answer', sdp: l.pc.localDescription.sdp }); }
    });
  }
  // 谁在出声：看上次到这次之间一共多响，不抽查某一刻，短促的一声也不会漏
  async loud() {
    const out = new Set();
    await Promise.all([...this.links.values()].map(async (l) => {
      if (!this.people.find((p) => p.id === l.id)?.mic) return; const r = l.pc.getReceivers().find((x) => x.track.kind === 'audio'); if (!r) return;
      for (const x of (await r.getStats().catch(() => new Map())).values()) { if (x.type !== 'inbound-rtp' || x.totalSamplesDuration === undefined) continue; const [e, d] = l.heard ?? [0, 0], de = x.totalAudioEnergy - e, dd = x.totalSamplesDuration - d; l.heard = [x.totalAudioEnergy, x.totalSamplesDuration]; if (dd > 0 && Math.sqrt(Math.max(0, de) / dd) > .008) out.add(l.id); }
    }));
    return out;
  }
  close() { this.dead = true; for (const id of [...this.links.keys()]) this.#cut(id); for (const k of ['cam', 'mic']) { this.mine[k]?.stop(); this.mine[k] = null; } this.view = null; }
}
