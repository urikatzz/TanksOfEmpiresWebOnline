// The film shares its recordings with the game. make.sh decodes them to mono float PCM.
#include <fstream>
#include <map>
#include <stdexcept>
// The script is played once without pictures: whatever would be seen exploding is heard exploding, from where it is on the screen.
#pragma once
#include "battle.h"

class Mixer {
 public:
  static constexpr int RATE = 48000;
  Mixer(float seconds, const string& folder) : folder(folder), n((size_t)(seconds * RATE)), left(n), right(n), wet(n) {}

  void play(const string& name, float at, float vol, float pan, float rate = 1) {
    const auto& data = sample(name);
    float l = vol * std::sqrt(1 - pan), r = vol * std::sqrt(1 + pan);
    size_t start = (size_t)(at * RATE);
    for (size_t i = 0; start + i < n; i++) {
      float position = i * rate;
      size_t j = (size_t)position;
      if (j + 1 >= data.size()) break;
      float x = mix(data[j], data[j + 1], position - j);
      left[start + i] += x * l;
      right[start + i] += x * r;
      wet[start + i] += x * vol;
    }
  }

  void ambience(const string& name, const vector<float>& loudness, float level) {
    const auto& data = sample(name);
    float v = 0;
    for (size_t i = 0; i < n; i++) {
      v += (loudness[i * 30 / RATE] * level - v) * .0006f;
      float x = data[i % data.size()] * v;
      left[i] += x;
      right[i] += x;
    }
  }

  /** Adds the echo of a wide valley, evens out the peaks and writes 16-bit stereo. */
  bool save(const string& file) {
    echo(); float gain = 1; for (size_t i = 0; i < n; i++) { float top = std::max(std::fabs(left[i]), std::fabs(right[i])) * 1.1f, want = top > .8f ? .8f / top : 1; gain = want < gain ? mix(gain, want, .02f) : mix(gain, want, .00006f); left[i] = std::tanh(left[i] * gain * 1.1f); right[i] = std::tanh(right[i] * gain * 1.1f); }
    FILE* f = std::fopen(file.c_str(), "wb"); if (!f) return false; uint32_t bytes = (uint32_t)n * 4, riff = 36 + bytes, size = 16, rate = RATE, flow = RATE * 4; uint16_t pcm = 1, two = 2, block = 4, bits = 16;
    std::fwrite("RIFF", 1, 4, f); std::fwrite(&riff, 4, 1, f); std::fwrite("WAVEfmt ", 1, 8, f); std::fwrite(&size, 4, 1, f); std::fwrite(&pcm, 2, 1, f); std::fwrite(&two, 2, 1, f); std::fwrite(&rate, 4, 1, f); std::fwrite(&flow, 4, 1, f); std::fwrite(&block, 2, 1, f); std::fwrite(&bits, 2, 1, f); std::fwrite("data", 1, 4, f); std::fwrite(&bytes, 4, 1, f);
    vector<int16_t> out(n * 2); for (size_t i = 0; i < n; i++) { out[i * 2] = (int16_t)(clamp(left[i], -1, 1) * 32000); out[i * 2 + 1] = (int16_t)(clamp(right[i], -1, 1) * 32000); } bool ok = std::fwrite(out.data(), 4, n, f) == n; return std::fclose(f) == 0 && ok;
  }

 private:
  string folder;
  size_t n;
  vector<float> left, right, wet;
  std::map<string, vector<float>> samples;

  const vector<float>& sample(const string& name) {
    auto& data = samples[name];
    if (data.empty()) {
      std::ifstream input(folder + "/" + name + ".pcm", std::ios::binary | std::ios::ate);
      auto bytes = input.tellg();
      if (bytes <= 0) throw std::runtime_error("Missing effect: " + name);
      data.resize(bytes / sizeof(float));
      if (!input.seekg(0).read(reinterpret_cast<char*>(data.data()), data.size() * sizeof(float)))
        throw std::runtime_error("Cannot read effect: " + name);
    }
    return data;
  }

