import { BUILDINGS, BUILD_MENU, RACES, UNITS } from './config.js';

export const DEFAULT_RACE = 'legion';
export const isRace = (id) => typeof id === 'string' && Object.hasOwn(RACES, id);

/** One side's take on the shared rules: which buildings it has, what they are called and what they train. */
class Race {
  constructor(id) {
    Object.assign(this, RACES[id]); this.id = id;
    this.defs = Object.fromEntries(Object.entries(BUILDINGS).map(([type, def]) => [type, { ...def, ...this.buildings[type] }]));
    this.buildMenu = BUILD_MENU.filter((type) => this.has(type));
  }
  has(type) { return !this.without.includes(type); }
  /** The definition of a building as this race builds it. */
  building(type) { return this.defs[type]; }
  /** Shared texts say Dozer; players read the name of their own worker. */
  inOwnWords(text) { return text.replaceAll('Dozer', UNITS[this.worker].name); }
}

const all = Object.fromEntries(Object.keys(RACES).map((id) => [id, new Race(id)]));
export const raceOf = (id) => all[isRace(id) ? id : DEFAULT_RACE];
