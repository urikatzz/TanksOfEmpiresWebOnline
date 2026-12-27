// What is drawn on top of the picture: captions, speed lines, fades and the title from the game's menu.
#pragma once
#include "battle.h"

class Titles {
 public:
  explicit Titles(const string& font) : font(font) {
    for (const char* d : {"M0 0h77v23H53v85H24V23H0z", "M93 0h47l22 108h-29l-3-19h-27l-3 19H72zM107 68h19l-9-52z", "M168 0h27l26 58V0h24v108h-27l-26-56v56h-24z", "M254 0h28v43l22-43h30l-29 51 30 57h-32l-21-45v45h-28z", "M339 12l12-12h53l12 12v21h-28V21h-21v17l38 12 11 10v36l-12 12h-53l-12-12V74h28v13h21V69l-38-12-11-11z"}) tanks.push_back(outline(d));
    for (const char* d : {"M0 0h53v17H21v13h26v16H21v14h32v17H0z", "M59 0h27l10 40 10-40h26v77h-19V35l-10 42H88L78 35v42H59z", "M140 0h47l10 10v32l-10 10h-26v25h-21zm21 16v20h15V16z", "M204 0h21v77h-21z", "M233 0h48l10 10v28l-9 9 12 30h-23l-10-28h-7v28h-21zm21 16v18h16V16z", "M300 0h53v17h-32v13h26v16h-26v14h32v17h-53z", "M360 9l9-9h38l9 9v15h-21v-9h-14v12l27 8 8 8v25l-9 9h-38l-9-9V52h21v10h14V49l-27-8-8-8z"}) empires.push_back(outline(d));
  }
  void draw(Canvas& c, const Scene& s) const {
    if (s.rush > 0) speedLines(c, s); float now = s.now; if (s.white > 0) wash(c, {1, .95f, .86f}, s.white);
    caption(c, now - .5f * BAR, BAR * .98f, "IRON LEGION", "THICK ARMOUR. BIG GUNS.", false, "4d8df0"); caption(c, now - 1.75f * BAR, BAR * 1.22f, "ROAD REAPERS", "FAST BIKES. NO BRAKES.", true, "ec5a44"); if (now > TITLE_AT - .02f) title(c, now - TITLE_AT);
    if (s.black > 0) wash(c, {.02f, .018f, .025f}, s.black); bars(c);
  }

