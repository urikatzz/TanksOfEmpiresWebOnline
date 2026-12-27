import { HUNT } from '../core/config.js';

/** What can be played for, as the minutes of a sheep hunt. 0 is an ordinary battle. */
export const GOALS = [0, ...HUNT.minutes];
export const goalName = (minutes) => (minutes ? `Sheep hunt, ${minutes} min` : 'Conquest');
export const goalBlurb = (minutes) => (minutes ? `Kill more sheep than the enemy in ${minutes} minutes. You can still fight, and losing your last HQ loses at once` : 'Destroy the enemy Command HQ');
