// The film's sound effects, made of noise and oscillators like the ones in the game (src/audio/Sound.js).
// The script is played once without pictures: whatever would be seen exploding is heard exploding, from where it is on the screen.
#pragma once
#include "battle.h"

class Mixer {
 public:
  static constexpr int RATE = 48000;
  explicit Mixer(float seconds) : n((size_t)(seconds * RATE)), left(n), right(n), wet(n) {}

  /** Noise through a filter that slides from one pitch to another. `band` keeps only what is near the pitch. */
  void hiss(float at, float dur, float from, float to, float vol, float pan, bool band = false, float attack = .002f, float q = .8f) {
    float low = 0, mid = 0; add(at, dur, vol, pan, attack, [&](float k, float) { float f = 2 * std::sin(PI * std::min(.24f, from * std::pow(to / from, k) / RATE)), x = random(); float high = x - low - mid * (1 / q); mid += f * high; low += f * mid; return band ? mid : low; });
  }
  enum Wave { SINE, SAW };
  void tone(float at, float dur, float from, float to, float vol, float pan, Wave w = SINE, float attack = .004f) {
    float phase = 0; add(at, dur, vol, pan, attack, [&](float k, float) { phase += from * std::pow(to / from, k) / RATE; float p = fract(phase); return w == SINE ? std::sin(p * TAU) : (2 * p - 1) * .5f; });
  }
  /** Sounds that last as long as the film: loudness(t) decides when they are heard. */
  template <class Voice> void drone(const vector<float>& loudness, float perSecond, Voice voice) {
    float v = 0; for (size_t i = 0; i < n; i++) { float at = (float)i / RATE * perSecond; size_t j = std::min((size_t)at, loudness.size() - 1); v += (loudness[j] - v) * .0006f; if (v < .001f) { voice(0.f); continue; } float s = voice(v) * v; left[i] += s; right[i] += s; }
  }
  /** Adds the echo of a wide valley, evens out the peaks and writes 16-bit stereo. */
  bool save(const string& file) {
    echo(); float gain = 1; for (size_t i = 0; i < n; i++) { float top = std::max(std::fabs(left[i]), std::fabs(right[i])) * 1.1f, want = top > .8f ? .8f / top : 1; gain = want < gain ? mix(gain, want, .02f) : mix(gain, want, .00006f); left[i] = std::tanh(left[i] * gain * 1.1f); right[i] = std::tanh(right[i] * gain * 1.1f); }
    FILE* f = std::fopen(file.c_str(), "wb"); if (!f) return false; uint32_t bytes = (uint32_t)n * 4, riff = 36 + bytes, size = 16, rate = RATE, flow = RATE * 4; uint16_t pcm = 1, two = 2, block = 4, bits = 16;
    std::fwrite("RIFF", 1, 4, f); std::fwrite(&riff, 4, 1, f); std::fwrite("WAVEfmt ", 1, 8, f); std::fwrite(&size, 4, 1, f); std::fwrite(&pcm, 2, 1, f); std::fwrite(&two, 2, 1, f); std::fwrite(&rate, 4, 1, f); std::fwrite(&flow, 4, 1, f); std::fwrite(&block, 2, 1, f); std::fwrite(&bits, 2, 1, f); std::fwrite("data", 1, 4, f); std::fwrite(&bytes, 4, 1, f);
    vector<int16_t> out(n * 2); for (size_t i = 0; i < n; i++) { out[i * 2] = (int16_t)(clamp(left[i], -1, 1) * 32000); out[i * 2 + 1] = (int16_t)(clamp(right[i], -1, 1) * 32000); } bool ok = std::fwrite(out.data(), 4, n, f) == n; return std::fclose(f) == 0 && ok;
  }
  float random() { dice ^= dice << 13; dice ^= dice >> 17; dice ^= dice << 5; return (float)(dice & 0xffffff) / 8388608.f - 1; }

