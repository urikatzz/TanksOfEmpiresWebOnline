/**
 * All balance data lives here. Nothing in this file has behaviour, so tuning the
 * game never requires touching the systems that consume it.
 *
 * Distances are in tiles, times in seconds, angles in radians.
 */
export const TICK = 1 / 20;
export const RESOURCES = ['timber', 'steel', 'oil'];
/** The most tank slots Supply Depots can give one player, in every mode. Big tanks take several slots. */
export const POP_LIMIT = 200;
export const MAX_AGE = 4;
export const WONDER_SECONDS = 240;

/** What the workers and scouts are depends on the race. */
export const START = { resources: { timber: 260, steel: 260, oil: 140 }, workers: 5, scouts: 1 };
/** What running over or blowing up a sheep pays. */
export const SHEEP = { oil: 1 };
/** The sheep hunt: how long one may last, when the last call comes, and how soon a flock that is gone turns up again elsewhere. */
export const HUNT = { minutes: [5, 10, 15], warning: 60, restock: 20 };

export const HARVEST = { capacity: 16, rate: 1.55, reach: 0.95 };
export const REPAIR = { hpPerSecond: 22, steelPerHp: 0.12 };

export const AGES = [
  null,
  { name: 'Trench Age', numeral: 'I' },
  {
    name: 'Blitz Age', numeral: 'II', time: 42, cost: { timber: 320, steel: 260, oil: 0 }, requires: 'factory',
  },
  {
    name: 'Atomic Age', numeral: 'III', time: 58, cost: { timber: 450, steel: 600, oil: 300 }, requires: 'heavyworks',
  },
  {
    name: 'Fusion Age', numeral: 'IV', time: 75, cost: { timber: 700, steel: 1000, oil: 750 }, requires: 'armory',
  },
];

/** Every age makes the whole fleet tougher, like line upgrades in a classic RTS. */
export const AGE_BONUS = { hp: 0.1, damage: 0.08 };

/** Promotion thresholds in kills; each rank adds damage and slow self-repair. */
export const RANKS = { kills: [3, 7, 13], damage: 0.1, regen: 0.8 };

/**
 * `bonus` scales damage by the target's armour class, and is also the list of what a gun can aim at:
 * a class that is missing cannot be hit at all. Only guns with an `air` entry reach flying tanks.
 */
const shell = (o) => ({ kind: 'shell', speed: 24, splash: 0, minRange: 0, ...o });
/** Follows its target like a shell, but slowly, and bursts on whatever stands next to it as well. */
const rocket = (o) => ({ kind: 'rocket', speed: 9, splash: 0.8, minRange: 0, ...o });

/**
 * Optional traits, all read by the systems and never by name of the unit:
 *   momentum {damage, dodge}  at full speed deals this much more damage and takes this much less
 *   tactic                    how it fights a target in range, see core/orders/tactics.js
 *   trail                     fire it leaves behind while it has a target, see FireSystem
 *   mends {radius, hps}       repairs friendly ground units around it
 *   haul                      share of a normal load that this worker carries
 * and on a weapon, snare {slow, time}: whatever it hits loses this share of its speed for a while.
 */
