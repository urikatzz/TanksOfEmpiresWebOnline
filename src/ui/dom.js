/** Builds an element. Strings become text nodes, so names typed by strangers stay harmless. */
export function h(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v === undefined || v === false) continue; if (k.startsWith('on')) e[k] = v; else if (k === 'class') e.className = v; else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false)); return e;
}

/**
 * Brings `el` in line with `html` by changing only what differs. Panels redraw several times a second;
 * replacing a button between press and release would swallow the click.
 */
export function patch(el, html) { const t = document.createElement('template'); t.innerHTML = html; sync(el, t.content); }
function sync(old, next) {
  const a = [...old.childNodes], b = [...next.childNodes];
  a.slice(b.length).forEach((n) => n.remove());
  b.forEach((n, i) => {
    const o = a[i]; if (!o) { old.append(n); return; }
    if (o.nodeName !== n.nodeName || o.dataset?.id !== n.dataset?.id) { o.replaceWith(n); return; }
    if (o.nodeType === Node.TEXT_NODE) { if (o.data !== n.data) o.data = n.data; return; }
    for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
    for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
    sync(o, n);
  });
}

/** Calls `held` after a finger rests on something inside `el`. The click that follows is swallowed. */
export function onHold(el, held, released = () => {}) {
  let timer = 0, fired = false; const end = () => { clearTimeout(timer); if (fired) released(); };
  el.addEventListener('pointerdown', (e) => { fired = false; clearTimeout(timer); if (e.pointerType === 'touch') timer = setTimeout(() => { fired = true; held(e.target); }, 380); });
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('pointerleave', end);
  el.addEventListener('click', (e) => { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}

/** Fingers have no right-click, hover or keyboard, so hints are worded differently for them. */
export const TOUCH = matchMedia('(pointer: coarse)').matches;
/** Matches the breakpoint of the phone layout in css/hud.css. */
export const COMPACT = matchMedia('(max-width: 900px), (max-height: 520px)');
export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const clock = (t) => { const s = Math.max(0, Math.floor(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