 private:
  size_t n; vector<float> left, right, wet; uint32_t dice = 2463534242u;
  template <class Voice> void add(float at, float dur, float vol, float pan, float attack, Voice voice) {
    if (at < 0) return; float l = vol * std::sqrt(.5f - pan * .5f) * 1.41f, r = vol * std::sqrt(.5f + pan * .5f) * 1.41f; size_t from = (size_t)(at * RATE), len_ = (size_t)(dur * RATE);
    for (size_t i = 0; i < len_ && from + i < n; i++) { float t = (float)i / RATE, k = (float)i / len_, env = std::min(1.f, t / attack) * std::pow(.0008f, std::max(0.f, t - attack) / dur) * std::min(1.f, (1 - k) * 12), s = voice(k, t) * env; left[from + i] += s * l; right[from + i] += s * r; wet[from + i] += s * vol; }
  }
  void echo() {
    const int COMB[] = {3557, 4231, 4801, 5279}; vector<float> tail(n); for (int c : COMB) { vector<float> line(c); float dull = 0; for (size_t i = 0; i < n; i++) { float& cell_ = line[i % c]; dull += (cell_ - dull) * .28f; tail[i] += dull; cell_ = wet[i] + dull * .80f; } }
    for (size_t i = 0; i < n; i++) { size_t far_ = i > 1100 ? i - 1100 : 0; left[i] += tail[i] * .085f; right[i] += tail[far_] * .085f; }
  }
};

/** Plays one cue. `v` is loudness, `p` from -1 left to 1 right. */
inline void perform(Mixer& m, Noise_ what, float at, float v, float p, float big, float lasts) {
  switch (what) {
    case Noise_::Cannon: m.hiss(at, .5f, 2600 * big, 110, .9f * v, p); m.tone(at, .4f, 150 * big, 36, .9f * v, p); break;
    case Noise_::Heavy: m.hiss(at, .09f, 7000, 1500, .7f * v, p); m.hiss(at, 1.3f, 1900 * big, 50, 1.3f * v, p); m.tone(at, .9f, 112 * big, 25, 1.3f * v, p); break;
    case Noise_::Rattle: m.hiss(at, .10f, 3600 * big, 500, .32f * v, p); m.tone(at, .07f, 240, 90, .22f * v, p); break;
    case Noise_::Flame: m.hiss(at, lasts * 1.6f + .5f, 420, 950, 1.5f * v, p, true, .12f, .6f); m.hiss(at, lasts * 1.5f + .3f, 180, 260, .9f * v, p, false, .15f); break;
    case Noise_::Zap: for (int i = 0; i < 9; i++) m.hiss(at + i * .05f, .07f, 5600 * big, 1700, .8f * v, p, true, .002f, 5); m.tone(at, .5f, 1500, 60, .30f * v, p, Mixer::SAW); m.hiss(at, .8f, 900, 60, .5f * v, p); break;
    case Noise_::Rocket: m.hiss(at, .16f, 2400 * big, 140, .6f * v, p); m.hiss(at + .03f, .9f, 620 * big, 2700, .55f * v, p, true, .09f, .9f); break;
    case Noise_::Boom: m.hiss(at, .06f, 6500, 1500, .5f * v, p); m.hiss(at, 1.7f, 1300 * big, 40, 1.2f * v, p); m.tone(at, 1.0f, 88 * big, 23, 1.2f * v, p); for (int i = 0; i < 5; i++) m.hiss(at + .3f + i * .13f, .05f, 1500 * big, 500, .10f * v, p, true, .002f, 3); break;
    case Noise_::Burst: m.hiss(at, .07f, 6500, 1400, .5f * v, p); m.hiss(at, .9f, 1800 * big, 50, .9f * v, p); m.tone(at, .6f, 108 * big, 26, .9f * v, p); break;
    case Noise_::Flak: m.hiss(at, .35f, 2300 * big, 160, .5f * v, p); m.tone(at, .2f, 190 * big, 60, .35f * v, p); break;
    case Noise_::Harpoon: m.hiss(at, .12f, 3000, 300, .8f * v, p); m.tone(at, .1f, 200, 70, .6f * v, p); m.hiss(at + .02f, .2f, 900, 3600, .5f * v, p, true, .02f, 3); for (float f : {1240.f, 1870.f, 2610.f}) m.tone(at + .17f, .5f, f, f * .99f, .13f * v, p); break;
    case Noise_::Nitro: m.hiss(at, 1.1f, 500, 4200, .8f * v, p, true, .06f, .8f); m.tone(at, 1.0f, 75, 240, .5f * v, p, Mixer::SAW, .05f); break;
    case Noise_::Whistle: m.tone(at, 1.15f, 1900 * big, 600, .10f * v, p, Mixer::SINE, .3f); break;
    case Noise_::Clang: for (float f : {410.f, 663.f, 1130.f, 1780.f}) m.tone(at, .5f, f * big, f * big * .985f, .16f * v, p); m.hiss(at, .12f, 2500, 300, .4f * v, p); break;
    case Noise_::Plane: for (float f : {58.f, 61.f, 87.f, 116.f}) { m.tone(at, 7, f * 1.05f, f * .92f, .30f * v, -.3f, Mixer::SAW, 1.2f); } break;
    case Noise_::Impact: m.hiss(at, .10f, 8000, 1500, 1.0f * v, 0); m.hiss(at, 3.2f, 1500, 30, 1.6f * v, 0); m.tone(at, 2.2f, 72, 19, 1.7f * v, 0); for (float f : {330.f, 517.f, 881.f}) m.tone(at, 1.6f, f, f * .97f, .10f * v, 0); break;
    case Noise_::Whoosh: m.hiss(at, .5f, 300, 3800, .5f * v, p, true, .35f, 1); break;
    case Noise_::Thud: for (int i = 0; i < 2; i++) { float b = at + i * BEAT; m.hiss(b, 1.2f, 900, 40, 1.0f * v, 0); m.tone(b, 1.1f, 80, 24, 1.3f * v, 0); m.tone(b, .9f, 146.8f, 146.2f, .12f * v, 0, Mixer::SAW); } break;
  }
}

