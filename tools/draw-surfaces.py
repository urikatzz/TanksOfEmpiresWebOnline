"""Draws surface/brick.jpg and surface/tiles.jpg, the walls and roofs of the city. Only needed when changing them.

    pip install pillow
    python tools/draw-surfaces.py

Like the files from pack-textures.py: red and green = normal (OpenGL style), blue = brightness around a middle of 0.5.
"""
import math
import random
from pathlib import Path

from PIL import Image

OUT, N = Path(__file__).resolve().parent.parent / 'assets' / 'surface', 512
rnd = random.Random(7)


def noise(cells):
    """Smooth noise that repeats after the whole picture."""
    g = [[rnd.random() for _ in range(cells)] for _ in range(cells)]
    fade = lambda t: t * t * (3 - 2 * t)

    def at(x, y):
        u, v = x / N * cells, y / N * cells
        i, j = int(u), int(v)
        a, b = fade(u - i), fade(v - j)
        i2, j2 = (i + 1) % cells, (j + 1) % cells
        return (g[j][i] * (1 - a) + g[j][i2] * a) * (1 - b) + (g[j2][i] * (1 - a) + g[j2][i2] * a) * b
    return at


FINE, GRIT, BROAD = noise(128), noise(256), noise(6)
ramp = lambda a, b, v: min(1, max(0, (v - a) / (b - a)))


def save(name, height, light, strength):
    h = [[height(x, y) for x in range(N)] for y in range(N)]
    im = Image.new('RGB', (N, N))
    px = im.load()
    for y in range(N):
        for x in range(N):
            dx = (h[y][x - 1] - h[y][(x + 1) % N]) * strength
            dy = (h[(y + 1) % N][x] - h[y - 1][x]) * strength
            k = 1 / math.sqrt(dx * dx + dy * dy + 1)
            px[x, y] = tuple(int(255 * min(1, max(0, v)) + 0.5) for v in (dx * k * 0.5 + 0.5, dy * k * 0.5 + 0.5, light(x, y, h[y][x])))
    im.save(OUT / f'{name}.jpg', quality=88)


# Bricks: 8 along, 24 courses, every other one shifted by half.
BW, BH, JOINT = N / 8, N / 24, 2.6
TONE = [[rnd.gauss(0, 1) for _ in range(8)] for _ in range(24)]


def brick(x, y):
    row = int(y / BH)
    u = (x + (BW / 2 if row % 2 else 0)) % N
    return row, int(u / BW), min(u % BW, BW - u % BW), min(y % BH, BH - y % BH)


def brick_height(x, y):
    _, _, a, b = brick(x, y)
    return ramp(JOINT * 0.4, JOINT * 1.3, min(a, b)) * 0.8 + GRIT(x, y) * 0.16


def brick_light(x, y, h):
    row, col, a, b = brick(x, y)
    face = 0.5 + TONE[row][col] * 0.055 + (FINE(x, y) - 0.5) * 0.14 + (BROAD(x, y) - 0.5) * 0.14
    return 0.66 + (GRIT(x, y) - 0.5) * 0.1 if min(a, b) < JOINT * 0.75 else face


# Roof tiles: courses lie across the picture's x axis, which is the way a roof falls when its ridge runs along x.
TW, TH = N / 12, N / 16
SHADE = [[rnd.gauss(0, 1) for _ in range(16)] for _ in range(12)]


def tile(x, y):
    course = int(x / TW)
    v = (y + (TH / 2 if course % 2 else 0)) % N
    return course, int(v / TH), (x % TW) / TW, (v % TH) / TH


def tile_height(x, y):
    _, _, a, b = tile(x, y)
    return abs(a - 0.5) * 0.9 + math.sin(b * math.pi) ** 0.5 * 0.55 + GRIT(x, y) * 0.06


def tile_light(x, y, h):
    course, col, a, b = tile(x, y)
    seam = ramp(0.0, 0.16, min(b, 1 - b)) * ramp(0.0, 0.12, min(a, 1 - a))
    return (0.5 + SHADE[course][col] * 0.05 + (FINE(x, y) - 0.5) * 0.12 + (BROAD(x, y) - 0.5) * 0.16) * (0.55 + 0.5 * seam)


save('brick', brick_height, brick_light, 1.6)
save('tiles', tile_height, tile_light, 2.2)
