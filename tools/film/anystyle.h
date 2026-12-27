// anystyle.h - one-file C++ video paintbox. No libraries. Written by Claude Opus 5.6 for AIVZA, 2026. MIT licence.
// You write:   void draw(Canvas& c, float t) { ... }        t = seconds since the start
// Then:        int main(){ return makeVideo("out.mp4", 1920,1080,30, 6.0f, draw); }
// It paints frames on many CPU threads and pipes them into ffmpeg. draw() must depend only on t (no saved state).
#pragma once
#define _CRT_SECURE_NO_WARNINGS
#include <algorithm>
#include <atomic>
#include <cmath>
#include <condition_variable>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <functional>
#include <map>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <vector>
#ifdef _WIN32
#define AS_POPEN(c) _popen(c, "wb")
#define AS_PCLOSE _pclose
#else
#define AS_POPEN(c) popen(c, "w")
#define AS_PCLOSE pclose
#endif
using std::string; using std::vector;
constexpr float PI = 3.14159265f, TAU = 6.2831853f;

// ---------- small maths ----------
struct V2 { float x = 0, y = 0; };
inline V2 operator+(V2 a, V2 b) { return {a.x + b.x, a.y + b.y}; } inline V2 operator-(V2 a, V2 b) { return {a.x - b.x, a.y - b.y}; }
inline V2 operator*(V2 a, float s) { return {a.x * s, a.y * s}; } inline float dot(V2 a, V2 b) { return a.x * b.x + a.y * b.y; } inline float len(V2 a) { return std::sqrt(dot(a, a)); }
struct V3 { float x = 0, y = 0, z = 0; };
inline V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; } inline V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline V3 operator*(V3 a, float s) { return {a.x * s, a.y * s, a.z * s}; } inline V3 operator*(V3 a, V3 b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
inline float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; } inline float len(V3 a) { return std::sqrt(dot(a, a)); }
inline V3 norm(V3 a) { float l = len(a); return l > 0 ? a * (1 / l) : a; } inline V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline float clamp(float x, float a = 0, float b = 1) { return x < a ? a : x > b ? b : x; }
inline float mix(float a, float b, float p) { return a + (b - a) * p; }
inline float smooth(float a, float b, float x) { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }
inline float fract(float x) { return x - std::floor(x); }
// progress 0..1 of something that starts at t0 and lasts d seconds, then an ease
inline float prog(float t, float t0, float d) { return clamp((t - t0) / d); }
inline float easeOut(float p) { p = 1 - clamp(p); return 1 - p * p * p; }
inline float easeInOut(float p) { p = clamp(p); return p < .5f ? 4 * p * p * p : 1 - std::pow(-2 * p + 2, 3.f) / 2; }
inline float easeBack(float p) { p = clamp(p) - 1; return 1 + 2.7f * p * p * p + 1.7f * p * p; }          // overshoots a little: "pop"
inline float spring(float p) { p = std::max(0.f, p); return 1 - std::exp(-6 * p) * std::cos(13 * p); }
inline float hash(float n) { return fract(std::sin(n * 127.1f + 11.7f) * 43758.5453f); }                  // same number in, same random out
inline float hash(float a, float b) { return hash(a * 57.31f + b * 113.7f); }
inline float noise(float x, float y) { float i = std::floor(x), j = std::floor(y), u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
inline float fbm(float x, float y, int o = 4) { float s = 0, a = .5f; for (int k = 0; k < o; k++) { s += a * noise(x, y); x = x * 2.03f + 17; y = y * 2.03f + 9; a *= .5f; } return s; }

// ---------- colour ----------
struct Col { float r = 0, g = 0, b = 0, a = 1; Col() {} Col(float r, float g, float b, float a = 1) : r(r), g(g), b(b), a(a) {}
  Col(const char* h, float al = 1) { unsigned v = (unsigned)std::strtoul(h + (*h == '#'), nullptr, 16); r = (v >> 16 & 255) / 255.f; g = (v >> 8 & 255) / 255.f; b = (v & 255) / 255.f; a = al; }
  Col alpha(float k) const { return {r, g, b, a * k}; } };
inline Col mix(Col p, Col q, float k) { return {mix(p.r, q.r, k), mix(p.g, q.g, k), mix(p.b, q.b, k), mix(p.a, q.a, k)}; }
inline Col operator*(Col c, float k) { return {c.r * k, c.g * k, c.b * k, c.a}; }
inline float luma(Col c) { return .299f * c.r + .587f * c.g + .114f * c.b; }
// a paint is a flat colour, or a function (x,y in the shape's own units) -> colour
struct Paint { Col c; std::function<Col(float, float)> f; Paint(Col c) : c(c) {} Paint(const char* h) : c(h) {} Paint(std::function<Col(float, float)> f) : f(std::move(f)) {} };
inline Paint gradY(float y0, float y1, Col a, Col b) { return Paint([=](float, float y) { return mix(a, b, clamp((y - y0) / (y1 - y0))); }); }
inline Paint gradX(float x0, float x1, Col a, Col b) { return Paint([=](float x, float) { return mix(a, b, clamp((x - x0) / (x1 - x0))); }); }
inline Paint gradR(float cx, float cy, float r, Col a, Col b) { return Paint([=](float x, float y) { return mix(a, b, clamp(std::hypot(x - cx, y - cy) / r)); }); }

struct Mat { float a = 1, b = 0, c = 0, d = 1, e = 0, f = 0; V2 operator()(V2 p) const { return {a * p.x + c * p.y + e, b * p.x + d * p.y + f}; }
  Mat operator*(const Mat& m) const { return {a * m.a + c * m.b, b * m.a + d * m.b, a * m.c + c * m.d, b * m.c + d * m.d, a * m.e + c * m.f + e, b * m.e + d * m.f + f}; }
  float scale() const { return std::sqrt(std::fabs(a * d - b * c)); } Mat inv() const { float k = a * d - b * c; k = k ? 1 / k : 0; return {d * k, -b * k, -c * k, a * k, (c * f - d * e) * k, (b * e - a * f) * k}; } };

// ---------- shapes ----------
struct Path { vector<vector<V2>> s; vector<char> closed;
  Path& move(float x, float y) { s.push_back({{x, y}}); closed.push_back(0); return *this; } Path& line(float x, float y) { if (s.empty()) return move(x, y); s.back().push_back({x, y}); return *this; }
  Path& close() { if (!closed.empty()) closed.back() = 1; return *this; }
  Path& quad(float cx, float cy, float x, float y) { V2 a = s.back().back(), c{cx, cy}, b{x, y}; int n = 12; for (int i = 1; i <= n; i++) { float t = i / (float)n, u = 1 - t; s.back().push_back(a * (u * u) + c * (2 * u * t) + b * (t * t)); } return *this; }
  Path& cubic(float x1, float y1, float x2, float y2, float x, float y) { V2 a = s.back().back(), p{x1, y1}, q{x2, y2}, b{x, y}; int n = 18; for (int i = 1; i <= n; i++) { float t = i / (float)n, u = 1 - t; s.back().push_back(a * (u * u * u) + p * (3 * u * u * t) + q * (3 * u * t * t) + b * (t * t * t)); } return *this; }
  Path& add(const Path& o) { s.insert(s.end(), o.s.begin(), o.s.end()); closed.insert(closed.end(), o.closed.begin(), o.closed.end()); return *this; }
  // first part of the outline, k = 0..1. Use it to make a line draw itself
  Path part(float k) const { float L = 0; for (size_t i = 0; i < s.size(); i++) { size_t n = s[i].size(); for (size_t j = 1; j < n + (closed[i] ? 1 : 0); j++) L += len(s[i][j % n] - s[i][j - 1]); } float left = L * clamp(k); Path o;
    for (size_t i = 0; i < s.size() && left > 0; i++) { size_t n = s[i].size(); o.move(s[i][0].x, s[i][0].y); for (size_t j = 1; j < n + (closed[i] ? 1 : 0) && left > 0; j++) { V2 a = s[i][j - 1], b = s[i][j % n]; float l = len(b - a); if (l > left) b = a + (b - a) * (left / l); o.line(b.x, b.y); left -= l; } } return o; } };
inline Path poly(std::initializer_list<V2> p) { Path q; for (V2 v : p) q.line(v.x, v.y); return q.close(); }
inline Path poly(const vector<V2>& p, bool cl = true) { Path q; for (V2 v : p) q.line(v.x, v.y); if (cl) q.close(); return q; }
inline Path rect(float x, float y, float w, float h) { return poly({{x, y}, {x + w, y}, {x + w, y + h}, {x, y + h}}); }
inline Path ellipse(float cx, float cy, float rx, float ry, int n = 0) { if (!n) n = (int)clamp(std::max(rx, ry) * 1.2f, 16, 160); Path p; for (int i = 0; i < n; i++) p.line(cx + rx * std::cos(TAU * i / n), cy + ry * std::sin(TAU * i / n)); return p.close(); }
inline Path circle(float cx, float cy, float r) { return ellipse(cx, cy, r, r); }
inline Path arc(float cx, float cy, float r, float a0, float a1) { Path p; int n = 6 + (int)(std::fabs(a1 - a0) * 14); for (int i = 0; i <= n; i++) { float a = mix(a0, a1, i / (float)n); p.line(cx + r * std::cos(a), cy + r * std::sin(a)); } return p; }
inline Path rrect(float x, float y, float w, float h, float r) { r = std::min(r, std::min(w, h) / 2); Path p; const float cx[4] = {x + w - r, x + w - r, x + r, x + r}, cy[4] = {y + r, y + h - r, y + h - r, y + r}; for (int k = 0; k < 4; k++) for (int i = 0; i <= 10; i++) { float a = -PI / 2 + k * PI / 2 + i * PI / 20; p.line(cx[k] + r * std::cos(a), cy[k] + r * std::sin(a)); } return p.close(); }
inline Path line(float x0, float y0, float x1, float y1) { Path p; return p.move(x0, y0).line(x1, y1); }
inline Path star(float cx, float cy, float R, float r, int n = 5, float rot = -PI / 2) { Path p; for (int i = 0; i < 2 * n; i++) { float a = rot + PI * i / n, q = i % 2 ? r : R; p.line(cx + q * std::cos(a), cy + q * std::sin(a)); } return p.close(); }

// ---------- fonts: reads .ttf outlines directly ----------
struct Font { vector<uint8_t> d; std::map<string, uint32_t> tb; int upm = 1000, nhm = 0, locFmt = 0; float asc = .8f, desc = -.2f; std::map<uint32_t, int> cm; mutable std::map<int, Path> cache; mutable std::mutex mx;
  uint16_t u16(size_t p) const { return p + 1 < d.size() ? d[p] << 8 | d[p + 1] : 0; } int16_t i16(size_t p) const { return (int16_t)u16(p); } uint32_t u32(size_t p) const { return (uint32_t)u16(p) << 16 | u16(p + 2); }
  uint32_t T(const char* n) const { auto i = tb.find(n); return i == tb.end() ? 0 : i->second; }
  explicit Font(const string& file) { std::ifstream f(file, std::ios::binary); d.assign(std::istreambuf_iterator<char>(f), {}); if (d.size() < 100) { std::fprintf(stderr, "font missing: %s\n", file.c_str()); std::exit(2); }
    int n = u16(4); for (int i = 0; i < n; i++) tb[string((char*)&d[12 + i * 16], 4)] = u32(12 + i * 16 + 8); upm = u16(T("head") + 18); locFmt = i16(T("head") + 50); nhm = u16(T("hhea") + 34); asc = i16(T("hhea") + 4) / (float)upm; desc = i16(T("hhea") + 6) / (float)upm;
    if (!T("glyf")) { std::fprintf(stderr, "font has no TrueType outlines: %s\n", file.c_str()); std::exit(2); }
    uint32_t c = T("cmap"); int k = u16(c + 2); for (int i = 0; i < k; i++) { uint32_t s = c + u32(c + 4 + i * 8 + 4); if (u16(s) == 4) { int sc = u16(s + 6) / 2; for (int j = 0; j < sc; j++) { int e = u16(s + 14 + j * 2), b = u16(s + 16 + sc * 2 + j * 2), dl = i16(s + 16 + sc * 4 + j * 2); uint32_t rp = s + 16 + sc * 6 + j * 2; int ro = u16(rp); for (int u = b; u <= e && u != 0xFFFF; u++) { int g = ro ? u16(rp + ro + (u - b) * 2) : u; if (!ro || g) g = (g + dl) & 0xFFFF; if (g) cm[u] = g; } } }
      else if (u16(s) == 12) { uint32_t ng = u32(s + 12); for (uint32_t j = 0; j < ng; j++) { uint32_t a = u32(s + 16 + j * 12), b = u32(s + 20 + j * 12), g = u32(s + 24 + j * 12); for (uint32_t u = a; u <= b && u - a < 70000; u++) cm[u] = g + u - a; } } } }
  int gid(uint32_t u) const { auto i = cm.find(u); return i == cm.end() ? 0 : i->second; }
  float adv(int g) const { return u16(T("hmtx") + 4 * std::min(g, nhm - 1)) / (float)upm; }
  void raw(int g, Path& o, Mat m, int depth = 0) const { uint32_t L = T("loca"), a = locFmt ? u32(L + g * 4) : u16(L + g * 2) * 2u, b = locFmt ? u32(L + g * 4 + 4) : u16(L + g * 2 + 2) * 2u; if (a == b || depth > 4) return; size_t p = T("glyf") + a; int nc = i16(p); p += 10;
    if (nc < 0) { int fl; do { fl = u16(p); int gi = u16(p + 2); p += 4; float e, f; if (fl & 1) { e = i16(p); f = i16(p + 2); p += 4; } else { e = (int8_t)d[p]; f = (int8_t)d[p + 1]; p += 2; } Mat k; k.e = e; k.f = f; auto F = [&](size_t q) { return i16(q) / 16384.f; };
        if (fl & 8) { k.a = k.d = F(p); p += 2; } else if (fl & 0x40) { k.a = F(p); k.d = F(p + 2); p += 4; } else if (fl & 0x80) { k.a = F(p); k.b = F(p + 2); k.c = F(p + 4); k.d = F(p + 6); p += 8; } raw(gi, o, m * k, depth + 1); } while (fl & 0x20); return; }
    vector<int> en(nc); for (int i = 0; i < nc; i++, p += 2) en[i] = u16(p); if (!nc) return; int n = en.back() + 1; p += 2 + u16(p); vector<uint8_t> fl; while ((int)fl.size() < n && p < d.size()) { uint8_t f = d[p++]; fl.push_back(f); if (f & 8) { int r = d[p++]; while (r--) fl.push_back(f); } }
    vector<V2> v(n); int x = 0, y = 0; for (int i = 0; i < n; i++) { if (fl[i] & 2) { int q = d[p++]; x += fl[i] & 16 ? q : -q; } else if (!(fl[i] & 16)) { x += i16(p); p += 2; } v[i].x = (float)x; } for (int i = 0; i < n; i++) { if (fl[i] & 4) { int q = d[p++]; y += fl[i] & 32 ? q : -q; } else if (!(fl[i] & 32)) { y += i16(p); p += 2; } v[i].y = (float)y; }
    int st = 0; for (int c = 0; c < nc; c++) { int k = en[c] - st + 1; if (k > 1) { auto P = [&](int i) { return m(v[st + i % k]); }; auto on = [&](int i) { return fl[st + i % k] & 1; }; int s0 = 0; while (s0 < k && !on(s0)) s0++; V2 s; if (s0 == k) { s0 = 0; s = (P(0) + P(k - 1)) * .5f; o.move(s.x, s.y); s0 = -1; } else { s = P(s0); o.move(s.x, s.y); }
        for (int i = 1; i <= k; i++) { int j = s0 + i; if (j < 0) j += k; if (on(j)) { V2 q = P(j); o.line(q.x, q.y); } else { V2 q = P(j), e = i == k ? s : on(j + 1) ? P(j + 1) : (q + P(j + 1)) * .5f; V2 A = o.s.back().back(); for (int z = 1; z <= 7; z++) { float t = z / 7.f, u = 1 - t; V2 r = A * (u * u) + q * (2 * u * t) + e * (t * t); o.line(r.x, r.y); } if (i < k && on(j + 1)) i++; } } o.close(); } st = en[c] + 1; } }
  const Path& glyph(int g) const { std::lock_guard<std::mutex> l(mx); auto i = cache.find(g); if (i != cache.end()) return i->second; Path p; Mat m; m.a = 1.f / upm; m.d = -1.f / upm; raw(g, p, m); return cache[g] = p; }
  static vector<uint32_t> utf8(const string& s) { vector<uint32_t> o; for (size_t i = 0; i < s.size();) { uint8_t c = s[i]; int n = c < 128 ? 1 : c < 224 ? 2 : c < 240 ? 3 : 4; uint32_t u = n == 1 ? c : c & (0xFF >> (n + 1)); for (int k = 1; k < n && i + k < s.size(); k++) u = u << 6 | (s[i + k] & 63); o.push_back(u); i += n; } return o; }
  float width(const string& s, float px, float track = 0) const { float w = 0; for (uint32_t u : utf8(s)) w += adv(gid(u)) * px + track; return w - (s.empty() ? 0 : track); }
  // outline of a line of text; align 0 left, .5 centre, 1 right; y = baseline
  Path outline(const string& s, float x, float y, float px, float align = 0, float track = 0) const { Path o; x -= width(s, px, track) * align; for (uint32_t u : utf8(s)) { int g = gid(u); const Path& q = glyph(g); size_t b = o.s.size(); o.add(q); for (size_t i = b; i < o.s.size(); i++) for (V2& v : o.s[i]) v = {x + v.x * px, y + v.y * px}; x += adv(g) * px + track; } return o; } };

struct Image { int w = 0, h = 0; vector<uint8_t> px; /* RGBA */ Col at(float x, float y) const { if (!w) return {0, 0, 0, 0}; x = clamp(x - .5f, 0, w - 1.001f); y = clamp(y - .5f, 0, h - 1.001f); int i = (int)x, j = (int)y, i1 = std::min(i + 1, w - 1), j1 = std::min(j + 1, h - 1); float u = x - i, v = y - j; float o[4]; for (int k = 0; k < 4; k++) o[k] = mix(mix(px[(j * w + i) * 4 + k], px[(j * w + i1) * 4 + k], u), mix(px[(j1 * w + i) * 4 + k], px[(j1 * w + i1) * 4 + k], u), v) / 255.f; return {o[0], o[1], o[2], o[3]}; } };

// ---------- the canvas ----------
enum Blend { NORMAL, ADD, MULTIPLY, SCREEN };
struct Canvas { int w, h; vector<float> p; /* premultiplied RGBA */ Mat m; float a = 1; Blend blend = NORMAL; vector<std::pair<Mat, float>> st; vector<float> cov; vector<vector<float>> pool; vector<vector<float>> clips;
  Canvas(int w, int h) : w(w), h(h), p((size_t)w * h * 4, 0.f), cov((size_t)(w + 2) * (h + 1), 0.f) {}
  void save() { st.push_back({m, a}); } void restore() { m = st.back().first; a = st.back().second; st.pop_back(); }
  void translate(float x, float y) { Mat k; k.e = x; k.f = y; m = m * k; } void scale(float x, float y) { Mat k; k.a = x; k.d = y; m = m * k; } void scale(float s) { scale(s, s); }
  void rotate(float r) { Mat k; k.a = std::cos(r); k.b = std::sin(r); k.c = -k.b; k.d = k.a; m = m * k; }
  void at(float x, float y, float s, float r, const std::function<void()>& f) { save(); translate(x, y); rotate(r); scale(s); f(); restore(); }
  void clear(Col c) { for (size_t i = 0; i < p.size(); i += 4) { p[i] = c.r * c.a; p[i + 1] = c.g * c.a; p[i + 2] = c.b * c.a; p[i + 3] = c.a; } }
  Col get(int x, int y) const { x = std::min(std::max(x, 0), w - 1); y = std::min(std::max(y, 0), h - 1); const float* q = &p[((size_t)y * w + x) * 4]; return {q[0], q[1], q[2], q[3]}; }
  void put(int x, int y, Col c, float k = 1) { if (x < 0 || y < 0 || x >= w || y >= h) return; if (!clips.empty()) k *= clips.back()[(size_t)y * w + x]; float A = clamp(c.a * k); if (A <= 0) return; float* q = &p[((size_t)y * w + x) * 4]; float s[3] = {c.r, c.g, c.b};
    if (blend == NORMAL) for (int i = 0; i < 3; i++) q[i] = s[i] * A + q[i] * (1 - A); else if (blend == ADD) for (int i = 0; i < 3; i++) q[i] += s[i] * A; else if (blend == MULTIPLY) for (int i = 0; i < 3; i++) q[i] *= 1 - A + s[i] * A; else for (int i = 0; i < 3; i++) q[i] = 1 - (1 - q[i]) * (1 - s[i] * A);
    if (blend != MULTIPLY) q[3] = A + q[3] * (1 - A); }
  // exact-coverage filler: every edge writes signed area, a running sum along the row gives anti-aliased coverage
  template <class F> void cover(const Path& P, const Mat& M, F out) { float x0 = 1e9f, y0 = 1e9f, x1 = -1e9f, y1 = -1e9f; vector<vector<V2>> q(P.s.size()); for (size_t i = 0; i < P.s.size(); i++) for (V2 v : P.s[i]) { v = M(v); if (!(std::fabs(v.x) < 1e6f && std::fabs(v.y) < 1e6f)) return; q[i].push_back(v); x0 = std::min(x0, v.x); x1 = std::max(x1, v.x); y0 = std::min(y0, v.y); y1 = std::max(y1, v.y); }
    int X0 = std::max(0, (int)std::floor(x0)), X1 = std::min(w - 1, (int)std::ceil(x1)), Y0 = std::max(0, (int)std::floor(y0)), Y1 = std::min(h - 1, (int)std::ceil(y1)); if (X0 > X1 || Y0 > Y1) return; int W = X1 - X0 + 1; size_t S = w + 2; for (int y = Y0; y <= Y1; y++) std::fill_n(&cov[y * S], W + 2, 0.f);
    for (auto& c : q) for (size_t i = 0; i < c.size(); i++) { V2 A = c[i], B = c[(i + 1) % c.size()]; if (A.y == B.y) continue; float dir = 1; if (A.y > B.y) { std::swap(A, B); dir = -1; } if (B.y <= Y0 || A.y >= Y1 + 1) continue; float dx = (B.x - A.x) / (B.y - A.y); float ya = std::max(A.y, (float)Y0), yb = std::min(B.y, (float)Y1 + 1), x = A.x + (ya - A.y) * dx - X0;
        for (int y = (int)ya; y <= Y1 && (float)y < yb; y++) { float t0 = std::max(ya, (float)y), t1 = std::min(yb, y + 1.f), dy = t1 - t0; if (dy <= 0) continue; float xn = x + dx * dy, xa = clamp(std::min(x, xn), 0, (float)W), xb = clamp(std::max(x, xn), 0, (float)W), D = dir * dy; float* r = &cov[y * S]; int i0 = (int)xa, i1 = (int)std::ceil(xb);
          if (i1 <= i0 + 1) { float k = .5f * (xa + xb) - i0; r[i0] += D * (1 - k); r[i0 + 1] += D * k; }
          else { float s = 1 / (xb - xa), f0 = 1 - (xa - i0), a0 = .5f * s * f0 * f0, f1 = xb - i1 + 1, am = .5f * s * f1 * f1; r[i0] += D * a0; if (i1 == i0 + 2) r[i0 + 1] += D * (1 - a0 - am); else { float a1 = s * (1.5f - (xa - i0)); r[i0 + 1] += D * (a1 - a0); for (int k = i0 + 2; k < i1 - 1; k++) r[k] += D * s; float a2 = a1 + (i1 - i0 - 3) * s; r[i1 - 1] += D * (1 - a2 - am); } r[i1] += D * am; } x = xn; } }
    for (int y = Y0; y <= Y1; y++) { float acc = 0; float* r = &cov[y * S]; for (int i = 0; i < W; i++) { acc += r[i]; float k = std::min(1.f, std::fabs(acc)); if (k > .003f) out(X0 + i, y, k); } } }
  void fill(const Path& P, const Paint& c) { if (a <= 0) return; if (!c.f) cover(P, m, [&](int x, int y, float k) { put(x, y, c.c, k * a); }); else { Mat I = m.inv(); cover(P, m, [&](int x, int y, float k) { V2 u = I({x + .5f, y + .5f}); put(x, y, c.f(u.x, u.y), k * a); }); } }
  static Path outlineOf(const Path& P, float W) { Path o; float r = W / 2; auto dotp = [&](V2 c) { int n = (int)clamp(r * 1.5f, 8, 40); o.s.emplace_back(); o.closed.push_back(1); for (int i = 0; i < n; i++) o.s.back().push_back({c.x + r * std::cos(TAU * i / n), c.y + r * std::sin(TAU * i / n)}); };
    for (size_t i = 0; i < P.s.size(); i++) { auto& s = P.s[i]; size_t n = s.size(); for (size_t j = 0; j < n; j++) dotp(s[j]); for (size_t j = 1; j < n + (P.closed[i] ? 1 : 0); j++) { V2 A = s[j - 1], B = s[j % n], d = B - A; float l = len(d); if (l < 1e-4f) continue; V2 q{-d.y / l * r, d.x / l * r}; o.s.push_back({A - q, B - q, B + q, A + q}); o.closed.push_back(1); } } return o; }
  void stroke(const Path& P, float W, const Paint& c) { fill(outlineOf(P, W), c); }                       // round caps and joins
  void text(const Font& f, const string& s, float x, float y, float px, const Paint& c, float align = .5f, float track = 0) { fill(f.outline(s, x, y, px, align, track), c); }
  void image(const Image& im, float x, float y, float W, float H, float r = 0) { if (!im.w) return; float sx = im.w / W, sy = im.h / H; fill(r > 0 ? rrect(x, y, W, H, r) : rect(x, y, W, H), Paint([&, sx, sy, x, y](float u, float v) { return im.at((u - x) * sx, (v - y) * sy); })); }
  // everything drawn inside f is kept inside the shape
  void clip(const Path& P, const std::function<void()>& f) { vector<float> k((size_t)w * h, 0.f); const vector<float>* up = clips.empty() ? nullptr : &clips.back(); cover(P, m, [&](int x, int y, float c) { size_t i = (size_t)y * w + x; k[i] = up ? c * (*up)[i] : c; }); clips.push_back(std::move(k)); f(); clips.pop_back(); }
  // draw f on its own sheet, then lay it down with blur, opacity, offset or a blend mode. sheet() gives glows, shadows, fades
  void sheet(float alpha, float blurPx, Blend b, const std::function<void()>& f, float dx = 0, float dy = 0, const Col* tint = nullptr) { vector<float> keep; if (!pool.empty()) { keep = std::move(pool.back()); pool.pop_back(); } keep.assign(p.size(), 0.f); keep.swap(p); Blend ob = blend; blend = NORMAL; float oa = a; a = 1; f(); a = oa; blend = ob; if (blurPx > .3f) blur(blurPx); keep.swap(p); int ox = (int)std::lround(dx), oy = (int)std::lround(dy); Blend sv = blend; blend = b;
    for (int y = std::max(0, oy); y < std::min(h, h + oy); y++) for (int x = std::max(0, ox); x < std::min(w, w + ox); x++) { const float* q = &keep[((size_t)(y - oy) * w + x - ox) * 4]; if (q[3] < .002f) continue; float I = 1 / q[3]; put(x, y, tint ? Col(tint->r, tint->g, tint->b, q[3]) : Col(q[0] * I, q[1] * I, q[2] * I, q[3]), alpha * a); } blend = sv; pool.push_back(std::move(keep)); }
  void shadow(const Path& P, float dx, float dy, float blurPx, Col c) { Mat k = m; k.e += dx; k.f += dy; sheet(1, blurPx, NORMAL, [&] { Mat o = m; m = k; fill(P, c); m = o; }); }
  void glow(float blurPx, float amount, const std::function<void()>& f) { sheet(amount, blurPx, ADD, f); f(); }
  // fast blur: 3 box passes each way
  void blur(float s) { int r = std::max(1, (int)(s * .95f)); vector<float> t((size_t)std::max(w, h) * 4); auto pass = [&](float* b, int n, size_t step) { float k = 1.f / (2 * r + 1); for (int it = 0; it < 3; it++) { for (int i = 0; i < n; i++) std::memcpy(&t[i * 4], b + i * step, 16); float s4[4]; for (int c = 0; c < 4; c++) { s4[c] = t[c] * (r + 1); for (int i = 1; i <= r; i++) s4[c] += t[std::min(i, n - 1) * 4 + c]; } for (int i = 0; i < n; i++) { float* q = b + i * step; int A = std::min(i + r + 1, n - 1) * 4, B = std::max(i - r, 0) * 4; for (int c = 0; c < 4; c++) { q[c] = s4[c] * k; s4[c] += t[A + c] - t[B + c]; } } } };
    for (int y = 0; y < h; y++) pass(&p[(size_t)y * w * 4], w, 4); vector<float> col((size_t)h * 4 * 8); for (int x = 0; x < w; x += 8) { int n = std::min(8, w - x); for (int y = 0; y < h; y++) std::memcpy(&col[(size_t)y * 32], &p[((size_t)y * w + x) * 4], n * 16); for (int k = 0; k < n; k++) pass(&col[k * 4], h, 32); for (int y = 0; y < h; y++) std::memcpy(&p[((size_t)y * w + x) * 4], &col[(size_t)y * 32], n * 16); } }
  // change every pixel: f(x, y, colour) -> colour. Grain, scanlines, posters, night vision...
  template <class F> void each(F f) { for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { float* q = &p[((size_t)y * w + x) * 4]; Col c = f(x, y, Col(q[0], q[1], q[2], q[3])); q[0] = c.r; q[1] = c.g; q[2] = c.b; } }
  void grain(float k, float t) { uint32_t s = (uint32_t)(t * 1000) * 2654435761u + 12345; for (size_t i = 0; i < p.size(); i += 4) { s ^= s << 13; s ^= s >> 17; s ^= s << 5; float n = ((s & 1023) / 1023.f - .5f) * k; p[i] += n; p[i + 1] += n; p[i + 2] += n; } }
  void vignette(float k) { float cx = w / 2.f, cy = h / 2.f; for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { float dx = (x - cx) / cx, dy = (y - cy) / cy, f = 1 - k * clamp((dx * dx + dy * dy - .35f) / 1.6f); float* q = &p[((size_t)y * w + x) * 4]; q[0] *= f; q[1] *= f; q[2] *= f; } }
  void bloom(float cut, float s, float k) { vector<float> src = p; for (size_t i = 0; i < p.size(); i += 4) for (int c = 0; c < 3; c++) p[i + c] = std::max(0.f, p[i + c] - cut); blur(s); for (size_t i = 0; i < p.size(); i += 4) for (int c = 0; c < 3; c++) p[i + c] = src[i + c] + p[i + c] * k; }
  void bytes(uint8_t* o) const { for (size_t i = 0, n = (size_t)w * h; i < n; i++) for (int c = 0; c < 3; c++) o[i * 3 + c] = (uint8_t)(clamp(p[i * 4 + c]) * 255 + .5f); } };

// ---------- real 3D without a 3D program: march rays through distance functions ----------
struct Hit { float d; int id; }; inline Hit nearer(Hit a, Hit b) { return a.d < b.d ? a : b; }
inline float smin(float a, float b, float k) { float q = std::max(k - std::fabs(a - b), 0.f) / k; return std::min(a, b) - q * q * k * .25f; }          // melts two shapes together
inline float sdSphere(V3 p, float r) { return len(p) - r; } inline float sdBox(V3 p, V3 b, float r = 0) { V3 q{std::fabs(p.x) - b.x + r, std::fabs(p.y) - b.y + r, std::fabs(p.z) - b.z + r}; V3 m{std::max(q.x, 0.f), std::max(q.y, 0.f), std::max(q.z, 0.f)}; return len(m) + std::min(std::max(q.x, std::max(q.y, q.z)), 0.f) - r; }
inline float sdCyl(V3 p, float r, float hh, float e = 0) { V2 q{std::hypot(p.x, p.z) - r + e, std::fabs(p.y) - hh + e}; return std::min(std::max(q.x, q.y), 0.f) + std::hypot(std::max(q.x, 0.f), std::max(q.y, 0.f)) - e; }
inline float sdTorus(V3 p, float R, float r) { return std::hypot(std::hypot(p.x, p.z) - R, p.y) - r; } inline float sdCapsule(V3 p, V3 a, V3 b, float r) { V3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba)); return len(pa - ba * h) - r; }
inline V3 rotY(V3 p, float a) { float c = std::cos(a), s = std::sin(a); return {c * p.x + s * p.z, p.y, -s * p.x + c * p.z}; } inline V3 rotX(V3 p, float a) { float c = std::cos(a), s = std::sin(a); return {p.x, c * p.y - s * p.z, s * p.y + c * p.z}; } inline V3 rotZ(V3 p, float a) { float c = std::cos(a), s = std::sin(a); return {c * p.x - s * p.y, s * p.x + c * p.y, p.z}; }
template <class M> inline V3 normalOf(M map, V3 p, float e = .002f) { return norm({map({p.x + e, p.y, p.z}).d - map({p.x - e, p.y, p.z}).d, map({p.x, p.y + e, p.z}).d - map({p.x, p.y - e, p.z}).d, map({p.x, p.y, p.z + e}).d - map({p.x, p.y, p.z - e}).d}); }
template <class M> inline Hit march(M map, V3 ro, V3 rd, float far_ = 40, int steps = 110) { float t = .02f; for (int i = 0; i < steps && t < far_; i++) { Hit h = map(ro + rd * t); if (h.d < .0006f * t + .0004f) return {t, h.id}; t += h.d * .9f; } return {far_, -1}; }
template <class M> inline float softShadow(M map, V3 p, V3 l, float k = 10, float far_ = 8) { float r = 1, t = .03f; for (int i = 0; i < 36 && t < far_; i++) { float d = map(p + l * t).d; r = std::min(r, k * d / t); if (r < .01f) return 0; t += clamp(d, .02f, .35f); } return clamp(r); }
template <class M> inline float occlusion(M map, V3 p, V3 n) { float o = 0, s = 1; for (int i = 1; i <= 5; i++) { float h = .06f * i; o += (h - map(p + n * h).d) * s; s *= .75f; } return clamp(1 - 1.6f * o); }
// shade(ro, rd) -> colour, for every pixel. step 2 = quarter of the work, softened up to full size. aa 2 = 4 rays per pixel
template <class S> inline void render3D(Canvas& c, V3 eye, V3 look, float fov, S shade, int step = 1, int aa = 1) { V3 f = norm(look - eye), r = norm(cross(f, {0, 1, 0})), u = cross(r, f); float k = std::tan(fov * PI / 360); int W = (c.w + step - 1) / step + 1, H = (c.h + step - 1) / step + 1; vector<Col> b((size_t)W * H);
  for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) { Col s(0, 0, 0, 1); for (int j = 0; j < aa; j++) for (int i = 0; i < aa; i++) { float px = (2 * (x * step + (i + .5f) / aa) - c.w) / c.h * k, py = -(2 * (y * step + (j + .5f) / aa) - c.h) / c.h * k; Col q = shade(eye, norm(f + r * px + u * py)); s.r += q.r; s.g += q.g; s.b += q.b; } float z = 1.f / (aa * aa); b[(size_t)y * W + x] = {s.r * z, s.g * z, s.b * z, 1}; }
  for (int y = 0; y < c.h; y++) for (int x = 0; x < c.w; x++) { float X = x / (float)step, Y = y / (float)step; int i = (int)X, j = (int)Y, i1 = std::min(i + 1, W - 1), j1 = std::min(j + 1, H - 1); c.put(x, y, step == 1 ? b[(size_t)j * W + i] : mix(mix(b[(size_t)j * W + i], b[(size_t)j * W + i1], X - i), mix(b[(size_t)j1 * W + i], b[(size_t)j1 * W + i1], X - i), Y - j)); } }

