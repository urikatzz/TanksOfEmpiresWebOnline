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

// Relative trims compensate for differences in recorded loudness before random variation.
const TAKES = {
  scout: { scout: 1, scout2: 1, scout3: 1.12 },
  cannon: { cannon: 0.74, cannon2: 1.12, cannon3: 1.4 },
  heavy: { heavy: 1, heavy2: 1.15, heavy3: 0.97 },
  flame: { flame: 1, flame2: 0.41, flame3: 0.8 },
  arc: { arc: 0.84, arc2: 1.23, arc3: 1.32 },
  rocket: { rocket: 0.65, rocket2: 1.3, rocket3: 1.3 },
  hit: { hit: 1, hit2: 0.72, hit3: 0.54 },
  boom: { boom: 0.9, boom2: 0.61, boom3: 1.14 },
  burst: { burst: 0.62, burst2: 1.2, burst3: 1.58 },
  bomb: { bomb: 1, bomb2: 0.7, bomb3: 0.66 },
};
const DEBRIS = { debris1: 0.7, debris2: 1, debris3: 1 };
const BLASTS = new Set(['boom', 'burst', 'bomb']);
const between = (min, max) => min + Math.random() * (max - min);

function pick(options, previous) {
  const choices = options.length > 1 ? options.filter(value => value !== previous) : options;
  return choices[Math.floor(Math.random() * choices.length)];
}

export class Effects {
  constructor(ctx, output) {
    this.ctx = ctx;
    this.output = output;
    this.buffers = new Map();
    this.last = new Map();
    const files = new Set([...Object.keys(UI), ...Object.keys(FIELD), ...Object.keys(DEBRIS)]);
    for (const takes of Object.values(TAKES)) for (const file of Object.keys(takes)) files.add(file);
    this.ready = Promise.all([...files].map(name => this.load(name)));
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

  // Only pick decoded clips. A slow or missing alternate must never silence the others.
  take(takes, previous) {
    return pick(Object.keys(takes).filter(file => this.buffers.has(file)), previous);
  }

  voice(file, destination, rate, time) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffers.get(file);
    source.playbackRate.value = rate;
    source.connect(destination);
    source.start(time);
  }

  play(name, gain = 1, pan = 0) {
    const now = this.ctx.currentTime;
    const previous = this.last.get(name);
    const [level, gap, delay = 0] = FIELD[name] ?? [UI[name], 0.05];
    if (!level || (previous && now - previous.time < gap)) return;

    const takes = TAKES[name];
    const file = takes ? this.take(takes, previous?.file) : name;
    if (!this.buffers.has(file)) return;
    const pitch = pick(PITCHES, previous?.pitch);
    const debris = BLASTS.has(name) && this.take(DEBRIS, previous?.debris);
    this.last.set(name, { time: now, file, pitch, debris });

    const volume = this.ctx.createGain();
    volume.gain.value = level * gain * between(0.92, 1.08);
    if (pan && this.ctx.createStereoPanner) {
      const stereo = this.ctx.createStereoPanner();
      stereo.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      volume.connect(stereo).connect(this.output);
    } else volume.connect(this.output);

    // Share the slight brightness change and spatial position across the whole event.
    const tone = this.ctx.createBiquadFilter();
    tone.type = 'highshelf';
    tone.frequency.value = 3200;
    tone.gain.value = between(-0.7, 0.7);
    tone.connect(volume);
    const main = this.ctx.createGain();
    main.gain.value = takes?.[file] ?? 1;
    main.connect(tone);
    this.voice(file, main, pitch, now + delay);

    if (debris) {
      const scatter = this.ctx.createGain();
      scatter.gain.value = DEBRIS[debris] * between(0.13, 0.26);
      scatter.connect(tone);
      this.voice(debris, scatter, between(0.84, 1.12), now + delay + between(0.09, 0.32));
    }
  }
}