  void echo() {
    const int COMB[] = {3557, 4231, 4801, 5279}; vector<float> tail(n); for (int c : COMB) { vector<float> line(c); float dull = 0; for (size_t i = 0; i < n; i++) { float& cell_ = line[i % c]; dull += (cell_ - dull) * .28f; tail[i] += dull; cell_ = wet[i] + dull * .80f; } }
    for (size_t i = 0; i < n; i++) { size_t far_ = i > 1100 ? i - 1100 : 0; left[i] += tail[i] * .085f; right[i] += tail[far_] * .085f; }
  }
};

/** Plays one cue. `v` is loudness, `p` from -1 left to 1 right. */
inline void perform(Mixer& m, Noise_ what, float at, float v, float p, float big, float lasts) {
  switch (what) {
    case Noise_::Cannon: m.play("cannon", at, .72f * v, p, big); break;
    case Noise_::Heavy: m.play("heavy", at, 1.3f * v, p, big); break;
    case Noise_::Rattle: m.play("scout", at, .35f * v, p, big); break;
    case Noise_::Flame: m.play("flame", at, .6f * v, p, clamp(.65f / lasts, .45f, 1.f)); break;
    case Noise_::Zap: m.play("arc", at, .55f * v, p, big); break;
    case Noise_::Rocket: m.play("rocket", at, .8f * v, p, big); break;
    case Noise_::Boom: m.play("boom", at, 1.f * v, p, big); break;
    case Noise_::Burst: m.play("burst", at, .9f * v, p, big); break;
    case Noise_::Flak: m.play("scout", at, .65f * v, p, .72f); break;
    case Noise_::Harpoon: m.play("clank", at, .65f * v, p, big); break;
    case Noise_::Nitro: m.play("nitro", at, .55f * v, p, big); break;
    case Noise_::Whistle: m.play("whistle", at, .25f * v, p, big); break;
    case Noise_::Clang: m.play("hit", at, .65f * v, p, big); break;
    case Noise_::Plane: m.play("planes", at, .65f * v, p, big); break;
    case Noise_::Impact: m.play("bomb", at, 1.5f * v, p, big); break;
    case Noise_::Whoosh: m.play("whoosh", at, .5f * v, p, big); break;
    case Noise_::Thud: m.play("heavy", at, 1.2f * v, p, big); break;
  }
  if (what == Noise_::Thud) m.play("heavy", at + BEAT, v, p, .8f);
  if (what == Noise_::Harpoon) m.play("scout", at, .6f * v, p);
}

inline int recordSound(const Library& cast, const string& file, const string& folder) {
  const float STEP = 1.f / 30; Mixer m(FILM, folder); vector<float> tanks, bikes, wind; int count = 0;
  for (int f = 0; f * STEP < FILM; f++) {
    Scene s = sceneAt(cast, f * STEP); const Camera& k = s.camera; V3 ahead = norm(k.look - k.eye), right = norm(cross(ahead, UP)); float hush = 1 - s.black; tanks.push_back(s.engines * hush); bikes.push_back(s.bikes * hush); wind.push_back(s.wind * hush);
    for (auto& c : s.cues) {
      if (c.at < s.t || c.at >= s.t + STEP) continue; V3 to = c.where - k.eye; float away = len(to), near_ = 1 / (1 + away * .055f), pan = clamp(dot(to, right) / std::max(away, 1.f) * 1.2f, -.8f, .8f); count++;
      bool lasting = c.what == Noise_::Flame; perform(m, c.what, f * STEP + c.at - s.t, .62f * near_ * (lasting ? 1 : std::min(1.6f, c.loud)), pan, .88f + .24f * cell(f, count), lasting ? c.loud : 0);
    }
  }
  m.ambience("diesel", tanks, .3f);
  m.ambience("bike", bikes, .2f);
  m.ambience("wind", wind, .13f);
  if (!m.save(file)) { std::fprintf(stderr, "cannot write %s\n", file.c_str()); return 1; } std::printf("%d sounds written to %s\n", count, file.c_str()); return 0;
}
