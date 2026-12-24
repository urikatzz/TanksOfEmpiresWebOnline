/** Builds an element. Strings become text nodes, so names typed by strangers stay harmless. */
export function h(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v === undefined || v === false) continue; if (k.startsWith('on')) e[k] = v; else if (k === 'class') e.className = v; else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false)); return e;
}
/** Fingers have no right-click, hover or keyboard, so hints are worded differently for them. */
export const TOUCH = matchMedia('(pointer: coarse)').matches;
export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
