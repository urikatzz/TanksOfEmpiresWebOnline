// The stagehands: vehicles that follow a path, and everything that burns, smokes or flies apart.
// Nothing here remembers the last frame. Every particle's place follows from its birth and the clock, so any frame can be painted alone.
#pragma once
#include "landscape.h"
#include "scene.h"

using Path3 = std::function<V3(float)>;

/** A vehicle with a part to play. Its pose at any moment follows from its path. */
class Actor {
 public:
  Actor(const Library& cast, const string& type, Path3 path) : model(&cast[type]), path(std::move(path)) {}
  Actor& aimAt(Path3 at) { target = std::move(at); return *this; }
  Actor& shootsAt(std::initializer_list<float> times) { shots = times; return *this; }
  Actor& rides(float lean) { bike = true; leaning = lean; return *this; }
  Actor& flies(float bob = .06f) { air = true; bobbing = bob; return *this; }
  Actor& sized(float k) { size = k; return *this; }

  Unit pose(float t, int id = 0) const {
    Unit u; u.model = model; u.id = id; V3 p = path(t), q = path(t + .06f), o = path(t - .06f), go = q - o; float speed = len(go) / .12f; if (speed < .02f) go = path(t + 2) - path(t - 2);
    V3 flat = norm(V3{go.x, 0, go.z}); if (len(flat) < .5f) flat = {0, 0, 1};
    if (air) {
      V3 turn = q + o - p * 2; V3 side = cross(UP, flat); float bank = clamp(dot(turn, side) * 14, -.7f, .7f), nose = clamp(speed * .022f, 0, .28f) - clamp(go.y * 1.2f, -.4f, .4f); p.y += std::sin(t * 2.3f + p.z) * bobbing;
      u.at = (moveTo(p) * turnY(yawOf(flat)) * turnX(nose) * turnZ(-bank)).sized(size);
    } else {
      float r = bike ? .45f : .75f, a = land::height(p.x + flat.x * r, p.z + flat.z * r), b = land::height(p.x - flat.x * r, p.z - flat.z * r); V3 n = norm(land::normal(p.x, p.z, r) + UP * .4f);
      float shaking = std::min(1.f, speed / 5), hop = (vnoise(t * 7 + p.z * 3, 1.f + id) - .5f) * (bike ? .10f : .035f) * shaking; Affine m = standing({p.x, (a + b) / 2 + p.y + std::max(0.f, hop), p.z}, n, flat);
      float nod = (vnoise(t * 5 + 9, 4.f + id) - .5f) * (bike ? .14f : .05f) * shaking, lean = 0; if (bike) { V3 turn = q + o - p * 2; lean = clamp(dot(turn, cross(UP, flat)) * 90, -.62f, .62f) * leaning; }
      for (float s : shots) { float k = t - s; if (k > 0 && k < .9f) nod -= .07f * std::exp(-k * 6) * std::cos(k * 14); }
      u.at = (m * turnX(nod) * turnZ(-lean)).sized(size); u.travel = rolled(t);
    }
    u.spin = t * 34; for (float s : shots) { float k = t - s; if (k > 0) u.recoil = std::max(u.recoil, k < .05f ? k / .05f : std::max(0.f, 1 - (k - .05f) / .5f)); }
    if (target) { V3 to = target(t) - u.at.point(model->pivot); V3 l{dot(to, u.at.x), dot(to, u.at.y), dot(to, u.at.z)}; if (model->part[TURRET].corners.empty()) u.turret = clamp(std::atan2(l.x, l.z), -.25f, .25f); else u.turret = std::atan2(l.x, l.z); u.lift = clamp(std::atan2(l.y, std::hypot(l.x, l.z)), -.12f, .5f); }
    return u;
  }
  V3 at(float t) const { V3 p = path(t); return air ? p : land::onGround(p, p.y); }
  V3 speedAt(float t) const { return (path(t + .05f) - path(t - .05f)) * 10; }
  bool flying() const { return air; }
  float breadth() const { return model->part[BODY].reach * size; }
  bool onWheels() const { return bike; }

 private:
  const Model* model; Path3 path, target; vector<float> shots; bool bike = false, air = false; float leaning = 1, bobbing = 0, size = 1;
  /** Distance covered since the shot began. */
  float rolled(float t) const { const float STEP = .1f; float s = 0; int n = (int)(t / STEP); V3 a = path(0); for (int i = 1; i <= n; i++) { V3 b = path(i * STEP); s += std::hypot(b.x - a.x, b.z - a.z); a = b; } V3 b = path(t); return s + std::hypot(b.x - a.x, b.z - a.z); }
};

