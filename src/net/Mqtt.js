/** The few MQTT 3.1.1 packets a lobby needs: connect, subscribe, publish at most once, ping. */
const utf8 = new TextEncoder(), text = new TextDecoder();
const str = (s) => { const b = utf8.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
export function packet(head, body) {
  const out = [head]; let n = body.length;
  do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; out.push(d); } while (n);
  return Uint8Array.from([...out, ...body]);
}
export const connectPacket = (id, keepAlive) => packet(0x10, [...str('MQTT'), 4, 2, keepAlive >> 8, keepAlive & 255, ...str(id)]);
export const subscribePacket = (n, topic) => packet(0x82, [n >> 8, n & 255, ...str(topic), 0]);
export const unsubscribePacket = (n, topic) => packet(0xa2, [n >> 8, n & 255, ...str(topic)]);
export const publishPacket = (topic, payload) => packet(0x30, [...str(topic), ...utf8.encode(payload)]);

/** Cuts a byte stream into packets; one socket message may hold several, or half of one. */
export class PacketReader {
  constructor(limit = 65536) { this.buf = new Uint8Array(0); this.limit = limit; }
  push(chunk) {
    const b = new Uint8Array(this.buf.length + chunk.length); b.set(this.buf); b.set(chunk, this.buf.length);
    const out = []; let i = 0;
    for (;;) {
      let len = 0, mul = 1, j = i + 1, more = true;
      while (more && j < b.length && j < i + 5) { len += (b[j] & 127) * mul; mul *= 128; more = (b[j++] & 128) !== 0; }
      if (len > this.limit || (more && j >= i + 5)) throw new Error('Oversized packet');
      if (more || j + len > b.length) break;
      out.push({ type: b[i] >> 4, flags: b[i] & 15, body: b.subarray(j, j + len) }); i = j + len;
    }
    this.buf = b.slice(i); return out;
  }
}
export function readPublish({ flags, body }) {
  const n = (body[0] << 8) | body[1], skip = (flags & 6) ? 2 : 0;
  return { topic: text.decode(body.subarray(2, 2 + n)), payload: text.decode(body.subarray(2 + n + skip)) };
}

const KEEP_ALIVE = 40;

/** One relay. Reconnects by itself, with growing pauses, and re-subscribes when it does. */
export class MqttClient {
  constructor(url, { onMessage, onStatus }) { Object.assign(this, { url, onMessage, onStatus }); this.topics = new Set(); this.up = false; this.tries = 0; this.n = 0; this.open(); }
  open() {
    if (this.closed) return;
    let ws; try { ws = new WebSocket(this.url, 'mqtt'); } catch { this.retry(); return; }
    this.ws = ws; ws.binaryType = 'arraybuffer'; const reader = new PacketReader();
    const patience = setTimeout(() => ws.close(), 8000);
    ws.onopen = () => ws.send(connectPacket(`toe-${Math.random().toString(36).slice(2, 14)}`, KEEP_ALIVE));
    ws.onmessage = (e) => {
      let list; try { list = reader.push(new Uint8Array(e.data)); } catch { ws.close(); return; }
      for (const p of list) {
        if (p.type === 2) { clearTimeout(patience); if (p.body[1] !== 0) { ws.close(); return; } this.up = true; this.tries = 0; for (const t of this.topics) this.raw(subscribePacket(this.id(), t)); this.pings = setInterval(() => this.raw(Uint8Array.of(0xc0, 0)), KEEP_ALIVE * 450); this.onStatus(); }
        else if (p.type === 3) { const m = readPublish(p); this.onMessage(m.topic, m.payload); }
      }
    };
    ws.onclose = () => { clearTimeout(patience); clearInterval(this.pings); const was = this.up; this.up = false; if (was) this.onStatus(); this.retry(); };
  }
  retry() { if (!this.closed) this.timer = setTimeout(() => this.open(), Math.min(20000, 1000 * 2 ** this.tries++)); }
  id() { this.n = (this.n % 65535) + 1; return this.n; }
  raw(bytes) { if (this.ws?.readyState === 1) this.ws.send(bytes); }
  subscribe(t) { this.topics.add(t); if (this.up) this.raw(subscribePacket(this.id(), t)); }
  unsubscribe(t) { this.topics.delete(t); if (this.up) this.raw(unsubscribePacket(this.id(), t)); }
  publish(t, payload) { if (this.up) this.raw(publishPacket(t, payload)); }
  close() { this.closed = true; clearTimeout(this.timer); clearInterval(this.pings); this.ws?.close(); }
}
