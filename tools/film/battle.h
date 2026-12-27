// The battle, shot by shot. The Legion always drives to the right of the picture (+x), the Reapers to the left.
#pragma once
#include "stage.h"

/** One bar of the battle music at 107.8 beats a minute. Every cut lands on it. */
constexpr float BAR = 89.04302f / 40, BEAT = BAR / 4;

namespace shots {
inline V3 lane(float x, float z) { return {x, 0, z}; }
inline Camera camera(V3 eye, V3 look, float fov, float roll = 0) { return {land::onGround(eye, eye.y), land::onGround(look, look.y), fov, roll}; }

/** The Iron Legion rolls out of the sunset. */
inline void legion(const Library& cast, Scene& s) {
  Stage g(cast, s); float t = s.t; s.sun = norm({-.86f, .24f, -.30f}); s.focus = lane(-1, -2); s.shadowReach = 24; s.camera = camera({9.2f - t * .25f, .50f + t * .10f, 2.3f}, {-2.5f, 1.35f, -1.3f}, 36); s.engines = 1;
  V3 go{2.0f, 0, 0}; Path3 far_ = still({60, 1.5f, 4});
  g.show(g.actor("heavy", straight(lane(-1.6f, .1f), go)).aimAt(still({40, 1.4f, 5}))); g.show(g.actor("battle", straight(lane(-3.4f, -3.0f), go * 1.04f)).aimAt(far_)); g.show(g.actor("titan", straight(lane(-9.5f, -5.8f), go)).aimAt(far_));
  g.show(g.actor("flame", straight(lane(-6.4f, 1.9f), go)).aimAt(far_)); g.show(g.actor("flaktank", straight(lane(-10.5f, -.6f), go))); g.show(g.actor("hunter", straight(lane(-14, 2.6f), go))); g.show(g.actor("battle", straight(lane(-15, -2.8f), go)).aimAt(far_)); g.show(g.actor("artillery", straight(lane(-18, .6f), go))); g.show(g.actor("heavy", straight(lane(-21, -4), go)).aimAt(far_)); g.show(g.actor("battle", straight(lane(-23, 3.5f), go)).aimAt(far_));
  g.show(g.actor("scout", straight(lane(-7.5f, -9.2f), go * 1.5f))); for (int i = 0; i < 3; i++) g.show(g.actor("hornet", straight({-16.f - i * 2.8f, 5.4f + i * .5f, -7.f + i * 3.6f}, {5.2f, 0, .2f})).flies());
  g.boulders(lane(-6, -2), 8, 34, 26, 11); s.black = 1 - smooth(0, .9f, t);
}

/** The Road Reapers tear the other way. */
inline void reapers(const Library& cast, Scene& s) {
  Stage g(cast, s); float t = s.t, v = -9.5f; V3 o = lane(60, 30), go{v, 0, 0}; s.sun = norm({.42f, .25f, -.86f}); V3 mid = o + go * t; s.focus = mid; s.shadowReach = 17; s.bikes = 1; s.rush = .35f;
  s.camera = camera(mid + V3{-3.9f + t * .75f, .62f + .1f * t, 5.4f - t * .25f}, mid + V3{.35f + t * .2f, .85f, -.6f}, 42, -.035f); auto ride = [&](const char* who, float x, float z, float weave, float phase) { return g.actor(who, [=](float a) { return o + V3{x + v * a + std::sin(a * 1.1f + phase) * .8f, 0, z + std::sin(a * 1.9f + phase) * weave}; }).rides(1); };
  g.show(ride("sidecar", -1.7f, 1.2f, .25f, 0)); g.show(ride("dirtbike", .7f, 2.35f, .3f, 2)); g.show(ride("torch", -.1f, -.9f, .3f, 1)); g.show(ride("trike", 2.6f, .5f, .25f, 4)); g.show(ride("dirtbike", -3.2f, -1.9f, .5f, 5)); g.show(ride("quad", 1.9f, -2.9f, .3f, 3)); g.show(ride("flakbike", -1.9f, -4.4f, .3f, 6)); g.show(ride("sidecar", 4.9f, -1.7f, .3f, 1.5f));
  g.show(g.actor("warrig", straight(o + lane(5.6f, -4.6f), go)).rides(.3f).aimAt([=](float a) { return o + go * a + V3{-40, 2, 0}; })); for (int i = 0; i < 4; i++) g.show(ride("dirtbike", 1.f + i * 3.1f, -7.5f - i * 1.2f, .5f, 7.f + i)); g.boulders(o + lane(-14, -2), 9.5f, 38, 46, 21); g.boulders(o + lane(-12, 9.4f), 0, 3.0f, 5, 5);
}

/** A gun swings round to look at us. */
inline void aiming(const Library& cast, Scene& s) {
  Stage g(cast, s); float t = s.t; s.sun = norm({-.72f, .30f, .50f}); s.focus = lane(0, 0); s.shadowReach = 10; s.engines = .6f; float turn = easeInOut(t / .85f); V3 eye{4.0f, 1.42f, 1.15f}; s.camera = camera(eye, {.4f, 1.04f, .0f}, 30 - 4 * turn, .03f);
  g.show(g.actor("heavy", straight(lane(-.6f, 0), {.25f, 0, 0})).aimAt([=](float) { return mix(V3{6, 1.4f, -7}, land::onGround(eye, eye.y - .12f), turn); })); g.show(g.actor("battle", straight(lane(-4.5f, -2.8f), {.3f, 0, 0})).aimAt(still({30, 1, -5}))); g.show(g.actor("hunter", straight(lane(-5, 2.4f), {.3f, 0, 0}))); g.boulders(lane(-10, 0), 7, 30, 18, 4); g.hear(Noise_::Clang, .75f, lane(0, 0), .5f);
}

/** A rider opens the throttle. */
inline void throttle(const Library& cast, Scene& s) {
  Stage g(cast, s); float t = s.t, v = 5; auto x = [=](float a) { return -v * a - 7.f * std::max(0.f, a - .5f) * std::max(0.f, a - .5f) * 1.6f; }; V3 o = lane(80, -20), mid = o + lane(x(t), 0); s.sun = norm({.80f, .22f, -.42f}); s.focus = mid; s.shadowReach = 9; s.bikes = .8f; s.rush = .9f * smooth(.45f, .8f, t);
  s.camera = camera(o + V3{-v * t - 2.6f - .8f * t, .42f, 1.45f}, mid + V3{-.1f, .72f, 0}, 40, .05f); auto a = g.actor("torch", [=](float b) { return o + lane(x(b), 0); }).rides(1), b = g.actor("dirtbike", [=](float b_) { return o + lane(x(b_) + 1.9f, -1.5f); }).rides(1); g.show(a); g.show(b); g.show(g.actor("sidecar", [=](float c) { return o + lane(x(c) + 2.6f, 1.1f); }).rides(1));
  g.hear(Noise_::Nitro, .5f, mid, 1.2f); if (t > .5f) for (auto* k : {&a, &b}) { Unit u = k->pose(t); V3 p = u.at.point(u.model->exhaust); for (int i = 0; i < 9; i++) s.puffs.push_back({p + V3{.10f * i + .05f, .012f * i, spread((int)(t * 30), i, 1) * .03f}, .10f - i * .008f, 1.1f - i * .09f, 0, {}, 610, (int)(t * 30) + i}); s.glows.push_back({p, 1.1f, {1.5f, .7f, .25f}}); s.flashes.push_back({p, {5, 2.4f, .8f}, 3}); }
  g.boulders(o + lane(-8, -3), 4.5f, 26, 26, 31);
}

/** The first shot, on the first beat of the drop. */
inline void first(const Library& cast, Scene& s) {
  Stage g(cast, s); float t = s.t; s.sun = norm({-.62f, .30f, -.70f}); s.focus = lane(0, 0); s.shadowReach = 12; s.engines = .8f; s.camera = camera({1.5f + .35f * t, .62f, 4.7f}, {.95f, 1.22f, -.4f}, 46, -.05f); s.ink = t < .10f ? 1.f : 0; s.shake = .5f * std::exp(-t * 5);
  auto a = g.actor("heavy", straight(lane(-1.1f, 0), {-.05f, 0, 0})).aimAt(still({40, 2.6f, -1})).shootsAt({.02f}); g.show(a, 0); g.shoot(a, .02f, {60, 4, -1}, 1.5f, Noise_::Heavy); auto b = g.actor("battle", straight(lane(-3.6f, -3.2f), {.1f, 0, 0})).aimAt(still({40, 3, -3})).shootsAt({.36f}); g.show(b, 0); g.shoot(b, .36f, {60, 4, -3.2f}, 1.1f); auto c = g.actor("hunter", straight(lane(-5, -6.6f), {.1f, 0, 0})).shootsAt({.62f}); g.show(c, 0); g.shoot(c, .62f, {60, 4, -6}, 1.2f); g.boulders(lane(-6, -6), 7, 30, 20, 8);
}

/** Bikes ride straight at us between the shells. */
inline void charge(const Library& cast, Scene& s) {
  Stage g(cast, s); float t = s.t, v = -8.6f; V3 o = lane(-40, 52); s.sun = norm({.80f, .27f, -.42f}); s.bikes = 1; s.focus = o + lane(8 + v * t * .55f, -.5f); s.shadowReach = 17; s.camera = camera(o + V3{-8.6f - t * 1.5f, .55f, 1.35f}, o + V3{6, 1.35f, -.7f}, 38, .02f * std::sin(t * 2));
  auto ride = [&](const char* who, float x, float z, float weave, float phase) { return g.actor(who, [=](float a) { return o + V3{x + v * a, 0, z + std::sin(a * 2.3f + phase) * weave}; }).rides(1); };
  g.show(ride("dirtbike", 1.2f, .1f, .7f, 0)); g.show(ride("sidecar", 4.2f, 2.5f, .5f, 2)); g.show(ride("trike", 7.2f, -.7f, .6f, 4)); g.show(ride("dirtbike", 9.6f, 3.0f, .7f, 1)); g.show(ride("torch", 12.6f, 1.2f, .7f, 5)); g.show(ride("quad", 14.5f, -2.9f, .4f, 3)); g.show(ride("flakbike", 17, 3.4f, .4f, 2.5f)); g.show(g.actor("warrig", straight(o + lane(20.5f, .1f), {v, 0, 0})).rides(.3f).aimAt(still(o + V3{-60, 2, 0})).shootsAt({2.1f})); for (int i = 0; i < 4; i++) g.show(ride("sidecar", 20.f + i * 3, -6.f + i * 3.4f, .5f, 9.f + i));
  g.tumble(ride("sidecar", 5.2f, -2.5f, .4f, 1), BEAT, {-4.6f, 6.6f, .3f}, 1.05f, {5.5f, 1.2f, 2}); struct Hit { float at, x, z, k; }; for (Hit h : {Hit{.12f, 9, 5.6f, .9f}, {BEAT * 2, 1.5f, 4.4f, 1.0f}, {BEAT * 3, 4.8f, -4.6f, 1.1f}, {BEAT * 4, -2.5f, 3.9f, .9f}, {BEAT * 5, 1.5f, -3.9f, 1.15f}}) { V3 p = land::onGround(o + lane(h.x, h.z)); g.tracer(p + V3{-26, 9, 0}, p, h.at - .6f, 46, .05f); g.explode(p, h.at, h.k); } g.boulders(o + lane(6, -2), 9.5f, 40, 34, 17);
}

/** Both sides at once, seen from above. */
inline void melee(const Library& cast, Scene& s) {
  Stage g(cast, s); float t = s.t; V3 o = lane(-30, -34); float a = .55f + t * .13f; s.sun = norm({-.66f, .36f, -.60f}); s.engines = .7f; s.bikes = .9f; s.focus = o; s.shadowReach = 21; s.camera = camera(o + V3{std::sin(a) * 13.5f, 5.6f - t * .42f, std::cos(a) * 13.5f}, o + V3{0, .7f, 0}, 43);
  auto tank = [&](const char* who, float x, float z, Path3 at, std::initializer_list<float> when) { return g.actor(who, straight(o + lane(x, z), {.75f, 0, .05f})).aimAt(at).shootsAt(when); };
  auto one = g.actor("dirtbike", circling(o + lane(-2.6f, 1), 3.3f, 0, -2.5f, {.6f, 0, 0})).rides(1), two = g.actor("sidecar", circling(o + lane(-2.6f, 1), 3.6f, 2.3f, -2.3f, {.6f, 0, 0})).rides(1), three = g.actor("torch", circling(o + lane(3.1f, -2.7f), 3.1f, 1, 2.3f)).rides(1), four = g.actor("sidecar", circling(o + lane(3.4f, 3.7f), 3.4f, 4, 2.2f)).rides(1), five = g.actor("dirtbike", circling(o + lane(2.4f, 0), 5.6f, 3, -1.7f)).rides(1), six = g.actor("trike", circling(o + lane(0, 0), 6.4f, 5, 1.45f)).rides(1);
  auto spot = [](const Actor& k) { return Path3([k](float b) { return k.at(b) + UP * .4f; }); };
  auto big = tank("heavy", -2.9f, 1, spot(six), {BEAT, BEAT * 5}), mid = tank("battle", 2.2f, -2.7f, spot(five), {BEAT * 2, BEAT * 6}), low = tank("battle", 2.6f, 3.9f, spot(one), {.1f, BEAT * 4}), small = tank("scout", -4.6f, -4.4f, spot(three), {}), torch = tank("flame", -.6f, -5.6f, spot(three), {});
  auto anchor = [&](const Actor& k, float x, float z) { return Path3([=](float b) { (void)k; return land::onGround(o + lane(x + .7f * b, z), .8f); }); }; two.aimAt(anchor(big, -2.9f, 1)); three.aimAt(anchor(mid, 2.2f, -2.7f)); four.aimAt(anchor(low, 2.6f, 3.9f));
  for (auto* k : {&big, &mid, &low, &small, &torch, &two, &three, &four, &five, &six, &one}) g.show(*k, .8f);
  struct Shot { const Actor* who; const Actor* at; float when, k, dx, dz; }; for (Shot h : {Shot{&low, &one, .1f, .95f, .9f, .8f}, {&big, &six, BEAT, 1.2f, -.8f, .9f}, {&mid, &five, BEAT * 2, .95f, .8f, -.9f}, {&low, &one, BEAT * 4, .95f, -.9f, .5f}, {&big, &six, BEAT * 5, 1.2f, .9f, .9f}, {&mid, &five, BEAT * 6, .95f, .9f, .6f}}) { V3 p = land::onGround(h.at->at(h.when) + lane(h.dx, h.dz) * 1.5f); float hit = g.shoot(*h.who, h.when, p, h.k); g.explode(p, hit, h.k * .7f); }
  g.rattle(two, .2f, 3.2f, anchor(big, -2.9f, 1)); g.rattle(four, .6f, 3.4f, anchor(low, 2.6f, 3.9f), .11f); g.rattle(small, .3f, 3.6f, spot(three), .10f, {4, 3.4f, 1.6f}); g.flames(three, .5f, 2.2f, anchor(mid, 2.2f, -2.7f), .8f); g.flames(torch, 2.3f, 4.2f, spot(three), 1.1f);
  g.wreck(g.actor("battle", still(o + lane(8.4f, -7))), -3); g.wreck(g.actor("scout", still(o + lane(-9, 3))), -4); g.boulders(o, 10.5f, 42, 40, 41);
}

/** A harpoon, a volley of rockets, and one tank less. */
inline void hunt(const Library& cast, Scene& s) {
  Stage g(cast, s); float t = s.t, boom = BAR; V3 o = lane(26, -52); s.sun = norm({-.70f, .29f, -.58f}); s.bikes = .8f; s.engines = .5f; s.focus = o + lane(1.5f, 0); s.shadowReach = 17; s.camera = camera(o + V3{4.6f - t * .5f, .85f + .16f * t, 5.4f - t * .25f + .9f * smooth(boom, boom + .5f, t)}, o + V3{.2f, 1.05f + .7f * smooth(boom, boom + .6f, t), -.5f}, 46, .03f);
  auto tank = g.actor("battle", [=](float a) { return o + lane(-2.6f + 1.5f * std::min(a, .5f) + .35f * std::max(0.f, a - .5f), .2f); }).aimAt([=](float a) { return mix(o + V3{30, 1, -8}, o + V3{8, 1, 3}, easeInOut(a / 1.4f)); }).shootsAt({BEAT * 2}); auto trike = g.actor("trike", [=](float a) { return o + lane(4.3f - 1.0f * a, -2.9f + .75f * a); }).rides(1).aimAt(still(o + V3{-2, .9f, .2f})).shootsAt({.22f}); auto quad = g.actor("quad", [=](float a) { return o + lane(7.4f - 1.7f * a, .2f + .3f * a); }).rides(1).aimAt(still(o + V3{-2, 1.2f, .2f}));
  g.wreck(tank, boom, 1.25f, {1.2f, 9.4f, 1.2f}); g.show(trike); g.show(quad); if (t < boom) g.shoot(tank, BEAT * 2, land::onGround(o + lane(12, 5)), 1); g.explode(land::onGround(o + lane(12, 5)), BEAT * 2 + .35f, 1);
  g.hear(Noise_::Harpoon, .22f, trike.at(.22f), 1.2f); if (t > .22f && t < boom + .05f) { V3 from = trike.pose(t).muzzle(), to = tank.at(t) + V3{.5f, .62f, -.25f}, tip = mix(from, to, clamp((t - .22f) / .16f)), last = from; for (int i = 1; i <= 10; i++) { float k = i / 10.f; V3 p = mix(from, tip, k) + UP * (-.35f * 4 * k * (1 - k) * std::exp(-3 * (t - .22f)) + .03f * std::sin(t * 60 + i)); s.ropes.push_back({last, p, .035f, {.35f, .32f, .30f}}); last = p; } s.ropes.push_back({tip - norm(tip - from) * .35f, tip, .09f, {.7f, .66f, .6f}}); g.sparks(to, .39f, 1, 14, 3); }
  for (int i = 0; i < 6; i++) { float at = BEAT * 1.6f + i * .085f; Unit q = quad.pose(at); g.rocket(q.muzzle(i % 2 ? 1 : -1), tank.at(boom) + V3{spread(3, i, 1) * .7f, .6f, spread(3, i, 2) * .7f}, at, boom + (i - 2) * .05f, 1.7f + .25f * i, 1.1f); } for (int i = 0; i < 3; i++) g.explode(tank.at(boom) + V3{spread(9, i, 1) * 1.2f, .3f, spread(9, i, 2) * 1.2f}, boom + .09f * (i + 1), .7f); s.ink = t > boom && t < boom + .09f ? 1.f : 0;
  g.show(g.actor("sidecar", [=](float a) { return o + lane(13 - 7.f * a, -7.5f + std::sin(a * 2)); }).rides(1)); g.show(g.actor("battle", straight(o + lane(-9, -5), {.8f, 0, 0})).aimAt(still(o + V3{20, 1, -5}))); g.wreck(g.actor("hunter", still(o + lane(-7, 6))), -4); g.boulders(o + lane(0, -4), 9, 40, 34, 53);
}

/** Flying tanks against flak. */
inline void sky(const Library& cast, Scene& s) {
  Stage g(cast, s); float t = s.t; V3 o = lane(-62, 8); s.sun = norm({-.50f, .24f, -.83f}); s.bikes = .7f; s.focus = o + lane(0, -2); s.shadowReach = 20; float hit = BAR; V3 fall{4.4f, 1.2f, 2.1f};
  s.camera = camera(o + V3{3.4f + .5f * t, .85f, 7.4f}, o + V3{-.6f + t * .75f, 3.6f - .35f * t, -2.4f}, 50, -.05f + .02f * t); auto air = [&](const char* who, V3 from, V3 v) { return g.actor(who, straight(o + from, v)).flies(); }; auto lead = air("hornet", {-8.0f, 4.8f, -2.0f}, {4.5f, -.30f, .25f});
  if (t < hit) g.show(lead); else g.tumble(lead, hit, fall, 1.0f, {2.2f, 4.5f, 1.2f}); if (t < hit) g.tumble(lead, hit, fall, 1.0f); auto big = air("skybreaker", {-12.5f, 5.6f, -5.6f}, {3.5f, 0, .15f}).aimAt(still(land::onGround(o + lane(6, -2)))); g.show(big); g.show(air("hornet", {-14, 6.6f, -9}, {5.6f, -.2f, .2f})); g.show(air("hornet", {-16.5f, 4.6f, .2f}, {5.4f, .1f, -.3f}));
  auto one = g.actor("flakbike", [=](float a) { return o + lane(4.3f - 1.0f * a, 1.0f + .4f * std::sin(a * 2)); }).rides(1).aimAt([=](float a) { return lead.at(a); }), two = g.actor("flakbike", [=](float a) { return o + lane(8.6f - 1.7f * a, -4.4f); }).rides(1).aimAt([=](float a) { return big.at(a); }), three = g.actor("sidecar", [=](float a) { return o + lane(3.0f - 2.f * a, -6.2f + .5f * std::sin(a * 3)); }).rides(1).aimAt([=](float a) { return big.at(a); }); g.show(one); g.show(two); g.show(three);
  g.rattle(one, 0, 2.1f, [=](float a) { return lead.at(a + .1f); }, .07f); g.rattle(two, .3f, 3.4f, [=](float a) { return big.at(a + .1f); }, .08f); g.rattle(three, .5f, 3, [=](float a) { return big.at(a + .1f) - UP; }, .1f); for (int i = 0; i < 15; i++) { float at = .12f + i * .29f; g.flak((i % 3 ? big : lead).at(at) + V3{1.2f + spread(6, i, 1) * 2.2f, spread(6, i, 2) * 1.5f, spread(6, i, 3) * 2}, at, .9f + .4f * rnd(6, i, 4)); }
  for (int i = 0; i < 3; i++) { float at = BEAT * (4.6f + i); V3 from = big.at(at) - UP * .3f, to = land::onGround(o + lane(5.2f - 2.f * at + i * 1.9f, -3.4f - (i % 2) * 2.f)); g.hear(Noise_::Cannon, at, from); float land_ = g.tracer(from, to, at, 40, .05f); g.explode(to, land_, .95f); } g.wreck(g.actor("scout", still(o + lane(-6, 3))), -3); g.boulders(o, 10, 44, 34, 61); s.engines = .3f;
}

/** Bombers from one side, riders on parachutes from the other. */
inline void drop(const Library& cast, Scene& s) {
  Stage g(cast, s); float t = s.t; V3 o = lane(40, 40); s.sun = norm({-.80f, .25f, -.52f}); s.bikes = .4f; s.focus = o + lane(0, -5); s.shadowReach = 24; s.camera = camera(o + V3{9.6f, 1.05f, 7.2f}, o + V3{-.8f + .3f * t, 3.9f - 1.0f * smooth(1, 3.4f, t), -4}, 52, .03f); s.engines = .2f; g.hear(Noise_::Plane, 0, o + V3{0, 8, 0}, 1.1f);
  for (int i = 0; i < 3; i++) { V3 from = o + V3{-23.f - (i ? 4.5f : 0), 9.2f + .6f * i, -6.f + (i == 1 ? -5.5f : i == 2 ? 4.2f : 0)}, v{9.8f, 0, .9f}; auto plane = g.actor("bomber", straight(from, v)).flies(.02f).sized(1.15f); g.show(plane);
    for (int j = 0; j < 7; j++) { float out = .55f + j * .27f + i * .11f, high = 9.0f, falls = std::sqrt(2 * high / 13), lands = out + falls; V3 p0 = plane.at(out) - UP * .6f, vb{5.6f, 0, .5f}; if (i == 0) g.hear(Noise_::Whistle, out, p0, .5f); if (t > out && t < lands) { float a = t - out; Unit b; b.model = &cast["bomb"]; b.id = 700 + i * 10 + j; V3 vel = vb - UP * (13 * a); b.at = (standing(p0 + vb * a - UP * (6.5f * a * a), norm(cross(cross(vel, V3{0, 0, 1}), vel)), vel)).sized(1.7f); s.units.push_back(b); } V3 end = p0 + vb * falls; g.explode(land::onGround(end), lands, 1.15f + .3f * rnd(4, i, j), true, j % 2 ? Noise_::Burst : Noise_::Boom); } }
  for (int i = 0; i < 6; i++) { V3 p = o + V3{8.6f - i * 2.3f + (i % 2) * .7f, 8.8f + (i * 5 % 4) * 1.15f, -10.f + (i * 3 % 5) * 2.6f}; float sink = 1.35f; V3 q = p + V3{-.55f * t, -sink * t, .1f * t}; float ground = land::height(q.x, q.z); if (q.y < ground) q.y = ground; Affine m = moveTo(q) * turnY(-1.7f + i * .4f + .15f * t) * turnZ(.13f * std::sin(t * 1.8f + i)); Unit c; c.model = &cast["chute"]; c.id = 760 + i; c.at = m; s.units.push_back(c); Unit r; r.model = &cast["trooper"]; r.id = 770 + i; r.at = m; r.travel = 0; s.units.push_back(r); if (i % 2) { float at = 1.0f + i * .42f; V3 from = r.at.point({0, .7f, .4f}); g.rocket(from, land::onGround(o + lane(-6.f + i * 2, -1.f - i)), at, at + .55f, .2f, 1.2f); g.explode(land::onGround(o + lane(-6.f + i * 2, -1.f - i)), at + .55f, .9f); } }
  auto flak = g.actor("flaktank", straight(o + lane(1.8f, .4f), {.5f, 0, 0})).aimAt([=](float a) { return o + V3{4 - .5f * a, 8.4f - 1.3f * a, -5}; }); g.show(flak); g.rattle(flak, .1f, 4, [=](float a) { return o + V3{4 - .5f * a, 9.4f - 1.3f * a, -5}; }, .075f, {3.4f, 3.2f, 2.4f}); for (int i = 0; i < 7; i++) g.flak(o + V3{4.f + spread(8, i, 1) * 5, 8.f - .4f * i + spread(8, i, 2), -7.f + spread(8, i, 3) * 3}, .5f + i * .5f); g.show(g.actor("battle", straight(o + lane(-3.2f, 1.8f), {.6f, 0, 0})).aimAt(still(o + V3{20, 4, -9}))); g.boulders(o, 11, 44, 34, 71);
}

/** Lightning jumps from bike to bike. */
inline void storm(const Library& cast, Scene& s) {
  Stage g(cast, s); float t = s.t; V3 o = lane(-10, 74); s.sun = norm({-.55f, .20f, -.81f}); s.bikes = .8f; s.focus = o + lane(1, -1); s.shadowReach = 16; s.camera = camera(o + V3{2.6f + .5f * t, 1.35f - .12f * t, 7.0f}, o + V3{1.7f + .25f * t, .95f, -1}, 44, -.03f); auto tesla = g.actor("tesla", straight(o + lane(-1.9f, -.4f), {.45f, 0, 0}));
  auto ride = [&](const char* who, float x, float z, float v, float phase) { return g.actor(who, [=](float a) { return o + lane(x + v * a, z + .7f * std::sin(a * 2.2f + phase)); }).rides(1); }; auto a = ride("dirtbike", 5.4f, .8f, -1.5f, 0), b = ride("sidecar", 7.6f, -2.2f, -1.7f, 2), c = ride("trike", 9.6f, 1.2f, -1.6f, 4), d = ride("torch", 12.6f, -3.2f, -2.4f, 1); float first = BEAT, second = BEAT * 3, bang = second + .32f;
  g.show(tesla); s.glows.push_back({tesla.pose(t).muzzle(), 1.1f, V3{.5f, .9f, 1.9f} * (.6f + .6f * vnoise(t * 17, 3))}); auto coil = tesla.pose(t).muzzle(); g.lightning({coil, a.at(t) + UP * .5f, b.at(t) + UP * .5f}, first, .42f); g.lightning({coil, b.at(t) + UP * .5f, c.at(t) + UP * .5f, d.at(t) + UP * .5f}, second, .55f);
  g.tumble(a, first + .2f, {1.8f, 5.6f, 1.2f}, .5f, {-5, 2, 1}); g.tumble(b, bang, {2.4f, 6.2f, -.8f}, .6f, {-6, 2, 2}); if (t < bang + .12f) g.show(c); else g.tumble(c, bang + .12f, {1.5f, 5, .8f}, .6f, {-4, -2, 1}); if (t < bang + .12f) g.tumble(c, bang + .12f, {1.5f, 5, .8f}, .6f); g.show(d);
  auto flame = g.actor("flame", straight(o + lane(-5.6f, 2.5f), {1.2f, 0, 0})).aimAt([=](float) { return o + V3{8, .5f, -1.4f}; }); g.show(flame); g.flames(flame, BEAT * 4.1f, 3.6f, [=](float k) { return flame.at(k) + V3{4.6f, .45f, -.9f}; }, 1.1f); g.show(g.actor("heavy", straight(o + lane(-8, -4.4f), {.7f, 0, 0})).aimAt(still(o + V3{20, 1, -5}))); g.wreck(g.actor("sidecar", still(o + lane(5.6f, -7))), -3, .7f); g.boulders(o + lane(0, -3), 9.5f, 42, 36, 83); s.engines = .5f;
}

/** The two biggest machines on the field go for each other. */
inline void giants(const Library& cast, Scene& s) {
  Stage g(cast, s); float t = s.t, end = BAR * 2; V3 o = lane(8, -90); s.sun = norm({-.18f, .19f, -.96f}); s.engines = 1; s.bikes = 1; s.focus = o; s.shadowReach = 20; float near_ = smooth(0, end, t); s.camera = camera(o + V3{.9f * std::sin(t * .5f), .78f, 9.4f - 2.4f * near_}, o + V3{0, 1.45f - .1f * near_, -1}, 44 - 4 * near_, .02f * std::sin(t));
  float close = 1.55f; auto left = [=](float a) { float k = clamp(a / end); return o + lane(mix(-4.9f, -close, k * (.55f + .45f * k)), 0); }; auto right = [=](float a) { float k = clamp(a / end); return o + lane(mix(5.7f, close + .35f, k * (.35f + .65f * k)), 0); };
  auto titan = g.actor("titan", left).aimAt([=](float a) { return right(a) + UP * 1.3f; }).shootsAt({BEAT, BEAT * 3, BEAT * 5, BEAT * 7}), rig = g.actor("warrig", right).rides(.2f).aimAt([=](float a) { return left(a) + UP * 1.5f; }).shootsAt({BEAT * 2, BEAT * 4, BEAT * 6, BEAT * 7.4f}); g.show(titan, 1.2f); g.show(rig, 1.5f);
  struct Shot { const Actor *who, *at; float when, dx, y, dz; int side; }; int n = 0; for (Shot h : {Shot{&titan, &rig, BEAT, -1.7f, 0, 1.3f, 1}, {&rig, &titan, BEAT * 2, .9f, 1.3f, .3f, 1}, {&titan, &rig, BEAT * 3, 1.5f, 0, -1.5f, -1}, {&rig, &titan, BEAT * 4, 1.1f, .9f, .6f, -1}, {&titan, &rig, BEAT * 5, -.9f, .9f, .5f, 1}, {&rig, &titan, BEAT * 6, 1.0f, 1.5f, .2f, 1}, {&titan, &rig, BEAT * 7, -1.0f, .9f, .3f, -1}, {&rig, &titan, BEAT * 7.4f, .9f, 1.1f, .4f, -1}}) { V3 p = h.at->at(h.when) + V3{h.dx, h.y, h.dz}; float hit = g.shoot(*h.who, h.when, p, 1.45f, Noise_::Heavy, (float)h.side, 46); g.explode(p, hit, h.y > 0 ? .5f : .95f, h.y == 0, Noise_::Burst); g.sparks(p, hit, 1.3f, 20, ++n); }
  auto escort = [&](const char* who, float x, float z, float v, bool bike) { auto a = g.actor(who, straight(o + lane(x, z), {v, 0, 0})); if (bike) a.rides(1); return a; }; g.show(escort("battle", -12, -6.5f, 1.4f, false).aimAt(still(o + V3{20, 1, -6}))); g.show(escort("hunter", -14, -10, 1.3f, false)); g.show(escort("heavy", -17, -14, 1.4f, false).aimAt(still(o + V3{20, 1, -9}))); g.show(escort("sidecar", 13, -6.2f, -2.4f, true)); g.show(escort("dirtbike", 16, -8.5f, -3.1f, true)); g.show(escort("trike", 15, -12, -2.3f, true)); g.show(escort("quad", 20, -15, -2.4f, true));
  for (int i = 0; i < 6; i++) g.explode(land::onGround(o + lane(spread(12, i, 1) * 15, -15.f - 9 * rnd(12, i, 2))), .3f + i * .7f, 1.5f); g.boulders(o + lane(0, -6), 11, 46, 40, 97); s.rush = .5f * smooth(end - 1.2f, end, t); s.white = smooth(end - .10f, end, t); g.hear(Noise_::Impact, end - .05f, o, 1.4f);
}

/** What is left. */
inline void after(const Library& cast, Scene& s) {
  Stage g(cast, s); float t = s.t; V3 o = lane(8, -90); s.sun = norm({0, .125f, -1}); s.engines = .25f; s.bikes = .2f; s.wind = 1; s.haze = 1.5f; s.focus = o; s.shadowReach = 20; s.camera = camera(o + V3{0, 1.15f + .10f * t, 13.8f + .32f * t}, o + V3{0, 2.55f + .06f * t, 0}, 40);
  g.show(g.actor("heavy", still(o + lane(-5.6f, .6f))).aimAt([=](float a) { return mix(o + V3{10, .4f, 6}, o + V3{10, 2.2f, 0}, easeInOut(a / 3)); }), 0); auto sit = [&](const char* who, float x, float z) { return g.actor(who, [=](float a) { return o + lane(x - .0004f * a, z); }).rides(1); }; g.show(sit("sidecar", 5.0f, .9f), 0); g.show(sit("dirtbike", 6.9f, -.6f), 0); g.show(g.actor("battle", still(o + lane(-9.2f, -3.4f))).aimAt(still(o + V3{20, 2, -3})), 0); g.show(sit("trike", 9.8f, -3.6f), 0);
  g.wreck(g.actor("titan", still(o + lane(-1.6f, -7.6f))), -5, 1.2f); g.wreck(g.actor("warrig", still(o + lane(3.0f, -8.4f))), -5, 1.1f); g.wreck(g.actor("battle", still(o + lane(-13, -13))), -6); g.wreck(g.actor("scout", still(o + lane(13, -14))), -6); g.boulders(o + lane(0, -4), 12, 46, 40, 97);
  for (int i = 0; i < 26; i++) { float a = t * (.35f + .3f * rnd(5, i, 1)) + rnd(5, i, 2) * 9; V3 p = o + V3{spread(5, i, 3) * 9 + std::sin(a + i) * .5f, std::fmod(a, 5.f), 4.f - 9 * rnd(5, i, 4)}; s.streaks.push_back({p, p + UP * .02f, .014f, V3{3.4f, 1.2f, .25f} * (.4f + .6f * vnoise(t * 5, (float)i))}); } // embers
  for (int i = 0; i < 12; i++) s.hazes.push_back({land::onGround(o + lane(-14.f + i * 2.6f + t * .5f, -3.f - (i % 3) * 3), .5f), 3.2f, {.80f, .46f, .27f}, .20f, i}); s.white = 1 - smooth(0, .9f, t); s.black = smooth(s.d - 1.0f, s.d - .1f, t); g.hear(Noise_::Thud, BAR * .5f, o, 1.3f); g.hear(Noise_::Whoosh, BAR * .5f - .4f, o, .8f);
}
}  // namespace shots

