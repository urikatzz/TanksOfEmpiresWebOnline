import * as config from '../core/config.js';

/** Raise this whenever simulation or message code changes, so old cached copies cannot join new ones. */
const PROTOCOL = 11;

/** Changes by itself when any balance number changes. Only equal builds can play each other. */
export const BUILD = `${PROTOCOL}-${fnv(JSON.stringify(config)).toString(36)}`;

function fnv(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

// No 0/O or 1/I: codes get read out loud.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const randomCode = (n = CODE_LENGTH) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ALPHABET[b % ALPHABET.length]).join('');
/** A room code from whatever was typed or pasted (a bare code or a whole invite link), or null. */
export function parseCode(text) {
  const t = String(text ?? '').trim().toUpperCase(), tail = t.includes('#JOIN-') ? t.split('#JOIN-').pop() : t.replace(/[\s-]/g, '');
  return tail.length === CODE_LENGTH && [...tail].every((c) => ALPHABET.includes(c)) ? tail : null;
}

/** Player names come from strangers: one line, printable, short. Always show them as text, never as HTML. */
export const cleanName = (v) => (typeof v === 'string' ? v.normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 18) : '') || 'Commander';
const RANKS = ['Captain', 'Major', 'Colonel', 'Sergeant', 'Marshal'], CREATURES = ['Badger', 'Rhino', 'Falcon', 'Otter', 'Bison', 'Lynx', 'Walrus', 'Heron', 'Mole', 'Boar'];
const any = (l) => l[(Math.random() * l.length) | 0];
export const randomName = () => `${any(RANKS)} ${any(CREATURES)}`;
