/**
 * Which animals live in each biome. They are scenery like the weather: no id, no health, no pay, and
 * the battle never learns about them.
 *
 * `land` is the area for each herd, `herd` how many keep together, `wary` and `flee` how close a machine
 * may come before they look up and before they run. `hop` is how high they leap while running, `horned`
 * the share with antlers or horns, and `woods` keeps a herd near trees.
 */
export const FAUNA = {
  meadow: { grazers: { model: 'deer', land: 2600, herd: [4, 6], wary: 7.5, flee: 4.8, run: 5.4, walk: 0.5, hop: 0.1, horned: 0.3, woods: true }, birds: 'crows' },
  desert: { grazers: { model: 'gazelle', land: 2600, herd: [5, 8], wary: 8.5, flee: 5.2, run: 6, walk: 0.55, hop: 0.24, horned: 0.8, woods: false }, birds: 'vultures' },
  snow: { grazers: { model: 'reindeer', land: 2800, herd: [6, 9], wary: 7, flee: 4.4, run: 4.8, walk: 0.45, hop: 0.07, horned: 0.85, woods: false }, birds: 'geese' },
};