export const UNITS = {
  dozer: {
    name: 'Dozer', role: 'Builds, harvests and repairs',
    cost: { timber: 0, steel: 50, oil: 0 }, time: 11, pop: 1, hp: 100, armor: 'light',
    speed: 2.5, turn: 4.2, radius: 0.46, sight: 7, age: 1, from: 'hq', worker: true, turreted: false,
  },
  /** The Reapers' worker. Speed makes up for the small bed, so both races earn about the same. */
  scrapper: {
    name: 'Scrapper', role: 'Builds, harvests and repairs. Quick but fragile, and carries less than a Dozer',
    cost: { timber: 0, steel: 50, oil: 0 }, time: 11, pop: 1, hp: 75, armor: 'light',
    speed: 3.4, turn: 4.8, radius: 0.46, sight: 7.5, age: 1, from: 'hq', worker: true, haul: 0.75, turreted: false,
  },
  scout: {
    name: 'Scout Tank', role: 'Fast raider. Runs down artillery and Hunters, and shoots at aircraft',
    cost: { timber: 0, steel: 60, oil: 15 }, time: 11, pop: 1, hp: 125, armor: 'light',
    speed: 4.1, turn: 4.6, radius: 0.44, sight: 10, age: 1, from: 'factory', turreted: true,
    weapon: shell({ damage: 8, reload: 0.62, range: 4.6, speed: 30, bonus: { light: 1.35, medium: 0.8, heavy: 0.4, structure: 0.25, air: 1.1 } }),
  },
  battle: {
    name: 'Battle Tank', role: 'The backbone. Solid against everything',
    cost: { timber: 0, steel: 90, oil: 35 }, time: 16, pop: 2, hp: 240, armor: 'medium',
    speed: 2.7, turn: 2.9, radius: 0.58, sight: 8.5, age: 1, from: 'factory', turreted: true,
    weapon: shell({ damage: 24, reload: 1.55, range: 5.6, bonus: { light: 1.15, medium: 1, heavy: 0.75, structure: 0.42 } }),
  },
  flame: {
    name: 'Flame Tank', role: 'Melts buildings and swarms up close',
    cost: { timber: 0, steel: 85, oil: 70 }, time: 17, pop: 2, hp: 290, armor: 'medium',
    speed: 3.0, turn: 3.2, radius: 0.58, sight: 7.5, age: 2, from: 'heavyworks', turreted: true,
    weapon: { kind: 'flame', damage: 5, reload: 0.2, range: 2.7, minRange: 0, splash: 0.9, speed: 0, bonus: { light: 1.4, medium: 0.8, heavy: 0.45, structure: 1.7 } },
  },
  hunter: {
    name: 'Hunter', role: 'Long-range tank killer. Weak when rushed',
    cost: { timber: 0, steel: 110, oil: 60 }, time: 19, pop: 2, hp: 180, armor: 'medium',
    speed: 2.4, turn: 2.6, radius: 0.6, sight: 9.5, age: 2, from: 'heavyworks', turreted: false,
    weapon: shell({ damage: 50, reload: 2.7, range: 8.2, speed: 34, bonus: { light: 0.55, medium: 1.1, heavy: 1.75, structure: 0.35 } }),
  },
  /** The guns reach a little further than any aircraft can shoot. On the ground they only sting, so it needs an escort. */
  flaktank: {
    name: 'Flak Tank', role: 'Shoots down flying tanks, bombers and transports. Barely scratches anything on the ground',
    cost: { timber: 0, steel: 100, oil: 45 }, time: 17, pop: 2, hp: 230, armor: 'medium',
    speed: 2.9, turn: 3.0, radius: 0.58, sight: 10, age: 2, from: 'heavyworks', turreted: true,
    weapon: shell({ damage: 9, reload: 0.6, range: 7.8, speed: 32, splash: 0.9, barrels: 2, bonus: { light: 0.35, medium: 0.25, heavy: 0.12, structure: 0.1, air: 1.5 } }),
  },
  heavy: {
    name: 'Heavy Tank', role: 'Thick armour that holds the line',
    cost: { timber: 0, steel: 190, oil: 100 }, time: 27, pop: 3, hp: 620, armor: 'heavy',
    speed: 1.85, turn: 1.9, radius: 0.74, sight: 8.5, age: 3, from: 'heavyworks', turreted: true,
    weapon: shell({ damage: 46, reload: 2.1, range: 6.1, splash: 0.5, bonus: { light: 1, medium: 1.15, heavy: 0.85, structure: 0.55 } }),
  },
  artillery: {
    name: 'Artillery', role: 'Shells buildings from far outside their reach',
    cost: { timber: 0, steel: 160, oil: 120 }, time: 28, pop: 3, hp: 130, armor: 'light',
    speed: 1.9, turn: 1.9, radius: 0.68, sight: 9, age: 3, from: 'heavyworks', turreted: false,
    weapon: { kind: 'arc', damage: 78, reload: 5, range: 13.5, minRange: 4, splash: 1.7, speed: 11, bonus: { light: 0.8, medium: 0.6, heavy: 0.55, structure: 2.1 } },
  },
  tesla: {
    name: 'Tesla Tank', role: 'Hovering coil. Lightning jumps between targets',
    cost: { timber: 0, steel: 180, oil: 210 }, time: 30, pop: 3, hp: 430, armor: 'medium',
    speed: 3.0, turn: 3.4, radius: 0.66, sight: 9, age: 4, from: 'lab', turreted: true, hover: true,
    weapon: { kind: 'tesla', damage: 52, reload: 1.8, range: 6.2, minRange: 0, splash: 0, chain: 3, speed: 0, bonus: { light: 1.2, medium: 1.1, heavy: 1, structure: 0.5, air: 1.1 } },
  },
  titan: {
    name: 'Titan', role: 'A landship. Twin guns, terrible manners',
    cost: { timber: 0, steel: 500, oil: 340 }, time: 52, pop: 6, hp: 1650, armor: 'heavy',
    speed: 1.4, turn: 1.2, radius: 1.05, sight: 9.5, age: 4, from: 'lab', turreted: true,
    weapon: shell({ damage: 130, reload: 2.5, range: 7.2, splash: 1, barrels: 2, bonus: { light: 0.9, medium: 1, heavy: 1.1, structure: 0.9 } }),
  },
  // Flying tanks cross water, rocks and buildings in a straight line.
  hornet: {
    name: 'Hornet', role: 'Light flying tank. Raids workers and artillery, crosses any terrain',
    cost: { timber: 0, steel: 100, oil: 80 }, time: 20, pop: 2, hp: 160, armor: 'air',
    speed: 4.4, turn: 4.2, radius: 0.78, sight: 10, age: 2, from: 'airfield', turreted: true, fly: true,
    weapon: shell({ damage: 13, reload: 0.8, range: 4.8, speed: 30, bonus: { light: 1.4, medium: 0.8, heavy: 0.45, structure: 0.35 } }),
  },
  skybreaker: {
    name: 'Skybreaker', role: 'Heavy flying tank. Flattens buildings from above',
    cost: { timber: 0, steel: 220, oil: 210 }, time: 34, pop: 4, hp: 520, armor: 'air',
    speed: 2.6, turn: 2.2, radius: 1.1, sight: 9.5, age: 3, from: 'airfield', turreted: true, fly: true,
    weapon: shell({ damage: 38, reload: 2.6, range: 4.6, splash: 1.1, barrels: 2, bonus: { light: 0.9, medium: 0.9, heavy: 0.85, structure: 1.6 } }),
  },
  // Road Reapers: quick and thin-skinned, and only dangerous while they keep moving.
  dirtbike: {
    name: 'Dirt Bike', role: 'Very fast and cheap. Hunts workers and artillery, hits harder at speed',
    cost: { timber: 0, steel: 45, oil: 10 }, time: 9, pop: 1, hp: 74, armor: 'light',
    speed: 5.2, turn: 5.6, radius: 0.36, sight: 10, age: 1, from: 'factory', turreted: true, tactic: 'circle', momentum: { damage: 0.4, dodge: 0.2 },
    weapon: shell({ damage: 4.7, reload: 0.5, range: 4.4, speed: 30, bonus: { light: 1.4, medium: 0.75, heavy: 0.35, structure: 0.25 } }),
  },
  sidecar: {
    name: 'Sidecar', role: 'The main fighter. Its gunner fires all round while driving, also at aircraft',
    cost: { timber: 0, steel: 80, oil: 28 }, time: 14, pop: 2, hp: 160, armor: 'light',
    speed: 4.0, turn: 4.2, radius: 0.5, sight: 8.5, age: 1, from: 'factory', turreted: true, tactic: 'circle', momentum: { damage: 0.4, dodge: 0.2 },
    weapon: shell({ damage: 7.2, reload: 0.55, range: 5.2, speed: 30, bonus: { light: 1.15, medium: 1, heavy: 0.65, structure: 0.42, air: 1.1 } }),
  },
  torch: {
    name: 'Torch Bike', role: 'Sprays fire and leaves a burning trail. Melts swarms and buildings',
    cost: { timber: 0, steel: 80, oil: 55 }, time: 16, pop: 2, hp: 165, armor: 'light',
    speed: 4.6, turn: 5.0, radius: 0.42, sight: 7.5, age: 2, from: 'heavyworks', turreted: true, tactic: 'circle', momentum: { damage: 0.3, dodge: 0.2 },
    trail: { every: 0.8, radius: 0.75, life: 3.5, dps: 9, bonus: { light: 1.3, medium: 0.9, heavy: 0.6, structure: 1.2 } },
    weapon: { kind: 'flame', damage: 4, reload: 0.2, range: 2.6, minRange: 0, splash: 0.7, speed: 0, bonus: { light: 1.4, medium: 0.8, heavy: 0.45, structure: 1.6 } },
  },
  trike: {
    name: 'Harpoon Trike', role: 'Tank killer. Its harpoon halves the speed of whatever it hits',
    cost: { timber: 0, steel: 108, oil: 55 }, time: 18, pop: 2, hp: 185, armor: 'medium',
    speed: 3.6, turn: 3.6, radius: 0.54, sight: 9.5, age: 2, from: 'heavyworks', turreted: true, tactic: 'circle', momentum: { damage: 0.25, dodge: 0.2 },
    weapon: shell({ damage: 36, reload: 2.5, range: 7, speed: 26, snare: { slow: 0.5, time: 3 }, bonus: { light: 0.55, medium: 1.05, heavy: 1.75, structure: 0.35 } }),
  },
  /** The Reapers' answer to the Flak Tank: weaker guns that make up for it at speed. */
  flakbike: {
    name: 'Flak Bike', role: 'Shoots down flying tanks and bombers while riding rings below them. Barely scratches anything on the ground',
    cost: { timber: 0, steel: 90, oil: 40 }, time: 16, pop: 2, hp: 165, armor: 'light',
    speed: 4.1, turn: 4.2, radius: 0.54, sight: 10, age: 2, from: 'heavyworks', turreted: true, tactic: 'circle', momentum: { damage: 0.3, dodge: 0.2 },
    weapon: shell({ damage: 7, reload: 0.6, range: 7.2, speed: 32, splash: 0.9, barrels: 2, bonus: { light: 0.35, medium: 0.25, heavy: 0.12, structure: 0.1, air: 1.5 } }),
  },
  quad: {
    name: 'Rocket Quad', role: 'Fires a salvo at buildings, then drives off to reload',
    cost: { timber: 0, steel: 150, oil: 110 }, time: 26, pop: 3, hp: 220, armor: 'medium',
    speed: 3.6, turn: 3.6, radius: 0.6, sight: 11, age: 3, from: 'heavyworks', turreted: true, tactic: 'raid',
    weapon: { kind: 'arc', damage: 24, reload: 4.6, range: 8.5, minRange: 2, splash: 1.1, speed: 14, barrels: 4, bonus: { light: 0.9, medium: 0.7, heavy: 0.6, structure: 2 } },
  },
  warrig: {
    name: 'War Rig', role: 'Giant armoured buggy with twin heavy guns. Repairs everything that rides beside it',
    cost: { timber: 0, steel: 460, oil: 310 }, time: 46, pop: 6, hp: 1300, armor: 'heavy',
    speed: 2.2, turn: 1.6, radius: 1.0, sight: 9.5, age: 4, from: 'lab', turreted: true, mends: { radius: 5.5, hps: 6 },
    weapon: shell({ damage: 50, reload: 1.7, range: 7, splash: 0.8, barrels: 2, bonus: { light: 1, medium: 1, heavy: 1.05, structure: 0.8 } }),
  },
  /** Jumps together with the bike. Only ever arrives by parachute, see CALLS. */
  trooper: {
    name: 'Paratrooper', role: 'Parachutes in on a motorbike with a rocket launcher. Every rocket hurts, but the next one takes a while. Easy to kill',
    cost: { timber: 0, steel: 40, oil: 10 }, time: 0, pop: 1, hp: 110, armor: 'light',
    speed: 4.4, turn: 5, radius: 0.4, sight: 8, age: 3, from: 'jumptower', turreted: true, tactic: 'circle', momentum: { damage: 0.25, dodge: 0.2 },
    weapon: rocket({ damage: 34, reload: 4, range: 5.8, bonus: { light: 0.8, medium: 1.1, heavy: 1.35, structure: 1.1 } }),
  },
};

