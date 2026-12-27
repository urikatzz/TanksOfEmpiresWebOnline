// The desert the battle is fought in: ground, table mountains and the evening sky.
#pragma once
#include "geometry.h"

namespace land {
/** Height of the ground. Nearly flat where the fighting is, dunes further out. */
inline float height(float x, float z) {
  float far_ = smooth(45, 150, std::hypot(x, z));
  return (vnoise(x * .07f + 40, z * .07f + 11) - .5f) * 1.1f + (vnoise(x * .38f, z * .38f) - .5f) * .16f + far_ * (vnoise(x * .021f + 9, z * .021f) * 9 - 2.5f);
}
inline V3 onGround(V3 p, float above = 0) { return {p.x, height(p.x, p.z) + above, p.z}; }
inline V3 normal(float x, float z, float e = .35f) { return norm({height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)}); }

/** Colour of the bare ground, before any light. */
inline V3 soil(V3 p) {
  float patch = vnoise(p.x * .16f + 3, p.z * .16f), fine = vnoise(p.x * 1.7f, p.z * 1.7f), grit = vnoise(p.x * 9, p.z * 9);
  V3 c = mix(V3{.43f, .205f, .098f}, V3{.62f, .345f, .17f}, smooth(.3f, .7f, patch * .7f + fine * .3f));
  float crack = std::fabs(vnoise(p.x * .9f + 7, p.z * .9f) - .5f) + .03f * grit; c = c * mix(.72f, 1, smooth(.0f, .035f, crack));
  if (cell((int)std::floor(p.x * 3.1f), (int)std::floor(p.z * 3.1f), 5) > .93f) { float a = fract(p.x * 3.1f) - .5f, b = fract(p.z * 3.1f) - .5f; if (a * a + b * b < .05f + .06f * grit) c = b > .08f ? c * .55f : c * 1.25f; } // pebbles
  return c * (.88f + .24f * grit);
}
/** Table mountains are striped in level layers. */
inline V3 cliff(V3 p) {
  float level = p.y + 1.6f * vnoise(p.x * .06f, p.z * .06f), band = vnoise(level * .55f, 3.5f), fine = vnoise(level * 2.6f, 9);
  float gully = vnoise(p.x * .5f + p.z * .5f, p.y * .05f); return mix(V3{.40f, .16f, .085f}, V3{.74f, .38f, .2f}, band * .75f + fine * .25f) * mix(.7f, 1.05f, gully);
}

/** The evening sky in a direction: fire low down, teal above, with clouds in flat painted steps. */
inline V3 sky(V3 d, V3 sun, float t) {
  float e = std::max(d.y, 0.f), s = std::max(0.f, dot(d, sun)); V3 flat = norm({d.x, 0, d.z}), sunFlat = norm({sun.x, 0, sun.z}); float side = dot(flat, sunFlat) * .5f + .5f; side *= side;
  V3 low = mix(V3{.40f, .20f, .23f}, V3{1.45f, .52f, .10f}, side), mid = mix(V3{.13f, .17f, .26f}, V3{.62f, .24f, .17f}, side), high{.055f, .20f, .27f}, top{.02f, .085f, .15f};
  V3 c = e < .13f ? mix(low, mid, fade(e / .13f)) : e < .34f ? mix(mid, high, fade((e - .13f) / .21f)) : mix(high, top, fade(clamp((e - .34f) / .4f)));
  c += V3{1.3f, .50f, .12f} * (std::pow(s, 18.f) * .5f);
  if (d.y > .015f) {
    float k = 1 / (d.y + .10f), x = d.x * k * 1.5f + t * .012f, y = d.z * k * 1.5f; float n = ridges(x * .9f, y * 1.5f, 5), lit = n - ridges(x * .9f + sun.x * .16f, y * 1.5f + sun.z * .2f, 4);
    float cover = smooth(.49f, .52f, n) * smooth(.015f, .07f, d.y), deep = smooth(.58f, .60f, n);
    V3 rim = mix(V3{.80f, .34f, .27f}, V3{2.3f, .98f, .24f}, side), body = mix(V3{.17f, .12f, .20f}, V3{.70f, .20f, .11f}, side), belly = body * .58f;
    c = mix(c, mix(mix(rim, body, smooth(-.02f, .02f, -lit + .01f)), belly, deep * .8f), cover * .92f);
  }
  c += V3{2.2f, 1.1f, .35f} * (std::pow(s, 260.f) * .8f); return s > .99905f ? V3{6, 4.3f, 2.3f} : c; // nothing covers the sun
}
/** What distance fades to in a direction. */
inline V3 air(V3 d, V3 sun) { float side = dot(norm({d.x, 0, d.z}), norm({sun.x, 0, sun.z})) * .5f + .5f; return mix(V3{.23f, .15f, .22f}, V3{.92f, .36f, .15f}, side * side * side); }

struct Facet { V3 p[3], n[3]; };
/** Table mountains all around, made once. */
inline const vector<Facet>& mesas() {
  static const vector<Facet> all = [] {
    vector<Facet> out; const int SIDES = 56; const float LEVEL[] = {-6, 0, .34f, .36f, .66f, .7f, .97f, 1}, OUT[] = {1.95f, 1.55f, 1.22f, 1.08f, 1.03f, .93f, .88f, .8f}; const int LEVELS = 8;
    for (int m = 0; m < 30; m++) {
      float a = m * TAU / 30 + cell(m, 1) * .16f, far_ = 170 + 260 * cell(m, 2), h = 20 + 46 * cell(m, 3) * (far_ / 300), r = 16 + 46 * cell(m, 4), cx = std::cos(a) * far_, cz = std::sin(a) * far_, base = height(cx, cz) - 2;
      auto at = [&](int l, int i) { float b = (i % SIDES) * TAU / SIDES, n = .72f + .5f * ridges(std::cos(b) * 1.7f + m * 9, std::sin(b) * 1.7f, 4) + .16f * vnoise(std::cos(b) * 7 + m, std::sin(b) * 7); return V3{cx + std::cos(b) * r * n * OUT[l], base + std::max(LEVEL[l], -.1f) * h, cz + std::sin(b) * r * n * OUT[l] * .8f}; };
      auto put = [&](V3 p, V3 q, V3 s) { V3 n = norm(cross(q - p, s - p)); out.push_back({{p, q, s}, {n, n, n}}); };
      for (int l = 0; l + 1 < LEVELS; l++) for (int i = 0; i < SIDES; i++) { V3 p = at(l, i), q = at(l, i + 1), s = at(l + 1, i), v = at(l + 1, i + 1); put(p, s, q); put(q, s, v); }
      V3 top{cx, base + h, cz}; for (int i = 0; i < SIDES; i++) put(at(LEVELS - 1, i), top, at(LEVELS - 1, i + 1));
    }
    return out;
  }();
  return all;
}
}  // namespace land
