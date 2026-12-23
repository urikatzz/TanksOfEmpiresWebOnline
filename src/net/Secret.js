const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const utf8 = new TextEncoder();
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };

/** The relay sees every message, so rooms are addressed by a hash and never by their code. */
export async function roomTopic(base, code) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', utf8.encode(`${base}/${code}`)));
  return `${base}/room/${Array.from(h.subarray(0, 12), (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** Connection details contain IP addresses. They are sealed so that only the two players can read them. */
export class Secret {
  static async create() { const s = new Secret(); s.pair = await crypto.subtle.generateKey(CURVE, false, ['deriveBits']); s.publicKey = b64(await crypto.subtle.exportKey('raw', s.pair.publicKey)); return s; }
  /** The room code is mixed in, so knowing the relay traffic is not enough to pose as either player. */
  async with(theirKey, code) {
    const pub = await crypto.subtle.importKey('raw', bytes(theirKey), CURVE, false, []), bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, this.pair.privateKey, 256);
    const base = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: utf8.encode(code), info: utf8.encode('tanks-of-empires') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    return {
      seal: async (value) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return `${b64(iv)}.${b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, utf8.encode(JSON.stringify(value))))}`; },
      open: async (box) => { const [iv, data] = box.split('.').map(bytes); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data))); },
    };
  }
}
