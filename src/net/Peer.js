const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const MAX_MESSAGE = 120000, GATHER_MS = 2500, LINGER_MS = 350;

/** A direct, ordered and reliable channel to the other player's browser. */
export class Peer {
  constructor() {
    this.pc = new RTCPeerConnection({ iceServers: ICE }); this.onMessage = this.onOpen = this.onClose = () => {}; this.rtt = 80; this.open = false;
    this.attach(this.pc.createDataChannel('game', { negotiated: true, id: 0 }));
    this.pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(this.pc.connectionState)) this.lost(); };
  }
  attach(ch) {
    this.channel = ch;
    ch.onopen = () => { this.open = true; this.pinger = setInterval(() => this.send({ k: 'ping', at: performance.now() }), 1000); this.send({ k: 'ping', at: performance.now() }); this.onOpen(); };
    ch.onclose = () => this.lost();
    ch.onmessage = ({ data }) => {
      if (typeof data !== 'string' || data.length > MAX_MESSAGE) return;
      let m; try { m = JSON.parse(data); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.k === 'ping') this.send({ k: 'pong', at: m.at });
      else if (m.k === 'pong') { if (Number.isFinite(m.at)) this.rtt = this.rtt * 0.6 + Math.min(2000, Math.max(0, performance.now() - m.at)) * 0.4; }
      else this.onMessage(m);
    };
  }
  /** Our side of the introduction, once we know how the outside world can reach us. */
  async describe() {
    await this.pc.setLocalDescription();
    await new Promise((done) => { const t = setTimeout(done, GATHER_MS); this.pc.onicecandidate = (e) => { if (!e.candidate) { clearTimeout(t); done(); } else if (e.candidate.type === 'srflx') { clearTimeout(t); setTimeout(done, LINGER_MS); } }; });
    return { type: this.pc.localDescription.type, sdp: this.pc.localDescription.sdp };
  }
  async accept(d) { await this.pc.setRemoteDescription({ type: d.type, sdp: d.sdp }); }
  send(m) { if (this.channel.readyState === 'open') this.channel.send(JSON.stringify(m)); }
  lost() { if (this.gone) return; this.gone = true; this.open = false; clearInterval(this.pinger); this.pc.close(); this.onClose(); }
  /** Leaves politely, giving a last message time to get out. */
  close(last) { if (this.gone) return; this.gone = true; clearInterval(this.pinger); if (last) this.send(last); this.onClose = this.onMessage = () => {}; setTimeout(() => this.pc.close(), last ? 250 : 0); }
}
