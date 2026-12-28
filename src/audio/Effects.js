const FOLDER = new URL('../../assets/effects/', import.meta.url);

// Seven subtle pitch choices, in quarter-semitone steps around the original.
const PITCHES = [-3, -2, -1, 0, 1, 2, 3].map(step => 2 ** (step / 48));

// Load interface cues first for immediate feedback.
const UI = {
  click: 0.19, select: 0.2, order: 0.12, error: 0.14, place: 0.35, built: 0.25,
  ready: 0.17, tech: 0.19, alarm: 0.14, age: 0.32, win: 0.38, lose: 0.42,
};

// [level, minimum seconds between repeats, optional delay]
const FIELD = {
  scout: [0.2, 0.045], cannon: [0.29, 0.05], heavy: [0.56, 0.07],
  flame: [0.2, 0.16], arc: [0.21, 0.08], hit: [0.14, 0.06],
  boom: [0.53, 0.09], nitro: [0.26, 0.12], squash: [0.4, 0.07],
  rocket: [0.36, 0.07], burst: [0.43, 0.07],
  planes: [0.31, 0.5], siren: [0.14, 3], whistle: [0.1, 0.13],
  bomb: [0.57, 0.06], canopy: [0.23, 0.08, 0.5], chop: [0.11, 0.24], clank: [0.09, 0.24],
};

export class Effects {
  constructor(ctx, output) {
    this.ctx = ctx;
    this.output = output;
    this.buffers = new Map();
    this.last = new Map();
    this.ready = Promise.all([...Object.keys(UI), ...Object.keys(FIELD)].map(name => this.load(name)));
  }

  async load(name) {
    try {
      const response = await fetch(new URL(`${name}.mp3`, FOLDER));
      if (!response.ok) throw new Error(response.statusText);
      this.buffers.set(name, await this.ctx.decodeAudioData(await response.arrayBuffer()));
    } catch (error) {
      console.warn(`Could not load effect ${name}`, error);
    }
  }

  play(name, gain = 1, pan = 0) {
    const buffer = this.buffers.get(name);
    if (!buffer) return; // Never replay stale events after a slow download.
    const [level, gap, delay = 0] = FIELD[name] ?? [UI[name], 0.05];
    const now = this.ctx.currentTime;
    const previous = this.last.get(name);
    if (previous && now - previous.time < gap) return;

    // Choose uniformly while skipping the last pitch used for this effect.
    let pitch = Math.floor(Math.random() * (PITCHES.length - (previous ? 1 : 0)));
    if (previous && pitch >= previous.pitch) pitch++;
    this.last.set(name, { time: now, pitch });

    const source = this.ctx.createBufferSource(), volume = this.ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = PITCHES[pitch];
    volume.gain.value = level * gain;
    source.connect(volume);
    if (pan && this.ctx.createStereoPanner) {
      const stereo = this.ctx.createStereoPanner();
      stereo.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      volume.connect(stereo).connect(this.output);
    } else volume.connect(this.output);
    source.start(now + delay);
  }
}