export const BUILDINGS = {
  hq: {
    name: 'Command HQ', role: 'Trains Dozers and advances the age. A side with none left loses the war',
    size: 5, hp: 9000, cost: { timber: 600, steel: 450, oil: 0 }, time: 80, age: 2, pop: 12, sight: 11, dropoff: true, trains: ['dozer'],
    weapon: shell({ damage: 26, reload: 0.9, range: 8.5, speed: 28, bonus: { light: 1.1, medium: 1, heavy: 0.8, structure: 0.5, air: 0.8 } }),
  },
  depot: { name: 'Supply Depot', role: 'Raises the tank limit by 10', size: 2, hp: 700, cost: { timber: 55, steel: 0, oil: 0 }, time: 13, age: 1, pop: 10, sight: 5 },
  yard: {
    name: 'Salvage Yard', role: 'Drop-off point for Dozers. Also recycles a trickle of steel', income: { steel: 0.25 },
    size: 3, hp: 1000, cost: { timber: 90, steel: 0, oil: 0 }, time: 14, age: 1, sight: 6, dropoff: true, techs: ['claws1', 'claws2', 'claws3', 'hoppers', 'drills'],
  },
  derrick: { name: 'Oil Derrick', role: 'Pumps oil for ever. Must stand on an oil seep', size: 2, hp: 750, cost: { timber: 90, steel: 40, oil: 0 }, time: 15, age: 1, sight: 5, onVent: true, income: { oil: 2.3 } },
  factory: { name: 'Tank Factory', role: 'Builds Scouts and Battle Tanks', size: 4, hp: 1900, cost: { timber: 150, steel: 60, oil: 0 }, time: 25, age: 1, sight: 7, trains: ['scout', 'battle'] },
  tower: {
    name: 'Gun Tower', role: 'Guards a position with a rapid cannon',
    size: 2, hp: 1250, cost: { timber: 70, steel: 110, oil: 0 }, time: 20, age: 2, sight: 10,
    weapon: shell({ damage: 26, reload: 1.05, range: 8.6, speed: 30, bonus: { light: 1.15, medium: 1, heavy: 0.8, structure: 0.5, air: 0.7 } }),
  },
  flak: {
    name: 'Flak Tower', role: 'Shreds anything that flies, bombers and transports from far off. Cannot aim at the ground',
    size: 2, hp: 1100, cost: { timber: 80, steel: 90, oil: 0 }, time: 18, age: 2, sight: 11,
    weapon: shell({ damage: 17, reload: 0.8, range: 10, high: 18, speed: 32, splash: 1.2, barrels: 2, bonus: { air: 1.4 } }),
  },
  heavyworks: { name: 'Heavy Works', role: 'Builds Flame Tanks, Hunters, Flak Tanks, Heavies and Artillery', size: 4, hp: 2300, cost: { timber: 220, steel: 160, oil: 0 }, time: 34, age: 2, sight: 7, trains: ['flame', 'hunter', 'flaktank', 'heavy', 'artillery'] },
  airfield: { name: 'Airfield', role: 'Builds flying tanks: Hornets and Skybreakers', size: 4, hp: 1700, cost: { timber: 200, steel: 170, oil: 60 }, time: 32, age: 2, sight: 8, trains: ['hornet', 'skybreaker'] },
  armory: { name: 'Armory', role: 'Researches guns, armour and engines', size: 3, hp: 1400, cost: { timber: 180, steel: 110, oil: 0 }, time: 26, age: 2, sight: 6, techs: ['shells1', 'shells2', 'shells3', 'plating1', 'plating2', 'plating3', 'engines', 'optics', 'crews'] },
  arctower: {
    name: 'Arc Tower', role: 'Lightning that jumps between attackers',
    size: 2, hp: 1700, cost: { timber: 80, steel: 220, oil: 120 }, time: 28, age: 3, sight: 10,
    weapon: { kind: 'tesla', damage: 62, reload: 1.9, range: 8, minRange: 0, splash: 0, chain: 4, speed: 0, bonus: { light: 1.1, medium: 1.1, heavy: 1.1, structure: 0.5, air: 1.1 } },
  },
  lab: { name: 'Titan Forge', role: 'Builds Tesla Tanks and Titans', size: 4, hp: 2800, cost: { timber: 280, steel: 450, oil: 200 }, time: 42, age: 4, sight: 8, trains: ['tesla', 'titan'] },
  wonder: { name: 'The Colossus', role: `Hold it for ${WONDER_SECONDS / 60} minutes to win the war`, size: 5, hp: 6500, cost: { timber: 1200, steel: 1500, oil: 1000 }, time: 120, age: 4, sight: 10 },
  bomber: { name: 'Bomber Command', role: 'Calls in three heavy bombers that flatten a strip of ground. Refills after every strike', size: 4, hp: 1800, cost: { timber: 220, steel: 280, oil: 180 }, time: 38, age: 3, sight: 8, call: 'airstrike', limit: 1 },
  jumptower: { name: 'Jump Tower', role: 'Drops eight Paratroopers on motorbikes anywhere you have been. Refills after every jump', size: 3, hp: 1500, cost: { timber: 220, steel: 220, oil: 140 }, time: 34, age: 3, sight: 10, call: 'paradrop', limit: 1 },
};