class Stage {
 public:
  Stage(const Library& cast, Scene& s) : cast(cast), s(s), t(s.t) {}
  const Library& cast; Scene& s; const float t;

  Actor actor(const string& type, Path3 path) const { return {cast, type, std::move(path)}; }
  void hear(Noise_ what, float at, V3 where, float loud = 1) { s.cues.push_back({what, at, where, loud}); }

  // ---------- vehicles ----------
  Unit& show(const Actor& a, float dust = 1) { s.units.push_back(a.pose(t, ++ids)); if (!a.flying() && dust > 0) kickUp(a, dust); return s.units.back(); }

  /** Dust behind something that drives, and the marks it leaves. */
  void kickUp(const Actor& a, float much) {
    int seed = ids; bool bike = a.onWheels(); const float EVERY = bike ? .075f : .11f, LIFE = bike ? 1.1f : 1.7f;
    for (int i = std::max(-14, (int)std::ceil((t - LIFE) / EVERY)); i * EVERY <= t; i++) {
      float born = i * EVERY, age = t - born; V3 v = a.speedAt(born); float speed = std::hypot(v.x, v.z); if (speed < .7f) continue; V3 back = norm(V3{v.x, 0, v.z}), side{back.z, 0, -back.x}; float k = std::min(1.3f, speed / 5) * much;
      for (int d = bike ? 0 : -1; d <= (bike ? 0 : 1); d += 2) { V3 p = a.at(born) - back * (a.breadth() * .55f) + side * (d * .5f + spread(seed, i, 1) * .16f); p.y += .10f + age * (.35f + .3f * rnd(seed, i, 2)); p += back * (speed * .10f * age); s.hazes.push_back({p, (.28f + age * .95f) * (bike ? .75f : 1.f), {.70f, .43f, .25f}, .55f * k * (1 - age / LIFE), seed * 40 + i}); }
      if (age < .55f && speed > 2) for (int j = 0; j < 2; j++) { V3 p = a.at(born) - back * (a.breadth() * .5f) + side * (spread(seed, i, 5 + j) * (bike ? .1f : .55f)); V3 f = back * (-1.2f - 1.4f * rnd(seed, i, 7 + j)) + UP * (1.4f + 1.8f * rnd(seed, i, 9 + j)) + side * spread(seed, i, 11 + j); p += f * age - UP * (4.9f * age * age); s.puffs.push_back({p, .035f + .04f * rnd(seed, i, 13 + j), 0, 0, {.40f, .23f, .12f}, 900 + seed, i + j}); } // clods
    }
    V3 last = a.at(std::max(0.f, t - 2.4f)); float gap = bike ? 0 : .45f; for (int i = 1; i <= 22; i++) { V3 p = a.at(mix(std::max(0.f, t - 2.4f), t, i / 22.f)), d = p - last; d.y = 0; if (len(d) < .03f) continue; V3 side = norm(V3{d.z, 0, -d.x}) * gap; if (bike) s.marks.push_back({last, p, .13f, .5f}); else { s.marks.push_back({last + side, p + side, .26f, .6f}); s.marks.push_back({last - side, p - side, .26f, .6f}); } last = p; }
  }