 private:
  Font font; vector<Path> tanks, empires;
  /** Reads the few commands the title in assets/ui/title.svg is written with. */
  static Path outline(const char* d) {
    Path p; float x = 0, y = 0, x0 = 0, y0 = 0; char k = 0; auto num = [&] { while (*d == ' ' || *d == ',') d++; char* e; float v = std::strtof(d, &e); d = e; return v; };
    while (*d) { if (*d == ' ') { d++; continue; } if (std::isalpha((unsigned char)*d)) k = *d++; switch (k) { case 'M': x = num(); y = num(); p.move(x0 = x, y0 = y); k = 'L'; break; case 'm': x += num(); y += num(); p.move(x0 = x, y0 = y); k = 'l'; break; case 'l': x += num(); y += num(); p.line(x, y); break; case 'L': x = num(); y = num(); p.line(x, y); break; case 'h': x += num(); p.line(x, y); break; case 'H': x = num(); p.line(x, y); break; case 'v': y += num(); p.line(x, y); break; case 'V': y = num(); p.line(x, y); break; case 'z': p.close(); x = x0; y = y0; break; default: return p; } }
    return p;
  }
  static void wash(Canvas& c, Col k, float a) { c.each([&](int, int, Col q) { return mix(q, Col(k.r, k.g, k.b, q.a), a); }); }
  static void bars(Canvas& c) { float h = c.h * .073f; c.fill(rect(0, 0, (float)c.w, h), Col(.02f, .018f, .025f)); c.fill(rect(0, c.h - h, (float)c.w, h), Col(.02f, .018f, .025f)); }
  static void speedLines(Canvas& c, const Scene& s) {
    int beat = (int)(s.now * 15); float cx = c.w * .5f, cy = c.h * .5f, R = std::hypot(cx, cy) * 1.05f; for (int i = 0; i < 74; i++) { float a = (i + cell(beat, i, 1)) * TAU / 74, in = R * (.62f + .34f * cell(beat, i, 2)), w = .0022f + .007f * cell(beat, i, 3); auto at = [&](float b, float r) { return V2{cx + std::cos(b) * r, cy + std::sin(b) * r}; }; c.fill(poly({at(a, in), at(a - w, R), at(a + w, R)}), i % 3 ? Col(1, .93f, .8f, .34f * s.rush) : Col(.04f, .025f, .05f, .55f * s.rush)); }
  }
  /** Slides in with a bar in the side's colour, holds, and slides out. */
  void caption(Canvas& c, float t, float lasts, const char* name, const char* line, bool right, const char* side) const {
    if (t < 0 || t > lasts) return; float k = c.h / 1080.f, in = easeOut(t / .28f), out = easeInOut((t - lasts + .22f) / .22f), dir = right ? 1.f : -1.f, x = right ? c.w - 118 * k : 118 * k, y = 858 * k; x += dir * ((1 - in) * 900 + out * 1300) * k + -dir * t * 9 * k; float al = right ? 1.f : 0.f;
    c.save(); c.translate(x, y); Mat slant; slant.c = -.16f; c.m = c.m * slant; float size = 150 * k, w = font.width(name, size, 3 * k), X = right ? -w : 0; c.fill(rect(X - 22 * k, -size * .80f, w + 48 * k, size * .93f), Col(.035f, .045f, .07f, .80f)); c.fill(rect(right ? X + w + 26 * k : X - 40 * k, -size * .80f, 18 * k, size * .93f), Col(side));
    c.text(font, name, 6 * k, 5 * k, size, Col(.02f, .02f, .03f), al, 3 * k); c.text(font, name, 0, 0, size, gradY(-size * .72f, 0, "fffbec", "e2d3b6"), al, 3 * k); float show = easeOut((t - .16f) / .3f); c.a = show; c.text(font, line, right ? 0 : 4 * k, 62 * k, 43 * k, Col("ffc255"), al, 5 * k); c.restore();
  }
  /** Two words slam in, one after the other. */
  void title(Canvas& c, float t) const {
    float k = c.h / 1080.f * 1.62f; const float W = 420; auto word = [&](const vector<Path>& letters, float born, float dy, const Paint& paint) { float a = t - born; if (a < 0) return; float in = clamp(a / .16f), size = mix(2.3f, 1, in * in) * (1 + .012f * std::exp(-a * 7) * std::sin(a * 50)) * (1 + .006f * a); c.save(); c.translate(c.w / 2.f, 330 * c.h / 1080.f); c.scale(k * size); c.translate(-W / 2, dy - 126); c.a = in; for (auto& l : letters) { for (int i = 5; i > 0; i--) { c.save(); c.translate(.9f * i, 1.1f * i); c.fill(l, Col(.05f, .03f, .05f)); c.restore(); } c.stroke(l, 3.2f, Col(.05f, .03f, .05f)); } for (auto& l : letters) c.fill(l, paint); c.restore(); };
    word(tanks, 0, 30, gradY(0, 108, "fffbec", "d6c8ae")); word(empires, BEAT, 148, gradY(0, 77, "ffda71", "ee8719"));
    float a = t - BEAT * 3; if (a > 0) { float u = c.h / 1080.f, show = easeOut(a / .5f), y = 640 * u; c.save(); c.a = show; c.text(font, "CHOOSE YOUR SIDE", c.w / 2.f + 3 * u, y + 4 * u, 62 * u, Col(.03f, .02f, .03f), .5f, (18 + 6 * show) * u); c.text(font, "CHOOSE YOUR SIDE", c.w / 2.f, y, 62 * u, Col("fff3d8"), .5f, (18 + 6 * show) * u); float w = 330 * u * show; c.fill(rect(c.w / 2.f - w, y + 26 * u, w, 5 * u), Col("4d8df0")); c.fill(rect(c.w / 2.f, y + 26 * u, w, 5 * u), Col("ec5a44")); c.restore(); }
  }
};
