// What one frame shows. The battle fills a Scene, the renderer paints it, and neither knows how the other works.
#pragma once
#include "models.h"

struct Camera { V3 eye{0, 2, 8}, look{0, 1, 0}; float fov = 38, roll = 0; };

/** One vehicle, or one loose piece of it. */
struct Unit {
  const Model* model = nullptr; Affine at; int id = 0;
  float turret = 0, lift = 0, recoil = 0, travel = 0, spin = 0; // turret's turn, barrel's rise, 0..1, distance rolled, rotor angle
  bool shows[PARTS] = {true, true, true, true, true, true};
  float burnt = 0; V3 tint{1, 1, 1};
  Affine ring() const { return at * moveTo(model->pivot) * turnY(turret); }
  Affine gun() const { return ring() * turnX(-lift) * moveTo({0, 0, -.22f * recoil}); }
  V3 muzzle(float sideways = 0) const { return gun().point(model->muzzle + V3{sideways * model->barrelGap, 0, 0}); }
};

/** A solid ball of smoke, dust or fire. `heat` 0..1 makes it glow, `gone` 0..1 eats it away. Balls with the same id melt into one cloud. */
struct Puff { V3 p; float r; float heat = 0, gone = 0; V3 colour{.3f, .27f, .25f}; int id = 0, seed = 0; };
/** A soft light in the air, seen but not solid. */
struct Glow { V3 p; float r; V3 colour; };
/** See-through dust. */
struct Haze { V3 p; float r; V3 colour; float thick; int seed; };
/** A bright line: tracers, sparks, lightning. */
struct Streak { V3 a, b; float width; V3 colour; };
/** A dull line with a thickness in the world, such as a cable. */
struct Rope { V3 a, b; float width; V3 colour; };
/** Light thrown on everything near. */
struct Flash { V3 p; V3 colour; float reach; };
/** Dark marks on the ground: a scorched disc, or the track of a wheel from `a` to `b`. */
struct Mark { V3 a, b; float width; float dark; };

enum class Noise_ { Cannon, Heavy, Rattle, Flame, Zap, Rocket, Boom, Burst, Flak, Harpoon, Nitro, Whistle, Clang, Plane, Impact, Whoosh, Thud };
/** Something to hear, `at` seconds into the shot. */
struct Cue { Noise_ what; float at; V3 where; float loud; };

struct Scene {
  float t = 0, d = 1; // seconds into this shot, and how long it lasts
  float now = 0;      // seconds into the film
  Camera camera; V3 sun = norm({-.55f, .36f, -.62f}); V3 focus; float shadowReach = 26; float shake = 0, haze = 1;
  vector<Unit> units; vector<Puff> puffs; vector<Glow> glows; vector<Haze> hazes; vector<Streak> streaks; vector<Rope> ropes; vector<Flash> flashes; vector<Mark> marks; vector<Cue> cues;
  float engines = 0, bikes = 0, wind = .2f;  // how loud the endless sounds are
  float white = 0, black = 0, ink = 0, rush = 0; // flash to white, fade to black, a frame in two colours, speed lines
  float u() const { return clamp(t / d); }
};
