import { Bot } from '../ai/Bot.js';
import { RACES, TICK } from '../core/config.js';
import { MAPS } from '../core/MapGenerator.js';
import { World } from '../core/World.js';
import { BattleView } from '../render/BattleView.js';

/** The title-screen backdrop: two bots fighting a real match while the camera follows the action. */
export class Attract {
  constructor(stage) {
    this.stage = stage; const races = Object.keys(RACES).sort(() => Math.random() - 0.5), maps = Object.keys(MAPS), mapId = maps[(Math.random() * maps.length) | 0];
    this.world = new World({ seed: 1 + ((Math.random() * 40) | 0), mapId, players: [{ name: 'Blue', color: 'blue', race: races[0] }, { name: 'Red', color: 'red', race: races[1] }] });
    this.bots = [new Bot(this.world, 0, 'normal'), new Bot(this.world, 1, 'normal')]; this.acc = 0;
    // Skip the slow opening so visitors arrive just as the tanks do.
    while (this.world.time < 356 && this.world.victory.winner === null) this.tick();
    this.view = new BattleView(stage, this.world, 0, { fog: false }); this.world.events.on('fire', ({ shooter: s }) => { this.hot = this.hot ? { x: this.hot.x * 0.97 + s.x * 0.03, z: this.hot.z * 0.97 + s.z * 0.03, t: this.world.time } : { x: s.x, z: s.z, t: this.world.time }; });
    const b = this.world.map.bases[0]; this.home = b; this.view.rig.jump(b.x, b.z, 25); this.t = 0;
  }
  get over() { return this.world.victory.winner !== null; }
  tick() { this.world.step(); for (const b of this.bots) b.update(TICK); }
  frame(dt) {
    this.acc = Math.min(0.2, this.acc + dt); while (this.acc >= TICK) { this.tick(); this.acc -= TICK; } this.t += dt; const r = this.view.rig, h = this.hot && this.world.time - this.hot.t < 5 ? this.hot : null, k = 1 - Math.exp(-dt * 0.5);
    // The title sits on the left, so frame the action to the right of centre.
    const gx = (h ?? this.home).x - 4.5 + Math.sin(this.t * 0.08) * 3, gz = (h ?? this.home).z + 4.5 + Math.cos(this.t * 0.07) * 3; r.gx += (gx - r.gx) * k; r.gz += (gz - r.gz) * k; r.gd = 25 + Math.sin(this.t * 0.11) * 3; r.shake *= 0.4;
    this.view.update(this.acc / TICK, dt, dt);
  }
  dispose() { this.view.dispose(); }
}
