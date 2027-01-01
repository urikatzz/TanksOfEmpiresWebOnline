import { hasSheep } from '../core/MapGenerator.js';
import { HUNT } from '../core/config.js';

/** What can be played for, as the minutes of a sheep hunt. 0 is an ordinary battle. */
export const GOALS = [0, ...HUNT.minutes];
export const goalName = (minutes) => (minutes ? `Sheep hunt, ${minutes} min` : 'Conquest');
export const goalBlurb = (minutes) => (minutes ? `Kill more sheep than the enemy in ${minutes} minutes. You can still fight, and losing your last HQ loses at once` : 'Destroy the enemy Command HQ');
/** The same for a battlefield, where there may be no sheep to hunt. */
export const goalNote = (minutes, mapId) => `${goalBlurb(minutes)}${hasSheep(mapId) ? '' : '. There are no sheep here, so no sheep hunt either'}`;
/** Leaves only the goals that a battlefield allows to choose from, given the radio buttons for them. */
export function limitGoals(inputs, mapId) { const sheep = hasSheep(mapId); for (const i of inputs) { i.disabled = !sheep && i.value !== '0'; if (!sheep) i.checked = i.value === '0'; } }
