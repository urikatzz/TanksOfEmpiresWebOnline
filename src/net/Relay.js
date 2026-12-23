import { MqttClient } from './Mqtt.js';

/** Free public relays. Every message goes to all of them, so one being down changes nothing. */
const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const MAX_MESSAGE = 20000;

/** Publish/subscribe for JSON messages between strangers' browsers. Used only until players are connected directly. */
export class Relay {
  constructor(onStatus, urls = RELAYS) {
    this.handlers = new Map(); this.seen = new Set();
    this.clients = urls.map((u) => new MqttClient(u, { onMessage: (t, p) => this.deliver(t, p), onStatus: () => onStatus(this.online) }));
  }
  get online() { return this.clients.some((c) => c.up); }
  deliver(topic, payload) {
    const handler = this.handlers.get(topic); if (!handler || payload.length > MAX_MESSAGE) return;
    let m; try { m = JSON.parse(payload); } catch { return; }
    if (!m || typeof m !== 'object' || typeof m.mid !== 'string' || this.seen.has(m.mid)) return; // the other relay was faster
    this.seen.add(m.mid); if (this.seen.size > 2000) this.seen.delete(this.seen.values().next().value);
    handler(m);
  }
  on(topic, handler) { this.handlers.set(topic, handler); for (const c of this.clients) c.subscribe(topic); }
  off(topic) { this.handlers.delete(topic); for (const c of this.clients) c.unsubscribe(topic); }
  send(topic, message) { const p = JSON.stringify({ ...message, mid: crypto.randomUUID() }); for (const c of this.clients) c.publish(topic, p); }
  close() { for (const c of this.clients) c.close(); this.handlers.clear(); }
}
