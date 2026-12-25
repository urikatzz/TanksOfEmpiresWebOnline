import { Opening } from './Opening.js';

const FOLDER = new URL('../../assets/music/', import.meta.url);
/** Exact length of each loop in seconds. The files run half a second longer, repeating their opening: MP3 pads the start by an amount that differs between browsers, and this way the jump back lands right wherever the sound begins. */
const LOOPS = { calm: 85.71995, battle: 89.04302 }, LEAD = 0.1;
/** Sits under the gunfire. Meant for recordings mastered to -16 LUFS. */
const VOLUME = 0.18;
/** Battle music starts above RISE and ends below FALL; the gap keeps a lone shot from flipping it back and forth. */
const RISE = 0.35, FALL = 0.12;
/** Seconds of easing: into a fight quickly, out of it slowly. */
const IN = 0.3, OUT = 1.2;
/** Seconds until a track that is fading out can no longer be heard. */
const GONE = 5 * OUT;

const fetchTrack = async (name) => { const url = new URL(`${name}.mp3`, FOLDER), res = await fetch(url, { priority: 'low' }); /* the title screen comes first */ if (!res.ok) throw new Error(`${res.status} for ${url}`); return res.arrayBuffer(); };

/** The recorded soundtrack: a calm loop and a battle loop that play together, with only one of them heard. */
export class Score {
  /** Rejects unless both recordings can be fetched and decoded. */
  static async load(ctx, out, read = fetchTrack) {
    const [calm, battle] = await Promise.all(Object.keys(LOOPS).map(async (name) => ctx.decodeAudioData(await read(name))));
    return new Score(ctx, out, calm, battle);
  }
  constructor(ctx, out, calm, battle) { this.ctx = ctx; this.out = out; this.recording = calm; this.fighting = false; this.open(); this.battle = this.loop(battle, LOOPS.battle, out).track; }
  /** A new match: the calm music starts over from the top, softly. */
  begin() {
    this.fade(this.calm, 0, OUT); this.source.stop(this.ctx.currentTime + GONE); this.fade(this.battle, 0, OUT);
    this.fighting = false; this.open();
  }
  open() { const { source, track } = this.loop(this.recording, LOOPS.calm, new Opening(this.ctx, this.out).input); this.source = source; this.calm = track; this.fade(track, VOLUME, OUT); }
  loop(buffer, seconds, out) { const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = buffer; s.loop = true; s.loopStart = LEAD; s.loopEnd = LEAD + seconds; g.gain.value = 0; s.connect(g).connect(out); s.start(); return { source: s, track: g }; }
  fade(track, to, ease) { track.gain.setTargetAtTime(to, this.ctx.currentTime, ease); }
  update(heat) {
    const fighting = heat > (this.fighting ? FALL : RISE); if (fighting === this.fighting) return; this.fighting = fighting;
    const ease = fighting ? IN : OUT; this.fade(this.calm, fighting ? 0 : VOLUME, ease); this.fade(this.battle, fighting ? VOLUME : 0, ease);
  }
}
