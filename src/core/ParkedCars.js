import { PAVING, STREET } from './City.js';
import { Rng } from './math.js';

/** Steps between parking places, how many of them are taken, and how far from a crossing they start. */
const BAY = 1.7, TAKEN = 0.42, CORNER = 1.6;
/** From the edge of the road to the middle of a car. */
const KERB = 0.38;

/**
 * Where cars stand along the streets of a city, as {x, z, heading, look}. Like everything else there they come in
 * pairs, turned by 180 degrees. They have a random generator of their own, so they do not change the rest of a map.
 */
export function parkCars(city, seed) {
  const S = city.size, rng = new Rng(seed + 77), cars = [], is = (x, z, kind) => x >= 0 && z >= 0 && x < S && z < S && city.paved(Math.floor(x), Math.floor(z)) === kind;
  const park = (x, z, heading) => { const look = rng.next(); cars.push({ x, z, heading, look }, { x: S - x, z: S - z, heading: heading + Math.PI, look }); };
  // One side of a street that runs along z at `c`: `at` turns (across, along) into a place on the map.
  const line = (c, side, at, heading) => {
    const kerb = c + side * (STREET - KERB), walk = c + side * (STREET + 0.3), paved = (t) => [-CORNER, 0, CORNER].every((d) => is(...at(walk, t + d), PAVING.walk));
    for (let t = rng.range(0.8, 2); t < S - 1; t += BAY) if (paved(t) && is(...at(kerb, t), PAVING.road) && rng.next() < TAKEN) park(...at(kerb + rng.range(-0.04, 0.04), t), heading + (side > 0 ? 0 : Math.PI) + rng.range(-0.05, 0.05));
  };
  // The other half of the streets, and the other side of one through the middle, get the twins.
  for (const [streets, at, heading] of [[city.x, (a, t) => [a, t], 0], [city.z, (a, t) => [t, a], Math.PI / 2]]) for (const c of streets) for (const side of [-1, 1]) if (c < S / 2 || (c === S / 2 && side < 0)) line(c, side, at, heading);
  return cars;
}
