# Tanks Empires

A real-time strategy game for the browser: you against the bot, 2 against 2 with a bot ally, or online with friends. Harvest, build a base, advance through four ages and flatten the enemy Command HQ. Or race the clock in a sheep hunt. Lead the tanks of the Iron Legion or the bikes of the Road Reapers.

**[Play it in your browser](https://urikatzz.github.io/TanksOfEmpiresWebOnline/)**

## Run

```
npm start        # http://localhost:5180 (PORT=8080 npm start to change it)
npm test         # rules, pathfinding, map fairness, bot, online play
npm run battle -- normal hard 3 45   # bot vs bot: levels, seeds, minutes
npm run battle -- hard:reapers hard:legion 3 45   # the same with races
```

Use Node 18 or later. Three.js 0.187, the artwork and the fonts are bundled, so there is nothing to install or build. Online play uses the services listed below. Open the game through the server because browsers do not load ES modules from `file://`.

## Controls

Choose **Live view** on the title screen to watch two computer commanders fight in the background. Choose it again to return to the cover art. **Watch the film** plays a 45-second battle between the two armies.

| Input | Action |
| --- | --- |
| Left-click, drag, double-click | Select one, a group, all of that type |
| Right-click (Shift queues) | Move, attack, harvest, repair, set rally point. Selected units show the way they will take through all queued orders |
| Right-click an enemy with towers or the HQ selected | Shoot that one first. Shift-click adds towers to a group |
| WASD, arrows, screen edge, wheel | Move the camera, zoom |
| Letters shown on buttons | Trigger that button. Q is attack-move for tanks |
| Shift+1–9, then 1–9 | Save, recall a group. Groups also show as tabs above the unit panel |
| `.` `U` `,` `H` `Space` | Idle Dozer, whole army, all military buildings, HQ, last alert |
| `P` `+` `-` `M` `Esc` | Pause, speed, sound, cancel or menu |
| Touch | Tap to select and order, drag to pan, pinch to zoom. Swipe through commands and queued units. Hold a command to read about it or tap a queued unit to cancel and refund it, also with several buildings selected. The box button lets you drag over a group, × deselects, + saves a group, the factory button selects all military buildings, the flag sets where new tanks gather |

## Playing online

Choose **Play online**, then join an open battle or host your own. A hosted battle is either listed for everyone or reachable only by its invite link or six-character code. Guests press Ready, the host starts.

Battles are 1 against 1 or 2 against 2. In 2 against 2, everyone picks an army and a seat, so friends can team up or face each other, and bots of any level take the seats nobody wants. The host needs at least one guest to start; to play 2 against 2 alone, pick it on the main menu.

- **How players meet.** Browsers cannot find each other alone, so the lobby list and a sealed introduction pass through two free public MQTT relays (EMQX and HiveMQ). Google and Cloudflare STUN servers tell each browser its public address. After that each guest's browser talks directly to the host's over WebRTC, and the host passes orders on. There is no server of our own and no account.
- **Privacy.** The host and each guest can see each other's IP address, because they are connected to each other. Guests do not see each other's. The relays cannot: that part is encrypted. Names and maps of listed rooms are public.
- **Limits.** Some strict office and mobile networks block direct connections; there is no fallback server. The game tries three times by itself. If two computers on the same Wi-Fi still cannot connect, let the browser use the local network on both: on a Mac under System Settings, Privacy & Security, Local Network; on Windows in the firewall. The public relays come without any guarantee. A player who disconnects cannot rejoin the same battle.
- **When somebody leaves.** In 1 against 1 the battle ends. In 2 against 2 a bot takes over their tanks, unless it was the host: everyone is connected through the host, so the battle ends without a winner.
- **Fair play.** Each side checks that every order concerns the sender's own units. But every computer holds the whole battle, so a modified client could look through the fog of war.

## Races

Both races share prices, research and what most buildings do, though each builds them in its own style. They differ in what they drive.

- **Iron Legion.** Tanks: thick armour, artillery and the only aircraft. In the Atomic Age their Bomber Command calls in air strikes.
- **Road Reapers.** Bikes. They ride rings around their target instead of stopping to shoot. At full speed they deal up to 40% more damage and take up to 20% less. Every kill pays a quarter of the victim's steel price. They have no Airfield and no Bomber Command; their Jump Tower drops paratroopers on motorbikes instead.

| Age | Reaper unit | Job |
| --- | --- | --- |
| Trench | Scrapper | Their Dozer. A third faster, but carries 25% less and has 25% less health |
| Trench | Dirt Bike | Fast and cheap. Hunts workers and artillery |
| Trench | Sidecar | Main fighter. Can also hit aircraft |
| Blitz | Torch Bike | Leaves a burning trail while it fights. Overlapping fire does not add up |
| Blitz | Harpoon Trike | Beats Heavies. Its harpoon halves a target's speed for 3 seconds |
| Blitz | Flak Bike | Shoots down aircraft while circling below them. Barely hurts ground targets |
| Atomic | Rocket Quad | Fires a salvo at buildings, then drives off to reload |
| Fusion | War Rig | Heavy guns. Repairs friends on the ground around it, also in battle |

They also research their own upgrades. Harvesting and oil upgrades are shared. Guns, armour and engines belong to the Legion.

| Reaper research | Effect |
| --- | --- |
| Full Throttle, Open Pipes, No Brakes | More damage at full speed |
| Loose Riders, Ghost Riders | Fewer hits taken at full speed |
| Nitro Bottles | A Nitro button for bikes: 50% faster for 4 seconds, every 20 seconds |
| Blood and Chrome | A kill repairs the bike that made it by a quarter |
| Barbed Harpoons, Sticky Napalm, Fat Racks | Stronger harpoons, longer and hotter fire, six rockets instead of four |
| Welded Cages, Rolling Workshop | Tougher Scrappers, Quads and War Rigs; War Rigs repair faster |
| Strip Crews, Nothing Wasted | Kills pay 35%, then 50% of the steel price |

Scouts, Flame Tanks and towers stop bikes. Harpoon Trikes stop heavy tanks. Titans beat War Rigs.

## Rules worth knowing

- **Resources.** Dozers harvest timber and steel. Iron ore slowly grows back (`regrow` in `config.js`): a deposit that is mined out stays on the map, can be harvested again after about three minutes, and takes 28 to fill up completely, so new deposits are still worth fighting for. Trees do not grow back. Oil comes from Derricks on black seeps and never runs out. Running over or shooting a sheep pays 1 oil; right-click or tap one with tanks selected to shoot it. Yards also trickle a little steel, so a match cannot deadlock when all ore is mined out.
- **Winning.** Destroy the last enemy HQ, or hold a Colossus (Fusion Age) for 4 minutes.
- **Sheep hunt.** Pick 5, 10 or 15 minutes as the goal, in the battle setup or as the host of an online room. The side that kills the most sheep in that time wins; with a tie the next sheep decides. Every sheep counts, whether shot, run over or bombed, and allies share one score. Everything else works as usual, so you can also fight, and losing the last HQ loses at once. Tanks sent after a sheep go on to the next one nearby by themselves and shoot back at tanks in range. Flocks come back after 20 seconds instead of 80, and sheep in sight show as white dots on the minimap.
- **Teams.** Allies share sight and can repair each other's tanks and buildings. A team is beaten when it has no HQ left, and surrenders once every person on it has. The tank limit is 200 each, in 1 against 1 and in 2 against 2. Allied bots help defend your base and join your attacks.
- **Counters.** Hunters beat Heavies; Scouts and Flames beat Hunters and Artillery; Artillery and Flames beat buildings.
- **Towers take orders.** They shoot by themselves, but can be told what to shoot first. The order stands until the target is destroyed or *Fire at will* is pressed. While the target is out of range they defend themselves as usual. Enemy buildings out of range are refused, because they will never come closer.
- **Air strikes and paratroopers.** Both races get one more building in the Atomic Age, and each player can own one of it. It fills up on a timer. When it is full, press its button (or the plate at the side of the screen) and pick a spot you have explored; then it starts filling again. The Legion's Bomber Command (150 seconds) sends three bombers that carpet a strip of ground, flying in from the direction of the building. The Reapers' Jump Tower (120 seconds) drops eight Paratroopers with rocket launchers, each hanging from the parachute together with a motorbike. They land in the saddle and fight like the other bikes: circling, hitting harder at speed, and with Nitro once it is researched. Their rockets are slow, follow their target, also hurt what stands right beside it, and take 4 seconds to reload. They count towards the tank limit, so only as many jump as there is room for. Either way the target has about 4 seconds of warning. Bombs spare friends and aircraft. An air strike costs 100 steel and 150 oil, a drop 120 steel and 40 oil, paid when the planes set off.
- **Shooting them down.** Everything that can hit aircraft also fires at these planes, and Flak Towers reach much further up to them than to flying tanks. A plane that is shot down takes the bombs or riders still on board with it. One Flak Tower blunts a strike, three or four around the target stop about half of the bombs and nearly every jump. Bots start building flak after the first raid on their base, and avoid towers they know of.
- **Flying tanks.** The Airfield (Blitz Age) builds the Hornet, a fast raider, and from the Atomic Age the Skybreaker, which flattens buildings. They fly straight over water, rocks and buildings, and hit only ground targets. The Legion's Flak Tank and the Reapers' Flak Bike (both Blitz Age, from the Heavy Works or Burnout Yard) are made to shoot them down on the move: they out-range every aircraft and their bursts hurt whole groups, but they barely scratch ground targets and need an escort. The Flak Tower does the same for a base and cannot aim at the ground at all. Scouts, Sidecars, Tesla Tanks, HQs and Gun and Arc Towers can also hit aircraft; nothing else can. Bots build Flak Towers and train Flak Tanks or Flak Bikes once they have seen an aircraft; the Recruit never builds an Airfield.
- **All military buildings at once.** The factory button above the map, or `,`, selects every finished building that makes fighting units. The buttons then list everything they can train; each order goes to the building with the shortest queue. Right-click, or use the flag, to set one gathering point for all of them. The HQ is left out, so new Dozers keep theirs, and a building finished later starts without one.
- **Dozers.** One trained without a rally point joins the smaller harvesting crew. A mixed drag-box keeps whichever is the majority, Dozers or fighting tanks.
- **Battlefields.** Green Valley (a river with fords), Red Mesa (a ridge with passes), Frostline (a half-frozen lake), Coral Isles, Thunder Peak and Steel City. On Coral Isles deep water surrounds every island, so ground units cross only by bridge. Bridges cannot be destroyed, and nothing can be built within two tiles of one or on a ramp. On Thunder Peak most of the ore, oil and timber lies on a huge mountain: two ledges run around it, and four ramps lead up to each. The peak itself cannot be climbed. Each base only has enough to get started. The way around the foot is open on both sides, and in 2 against 2 the four bases stand a quarter turn apart, each between a friend and an enemy.
- **Steel City.** A grid of streets with homes, villas, shops, apartment blocks, offices, high-rises, parks and scrapyards, and landmarks in either half: a stadium, a shopping centre, a factory, a grand hotel, a cinema, a car park, a town hall, bank, church, school, hospital and fire station. Most of them come in several shapes and colours. All of it can be destroyed. Nobody shoots at a house unasked: select tanks and right-click it. Shells, bombs and burning ground that hit close by do damage too. Houses pay nothing, but what they stood on is free to drive over and to build on. Petrol stations blow up, hurt everyone nearby and can set each other off. Parked cars stand along the streets and have few hit points: shoot them the same way, or drive over them. Either way they explode, which hurts nobody. They block nobody and pay nothing. Streets cannot be built on, so nobody can wall off the town. Most of the ore and oil is in the scrapyards. There are no ground animals, so there is no sheep hunt on this map.
- **Fairness.** Maps are the same when rotated 180°. The bot sends its orders through the same `Commands` API as the player and pays the same costs. Difficulty changes its build speed, army size, timing and income multiplier (`DIFFICULTY` in `config.js`).

## Code

```
src/core/    the game itself: no DOM, no Three.js, runs in Node
src/ai/      the bot: economy, base planning, army
src/render/  Three.js views that read the world and never change it
src/net/     online play: lobby, direct connection, lockstep
src/ui/      HUD, minimap, menus, and their styles in css/
src/audio/   sample playback and music
src/app/     wiring: game loop, input, selection
tools/film/  the C++ program that paints the film on the title screen
```

- **The city** is planned by `core/City.js`: streets first, then blocks with a purpose, then houses along their sides, everything in mirrored pairs. Houses are `Structure`s, on no side, with their numbers in `CITY` in `config.js`. `render/models/city.js` and `cityLarge.js` build them out of the parts in `cityKit.js`. `render/CityView.js` draws them by model in one go each and makes those see-through that hide a tank or stand in the camera's face, and aircraft climb over their roofs; `render/StreetPlan.js` paints streets into the ground. Parked cars are `Car`s, placed by `core/ParkedCars.js`, with their numbers in `CAR`. `TrafficSystem` keeps them and lets every ground vehicle flatten those it touches. `render/StreetView.js` draws them and their wrecks, and shows damage done out of sight only once the player looks there again, or it would give away a route. Lamps, signals and benches exist only in that view, like the wild animals: tanks knock them over, but the battle never learns about it. `python tools/draw-surfaces.py` draws the brick and roof tile textures.
- **Maps** come from `core/MapGenerator.js`: one entry in `MAPS` each, and in `SPECIAL` whatever its layout does differently, such as islands and the links between them. `core/Mountain.js` shapes cliffs, ledges and ramps; `core/Bridges.js` knows where decks are and how high; `GameMap.heightAt` gives what a tank stands on, `groundAt` the ground below. `render/models/bridges.js` draws long bridges hanging from towers and short ones from arches.
- The simulation runs at a fixed 20 ticks per second. Rendering interpolates between ticks, so game speed does not depend on frame rate.
- `World` owns state and is composed of systems (movement, weapons, vision, economy, victory). Each unit's behaviour is an order object in `core/orders/orders.js`; a new behaviour is a new class.
- **Online battles run in lockstep.** Every computer simulates the same battle and exchanges only orders, about ten small messages a second. An order is carried out by everyone a few tenths of a second after it is given. Bots run identically inside every copy, so they send nothing. Checksums are compared with the host's every 2 seconds. A guest whose copy no longer matches is replaced by a bot; in 1 against 1 the battle is stopped.
- **The simulation must stay deterministic.** In `src/core/` and `src/ai/`, use `dmath.js` instead of `Math.sin`, `cos`, `atan2` or `hypot`, and never `Math.random` or the clock: browsers differ in the last digits. `tests/engines.mjs` prints checksums to compare between JavaScript engines.
- **Raise `PROTOCOL` in `net/protocol.js` when simulation or message code changes.** Players with different versions are then kept apart. Balance changes in `config.js` are detected automatically.
- `Game` draws a match and does not know who the opponent is: `BotMatch` and `OnlineMatch` share one interface. Online, `QueuedCommands` stands in for `world.commands`.
- Input and the bot change the world only through `Commands`. Views and sound react to `world.events`.
- A weapon's `kind` decides how it flies: a `shell` or a `rocket` follows its target, an `arc` comes down where it was aimed. The simulation only knows when a rocket arrives; `render/Rockets.js` draws its flight, its smoke and the exact spot it hits.
- What a building can call in is an entry in `CALLS` in `config.js`, named by the building's `call`. `CallSystem` fills the building, plans every drop when the order is given and lands them on time; `CallView` only draws the planes and what falls from them, so their height never affects the battle. Each plane is a `Plane` entity that weapons can hit; orders never chase it. `AirSupport` decides when bots use it.
- A race is an entry in `RACES` in `config.js`: its worker and scout, what its buildings are called, train and research, what it cannot build, and what a kill pays. `Building.def` is already the race's own version, so nothing else asks which race a player has. How a unit fights once in range (stand, circle, raid) is a class in `core/orders/tactics.js`, chosen by its `tactic`.
- Balance numbers are all in `core/config.js`. A weapon's `bonus` table also decides what it can aim at: without an `air` entry it cannot hit flying tanks. A shot at an aircraft bursts in the air and does not hurt what is below it. `fly: true` makes a unit skip pathfinding and ignore everything on the ground. Altitude exists only in the views.
- **Selected units show their route.** Each order lists its `stops`; `app/Routes.js` joins them into legs and `Markers` draws them. The leg being driven is the unit's real path, later ones are searched ahead with `MovementSystem.preview`, two per frame at most, for up to 24 units. This only reads the world, so it cannot break lockstep.
- Pathfinding requests are queued. Unreachable goals are detected from connected-region labels, so a sealed-off target does not trigger a full search.
- **One HUD, two layouts.** `Hud` runs the top bar and messages and hands the rest to `CommandCard`, `InfoPanel` and `QuickBar`. The markup is the same everywhere; `ui/css/hud.css` turns it into a console with a fixed 5 by 3 grid on PCs (a sixth column opens for a list that needs it), and into a swipeable row of labelled buttons on phones, upright or sideways.
- **Field orders appear only in a player's first game ever.** `FirstGame` remembers in the browser that a game was started, and `Game` creates the `Briefing` checklist only when told it is `guided`.
- Panels are redrawn about eight times a second through `patch` in `ui/dom.js`, which changes only what differs. Replacing a button while it is being pressed would lose the click.
- The metal frames are small SVGs in `assets/ui/`, stretched with `border-image`.
- **Music follows the fighting.** The title screen has a song of its own, `assets/music/menu.mp3`, which `Theme` streams and repeats; it starts with the page where the browser allows that, and otherwise with the first click or key. In battle, `Soundtrack` tracks how many shots are being fired. A single shot by the player at anything of the enemy's is enough to start the battle music, and shots at sheep never count. `Score` crossfades two loops by it, `assets/music/calm.mp3` and `battle.mp3`. Every match starts the calm loop from the top, and `Opening` lets it begin quiet and muffled and reach full strength over 75 seconds. While they load, or if either is missing, `March` generates music in code instead. A new recording also needs its exact length in `LOOPS` and must repeat its first half second at the end.
- **The film is painted in C++, not recorded.** `tools/film/make.sh` rebuilds `assets/film/legions.mp4`; it needs a C++17 compiler, ffmpeg and Node 22.15 or later, and takes a few minutes. `export-models.mjs` writes out the game's own models, `battle.h` is the script of 13 shots, cut on the bars of `battle.mp3`, and `renderer.h` paints them with [AnyStyle](https://github.com/artdanish88/aivza-anystyle). The same script tells `sound.h` which effect to make and when. Every frame depends only on its time, so `film picture MODELS FONT OUT.mp4 FROM TO` repaints a single shot. In the game, `ui/Cinema.js` shows the film; it is downloaded only when opened, and the title song waits until it is over.
- `Effects` decodes the CC0 recordings in `assets/effects/` once. Each effect varies slightly in pitch, volume and brightness. Weapons and impacts rotate between three takes, and explosions add a delayed debris recording. Battlefield sounds follow the camera. Interface cues stay centered. The film uses the same recordings plus the tracks in `tools/film/ambience/`.
- Effects and music have their own volume, set in the battle menu or under Settings on the title screen, and kept in the browser by `Volumes`.
- **The picture adapts to hold 60 frames a second.** `QualityGovernor` lowers the resolution first and the quality level after that, and raises both again after a quiet spell. Shaders for a new level are compiled in the background before it is used. Phones start at a level of their own, `handheld`. Players can choose the best level it may use, or turn Auto 60 FPS off to stay at that level, under Settings on the title screen or Graphics in the battle menu; `GraphicsSettings` keeps the choice in the browser. Phones whose screens run at 120 Hz or more draw every second picture, to save battery and heat. See [docs/performance.md](docs/performance.md) for measurements.
- **Nothing should be made in the middle of a battle that can be made before it.** `Warmup` compiles shaders and builds the starting models while loading, and the models of the next age while it is being researched. `GeoKit` makes each bolt or wheel disc once and places copies.
- One pixel whose colour is not a number turns the whole screen black, because bloom spreads it. Phones produce them now and then, so `SmoothScenePass` replaces such pixels before bloom sees them. In shaders, never `normalize` something that may be zero.
- In big fights the graphics card is the limit, not the simulation. Tanks and effects outside the picture are not drawn, smoke reads its noise from a small texture, and only the scene itself is multisampled (`render/passes.js`), never the full-screen steps after it.
- **Models stay procedural; textures give them their surface.** `GeoKit` marks each part with a surface (painted steel, concrete, planks, corrugated iron, rough) and with its bare edges, and `createArmyMaterial` lays the texture on along the model's own axes, then adds rust, chipped paint, dust and mud. Models need no texture coordinates.
- The ground blends five texture layers per biome, named in `render/biomes.js`. Textures load in the background: until they arrive, or if they cannot be loaded, everything keeps a plain painted look.
- Models are built in code from `render/GeoKit.js`; `render/models/fittings.js` holds the small parts they share, such as hatches, tools, railings and pipes. Small parts are left out of shadows and of distant views.
- Weather and time of day only change the picture. Both follow from the map's seed and the battle's clock (`render/climate.js`), so everyone in an online battle sees the same sky and nothing has to be sent. Each biome lists its kinds of weather in `render/biomes.js`, and storms take turns through that list, so rain and snow both come in one battle; the desert gets dust and rain, never snow. The sky may turn every two and a half minutes. A storm takes 40 seconds of battle to blow in or out: the light turns first, then rain, snow or dust follows. Snow stays on ground, trees, roofs and tanks for a while, and rain washes it off.
- Changing scenes, such as from a snowy title screen to a sunny battle, dissolves over a still of the old scene (`app/SceneFade.js`), so only one world is ever drawn.
- Blasts light their surroundings through a short list of lights in the shaders (`render/FlashLights.js`). They share one brightness budget, so a big fight stays readable.
- High and medium quality add ambient occlusion (`render/AmbientOcclusion.js`), haze and sunbeams; low leaves them out.
- Sunbeams (`render/SunShafts.js`) fall through gaps in the clouds in clear weather and fade as a storm blows in. The camera never sees the sun, so they stand in the world instead of spreading from a point on the screen, and buildings and trees cut into them.
- **Sheep are part of the battle**, because each one killed pays oil (`SHEEP` in `config.js`). `core/Herd.js` decides what they do, `HerdSystem` lets vehicles and blasts reach them and pays whoever did it, and `render/HerdView.js` draws them, their blood and the wheel tracks through it. Flocks start in mirrored pairs so both sides find the same number, and new ones appear only where no player is looking. Vehicles are not slowed down. A sheep can be the target of an attack order like any tank, with a negative id, but no gun picks one by itself. Stains made out of the player's sight only appear once they look there, so they do not give an enemy away.
- **Other wild animals are only scenery**: deer and crows in Green Valley (only the crows in Steel City), gazelles and vultures in Red Mesa, reindeer and geese on Frostline (`render/wildlife/fauna.js`). They pay nothing, cannot be selected, shot or run over, and the battle never learns about them, so they cannot break lockstep. `render/wildlife/` decides what they do and knows nothing about drawing; `render/WildlifeView.js` draws them. Herds run from machines and blasts, crows burst out of the treetops, vultures gather above wrecks, and a skein of geese crosses near the camera about once a minute. They are shown, and react, only to what the player can see, so they never give an enemy away.
- **The sheep hunt is a rule on top of the battle.** `World` takes `hunt`, the minutes, and then owns a `SheepHunt` (`core/systems/`) with the clock and the score; without it `world.hunt` is null. An attack order on a sheep becomes a `HuntOrder`, which works through a flock. A bot's `HuntParty` sends a share of its tanks (`hunters` in `DIFFICULTY`) after sheep it can see. The room sends the minutes to all guests, and lengths and flock timing are in `HUNT` in `config.js`.
- `tests/scene.html?map=mesa&time=520&at=fight&zoom=26&quality=high` draws the same battle from the same camera every time. Call `measure()` in the console for the cost of a frame in milliseconds.
- `tests/gallery.html?age=4&color=red` shows every model side by side.

## Hosting

GitHub Pages serves the `main` branch as it is, so a push to `main` updates the live game. Keep `.nojekyll`: without it, Pages leaves out the `vendor/` folder and the game does not load.

## License

[MIT](LICENSE). Three.js, in `vendor/`, is also MIT and keeps its own notice in `vendor/THREE-LICENSE`. Textures and skies in `assets/` are CC0. The bundled Barlow fonts use the [SIL Open Font License](assets/fonts/OFL.txt). The music in `assets/music/` is **not** covered by the MIT license and is for non-commercial use only, and so is the film in `assets/film/`, which contains it. AnyStyle, in `tools/film/anystyle.h`, is MIT and keeps its notice in `tools/film/ANYSTYLE-LICENSE`. See [asset credits](assets/CREDITS.md).

## Gameplay

[![Gameplay clip: a growing base, a desert battle, a Fusion Age fight on the ice, and the Colossus](docs/media/gameplay.webp)](https://urikatzz.github.io/TanksOfEmpiresWebOnline/)

| | |
| --- | --- |
| ![A Blitz Age base in Green Valley](docs/media/base.jpg)<br>Blitz Age base, Green Valley | ![Two tank armies fighting in Red Mesa](docs/media/fight.jpg)<br>Tank battle, Red Mesa |
| ![Fusion Age tanks and artillery fighting beside a frozen lake](docs/media/fusion.jpg)<br>Fusion Age battle, Frostline | ![A Fusion Age base with the golden Colossus and its countdown](docs/media/wonder.jpg)<br>Holding the Colossus to win |
| ![Motorcycles and sidecars fighting a column of tanks](docs/media/reapers.jpg)<br>Road Reapers against the Iron Legion, Red Mesa | ![The game on a phone held sideways, with labelled building buttons along the bottom](docs/media/phone.jpg)<br>On a phone |
