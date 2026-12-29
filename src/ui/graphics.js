/** `handheld` exists only on phones and tablets. There it is the usual best, and the computer's level comes on top. */
const nameOf = (level, levels) => ({ high: levels.includes('handheld') ? 'Ultra' : 'High', handheld: 'High', medium: 'Medium', low: 'Low' })[level];
const note = ({ level, levels, advised, auto }) => `${level === advised ? 'Recommended for this device.' : levels.indexOf(level) < levels.indexOf(advised) ? 'More than recommended for this device. It may run slowly and get warm.' : 'Lighter than this device needs. Saves battery.'} ${auto ? 'The picture gets simpler when the game slows down.' : 'The picture always stays at this quality, even when the game slows down.'}`;

/** Quality buttons and the 60 FPS switch, to put in a dialog. Call wireGraphics once it is open. */
export const graphicsHtml = (settings) => `<fieldset class="graphics"><legend>Graphics quality</legend><div class="opts">${settings.levels.map((l) => `<input type="radio" name="quality" id="quality-${l}" value="${l}" ${l === settings.level ? 'checked' : ''}><label for="quality-${l}">${nameOf(l, settings.levels)}</label>`).join('')}</div>
<label class="switch"><span>Auto 60 FPS</span><input type="checkbox" role="switch" id="auto-fps" ${settings.auto ? 'checked' : ''}></label><p class="note" aria-live="polite">${note(settings)}</p></fieldset>`;

/** Changes show at once, also behind the dialog. */
export function wireGraphics(settings) {
  const root = document.querySelector('#dialog .graphics'), change = (c) => { settings.set(c); root.querySelector('.note').textContent = note(settings); };
  root.querySelectorAll('[name=quality]').forEach((input) => { input.onchange = () => change({ level: input.value }); });
  const auto = root.querySelector('#auto-fps'); auto.onchange = () => change({ auto: auto.checked });
}