  // ---------- shooting ----------
  /** The fire at the end of a barrel. */
  void muzzle(const Actor& a, float at, float size = 1, float sideways = 0) {
    float age = t - at; if (age < 0 || age > 1.5f) return; Unit u = a.pose(at, 0); V3 p = u.muzzle(sideways), go = norm(u.gun().z), side = norm(cross(go, UP)), up = cross(side, go); int seed = (int)(at * 91) + 5;
    if (age < .13f) {
      float k = 1 - age / .13f; for (int i = 0; i < 6; i++) s.puffs.push_back({p + go * (size * (.12f + i * .21f) * (1.2f - .4f * k)), size * (.24f - i * .030f) * (.6f + .6f * k), 1.05f - i * .06f, 0, {}, 700 + seed, seed + i});
      for (int d = -1; d <= 1; d += 2) for (int i = 1; i < 4; i++) s.puffs.push_back({p + side * (d * size * i * .16f) + go * (size * (.05f - i * .05f)), size * (.17f - i * .032f) * k, 1, 0, {}, 700 + seed, seed + 9 + i});
      s.glows.push_back({p + go * (size * .4f), size * 1.7f, V3{1.5f, .75f, .25f} * k}); s.flashes.push_back({p + go * (size * .4f), V3{6, 3.1f, 1.2f} * k, 4.2f * size});
      for (int i = 0; i < 9; i++) { V3 d = go * (1.5f + rnd(seed, i, 1)) + side * spread(seed, i, 2) * .7f + up * spread(seed, i, 3) * .7f; float r = size * (.5f + age * 9) * (.5f + .5f * rnd(seed, i, 4)); s.streaks.push_back({p + d * (r * .6f), p + d * r, .012f * size, V3{4, 2.1f, .7f} * k}); }
    }
    for (int i = 0; i < 20; i++) { float k = age / (.5f + .8f * rnd(seed, i, 1)); if (k >= 1) continue; V3 q = p + go * (size * (.2f + 1.3f * rnd(seed, i, 2)) * easeOut(k * 1.4f)) + side * (size * spread(seed, i, 3) * .55f * easeOut(k)) + up * (size * (spread(seed, i, 4) * .3f * k + .5f * k * k)); s.puffs.push_back({q, size * (.06f + .15f * easeOut(k)), .5f * (1 - k * 7), smooth(.15f, 1, k), {.50f, .40f, .33f}, 720 + seed, seed + i}); }
    if (size > .8f) for (int i = 0; i < 7; i++) { float k = age / 1.4f; V3 q = land::onGround(p + go * (size * .5f) + V3{std::cos(i * .9f), 0, std::sin(i * .9f)} * (size * (.4f + 1.9f * easeOut(k)))); s.hazes.push_back({q + UP * .15f, size * (.4f + .9f * k), {.74f, .47f, .28f}, .5f * (1 - k), seed + i}); }
  }
  /** A shell or a burst on its way. Returns when it arrives. */
  float tracer(V3 from, V3 to, float at, float speed = 42, float width = .035f, V3 colour = {5, 2.7f, .9f}, float length = 2.2f) {
    float whole = len(to - from), k = (t - at) * speed; if (k > 0 && k - length < whole) { V3 d = norm(to - from); s.streaks.push_back({from + d * clamp(k - length, 0, whole), from + d * std::min(k, whole), width, colour}); } return at + whole / speed;
  }
  /** Fires a gun: noise, fire, shell. What the shell does is up to the caller, who learns when it lands. */
  float shoot(const Actor& a, float at, V3 to, float size = 1, Noise_ noise = Noise_::Cannon, float sideways = 0, float speed = 42) {
    V3 from = a.pose(at).muzzle(sideways); hear(noise, at, from, size); muzzle(a, at, size, sideways); return tracer(from, to, at + .02f, speed, .030f * std::max(.6f, size));
  }
  /** Small arms: a stream of tracers from `at` for `lasts` seconds. */
  void rattle(const Actor& a, float at, float lasts, Path3 to, float gap = .09f, V3 colour = {5, 2.9f, 1}) {
    for (int i = 0; i * gap < lasts; i++) { float b = at + i * gap; hear(Noise_::Rattle, b, a.at(b), .6f); if (t < b || t > b + .5f) continue; V3 aim = to(b) + V3{spread(ids, i, 1), spread(ids, i, 2) * .6f + .3f, spread(ids, i, 3)} * .35f, from = a.pose(b).muzzle(i % 2 ? 1 : -1); float hit = tracer(from, aim, b, 38, .02f, colour, 1.3f); if (t - b < .05f) { s.puffs.push_back({from, .10f, 1, 0, {}, 600, i}); s.flashes.push_back({from, {3, 1.7f, .7f}, 2.2f}); } sparks(aim, hit, .45f, 5, i); }
  }
  void sparks(V3 p, float at, float size, int n, int seed) {
    float age = t - at; if (age < 0 || age > .45f) return; for (int i = 0; i < n; i++) { V3 v = V3{spread(seed, i, 21), .4f + rnd(seed, i, 22), spread(seed, i, 23)} * (size * (4 + 5 * rnd(seed, i, 24))); auto where = [&](float a) { return p + v * a - UP * (5 * a * a); }; float k = 1 - age / .45f; s.streaks.push_back({where(std::max(0.f, age - .045f)), where(age), .012f, V3{4.5f, 2.2f, .6f} * k}); }
  }