/**
 * What a building with a `call` can send for, once it has filled up for `charge` seconds. Each of the `planes`
 * lets go of `each` bombs (`weapon`) or riders (`unit`) along `length` tiles. `delay` is how long the first
 * plane needs to get there, `fall` how long things are in the air, `gap` the room between planes and `lag` how
 * far the outer ones trail, in seconds. `carry` is how many tiles things still travel forward while they fall.
 * `hp` is what one plane can take, `sight` what the crews see around the target, and `cost` is paid per call.
 */
export const CALLS = {
  airstrike: {
    name: 'Air Strike', text: 'Three bombers carpet a strip of ground, flying in from Bomber Command. Friends and aircraft are safe. Anything that can hit aircraft can shoot the bombers down, Flak Towers best of all.', icon: 'bomb', aim: 'where the bombs should fall',
    cost: { timber: 0, steel: 100, oil: 150 }, plane: 'Bomber', hp: 90, carry: 8,
    charge: 150, delay: 4.2, speed: 13, planes: 3, each: 8, length: 16, gap: 2.8, lag: 0.3, fall: 1.1, scatter: 0.8, sight: 10,
    weapon: { kind: 'bomb', damage: 95, splash: 2.3, bonus: { light: 1, medium: 1, heavy: 0.85, structure: 1.35 } },
  },
  paradrop: {
    name: 'Paradrop', text: 'Eight Paratroopers jump with their motorbikes over any ground you have explored. They count towards the tank limit. If the plane is shot down, whoever is still on board is lost.', icon: 'chute', aim: 'where they should land',
    cost: { timber: 0, steel: 120, oil: 40 }, plane: 'Transport', hp: 240, carry: 4.5,
    charge: 120, delay: 4, speed: 10, planes: 1, each: 8, length: 9, gap: 0, lag: 0, fall: 3.6, scatter: 2.4, sight: 9, unit: 'trooper',
  },
};

