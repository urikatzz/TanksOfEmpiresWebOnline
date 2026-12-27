// Paints a Scene like a printed comic at sunset. Everything is drawn by hand-written code on the processor: triangles and
// smoke go into a buffer of surfaces at twice the picture's size, which is then lit in flat steps, dotted and inked.
#pragma once
#include "landscape.h"
#include "scene.h"
#include <array>

class Renderer {
 public:
  Renderer(int w, int h) : w(w), h(h), W(w * SS), H(h * SS), surface((size_t)W * H), shadow((size_t)MAP * MAP), depth((size_t)w * h) {}

  /** Leaves light, not colours, on the canvas: values may be far above 1 until develop() has run. */
  void paint(const Scene& s, Canvas& c) {
    scene = &s; aim(); std::fill(surface.begin(), surface.end(), Surface{}); std::fill(shadow.begin(), shadow.end(), FAR);
    castShadows(); drawGround(); drawMesas(); for (auto& u : s.units) drawUnit(u); for (auto& p : s.puffs) drawPuff(p); for (auto& r : s.ropes) drawRope(r);
    light(c); drawHaze(c); for (auto& g : s.glows) drawGlow(c, g); for (auto& l : s.streaks) drawStreak(c, l);
  }

  /** Turns light into a printed picture. */
  static void develop(Canvas& c, const Scene& s) {
    c.bloom(1.05f, 13, .30f);
    c.each([&](int x, int y, Col q) {
      float v[3] = {q.r, q.g, q.b}; for (float& k : v) { k *= .70f; k = clamp((k * (2.51f * k + .03f)) / (k * (2.43f * k + .59f) + .14f)); k = std::pow(k, 1 / 2.2f); }
      float l = .3f * v[0] + .59f * v[1] + .11f * v[2]; for (float& k : v) k = l + (k - l) * 1.26f;
      v[0] = mix(v[0], v[0] * 1.02f + .004f, l); v[2] = v[2] * .97f + .022f * (1 - l); // cool ink, warm light
      float paper = (cell(x, y, 3) - .5f) * .022f + (vnoise(x * .35f, y * .35f) - .5f) * .018f; Col o(v[0] + paper, v[1] + paper, v[2] + paper);
      if (s.ink > 0) { float k = smooth(.40f, .44f, l), m = smooth(.70f, .74f, l); Col two = mix(mix(Col(.055f, .03f, .07f), Col(.93f, .33f, .08f), k), Col(1, .93f, .76f), m); o = mix(o, two, s.ink); }
      return o;
    });
    c.vignette(.42f);
  }

 private:
  enum Kind : uint8_t { SKY, STEEL, GROUND, MESA, PUFF };
  /** What is seen through one pixel. Sixteen bytes, because there are eight million of them. */
  struct Surface { float z = FAR; int8_t n[3] = {0, 0, 0}; uint8_t metal = 0; uint8_t c[3] = {0, 0, 0}; uint8_t glow = 0; uint16_t id = 0; uint8_t kind = SKY, heat = 0; };
  static constexpr int SS = 2, MAP = 4096; static constexpr float FAR = 1e9f, NEAR_ = .12f, NEAR_DETAIL = 26;

  int w, h, W, H; vector<Surface> surface; vector<float> shadow, depth; const Scene* scene = nullptr;
  V3 eye, right, above, ahead; float focal = 1;            // camera
  V3 sunRight, sunUp; float across = 1, along = 1;          // shadow map: pixels per unit
  vector<V3> seen, facing;                                  // corners of the part being drawn

  // ---------- camera ----------
  void aim() {
    const Camera& k = scene->camera; eye = k.eye; ahead = norm(k.look - eye); right = norm(cross(ahead, UP)); above = cross(right, ahead);
    float c = std::cos(k.roll), s = std::sin(k.roll); V3 r = right * c + above * s; above = above * c - right * s; right = r; focal = H / 2.f / std::tan(k.fov * PI / 360);
  }
  V3 view(V3 p) const { p = p - eye; return {dot(p, right), dot(p, above), dot(p, ahead)}; }
  bool visible(V3 p, float r) const { V3 v = view(p); if (v.z < -r) return false; float kx = W / 2.f / focal, ky = H / 2.f / focal; return std::fabs(v.x) - r * std::sqrt(1 + kx * kx) < std::max(v.z, 0.f) * kx && std::fabs(v.y) - r * std::sqrt(1 + ky * ky) < std::max(v.z, 0.f) * ky; }