  // ---------- explosions ----------
  void explode(V3 p, float at, float size = 1, bool ground = true, Noise_ noise = Noise_::Boom) {
    hear(noise, at, p, size); float age = t - at; int seed = (int)(at * 57) + (int)(p.x * 13) + 400; if (age < 0) return; if (ground) s.marks.push_back({land::onGround(p), land::onGround(p), size * 3.4f, .85f * smooth(0, .25f, age)}); if (age > 3.6f) return;
    s.shake += size * .55f * std::exp(-age * 5.5f) / (1 + len(p - s.camera.eye) * .10f);
    if (age < .5f) { float k = std::exp(-age * 8); s.flashes.push_back({p + UP * (size * .5f), V3{8, 3.8f, 1.3f} * k, 6.5f * size}); s.glows.push_back({p + UP * (size * .4f), size * 2.8f, V3{1.3f, .55f, .16f} * k}); }
    for (int i = 0; i < 46; i++) { // the ball of fire that turns to smoke
      float life = 1.3f + 1.6f * rnd(seed, i, 1), k = age / life; if (k >= 1) continue; V3 d = norm(V3{spread(seed, i, 2), (ground ? .15f : -.8f) + rnd(seed, i, 3) * 1.3f, spread(seed, i, 4)}); float out = size * (.35f + 1.15f * rnd(seed, i, 5)) * easeOut(std::min(1.f, age / .55f));
      V3 q = p + d * out + V3{.35f, 0, 0} * (age * size * .5f) + UP * (size * (.25f + 1.0f * rnd(seed, i, 6)) * age * .55f); s.puffs.push_back({q, size * (.20f + .27f * rnd(seed, i, 7)) * (.45f + .75f * easeOut(std::min(1.f, age / .4f))), 1.2f - age * (1.7f + 1.4f * rnd(seed, i, 8)) / std::sqrt(size), smooth(.45f, 1, k), {.17f, .135f, .125f}, 100 + seed % 499, seed + i});
    }
    if (ground) {
      for (int i = 0; i < 38; i++) { float k = age / (.75f + .5f * rnd(seed, i, 31)); if (k >= 1) continue; V3 v{spread(seed, i, 32) * 2.6f, 5 + 5 * rnd(seed, i, 33), spread(seed, i, 34) * 2.6f}; float a = age / std::sqrt(size); V3 q = p + (v * a - UP * (7.5f * a * a)) * size; if (q.y < p.y - .3f) continue; s.puffs.push_back({q, size * (.03f + .11f * rnd(seed, i, 35) * rnd(seed, i, 36)), 0, smooth(.6f, 1, k), {.42f, .24f, .125f}, 101 + seed % 499, seed + i + 50}); } // earth
      for (int i = 0; i < 12; i++) { float k = age / 2.4f; if (k >= 1) break; V3 q = land::onGround(p + V3{std::cos(i * .53f), 0, std::sin(i * .53f)} * (size * (.6f + 3.2f * easeOut(k * 1.3f)))); s.hazes.push_back({q + UP * (.2f * size), size * (.6f + 1.5f * k), {.72f, .45f, .27f}, .6f * (1 - k), seed + i}); }
    }
    if (age < .8f) for (int i = 0; i < 18; i++) { V3 v = V3{spread(seed, i, 41), (ground ? .2f : -.5f) + rnd(seed, i, 42), spread(seed, i, 43)} * (size * (5 + 9 * rnd(seed, i, 44))); auto where = [&](float a) { return p + v * a - UP * (5 * a * a); }; float k = 1 - age / .8f; s.streaks.push_back({where(std::max(0.f, age - .06f)), where(age), .018f * size, V3{4.4f, 1.9f, .45f} * k}); }
  }
  /** Torn metal that flies off and stays where it falls. */
  void debris(V3 p, float at, int n, float size, V3 tint) {
    float age = t - at; if (age < 0) return; int seed = (int)(at * 77) + 9;
    for (int i = 0; i < n; i++) { V3 v{spread(seed, i, 1) * 5, 5 + 5 * rnd(seed, i, 2), spread(seed, i, 3) * 5}; float a = std::min(age, landing(v.y, p.y - land::height(p.x, p.z))); V3 q = p + v * a - UP * (4.9f * a * a); Unit u; u.model = &cast["rock"]; u.id = ++ids; u.tint = tint; u.at = (moveTo(q) * turnY(a * 9 + i) * turnX(a * (7 + i))).sized(size * (.10f + .16f * rnd(seed, i, 4))); u.at.y = u.at.y * .4f; s.units.push_back(u); if (age < 1 && i % 3 == 0) for (int j = 1; j < 7; j++) { float b = a - j * .05f; if (b > 0) s.puffs.push_back({p + v * b - UP * (4.9f * b * b), .05f + j * .018f, .6f - j * .1f, j * .11f, {.2f, .16f, .15f}, 60 + i, i * 9 + j}); } }
  }
  static float landing(float up, float height) { return (up + std::sqrt(std::max(0.f, up * up + 19.6f * std::max(0.f, height)))) / 9.8f; }