export const BUILD_MENU = ['depot', 'yard', 'derrick', 'factory', 'tower', 'heavyworks', 'armory', 'arctower', 'lab', 'hq', 'wonder', 'flak', 'airfield', 'bomber', 'jumptower'];

/** A bike's burst of speed, once researched: `boost` is the extra share of its top speed. */
export const NITRO = { boost: 0.5, time: 4, reload: 20 };

/** `effect` keys are read by Player.recomputeModifiers. Which building offers what is up to the race. */
export const TECHS = {
  shells1: { name: 'Hardened Shells', desc: '+15% gun damage', cost: { timber: 0, steel: 150, oil: 80 }, time: 28, age: 2, icon: 'shell', effect: { damage: 0.15 } },
  shells2: { name: 'Tungsten Core', desc: '+15% gun damage', cost: { timber: 0, steel: 300, oil: 180 }, time: 36, age: 3, needs: 'shells1', icon: 'shell', effect: { damage: 0.15 } },
  shells3: { name: 'Plasma Rounds', desc: '+20% gun damage', cost: { timber: 0, steel: 500, oil: 350 }, time: 45, age: 4, needs: 'shells2', icon: 'shell', effect: { damage: 0.2 } },
  plating1: { name: 'Bolted Plates', desc: 'Tanks take 10% less damage', cost: { timber: 80, steel: 170, oil: 0 }, time: 28, age: 2, icon: 'plate', effect: { armor: 0.1 } },
  plating2: { name: 'Sloped Armour', desc: 'Tanks take 10% less damage', cost: { timber: 120, steel: 340, oil: 80 }, time: 36, age: 3, needs: 'plating1', icon: 'plate', effect: { armor: 0.1 } },
  plating3: { name: 'Reactive Armour', desc: 'Tanks take 12% less damage', cost: { timber: 160, steel: 560, oil: 200 }, time: 45, age: 4, needs: 'plating2', icon: 'plate', effect: { armor: 0.12 } },
  engines: { name: 'Turbo Diesels', desc: 'Tanks and Dozers move 12% faster', cost: { timber: 0, steel: 160, oil: 160 }, time: 32, age: 2, icon: 'engine', effect: { speed: 0.12 } },
  optics: { name: 'Rangefinders', desc: '+0.8 range and +1.5 sight', cost: { timber: 120, steel: 200, oil: 160 }, time: 36, age: 3, icon: 'optics', effect: { range: 0.8, sight: 1.5 } },
  crews: { name: 'Field Mechanics', desc: 'Tanks slowly repair out of combat', cost: { timber: 120, steel: 180, oil: 80 }, time: 32, age: 2, icon: 'wrench', effect: { regen: 2.2 } },
  claws1: { name: 'Steel Claws', desc: 'Dozers harvest 20% faster', cost: { timber: 100, steel: 40, oil: 0 }, time: 22, age: 1, icon: 'claw', effect: { harvest: 0.2 } },
  claws2: { name: 'Hydraulic Claws', desc: 'Dozers harvest 20% faster', cost: { timber: 180, steel: 120, oil: 0 }, time: 30, age: 2, needs: 'claws1', icon: 'claw', effect: { harvest: 0.2 } },
  claws3: { name: 'Plasma Cutters', desc: 'Dozers harvest 25% faster', cost: { timber: 280, steel: 240, oil: 120 }, time: 38, age: 3, needs: 'claws2', icon: 'claw', effect: { harvest: 0.25 } },
  hoppers: { name: 'Deep Hoppers', desc: 'Dozers carry 50% more', cost: { timber: 150, steel: 80, oil: 0 }, time: 26, age: 2, icon: 'hopper', effect: { capacity: 0.5 } },
  drills: { name: 'Deep Drilling', desc: 'Derricks pump 35% more oil', cost: { timber: 180, steel: 180, oil: 0 }, time: 30, age: 2, icon: 'drill', effect: { oil: 0.35 } },
  // Only the Reapers research these. Most of them help only some units, so they cost less than the Legion's.
  throttle1: { name: 'Full Throttle', desc: 'Bikes deal 30% more damage at full speed', cost: { timber: 0, steel: 150, oil: 80 }, time: 28, age: 2, icon: 'engine', effect: { rush: 0.3 } },
  throttle2: { name: 'Open Pipes', desc: 'Bikes deal another 30% more damage at full speed', cost: { timber: 0, steel: 300, oil: 180 }, time: 36, age: 3, needs: 'throttle1', icon: 'engine', effect: { rush: 0.3 } },
  throttle3: { name: 'No Brakes', desc: 'Bikes deal another 35% more damage at full speed', cost: { timber: 0, steel: 500, oil: 350 }, time: 45, age: 4, needs: 'throttle2', icon: 'engine', effect: { rush: 0.35 } },
  riders1: { name: 'Loose Riders', desc: 'Bikes take 14% less damage at full speed', cost: { timber: 50, steel: 120, oil: 30 }, time: 28, age: 2, icon: 'plate', effect: { dodge: 0.14 } },
  riders2: { name: 'Ghost Riders', desc: 'Bikes take another 14% less damage at full speed', cost: { timber: 80, steel: 260, oil: 90 }, time: 36, age: 3, needs: 'riders1', icon: 'plate', effect: { dodge: 0.14 } },
  nitro: { name: 'Nitro Bottles', desc: 'Bikes get a Nitro button: 50% faster for 4 seconds, ready again after 20', cost: { timber: 0, steel: 100, oil: 110 }, time: 32, age: 2, icon: 'nitro', effect: { nitro: 1 } },
  trophies: { name: 'Blood and Chrome', desc: 'A kill repairs the bike that made it by a quarter', cost: { timber: 80, steel: 110, oil: 40 }, time: 30, age: 2, icon: 'skull', effect: { trophy: 0.25 } },
  barbs: { name: 'Barbed Harpoons', desc: 'Harpoons slow by 60% instead of 50% and hold 2 seconds longer', cost: { timber: 0, steel: 150, oil: 100 }, time: 32, age: 3, icon: 'hook', effect: { grip: 0.1, hold: 2 } },
  napalm: { name: 'Sticky Napalm', desc: 'Fire trails burn 60% longer and 30% hotter', cost: { timber: 0, steel: 130, oil: 150 }, time: 34, age: 3, icon: 'flame', effect: { burnTime: 0.6, burnHeat: 0.3 } },
  racks: { name: 'Fat Racks', desc: 'Rocket Quads fire six rockets instead of four', cost: { timber: 0, steel: 240, oil: 150 }, time: 38, age: 3, icon: 'rocket', effect: { rockets: 2 } },
  cages: { name: 'Welded Cages', desc: 'Scrappers, Rocket Quads and War Rigs take 20% less damage', cost: { timber: 100, steel: 260, oil: 60 }, time: 36, age: 3, icon: 'cage', effect: { cage: 0.2 } },
  workshop: { name: 'Rolling Workshop', desc: 'War Rigs repair twice as fast, and 2 tiles further out', cost: { timber: 120, steel: 280, oil: 180 }, time: 42, age: 4, icon: 'wrench', effect: { mend: 1, reach: 2 } },
  strip1: { name: 'Strip Crews', desc: 'Kills pay 35% of the steel price instead of 25%', cost: { timber: 90, steel: 40, oil: 0 }, time: 26, age: 2, icon: 'scrap', effect: { salvage: 0.1 } },
  strip2: { name: 'Nothing Wasted', desc: 'Kills pay 50% of the steel price instead of 35%', cost: { timber: 160, steel: 120, oil: 60 }, time: 34, age: 3, needs: 'strip1', icon: 'scrap', effect: { salvage: 0.15 } },
};

