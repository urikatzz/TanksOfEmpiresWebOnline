// Placing and turning things in space, and the noise everything rough is made of.
#pragma once
#include "anystyle.h"

inline V3 mix(V3 a, V3 b, float k) { return a + (b - a) * k; }
inline V3 operator-(V3 a) { return {-a.x, -a.y, -a.z}; }
inline V3& operator+=(V3& a, V3 b) { return a = a + b; }
constexpr V3 UP{0, 1, 0};

/** A rotation, a scale and a position: three axes and an origin. Models face +z, with +x to their left. */
struct Affine {
  V3 x{1, 0, 0}, y{0, 1, 0}, z{0, 0, 1}, o;
  V3 dir(V3 v) const { return x * v.x + y * v.y + z * v.z; }
  V3 point(V3 v) const { return dir(v) + o; }
  Affine operator*(const Affine& m) const { return {dir(m.x), dir(m.y), dir(m.z), point(m.o)}; }
  Affine sized(float k) const { return {x * k, y * k, z * k, o}; }
};
inline Affine moveTo(V3 o) { Affine m; m.o = o; return m; }
inline Affine turnX(float a) { float c = std::cos(a), s = std::sin(a); return {{1, 0, 0}, {0, c, s}, {0, -s, c}, {}}; }
inline Affine turnY(float a) { float c = std::cos(a), s = std::sin(a); return {{c, 0, -s}, {0, 1, 0}, {s, 0, c}, {}}; }
inline Affine turnZ(float a) { float c = std::cos(a), s = std::sin(a); return {{c, s, 0}, {-s, c, 0}, {0, 0, 1}, {}}; }
/** Stands on a slope: `up` is the ground's normal, `ahead` roughly where to look. */
inline Affine standing(V3 o, V3 up, V3 ahead) { V3 z = norm(ahead - up * dot(ahead, up)); return {cross(up, z), up, z, o}; }
inline float yawOf(V3 d) { return std::atan2(d.x, d.z); }
inline float wrap(float a) { return a - TAU * std::floor((a + PI) / TAU); }

// Integer hashing: the paintbox hashes with sin(), which is too slow for a noise lookup in every pixel.
inline float cell(int x, int y, int z = 0) {
  uint32_t h = (uint32_t)x * 73856093u ^ (uint32_t)y * 19349663u ^ (uint32_t)z * 83492791u;
  h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12; h *= 0x297a2d39u; h ^= h >> 15; return (float)(h >> 8) * (1.f / 16777216.f);
}
inline float fade(float u) { return u * u * (3 - 2 * u); }
inline float vnoise(float x, float y) {
  float i = std::floor(x), j = std::floor(y), u = fade(x - i), v = fade(y - j); int X = (int)i, Y = (int)j;
  return mix(mix(cell(X, Y), cell(X + 1, Y), u), mix(cell(X, Y + 1), cell(X + 1, Y + 1), u), v);
}
inline float vnoise(V3 p) {
  float i = std::floor(p.x), j = std::floor(p.y), k = std::floor(p.z), u = fade(p.x - i), v = fade(p.y - j), w = fade(p.z - k); int X = (int)i, Y = (int)j, Z = (int)k;
  auto layer = [&](int z) { return mix(mix(cell(X, Y, z), cell(X + 1, Y, z), u), mix(cell(X, Y + 1, z), cell(X + 1, Y + 1, z), u), v); };
  return mix(layer(Z), layer(Z + 1), w);
}
inline float ridges(float x, float y, int octaves) { float s = 0, a = .5f; for (int k = 0; k < octaves; k++) { s += a * vnoise(x, y); x = x * 2.03f + 17; y = y * 2.03f + 9; a *= .5f; } return s; }
/** A repeatable random number for the `k`-th property of particle `i` in cloud `seed`. */
inline float rnd(int seed, int i, int k) { return cell(seed * 131 + 7, i * 17 + 3, k); }
inline float spread(int seed, int i, int k) { return rnd(seed, i, k) * 2 - 1; }