  /** A column of smoke with fire at its foot. */
  void burn(V3 p, float since, float size = 1, float fire = 1) {
    if (t < since) return; int seed = (int)(p.x * 31 + p.z * 17) + 300; const float EVERY = .09f, LIFE = 2.6f;
    for (int i = std::max((int)std::ceil(since / EVERY), (int)std::ceil((t - LIFE) / EVERY)); i * EVERY <= t; i++) { float age = t - i * EVERY, k = age / LIFE; V3 q = p + V3{spread(seed, i, 1) * .22f + age * .55f + std::sin(age * 2 + i) * .08f, .1f + age * (1.25f + .5f * rnd(seed, i, 2)), spread(seed, i, 3) * .22f} * size; s.puffs.push_back({q, size * (.17f + .42f * easeOut(k * 1.2f)), fire * (1.0f - age * 2.4f), smooth(.35f, 1, k), {.13f, .11f, .11f}, 500 + seed % 90, i}); }
    s.flashes.push_back({p + UP * (.6f * size), V3{2.4f, 1.0f, .3f} * (fire * (.8f + .4f * vnoise(t * 11, 1))), 3.5f * size}); s.glows.push_back({p + UP * (.4f * size), 1.3f * size, V3{.7f, .26f, .06f} * fire});
  }
  /** A jet of flame between two moments. */
  void flames(const Actor& a, float from, float until, Path3 to, float size = 1) {
    hear(Noise_::Flame, from, a.at(from), until - from); int seed = ids * 7 + 1; const float EVERY = .009f, LIFE = .62f;
    for (int i = std::max((int)std::ceil(from / EVERY), (int)std::ceil((t - LIFE) / EVERY)); i * EVERY <= std::min(t, until); i++) { float b = i * EVERY, age = t - b, k = age / LIFE; V3 p = a.pose(b).muzzle(), d = to(b) - p; V3 q = p + d * (1.05f * easeOut(k * .9f)) + V3{spread(seed, i, 1), spread(seed, i, 2) + .8f * k, spread(seed, i, 3)} * (size * .42f * k); q.y = std::max(q.y, land::height(q.x, q.z) + .08f); s.puffs.push_back({q, size * (.075f + .36f * k), .98f - k * .85f, smooth(.55f, 1, k), {.2f, .15f, .13f}, 560 + seed % 30, i}); }
    if (t > from && t < until + .2f) { V3 m = mix(a.at(t), to(t), .6f) + UP * .5f; s.flashes.push_back({m, V3{5, 2.3f, .7f} * (.8f + .4f * vnoise(t * 15, 2)), 5 * size}); s.glows.push_back({m, 2.2f * size, {.8f, .32f, .08f}}); }
  }
  /** A rocket and its trail. Returns nothing: rockets land when they are told to. */
  void rocket(V3 from, V3 to, float at, float lands, float arch = 2, float size = 1) {
    hear(Noise_::Rocket, at, from, size); auto where = [&](float b) { float k = clamp((b - at) / (lands - at)); k = k * (.55f + .45f * k); V3 p = mix(from, to, k); p.y += arch * 4 * k * (1 - k); p += V3{std::sin(b * 13 + at * 50), std::cos(b * 11 + at * 30), 0} * (.10f * k * (1 - k) * 4); return p; };
    if (t >= at && t < lands) { V3 p = where(t), d = norm(where(t + .02f) - p); Unit u; u.model = &cast["rocket"]; u.id = ++ids; u.at = (standing(p, norm(cross(cross(d, UP), d)), d)).sized(size); s.units.push_back(u); V3 tail = p - d * (.3f * size); s.glows.push_back({tail, .9f * size, {2.2f, 1.1f, .35f}}); s.puffs.push_back({tail, .11f * size, 1.1f, 0, {}, 640, 1}); s.flashes.push_back({tail, {3, 1.5f, .5f}, 3}); }
    int seed = (int)(at * 100); for (int i = 0; i < 90; i++) { float b = at + i * .017f; if (b > std::min(t, lands)) break; float age = t - b, k = age / 1.1f; if (k >= 1) continue; s.puffs.push_back({where(b) + V3{spread(seed, i, 1), spread(seed, i, 2) + k, spread(seed, i, 3)} * (.13f * k), size * (.06f + .17f * easeOut(k)), 1 - age * 9, smooth(.3f, 1, k), {.62f, .54f, .48f}, 650 + seed % 40, seed + i}); }
  }
  /** A flak shell bursting in the air. */
  void flak(V3 p, float at, float size = 1) {
    hear(Noise_::Flak, at, p, size); float age = t - at; if (age < 0 || age > 1.7f) return; int seed = (int)(at * 203); if (age < .1f) { s.glows.push_back({p, 1.6f * size, {2.6f, 1.5f, .6f}}); s.flashes.push_back({p, {5, 3, 1.3f}, 4 * size}); }
    for (int i = 0; i < 9; i++) { float k = age / (1.0f + .7f * rnd(seed, i, 1)); if (k >= 1) continue; V3 d = norm(V3{spread(seed, i, 2), spread(seed, i, 3), spread(seed, i, 4)}); s.puffs.push_back({p + d * (size * .42f * easeOut(age * 5)) + UP * (age * .1f), size * (.16f + .2f * easeOut(age * 4)), 1.1f - age * 9, smooth(.35f, 1, k), {.12f, .10f, .11f}, 200 + seed % 60, seed + i}); } sparks(p, at, .8f, 9, seed);
  }
  /** Lightning from point to point, new every few frames. */
  void lightning(const vector<V3>& hops, float at, float lasts) {
    hear(Noise_::Zap, at, hops[0], 1); if (t < at || t > at + lasts) return; int beat = (int)(t * 24); float k = .55f + .45f * cell(beat, 5); V3 blue{1.5f, 2.6f, 5.5f};
    for (size_t h = 1; h < hops.size(); h++) { V3 a = hops[h - 1], b = hops[h], d = b - a; float L = len(d); int n = std::max(4, (int)(L * 2.6f)); for (int strand = 0; strand < 2; strand++) { V3 p = a; for (int i = 1; i <= n; i++) { float m = (float)i / n, w = L * .085f * (1 - std::fabs(2 * m - 1) * .7f); V3 q = i == n ? b : a + d * m + V3{spread(beat + strand * 50, i, (int)h), spread(beat + strand * 50, i, (int)h + 9), spread(beat + strand * 50, i, (int)h + 19)} * w; s.streaks.push_back({p, q, strand ? .02f : .05f, blue * (strand ? .7f * k : 1.6f * k)}); p = q; } } s.glows.push_back({b, 1.5f, blue * (.35f * k)}); s.flashes.push_back({b + UP * .4f, blue * (1.5f * k), 4}); sparks(b, at + (int)((t - at) * 6) / 6.f, .5f, 6, beat); }
    s.glows.push_back({hops[0], 1.2f, blue * (.4f * k)});
  }