/**
 * What sets the sides apart. Everything not mentioned here is shared, such as prices and most buildings.
 * `buildings` replaces parts of a BUILDINGS entry, `without` lists what this race can never build, and `salvage`
 * is the share of a destroyed enemy's steel price that goes to whoever destroyed it. Read it through core/Race.js.
 */
export const RACES = {
  legion: {
    name: 'Iron Legion', blurb: 'Balanced tanks with thick armour, artillery and aircraft', worker: 'dozer', scout: 'scout', salvage: 0, without: ['jumptower'], buildings: {},
    unlocks: [null, '', 'Heavy Works, Armory, Airfield, Gun Tower, Flak Tower, Flame Tank, Hunter, Flak Tank, Hornet', 'Heavy Tank, Artillery, Skybreaker, Arc Tower, Bomber Command', 'Titan Forge, Tesla Tank, Titan, The Colossus'],
  },
  reapers: {
    name: 'Road Reapers', blurb: 'Fast, fragile bikers. Hit harder at speed and strip steel from every kill', worker: 'scrapper', scout: 'dirtbike', salvage: 0.25, without: ['airfield', 'bomber'], raids: true,
    buildings: {
      hq: { role: 'Trains Scrappers and advances the age. A side with none left loses the war', trains: ['scrapper'] },
      yard: { role: 'Drop-off point for Scrappers. Also recycles a trickle of steel', techs: ['claws1', 'claws2', 'claws3', 'hoppers', 'drills', 'strip1', 'strip2'] },
      armory: { role: 'Researches speed, nitro, fire and harpoons', techs: ['throttle1', 'throttle2', 'throttle3', 'riders1', 'riders2', 'nitro', 'trophies', 'barbs', 'napalm', 'racks', 'cages', 'workshop'] },
      factory: { name: 'Chop Shop', role: 'Builds Dirt Bikes and Sidecars', trains: ['dirtbike', 'sidecar'] },
      heavyworks: { name: 'Burnout Yard', role: 'Builds Torch Bikes, Harpoon Trikes, Flak Bikes and Rocket Quads', trains: ['torch', 'trike', 'flakbike', 'quad'] },
      lab: { name: 'Rig Foundry', role: 'Builds War Rigs', trains: ['warrig'] },
    },
    unlocks: [null, '', 'Burnout Yard, Armory, Gun Tower, Flak Tower, Torch Bike, Harpoon Trike, Flak Bike', 'Rocket Quad, Arc Tower, Jump Tower', 'Rig Foundry, War Rig, The Colossus'],
  },
};