  // ---------- triangles ----------
  /** Calls put(surface, z, a, b, c) for every pixel of a triangle in camera space that is in front so far. a, b, c weigh its corners. */
  template <class Put> void triangle(const V3 (&v)[3], bool cull, Put put) {
    bool in[3]; int n = 0; for (int i = 0; i < 3; i++) n += in[i] = v[i].z > NEAR_; if (!n) return;
    if (n == 3) { const V3 whole[3] = {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}}; flat(v[0], v[1], v[2], whole, cull, put); return; }
    V3 p[4], q[4]; int m = 0; const V3 unit[3] = {{1, 0, 0}, {0, 1, 0}, {0, 0, 1}}; // cut off what is behind the lens
    for (int i = 0; i < 3; i++) { int j = (i + 1) % 3; if (in[i]) { p[m] = v[i]; q[m++] = unit[i]; } if (in[i] != in[j]) { float k = (NEAR_ - v[i].z) / (v[j].z - v[i].z); p[m] = mix(v[i], v[j], k); q[m++] = mix(unit[i], unit[j], k); } }
    for (int i = 2; i < m; i++) { const V3 w3[3] = {q[0], q[i - 1], q[i]}; flat(p[0], p[i - 1], p[i], w3, cull, put); }
  }
  template <class Put> void flat(V3 a, V3 b, V3 c, const V3 (&weight)[3], bool cull, Put put) {
    float ia = 1 / a.z, ib = 1 / b.z, ic = 1 / c.z, cx = W / 2.f, cy = H / 2.f;
    float ax = cx + a.x * focal * ia, ay = cy - a.y * focal * ia, bx = cx + b.x * focal * ib, by = cy - b.y * focal * ib, qx = cx + c.x * focal * ic, qy = cy - c.y * focal * ic;
    float area = (bx - ax) * (qy - ay) - (qx - ax) * (by - ay); if (cull ? area >= -1e-6f : std::fabs(area) < 1e-6f) return;
    int x0 = (int)std::max(0.f, std::floor(std::min({ax, bx, qx}))), x1 = (int)std::min(W - 1.f, std::max({ax, bx, qx})), y0 = (int)std::max(0.f, std::floor(std::min({ay, by, qy}))), y1 = (int)std::min(H - 1.f, std::max({ay, by, qy})); if (x0 > x1 || y0 > y1) return;
    float k = 1 / area, dax = -(qy - by) * k, dbx = -(ay - qy) * k, day = (qx - bx) * k, dby = (ax - qx) * k;
    for (int y = y0; y <= y1; y++) {
      float X = x0 + .5f, Y = y + .5f, wa = ((qx - bx) * (Y - by) - (qy - by) * (X - bx)) * k, wb = ((ax - qx) * (Y - qy) - (ay - qy) * (X - qx)) * k; Surface* row = &surface[(size_t)y * W];
      int from = x0, to = x1; // skip the empty ends of long rows
      auto bound = [&](float at0, float step) { if (step > 1e-9f) from = std::max(from, x0 + (int)std::ceil(std::min(1e6f, -at0 / step) - .001f)); else if (step < -1e-9f) to = std::min(to, x0 + (int)std::floor(std::min(1e6f, -at0 / step) + .001f)); else if (at0 < 0) to = -1; };
      bound(wa, dax); bound(wb, dbx); bound(1 - wa - wb, -dax - dbx);
      for (int x = from; x <= to; x++) {
        float A = wa + dax * (x - x0), B = wb + dbx * (x - x0), C = 1 - A - B, iz = A * ia + B * ib + C * ic, z = 1 / iz; if (z >= row[x].z || iz <= 0) continue;
        A *= ia * z; B *= ib * z; C *= ic * z; V3 q = weight[0] * A + weight[1] * B + weight[2] * C; put(row[x], z, q.x, q.y, q.z);
      }
    }
    (void)day; (void)dby;
  }
  static void setNormal(Surface& s, V3 n) { n = norm(n) * 127; s.n[0] = (int8_t)n.x; s.n[1] = (int8_t)n.y; s.n[2] = (int8_t)n.z; }
  static void setColour(Surface& s, V3 c) { s.c[0] = (uint8_t)(std::sqrt(clamp(c.x)) * 255); s.c[1] = (uint8_t)(std::sqrt(clamp(c.y)) * 255); s.c[2] = (uint8_t)(std::sqrt(clamp(c.z)) * 255); }
  static V3 colourOf(const Surface& s) { auto f = [](uint8_t v) { return v * v * (1 / 65025.f); }; return {f(s.c[0]), f(s.c[1]), f(s.c[2])}; }
  static V3 normalOf_(const Surface& s) { return V3{(float)s.n[0], (float)s.n[1], (float)s.n[2]} * (1 / 127.f); }

  // ---------- vehicles ----------
  /** Calls draw(part, where) for every part of a unit. */
  template <class Draw> static void parts(const Unit& u, Draw draw) {
    const Model& m = *u.model; auto go = [&](PartKind k, const Affine& at) { if (u.shows[k] && !m.part[k].corners.empty()) draw(m.part[k], at); };
    go(BODY, u.at); go(CREW, u.at); go(TURRET, u.ring()); go(BARREL, u.gun()); go(ROUND, u.gun()); bool props = &m.part[ROTOR] && !m.rotors.empty() && m.part[TURRET].corners.empty();
    for (V3 p : m.rotors) go(ROTOR, u.at * moveTo(p) * (props ? turnZ(u.spin) : turnY(u.spin)));
  }
  static V3 rolled(V3 v, const V3& axle, float c, float s) { float y = v.y - axle.x, z = v.z - axle.y; return {v.x, axle.x + y * c - z * s, axle.y + y * s + z * c}; }

  void drawUnit(const Unit& u) {
    parts(u, [&](const Part& part, const Affine& at) {
      float size = len(at.x); V3 middle = at.point(part.middle); if (!visible(middle, part.reach * size)) return; float away = len(middle - eye) / size;
      seen.resize(part.corners.size()); facing.resize(part.corners.size());
      for (size_t i = 0; i < part.corners.size(); i++) {
        const Corner& k = part.corners[i]; V3 p = k.p, n = k.n;
        if (k.axle.z > 0) { float a = u.travel / (k.axle.z * size), c = std::cos(a), s = std::sin(a); p = rolled(p, k.axle, c, s); n = {n.x, n.y * c - n.z * s, n.y * s + n.z * c}; }
        seen[i] = view(at.point(p)); facing[i] = at.dir(n);
      }
      bool thin = u.model->part[BODY].reach > 1.2f && u.model->part[TURRET].corners.empty() && u.model->pivot.y == 0 && u.model->rotors.empty(); // canopies are seen from below
      uint32_t count = away > NEAR_DETAIL ? part.coarse : (uint32_t)part.index.size(); float scroll = u.travel / size;
      for (uint32_t i = 0; i < count; i += 3) {
        const uint32_t* q = &part.index[i]; const Corner &A = part.corners[q[0]], &B = part.corners[q[1]], &C = part.corners[q[2]]; const V3 v[3] = {seen[q[0]], seen[q[1]], seen[q[2]]};
        triangle(v, !thin, [&](Surface& s, float z, float a, float b, float c) {
          V3 n = facing[q[0]] * a + facing[q[1]] * b + facing[q[2]] * c, col = A.c * a + B.c * b + C.c * c, l = A.p * a + B.p * b + C.p * c; float metal = A.metal, glow = A.glow;
          if (thin) { V3 to = middle - eye; if (dot(n, to) > 0) n = -n; }
          float dist = A.dist * a + B.dist * b + C.dist * c, edge = A.edge * a + B.edge * b + C.edge * c;
          if (A.side != 0 && A.side < 1.5f && dist > 0) { float link = fract((dist + (A.axle.z > 0 ? 0 : scroll)) * 9); col = col * (link < .24f ? .35f : 1.f + .9f * smooth(.24f, .4f, link)); if (link > .3f && link < .5f) metal = std::max(metal, .5f); } // links and lugs
          else if (!glow) { // worn paint: grime everywhere, bare metal on the edges, dust low down
            float grime = vnoise(l * 5.f) * .6f + (away < 9 ? vnoise(l * 23.f) * .4f : .2f); col = col * (.74f + .5f * grime);
            if (edge > .5f && grime > .5f) { col = mix(col, V3{.42f, .37f, .32f}, .75f); metal = .7f; } else if (grime > .69f) col = mix(col, V3{.24f, .10f, .045f}, .7f);
            col = mix(col, V3{.52f, .32f, .18f}, .5f * smooth(.42f, .05f, l.y) * smooth(.35f, .65f, grime));
          }
          col = col * u.tint;
          if (u.burnt > 0) { float e = vnoise(l * 7.f + V3{3, 1, 9}); col = col * mix(1, .10f + .12f * e, u.burnt); if (glow) glow *= 1 - u.burnt; if (e > .73f) { glow = .5f * u.burnt; col = {1, .22f, .03f}; } metal *= .3f; }
          s.z = z; setNormal(s, n); setColour(s, col); s.metal = (uint8_t)(clamp(metal) * 255); s.glow = (uint8_t)(clamp(glow / 3) * 255); s.id = (uint16_t)(16 + u.id * 8 + (&part - u.model->part)); s.kind = STEEL; s.heat = 0;
        });
      }
    });
  }

  // ---------- ground ----------
  void drawGround() {
    float cx = std::round((eye.x + ahead.x * 14) / 12) * 12, cz = std::round((eye.z + ahead.z * 14) / 12) * 12; const float HALF[] = {24, 72, 528}, STEP[] = {.5f, 2, 12};
    for (int l = 0; l < 3; l++) {
      int n = (int)(2 * HALF[l] / STEP[l]) + 1; vector<V3> p((size_t)n * n), g((size_t)n * n), v((size_t)n * n);
      for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) { size_t k = (size_t)j * n + i; float x = cx - HALF[l] + i * STEP[l], z = cz - HALF[l] + j * STEP[l]; p[k] = {x, land::height(x, z), z}; g[k] = land::normal(x, z, std::max(.3f, STEP[l] * .5f)); v[k] = view(p[k]); }
      for (int j = 0; j + 1 < n; j++) for (int i = 0; i + 1 < n; i++) {
        if (l && std::fabs(cx - HALF[l] + (i + .5f) * STEP[l] - cx) < HALF[l - 1] && std::fabs(-HALF[l] + (j + .5f) * STEP[l]) < HALF[l - 1]) continue; // the finer grid is there
        size_t a = (size_t)j * n + i, b = a + 1, c = a + n, d = c + 1; if (!visible((p[a] + p[d]) * .5f, STEP[l] * 1.2f)) continue;
        for (auto& q : {std::array<size_t, 3>{a, c, b}, std::array<size_t, 3>{b, c, d}}) { const V3 t[3] = {v[q[0]], v[q[1]], v[q[2]]}; triangle(t, false, [&](Surface& s, float z, float x, float y, float w_) { s.z = z; setNormal(s, g[q[0]] * x + g[q[1]] * y + g[q[2]] * w_); s.id = 1; s.kind = GROUND; s.heat = 0; }); }
      }
    }
    for (auto& m : scene->marks) drawMark(m);
  }
  /** Marks only stain ground that is already there. */
  void drawMark(const Mark& m) {
    V3 along = m.b - m.a; along.y = 0; float l = len(along); bool disc = l < .01f; if (disc) { along = {0, 0, 1}; l = 0; } else along = along * (1 / l);
    V3 side{along.z, 0, -along.x}; float r = m.width / 2; int n = disc ? 8 : std::max(1, (int)(l / .8f)), k = disc ? 8 : 1; float from = disc ? -r : 0, size = disc ? 2 * r : l;
    if (!visible((m.a + m.b) * .5f, l / 2 + r)) return;
    for (int i = 0; i < n; i++) for (int j = 0; j < k; j++) {
      auto at = [&](int a, int b) { V3 p = m.a + along * (from + size * a / n) + side * (r * (2.f * b / k - 1)); return land::onGround(p, .03f); };
      V3 p[4] = {at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)};
      for (auto& q : {std::array<int, 3>{0, 1, 2}, std::array<int, 3>{1, 3, 2}}) {
        const V3 t[3] = {view(p[q[0]]), view(p[q[1]]), view(p[q[2]])};
        triangle(t, false, [&](Surface& s, float, float a, float b, float c) {
          if (s.kind != GROUND) return; V3 at_ = p[q[0]] * a + p[q[1]] * b + p[q[2]] * c, d = at_ - m.a; float k_;
          if (disc) { float e = std::hypot(d.x, d.z) / r + (vnoise(at_.x * 2.4f, at_.z * 2.4f) - .5f) * .7f; k_ = smooth(.95f, .35f, e); } else k_ = .55f + .45f * (fract(dot(d, along) * 5.5f) > .35f);
          s.heat = std::max(s.heat, (uint8_t)(clamp(m.dark * k_) * 255));
        });
      }
    }
  }
  void drawMesas() {
    for (auto& f : land::mesas()) { V3 mid = f.p[0]; if (!visible(mid, 40)) continue; const V3 t[3] = {view(f.p[0]), view(f.p[1]), view(f.p[2])}; triangle(t, false, [&](Surface& s, float z, float, float, float) { s.z = z; setNormal(s, f.n[0]); s.id = 2; s.kind = MESA; s.heat = 0; }); }
  }

  // ---------- smoke and cables ----------
  void drawPuff(const Puff& p) {
    V3 v = view(p.p); if (v.z < NEAR_ + p.r * .6f || p.gone >= 1) return; float R = p.r * focal / v.z, cx = W / 2.f + v.x * focal / v.z, cy = H / 2.f - v.y * focal / v.z; if (R < .7f) return;
    int x0 = (int)std::max(0.f, cx - R), x1 = (int)std::min(W - 1.f, cx + R), y0 = (int)std::max(0.f, cy - R), y1 = (int)std::min(H - 1.f, cy + R); Surface like; setColour(like, p.colour); like.id = (uint16_t)(8000 + p.id); like.kind = PUFF; float in = 1 / R; V3 shift{p.seed * 3.7f, p.seed * 1.3f, p.seed * 2.1f};
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
      float a = (x + .5f - cx) * in, b = (cy - y - .5f) * in, rr = a * a + b * b; if (rr >= 1) continue; Surface& s = surface[(size_t)y * W + x]; if (s.z < v.z - p.r) continue;
      float lump = vnoise(V3{a * 2.3f, b * 2.3f, 0} + shift) * .7f + vnoise(V3{a * 6.f, b * 6.f, 4} + shift) * .3f, edge = .74f + .30f * lump; rr /= edge * edge; if (rr >= 1) continue; float c = std::sqrt(1 - rr), z = v.z - c * p.r * edge * .9f; if (z >= s.z || z < NEAR_) continue;
      V3 n = right * a + above * b - ahead * c; float grain = vnoise(n * 2.6f + shift + V3{0, scene->t * .4f, 0}); if (p.gone > 0 && (grain - .18f) * 1.55f < p.gone) continue;
      like.z = z; setNormal(like, n + (V3{lump, grain, fract(lump * 7)} - V3{.5f, .5f, .5f}) * .55f); like.heat = p.heat > 0 ? (uint8_t)(clamp(p.heat * (.62f + .55f * c) + (grain - .5f) * .55f * (1 - p.heat * .5f)) * 255) : 0; s = like;
    }
  }
  void drawRope(const Rope& r) {
    V3 a = view(r.a), b = view(r.b), d = norm(b - a), side = norm(cross(d, norm((a + b) * .5f))) * (r.width / 2); V3 p[4] = {a - side, a + side, b - side, b + side};
    for (auto& q : {std::array<int, 3>{0, 1, 2}, std::array<int, 3>{1, 3, 2}}) { const V3 t[3] = {p[q[0]], p[q[1]], p[q[2]]}; triangle(t, false, [&](Surface& s, float z, float, float, float) { s = {}; s.z = z; setNormal(s, -ahead + above * .8f); setColour(s, r.colour); s.metal = 120; s.id = 7; s.kind = STEEL; }); }
  }

  // ---------- shadows ----------
  V3 underSun(V3 p) const { p = p - scene->focus; return {MAP / 2.f + dot(p, sunRight) * across, MAP / 2.f - dot(p, sunUp) * along, -dot(p, scene->sun)}; }
  void castShadows() {
    sunRight = norm(cross(scene->sun, UP)); sunUp = cross(sunRight, scene->sun); across = MAP / 2.f / scene->shadowReach; along = MAP / 2.f / (scene->shadowReach * scene->sun.y + 3.5f); // seen from a low sun the ground is a thin strip, which gets all the pixels
    for (auto& u : scene->units) parts(u, [&](const Part& part, const Affine& at) {
      V3 m = underSun(at.point(part.middle)); float r = part.reach * len(at.x) * std::max(across, along); if (m.x < -r || m.y < -r || m.x > MAP + r || m.y > MAP + r) return;
      seen.resize(part.corners.size()); for (size_t i = 0; i < part.corners.size(); i++) seen[i] = underSun(at.point(part.corners[i].p));
      for (uint32_t i = 0; i < part.coarse; i += 3) shade(seen[part.index[i]], seen[part.index[i + 1]], seen[part.index[i + 2]]);
    });
    for (auto& p : scene->puffs) { if (p.heat > .5f || p.gone > .6f) continue; V3 m = underSun(p.p); float rx = p.r * .8f * across, ry = p.r * .8f * along; for (int y = (int)std::max(0.f, m.y - ry); y <= std::min(MAP - 1.f, m.y + ry); y++) for (int x = (int)std::max(0.f, m.x - rx); x <= std::min(MAP - 1.f, m.x + rx); x++) { float a = (x - m.x) / rx, b = (y - m.y) / ry; if (a * a + b * b < 1) { float& z = shadow[(size_t)y * MAP + x]; z = std::min(z, m.z); } } }
  }
  void shade(V3 a, V3 b, V3 c) {
    float area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y); if (std::fabs(area) < 1e-6f) return; float k = 1 / area;
    int x0 = (int)std::max(0.f, std::min({a.x, b.x, c.x})), x1 = (int)std::min(MAP - 1.f, std::max({a.x, b.x, c.x})), y0 = (int)std::max(0.f, std::min({a.y, b.y, c.y})), y1 = (int)std::min(MAP - 1.f, std::max({a.y, b.y, c.y}));
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) { float X = x + .5f, Y = y + .5f, wa = ((c.x - b.x) * (Y - b.y) - (c.y - b.y) * (X - b.x)) * k, wb = ((a.x - c.x) * (Y - c.y) - (a.y - c.y) * (X - c.x)) * k, wc = 1 - wa - wb; if (wa < 0 || wb < 0 || wc < 0) continue; float& z = shadow[(size_t)y * MAP + x]; z = std::min(z, wa * a.z + wb * b.z + wc * c.z); }
  }
  float sunlit(V3 p) const { V3 m = underSun(p); if (m.x < 1 || m.y < 1 || m.x >= MAP - 2 || m.y >= MAP - 2) return 1; m.x -= .5f; m.y -= .5f; size_t i = (size_t)m.y * MAP + (size_t)m.x; float u = m.x - std::floor(m.x), v = m.y - std::floor(m.y);
    auto free = [&](size_t k) { return m.z < shadow[k] + .05f ? 1.f : 0.f; }; return smooth(.3f, .7f, mix(mix(free(i), free(i + 1), u), mix(free(i + MAP), free(i + MAP + 1), u), v)); }

  // ---------- light ----------
  /** Fire in flat steps, like coloured paper. */
  static V3 fire(float h) { return h > .80f ? V3{5.5f, 4.1f, 2.1f} : h > .60f ? V3{4.3f, 1.95f, .42f} : h > .42f ? V3{2.5f, .66f, .085f} : V3{.62f, .105f, .035f}; }

  /** Colour of one surface, `dots` being the printing screen at that spot: shadows start as dots that grow together. */
  V3 lit(const Surface& s, V3 at, V3 to, float dots) const {
    V3 n = normalOf_(s), base, back = -to; const V3 sun = scene->sun; float gloss = 0;
    if (s.kind == GROUND) { base = land::soil(at); base = base * (1 - .72f * s.heat / 255.f); n = norm(n + V3{vnoise(at.x * 1.3f, at.z * 1.3f) - .5f, 0, vnoise(at.x * 1.3f + 30, at.z * 1.3f) - .5f} * (.62f * sun.y)); }
    else if (s.kind == MESA) base = land::cliff(at);
    else { base = colourOf(s); gloss = s.metal / 255.f; }
    if (s.kind == PUFF && s.heat > 62) return fire(s.heat / 255.f);
    float face = dot(n, sun), threshold = s.kind == GROUND ? .05f : .02f + .30f * dots, day = smooth(threshold - .03f, threshold + .03f, face) * (s.kind == MESA ? 1.f : sunlit(at + n * .035f)), strong = smooth(.56f, .62f, face);
    V3 light = mix(V3{.30f, .19f, .16f}, V3{.27f, .31f, .46f}, n.y * .5f + .5f) * 1.05f + V3{.17f, .13f, .12f} * std::max(0.f, dot(n, back));
    light += V3{2.9f, 1.55f, .80f} * (day * (.66f + .34f * strong));
    V3 out = base * light;
    if (s.kind == STEEL || s.kind == PUFF) { float rim = std::pow(1 - std::max(0.f, dot(n, back)), 3.f) * smooth(-.25f, .35f, face); out += V3{1.9f, .95f, .42f} * (smooth(.22f, .34f, rim) * (s.kind == PUFF ? .22f : .5f)); }
    if (gloss > .1f) { float spec = std::max(0.f, dot(n, norm(sun + back))); out += V3{2.2f, 1.5f, .9f} * (smooth(.93f, .965f, spec) * gloss * (.15f + .85f * day)); out += base * V3{.5f, .6f, .8f} * (gloss * smooth(.55f, .6f, n.y) * .6f); }
    for (auto& f : scene->flashes) { V3 d = f.p - at; float l = len(d), k = std::max(0.f, 1 - l / f.reach); if (k > 0) out += base * f.colour * (k * k * smooth(-.35f, .3f, dot(n, d) / std::max(l, .01f))); }
    if (s.glow) out += colourOf(s) * (s.glow / 255.f * 9);
    return out;
  }
  /** How much ink a pixel gets: outlines around things, thinner lines along their folds. */
  float inked(int x, int y, const Surface& s) const {
    int o = s.z < 5 ? 3 : s.z < 13 ? 2 : 1; float most = 0;
    const int dx[] = {1, -1, 0, 0}, dy[] = {0, 0, 1, -1};
    for (int i = 0; i < 4; i++) {
      int X = x + dx[i] * o, Y = y + dy[i] * o; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const Surface& q = surface[(size_t)Y * W + X]; float z = std::min(s.z, q.z), away = std::fabs(s.z - q.z), k = 0;
      if (s.id != q.id) { bool same = s.kind == STEEL && q.kind == STEEL && (s.id - 16) / 8 == (q.id - 16) / 8; k = same ? .75f * clamp(1.3f - z / 34) : (s.kind == PUFF || q.kind == PUFF) ? .62f : clamp(1.15f - z / 110, .22f, 1); if (s.kind == PUFF && q.kind == PUFF && away < .5f) k = .25f; }
      else if (s.kind == STEEL) { if (away > .07f + .012f * z) k = .8f * clamp(1.25f - z / 26); else if (z < 17) { float turn = (s.n[0] * q.n[0] + s.n[1] * q.n[1] + s.n[2] * q.n[2]) * (1 / 16129.f); k = (turn < .45f ? .6f : turn < .72f ? .28f : 0.f) * clamp(1.2f - z / 15); } }
      else if (s.kind == PUFF) { if (away > .16f + .012f * z) k = .42f; }
      else if (away > .14f * z) k = s.kind == GROUND ? .5f : .3f;
      most = std::max(most, k);
    }
    return most;
  }

  void light(Canvas& c) {
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
      V3 sum; int open = 0; float z = FAR; auto ray = [&](float X, float Y) { return ahead + right * ((X - W / 2.f) / focal) - above * ((Y - H / 2.f) / focal); };
      for (int j = 0; j < SS; j++) for (int i = 0; i < SS; i++) {
        int X = x * SS + i, Y = y * SS + j; const Surface& s = surface[(size_t)Y * W + X]; if (s.kind == SKY) { open++; continue; } z = std::min(z, s.z);
        V3 r = ray(X + .5f, Y + .5f), at = eye + r * s.z, to = norm(r); float a = (X + Y) * .285f, b = (X - Y) * .285f, dots = .5f + .25f * (std::cos(a) + std::cos(b));
        V3 q = lit(s, at, to, dots); float line = inked(X, Y, s); if (line > 0) q = mix(q, s.kind == PUFF && s.heat > 62 ? V3{.42f, .05f, .02f} : V3{.022f, .014f, .03f}, line);
        float far_ = 1 - std::exp(-std::max(0.f, s.z - 9) * .0040f * scene->haze); q = mix(q, land::air(to, scene->sun), far_ * .92f);
        sum += {std::min(q.x, 4.f), std::min(q.y, 4.f), std::min(q.z, 4.f)};
      }
      if (open) { V3 q = land::sky(norm(ray(x * SS + SS / 2.f, y * SS + SS / 2.f)), scene->sun, scene->now); sum += q * (float)open; }
      float* p = &c.p[((size_t)y * w + x) * 4]; const float k = 1.f / (SS * SS); p[0] = sum.x * k; p[1] = sum.y * k; p[2] = sum.z * k; p[3] = 1; depth[(size_t)y * w + x] = z;
    }
  }

  // ---------- things without a surface, drawn over the lit picture ----------
  struct Spot { float x, y, z, r; int x0, x1, y0, y1; };
  bool spot(V3 p, float r, Spot& s) const { V3 v = view(p); if (v.z < NEAR_) return false; float f = focal / SS; s = {w / 2.f + v.x * f / v.z, h / 2.f - v.y * f / v.z, v.z, r * f / v.z, 0, 0, 0, 0}; s.x0 = (int)std::max(0.f, s.x - s.r); s.x1 = (int)std::min(w - 1.f, s.x + s.r); s.y0 = (int)std::max(0.f, s.y - s.r); s.y1 = (int)std::min(h - 1.f, s.y + s.r); return s.r > .5f && s.x0 <= s.x1 && s.y0 <= s.y1; }
  void drawHaze(Canvas& c) {
    vector<const Haze*> order; for (auto& q : scene->hazes) order.push_back(&q); std::sort(order.begin(), order.end(), [&](auto a, auto b) { return view(a->p).z > view(b->p).z; }); Spot s; V3 warm = scene->sun;
    for (auto* q : order) {
      if (!spot(q->p, q->r, s)) continue; float in = 1 / s.r, close = smooth(.3f, 2.2f, s.z); float k0 = q->thick * close; if (k0 < .004f) continue; float glowing = .8f + .5f * std::pow(std::max(0.f, dot(norm(q->p - eye), warm)), 3.f);
      for (int y = s.y0; y <= s.y1; y++) for (int x = s.x0; x <= s.x1; x++) {
        float a = (x - s.x) * in, b = (y - s.y) * in, rr = a * a + b * b; if (rr >= 1) continue; float z = depth[(size_t)y * w + x]; if (z < s.z - q->r) continue; float soft = clamp((z - s.z + q->r * .6f) / (q->r * 1.2f));
        float n = vnoise(V3{a * 1.6f, b * 1.6f, q->seed * 1.7f}) * .65f + vnoise(V3{a * 4.1f, b * 4.1f, q->seed * 1.7f + 5}) * .35f, k = k0 * soft * smooth(.02f, 1.05f, (1 - rr) * (.35f + 1.35f * n)) * 1.25f; if (k <= 0) continue; k = std::min(k, .95f);
        float* p = &c.p[((size_t)y * w + x) * 4]; float lit_ = glowing * (1.05f - .35f * b * -1); p[0] = mix(p[0], q->colour.x * lit_, k); p[1] = mix(p[1], q->colour.y * lit_, k); p[2] = mix(p[2], q->colour.z * lit_, k);
      }
    }
  }
  void drawGlow(Canvas& c, const Glow& g) {
    Spot s; if (!spot(g.p, g.r, s)) return; float in = 1 / s.r;
    for (int y = s.y0; y <= s.y1; y++) for (int x = s.x0; x <= s.x1; x++) { float a = (x - s.x) * in, b = (y - s.y) * in, rr = a * a + b * b; if (rr >= 1) continue; float soft = clamp((depth[(size_t)y * w + x] - s.z + g.r * .5f) / g.r), k = (1 - rr); k = k * k * k * soft; float* p = &c.p[((size_t)y * w + x) * 4]; p[0] += g.colour.x * k; p[1] += g.colour.y * k; p[2] += g.colour.z * k; }
  }
  void drawStreak(Canvas& c, const Streak& l) {
    V3 a = view(l.a), b = view(l.b); if (a.z < NEAR_ && b.z < NEAR_) return; if (a.z < NEAR_) a = mix(a, b, (NEAR_ - a.z) / (b.z - a.z)); else if (b.z < NEAR_) b = mix(b, a, (NEAR_ - b.z) / (a.z - b.z));
    float f = focal / SS, ax = w / 2.f + a.x * f / a.z, ay = h / 2.f - a.y * f / a.z, bx = w / 2.f + b.x * f / b.z, by = h / 2.f - b.y * f / b.z, dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; if (L < 1e-3f) L = 1e-3f;
    float ra = std::max(.9f, l.width * f / a.z), rb = std::max(.9f, l.width * f / b.z), most = std::min(220.f, std::max(ra, rb)) * 2.2f; int y0 = (int)std::max(0.f, std::min(ay, by) - most), y1 = (int)std::min(h - 1.f, std::max(ay, by) + most); bool steep = std::fabs(dy) > 1e-3f;
    for (int y = y0; y <= y1; y++) {
      float x0 = std::min(ax, bx) - most, x1 = std::max(ax, bx) + most; if (steep) { float reach_ = most * std::sqrt(L) / std::fabs(dy), mid = ax + dx * (y - ay) / dy; x0 = std::max(x0, mid - reach_); x1 = std::min(x1, mid + reach_); }
      for (int x = (int)std::max(0.f, x0); x <= std::min(w - 1.f, x1); x++) { float t = clamp(((x - ax) * dx + (y - ay) * dy) / L), ex = x - ax - dx * t, ey = y - ay - dy * t, r = mix(ra, rb, t), d = std::sqrt(ex * ex + ey * ey) / r; if (d > 2.2f) continue; float z = 1 / mix(1 / a.z, 1 / b.z, t); if (depth[(size_t)y * w + x] < z - .05f) continue; float k = (d < .5f ? 1.f : .32f * std::max(0.f, 1 - (d - .5f) / 1.7f)) * (.15f + .85f * t); float* p = &c.p[((size_t)y * w + x) * 4]; p[0] += l.colour.x * k; p[1] += l.colour.y * k; p[2] += l.colour.z * k; }
    }
  }
};
