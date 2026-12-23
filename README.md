# Tanks of Empires

A real-time strategy game for the browser: you against the bot. Harvest, build a base, advance through four ages and flatten the enemy Command HQ. Every unit is a tank.

**[Play it in your browser](https://urikatzz.github.io/TanksOfEmpiresWebOnline/)**

## Run

```
npm start        # http://localhost:5180 (PORT=8080 npm start to change it)
npm test         # rules, pathfinding, map fairness, bot
npm run battle -- normal hard 3 45   # bot vs bot: levels, seeds, minutes
```

Node 18 or later. There is nothing to install or build: Three.js 0.187 is in `vendor/`. Only the two Google Fonts load from the network, and the game falls back to system fonts without them. Open it through the server, because browsers do not load ES modules from `file://`.

## Controls

| Input | Action |
| --- | --- |
| Left-click, drag, double-click | Select one, a group, all of that type |
| Right-click (Shift queues) | Move, attack, harvest, repair, set rally point |
| WASD, arrows, screen edge, wheel | Move the camera, zoom |
| Letters shown on buttons | Trigger that button. Q is attack-move for tanks |
| Shift+1–9, then 1–9 | Save, recall a group |
| `.` `U` `H` `Space` | Idle Dozer, whole army, HQ, last alert |
| `P` `+` `-` `M` `Esc` | Pause, speed, sound, cancel or menu |
| Touch | Tap to select and order, drag to pan, pinch to zoom |

## Rules worth knowing

- **Resources.** Dozers harvest timber and steel. Oil comes from Derricks on black seeps and never runs out. Yards also trickle a little steel, so a match cannot deadlock when the ore is gone.
- **Winning.** Destroy the last enemy HQ, or hold a Colossus (Fusion Age) for 4 minutes.
- **Counters.** Hunters beat Heavies; Scouts and Flames beat Hunters and Artillery; Artillery and Flames beat buildings.
- **Dozers.** One trained without a rally point joins the smaller harvesting crew. A mixed drag-box keeps whichever is the majority, Dozers or fighting tanks.
- **Fairness.** Maps are the same when rotated 180°. The bot sends its orders through the same `Commands` API as the player and pays the same costs. Difficulty changes its build speed, army size, timing and income multiplier (`DIFFICULTY` in `config.js`).

## Code

```
src/core/    the game itself: no DOM, no Three.js, runs in Node
src/ai/      the bot: economy, base planning, army
src/render/  Three.js views that read the world and never change it
src/ui/      HUD, minimap, menus
src/audio/   synthesized sound and music
src/app/     wiring: game loop, input, selection
```

- The simulation runs at a fixed 20 ticks per second. Rendering interpolates between ticks, so game speed does not depend on frame rate.
- `World` owns state and is composed of systems (movement, weapons, vision, economy, victory). Each unit's behaviour is an order object in `core/orders/orders.js`; a new behaviour is a new class.
- Input and the bot change the world only through `world.commands`. Views and sound react to `world.events`.
- Balance numbers are all in `core/config.js`.
- Pathfinding requests are queued. Unreachable goals are detected from connected-region labels, so a sealed-off target does not trigger a full search.
- Graphics quality drops automatically when the frame rate does.
- `tests/gallery.html?age=4&color=red` shows every model side by side.

## Hosting

GitHub Pages serves the `main` branch as it is, so a push to `main` updates the live game. Keep `.nojekyll`: without it, Pages leaves out the `vendor/` folder and the game does not load.

## License

[MIT](LICENSE). Three.js, in `vendor/`, is also MIT and keeps its own notice in `vendor/THREE-LICENSE`.

## Gameplay

[![Gameplay clip: a growing base, a desert battle, a Fusion Age fight on the ice, and the Colossus](docs/media/gameplay.webp)](https://urikatzz.github.io/TanksOfEmpiresWebOnline/)

| | |
| --- | --- |
| ![A Blitz Age base in Green Valley](docs/media/base.jpg)<br>Blitz Age base, Green Valley | ![Two tank armies fighting in Red Mesa](docs/media/fight.jpg)<br>Tank battle, Red Mesa |
| ![Fusion Age tanks and artillery fighting beside a frozen lake](docs/media/fusion.jpg)<br>Fusion Age battle, Frostline | ![A Fusion Age base with the golden Colossus and its countdown](docs/media/wonder.jpg)<br>Holding the Colossus to win |