/**
 * What stands in a city. It belongs to nobody, blocks the way like any building and is only shot at when somebody is
 * told to, or hit by what was meant for others. `blast` goes off when it is destroyed and hurts everyone around.
 */
export const CITY = {
  house: { name: 'House', role: 'A family home with a garden', size: 3, hp: 420 },
  terrace: { name: 'Town house', role: 'Narrow, and two floors high', size: 2, hp: 340 },
  shop: { name: 'Shop', role: 'Closed until further notice', size: 3, hp: 480 },
  flats: { name: 'Apartment block', role: 'Homes for two dozen families', size: 4, hp: 1300 },
  office: { name: 'Office block', role: 'Everybody has gone home early', size: 4, hp: 1700 },
  tower: { name: 'Skyscraper', role: 'The tallest thing in town', size: 4, hp: 2600 },
  warehouse: { name: 'Warehouse', role: 'Crates, mostly', size: 4, hp: 1000 },
  station: { name: 'Petrol station', role: 'Blows up when it is destroyed. Keep your distance', size: 4, hp: 380, blast: { radius: 4.5, damage: 190 } },
  watertower: { name: 'Water tower', role: 'Keeps the pressure up', size: 2, hp: 360 },
  bank: { name: 'Bank', role: 'The vault is empty', size: 4, hp: 2000 },
  church: { name: 'Church', role: 'The bell still rings', size: 4, hp: 1500 },
  school: { name: 'School', role: 'No lessons today', size: 5, hp: 1500 },
  hospital: { name: 'Hospital', role: 'Evacuated long ago', size: 5, hp: 2200 },
  townhall: { name: 'Town hall', role: 'The clock is always right', size: 5, hp: 2600 },
  highrise: { name: 'High-rise', role: 'You can see both bases from the top', size: 5, hp: 4200 },
  towerblock: { name: 'Tower block', role: 'The lift is out of order', size: 4, hp: 2200 },
  hotel: { name: 'Grand hotel', role: 'Vacancies on every floor', size: 5, hp: 3000 },
  mall: { name: 'Shopping centre', role: 'Everything must go', size: 6, hp: 2800 },
  stadium: { name: 'Stadium', role: 'Today\'s match has been called off', size: 8, hp: 4800 },
  factory: { name: 'Factory', role: 'The night shift never turned up', size: 6, hp: 2400 },
  carpark: { name: 'Car park', role: 'Four floors, and the first hour is free', size: 5, hp: 2000 },
  cinema: { name: 'Cinema', role: 'Now showing: war films only', size: 4, hp: 1300 },
  villa: { name: 'Villa', role: 'With a pool, and a view of the tanks', size: 4, hp: 720 },
  firehouse: { name: 'Fire station', role: 'They have a long day ahead', size: 4, hp: 1200 },
  monument: { name: 'Monument', role: 'A fountain, and a tank on a pedestal', size: 4, hp: 1600 },
};

