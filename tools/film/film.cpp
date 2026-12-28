// The battle of the two legions: a film made of the game's own models, painted by the processor.
//   film picture MODELS FONT OUT.mp4 [FROM TO]   the silent film, or only the frames FROM up to TO, to repaint one shot
//                                                (STILL="3 12.5" writes single pictures instead, see anystyle.h)
//   film sound   MODELS OUT.wav PCM_DIR                  its sound effects, taken from the same script
#include "titles.h"
#include "renderer.h"
#include "sound.h"

constexpr int FPS = 30, FRAMES = (int)(FILM * FPS + .5f);

static int paintFilm(const Library& cast, const string& font, const string& out, int from, int to) {
  Titles titles(font); land::mesas(); // made before the threads start
  const int threads = std::max(1, (int)std::thread::hardware_concurrency() - 2);
  return makeVideo(out, 1920, 1080, FPS, (float)(to - from) / FPS, [&](Canvas& c, float now) {
    thread_local std::unique_ptr<Renderer> renderer; if (!renderer) renderer = std::make_unique<Renderer>(c.w, c.h);
    Scene s = sceneAt(cast, now); renderer->paint(s, c); Renderer::develop(c, s); titles.draw(c, s);
  }, "", threads, (float)from / FPS);
}

int main(int n, char** v) {
  string what = n > 1 ? v[1] : ""; if (what == "picture" && (n == 5 || n == 7)) return paintFilm(Library(v[2]), v[3], v[4], n == 7 ? std::atoi(v[5]) : 0, n == 7 ? std::atoi(v[6]) : FRAMES);
  if (what == "sound" && n == 5) return recordSound(Library(v[2]), v[3], v[4]);
  std::fprintf(stderr, "usage: film picture MODELS FONT OUT.mp4 [FROM TO] | film sound MODELS OUT.wav PCM_DIR\n"); return 1;
}