inline int recordSound(const Library& cast, const string& file) {
  const float STEP = 1.f / 30; Mixer m(FILM); vector<float> tanks, bikes, wind; int count = 0;
  for (int f = 0; f * STEP < FILM; f++) {
    Scene s = sceneAt(cast, f * STEP); const Camera& k = s.camera; V3 ahead = norm(k.look - k.eye), right = norm(cross(ahead, UP)); float hush = 1 - s.black; tanks.push_back(s.engines * hush); bikes.push_back(s.bikes * hush); wind.push_back(s.wind * hush);
    for (auto& c : s.cues) {
      if (c.at < s.t || c.at >= s.t + STEP) continue; V3 to = c.where - k.eye; float away = len(to), near_ = 1 / (1 + away * .055f), pan = clamp(dot(to, right) / std::max(away, 1.f) * 1.2f, -.8f, .8f); count++;
      bool lasting = c.what == Noise_::Flame; perform(m, c.what, f * STEP + c.at - s.t, .62f * near_ * (lasting ? 1 : std::min(1.6f, c.loud)), pan, .88f + .24f * cell(f, count), lasting ? c.loud : 0);
    }
  }
  { float a = 0, b = 0, low = 0, clock = 0; m.drone(tanks, 30, [&](float) { a = fract(a + 41.f / Mixer::RATE); b = fract(b + 54.7f / Mixer::RATE); clock += 1.f / Mixer::RATE; float x = (a + b - 1) + m.random() * .8f * (fract(clock * 11) < .3f ? 1.6f : .5f); low += (x - low) * .022f; return low * .55f; }); } // diesels and rattling tracks
  { float p[3] = {0, 0, 0}, low = 0, clock = 0; m.drone(bikes, 30, [&](float) { clock += 1.f / Mixer::RATE; float x = 0; const float F[3] = {78, 103, 131}; for (int i = 0; i < 3; i++) { p[i] = fract(p[i] + F[i] * (1 + .10f * std::sin(clock * (1.1f + i * .7f) + i * 2)) / Mixer::RATE); x += std::exp(-p[i] * 7) - .14f; } low += (x + m.random() * .12f - low) * .10f; return low * .15f; }); } // engines that never hold one note
  { float low = 0, mid = 0, clock = 0; m.drone(wind, 30, [&](float) { clock += 1.f / Mixer::RATE; float f = .035f + .018f * std::sin(clock * .9f) + .01f * std::sin(clock * 2.3f), x = m.random(); mid += f * (x - low - mid * .5f); low += f * mid; return mid * .10f; }); }
  if (!m.save(file)) { std::fprintf(stderr, "cannot write %s\n", file.c_str()); return 1; } std::printf("%d sounds written to %s\n", count, file.c_str()); return 0;
}