/** A parked car in a city. It is on no side either, but in nobody's way: whatever drives into it flattens it. */
export const CAR = { name: 'Car', role: 'Parked, and not insured against tanks', armor: 'light', radius: 0.38, hp: 30 };

/** `regrow`: gains `rate` a second whenever it is not full. Once mined out it has to reach `ripe` before anybody can work it again. */
export const NODES = {
  tree: { resource: 'timber', amount: 70, workers: 2, name: 'Timber' },
  ore: { resource: 'steel', amount: 420, workers: 3, name: 'Iron ore', regrow: { rate: 0.25, ripe: 50 } },
  vent: { resource: 'oil', amount: Infinity, workers: 0, name: 'Oil seep' },
};

/**
 * Bot tuning. The bot plays through the same command API as the human; only Brutal
 * gets an economic edge, and the menu says so. `hunters` is the share of the tanks sent after sheep in a sheep hunt.
 */
export const DIFFICULTY = {
  easy: { name: 'Recruit', blurb: 'Builds slowly and sends small raids. Start here', think: 2.2, dozers: [0, 9, 13, 16, 18], income: 0.8, probes: true, firstWave: 560, waveSize: 5, waveGrowth: 2.5, factories: 1, airfields: 0, wells: [0, 1, 2, 3, 4], ageDelay: 1.5, techs: false, hunters: 0.3 },
  normal: { name: 'Officer', blurb: 'A steady opponent that expands and counters you', think: 1.1, dozers: [0, 14, 20, 25, 28], income: 1, firstWave: 350, waveSize: 7, waveGrowth: 4, factories: 2, airfields: 1, wells: [0, 1, 3, 4, 6], ageDelay: 1.1, techs: true, hunters: 0.5 },
  hard: { name: 'General', blurb: 'Out-builds you, then arrives all at once', think: 0.55, dozers: [0, 17, 27, 34, 38], income: 1, firstWave: 400, waveSize: 28, waveGrowth: 9, factories: 3, airfields: 1, wells: [0, 1, 3, 5, 7], staging: true, ageDelay: 1, techs: true, hunters: 0.6 },
  brutal: { name: 'Warlord', blurb: 'The General, with 30% extra income', think: 0.4, dozers: [0, 20, 28, 34, 38], income: 1.3, firstWave: 300, waveSize: 20, waveGrowth: 11, factories: 4, airfields: 2, wells: [0, 1, 4, 6, 8], staging: true, ageDelay: 0.9, techs: true, hunters: 0.7 },
};