  // ---------- losses ----------
  /** A tank that blows up where it stands: hull burnt, turret thrown. */
  void wreck(const Actor& a, float at, float size = 1, V3 fling = {1.2f, 8.5f, .6f}) {
    Unit u = a.pose(std::min(t, at), ++ids); V3 p = u.at.o; float age = t - at; if (age < 0) { s.units.push_back(u); kickUp(a, 1); explode(p + UP * .5f, at, size); return; }
    u.burnt = smooth(0, .15f, age); u.shows[CREW] = u.shows[TURRET] = u.shows[BARREL] = false; s.units.push_back(u); explode(p + UP * .6f, at, size); debris(p + UP * .7f, at, 14, size, {.07f, .06f, .07f}); burn(p + UP * .55f, at + .5f, .9f * size);
    if (!u.model->part[TURRET].corners.empty()) { V3 from = u.at.point(u.model->pivot); float end = landing(fling.y, .25f), b = std::min(age, end); Unit top = u; top.id = ++ids; for (bool& k : top.shows) k = false; top.shows[TURRET] = top.shows[BARREL] = true; top.recoil = 0; V3 q = from + fling * b - UP * (4.9f * b * b); q.y = std::max(q.y, land::height(q.x, q.z) + .2f); float flip = PI * std::max(1.f, std::round(end * 1.4f)) / end; Affine m = moveTo(q) * turnY(yawOf(u.gun().z) + b * 1.3f) * turnX(-b * flip) * turnZ(.16f * std::sin(b * 5)); top.turret = 0; top.lift = 0; top.at = m * moveTo(-u.model->pivot); s.units.push_back(top); if (age < end + .3f) for (int i = 1; i < 16; i++) { float c = b - i * .045f; if (c > 0) s.puffs.push_back({from + fling * c - UP * (4.9f * c * c), .12f + i * .018f, .8f - i * .07f, i * .055f, {.15f, .12f, .12f}, 590, i}); } if (age >= end) hear(Noise_::Clang, at + end, q, .8f); }
  }
  /** A bike or an aircraft that is thrown through the air, tumbling. */
  void tumble(const Actor& a, float at, V3 fling, float size = .8f, V3 turn = {5, 3, 4}) {
    float age = t - at; if (age < 0) { show(a); explode(a.at(at) + UP * .3f, at, size, !a.flying()); return; } Unit u = a.pose(at, ++ids); V3 from = u.at.o; float end = landing(fling.y, from.y - land::height(from.x, from.z) + .001f), b = std::min(age, end); V3 q = from + fling * b - UP * (4.9f * b * b); q.y = std::max(q.y, land::height(q.x, q.z) + .22f);
    Affine whirl = turnY(turn.y * b) * turnX(turn.x * b) * turnZ(turn.z * b); V3 middle = u.model->part[BODY].middle; Affine r = u.at; r.o = {}; u.at = moveTo(q + UP * .3f) * whirl * r * moveTo(-middle); u.burnt = smooth(0, .3f, age); u.shows[CREW] = false; u.travel += age * 9; s.units.push_back(u);
    explode(from + UP * .3f, at, size, !a.flying()); for (int i = 1; i < 26; i++) { float c = b - i * .035f; if (c > 0 && age - b < .8f) s.puffs.push_back({from + fling * c - UP * (4.9f * c * c) + UP * .3f, size * (.16f + i * .014f), 1.0f - i * .075f, clamp(i * .036f + (age - b)), {.13f, .11f, .11f}, 580 + ids % 9, i}); } if (age >= end) burn(q, at + end, .5f);
  }
  /** Boulders and pebbles strewn around a place, outside the lane the vehicles use. */
  void boulders(V3 middle, float from, float to, int n, int seed) {
    for (int i = 0; i < n; i++) { float a = rnd(seed, i, 1) * TAU, r = mix(from, to, std::sqrt(rnd(seed, i, 2))); V3 p = land::onGround(middle + V3{std::cos(a) * r, 0, std::sin(a) * r}); float k = .35f + 2.1f * std::pow(rnd(seed, i, 3), 4.f); Unit u; u.model = &cast["rock"]; u.id = ++ids; u.tint = mix(V3{.42f, .22f, .125f}, V3{.56f, .32f, .19f}, rnd(seed, i, 4)); u.at = (moveTo(p - UP * .08f) * turnY(a * 5)).sized(k); u.at.y = u.at.y * .8f; s.units.push_back(u); }
  }

 private:
  int ids = 0;
};

inline Path3 straight(V3 from, V3 speed) { return [=](float t) { return from + speed * t; }; }
inline Path3 still(V3 p) { return [=](float) { return p; }; }
/** Rides rings around a place: `rate` in turns of a radian per second, its sign the direction. */
inline Path3 circling(V3 middle, float r, float phase, float rate, V3 drift = {}) { return [=](float t) { float a = phase + rate * t, k = r * (1 + .12f * std::sin(a * 2 + phase)); return middle + drift * t + V3{std::cos(a) * k, 0, std::sin(a) * k}; }; }
inline V3 toward(V3 a, V3 b, float k) { return mix(a, b, easeInOut(k)); }
