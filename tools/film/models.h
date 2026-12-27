// The game's own models, read from the file that export-models.mjs writes.
#pragma once
#include "geometry.h"

enum PartKind { BODY, CREW, TURRET, BARREL, ROUND, ROTOR, PARTS };

/** One corner as exported. `dist` runs along treads and belts, `side` says which one; `axle` is what a wheel turns around: y, z, radius. */
struct Corner { V3 p, n, c; float glow, metal, dist, side, edge, surface; V3 axle; };
static_assert(sizeof(Corner) == 18 * 4, "must match export-models.mjs");

struct Part { vector<Corner> corners; vector<uint32_t> index; uint32_t coarse = 0; V3 middle; float reach = 0; /* `coarse`: how much of the index to draw without small parts */ };

struct Model { Part part[PARTS]; V3 pivot, muzzle, exhaust; float barrelGap = 0; vector<V3> rotors; };

class Library {
 public:
  explicit Library(const string& file) {
    std::ifstream f(file, std::ios::binary); if (!f || read<uint32_t>(f) != 0x4d454f54) { std::fprintf(stderr, "no models in %s\n", file.c_str()); std::exit(2); }
    for (uint32_t n = read<uint32_t>(f); n--;) {
      char name[24]; f.read(name, 24); Model m; m.pivot = read<V3>(f); m.muzzle = read<V3>(f); m.exhaust = read<V3>(f); m.barrelGap = read<float>(f);
      uint32_t rotors = read<uint32_t>(f); for (uint32_t i = 0; i < 4; i++) { V3 at = read<V3>(f); if (i < rotors) m.rotors.push_back(at); }
      for (Part& p : m.part) readPart(f, p);
      models[name] = std::move(m);
    }
  }
  const Model& operator[](const string& name) const { auto i = models.find(name); if (i == models.end()) { std::fprintf(stderr, "no model called %s\n", name.c_str()); std::exit(2); } return i->second; }

 private:
  std::map<string, Model> models;
  template <class T> static T read(std::ifstream& f) { T v{}; f.read((char*)&v, sizeof v); return v; }
  static void readPart(std::ifstream& f, Part& p) {
    uint32_t corners = read<uint32_t>(f), all = read<uint32_t>(f); p.coarse = read<uint32_t>(f); if (!corners) return;
    p.corners.resize(corners); f.read((char*)p.corners.data(), corners * sizeof(Corner)); p.index.resize(all); f.read((char*)p.index.data(), all * 4);
    V3 lo{1e9f, 1e9f, 1e9f}, hi{-1e9f, -1e9f, -1e9f}; for (auto& c : p.corners) { lo = {std::min(lo.x, c.p.x), std::min(lo.y, c.p.y), std::min(lo.z, c.p.z)}; hi = {std::max(hi.x, c.p.x), std::max(hi.y, c.p.y), std::max(hi.z, c.p.z)}; }
    p.middle = (lo + hi) * .5f; p.reach = len(hi - lo) / 2;
  }
};