// ---------- frames -> ffmpeg ----------
using Draw = std::function<void(Canvas&, float)>;
inline bool saveBMP(const string& f, const Canvas& c) { FILE* o = std::fopen(f.c_str(), "wb"); if (!o) return false; int row = (c.w * 3 + 3) & ~3; uint32_t sz = 54 + row * c.h; uint8_t hd[54] = {'B', 'M'}; auto W = [&](int at, uint32_t v) { std::memcpy(hd + at, &v, 4); }; W(2, sz); W(10, 54); W(14, 40); W(18, c.w); W(22, c.h); hd[26] = 1; hd[28] = 24; std::fwrite(hd, 1, 54, o); vector<uint8_t> b((size_t)c.w * c.h * 3), r(row, 0); c.bytes(b.data()); for (int y = c.h - 1; y >= 0; y--) { for (int x = 0; x < c.w; x++) for (int k = 0; k < 3; k++) r[x * 3 + k] = b[((size_t)y * c.w + x) * 3 + 2 - k]; std::fwrite(r.data(), 1, row, o); } std::fclose(o); return true; }
// extra = more ffmpeg options before the output name, for example "-i voice.wav -c:a aac -shortest"
inline int makeVideo(const string& out, int w, int h, int fps, float seconds, const Draw& draw, const string& extra = "", int threads = 0, float t0 = 0) {
  if (const char* s = std::getenv("STILL")) { int i = 0; for (const char* q = s; *q;) { char* e; float t = std::strtof(q, &e); if (e == q) break; Canvas c(w, h); c.clear({0, 0, 0, 1}); draw(c, t); char n[64]; std::snprintf(n, 64, "_still%02d.bmp", i++); saveBMP(out + n, c); q = *e ? e + 1 : e; } return 0; }
  int N = (int)std::lround(seconds * fps); if (threads <= 0) threads = std::max(1, (int)std::thread::hardware_concurrency() * 2 / 3); char cmd[2048];
  std::snprintf(cmd, 2048, "ffmpeg -y -v error -f rawvideo -pix_fmt rgb24 -s %dx%d -r %d -i - %s -c:v libx264 -crf 16 -preset veryfast -pix_fmt yuv420p \"%s\"", w, h, fps, extra.c_str(), out.c_str()); FILE* ff = AS_POPEN(cmd); if (!ff) return 1;
  std::mutex mx; std::condition_variable cv; std::map<int, vector<uint8_t>> done; std::atomic<int> next{0}; int wr = 0; bool bad = false; vector<std::thread> pool;
  for (int k = 0; k < threads; k++) pool.emplace_back([&] { Canvas c(w, h); for (int i; (i = next++) < N;) { { std::unique_lock<std::mutex> l(mx); cv.wait(l, [&] { return bad || i < wr + threads * 2; }); if (bad) return; } c.m = Mat(); c.a = 1; c.blend = NORMAL; c.clear({0, 0, 0, 1}); draw(c, t0 + i / (float)fps); vector<uint8_t> b((size_t)w * h * 3); c.bytes(b.data()); { std::lock_guard<std::mutex> l(mx); done[i] = std::move(b); } cv.notify_all(); } });
  while (wr < N) { vector<uint8_t> b; { std::unique_lock<std::mutex> l(mx); cv.wait(l, [&] { return done.count(wr) > 0; }); b = std::move(done[wr]); done.erase(wr); } if (std::fwrite(b.data(), 1, b.size(), ff) != b.size()) { std::lock_guard<std::mutex> l(mx); bad = true; } if (bad) break; { std::lock_guard<std::mutex> l(mx); wr++; } cv.notify_all(); if (wr % (fps * 2) == 0) { std::printf("\r%d%%", wr * 100 / N); std::fflush(stdout); } }
  cv.notify_all(); for (auto& t : pool) t.join(); int rc = AS_PCLOSE(ff); std::printf("\n%s %s\n", bad || rc ? "FAILED" : "done", out.c_str()); return bad || rc; }