/** One shot: when it starts, in bars, and who puts it on. */
struct Shot { float start; void (*stage)(const Library&, Scene&); };
inline const vector<Shot>& script() {
  static const vector<Shot> all{{0, shots::legion}, {1.5f, shots::reapers}, {3, shots::aiming}, {3.5f, shots::throttle}, {4, shots::first}, {4.5f, shots::charge}, {6, shots::melee}, {8, shots::hunt}, {9.5f, shots::sky}, {11.5f, shots::drop}, {13.5f, shots::storm}, {15, shots::giants}, {17, shots::after}};
  return all;
}
constexpr float BARS = 20, FILM = BARS * BAR, TITLE_AT = 17.5f * BAR;

/** Fills a scene for a moment of the film, with the camera shaken by whatever is going off. */
inline Scene sceneAt(const Library& cast, float now) {
  auto& all = script(); size_t i = all.size() - 1; while (i && all[i].start * BAR > now + 1e-4f) i--;
  Scene s; s.now = now; s.t = now - all[i].start * BAR; s.d = (i + 1 < all.size() ? all[i + 1].start : BARS) * BAR - all[i].start * BAR; all[i].stage(cast, s);
  float k = std::min(1.f, s.shake), b = now * 23; V3 jolt{vnoise(b, 1) - .5f, vnoise(b, 2) - .5f, vnoise(b, 3) - .5f}; float away = len(s.camera.look - s.camera.eye); s.camera.eye += jolt * (.22f * k); s.camera.look += V3{vnoise(b, 4) - .5f, vnoise(b, 5) - .5f, 0} * (.055f * k * away); s.camera.roll += (vnoise(b, 6) - .5f) * .05f * k;
  return s;
}
