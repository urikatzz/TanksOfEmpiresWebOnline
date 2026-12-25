import { icon } from './icons.js';

const ROWS = [['effects', 'Sound effects', 'sound'], ['music', 'Music', 'music']], percent = (v) => Math.round(v * 100);

/** Two sliders to put in a dialog. Call wireVolume once it is open. */
export const volumeHtml = (volumes) => `<div class="volume">${ROWS.map(([kind, label, picture]) => { const v = percent(volumes[kind]); return `<label>${icon(picture)}<span>${label}</span><output>${v}</output><input type="range" min="0" max="100" step="5" value="${v}" style="--v:${v}%" data-volume="${kind}" aria-label="${label}"></label>`; }).join('')}</div>`;

/** Moving a slider while everything is muted means the player wants to hear it, so `unmute` is called first. `redraw` follows once they let go. */
export function wireVolume(sound, unmute = () => sound.setMuted(false), redraw = () => {}) {
  let woken = false;
  document.querySelectorAll('#dialog [data-volume]').forEach((input) => {
    input.oninput = () => { if (sound.muted) { unmute(); woken = true; } input.style.setProperty('--v', `${input.value}%`); input.previousElementSibling.textContent = input.value; sound.setVolume(input.dataset.volume, input.value / 100); };
    input.onchange = () => { if (input.dataset.volume === 'effects') sound.ui('ready'); if (woken) redraw(); }; // the music can already be heard, effects need a sample
  });
}
