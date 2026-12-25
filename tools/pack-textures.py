"""Turns raw Poly Haven downloads into the small files in assets/. Only needed when changing textures.

    pip install numpy pillow
    python tools/pack-textures.py RAW_DIR SKY_DIR

RAW_DIR holds NAME_diff.jpg, NAME_nor.jpg (OpenGL style) and NAME_disp.jpg at 1k; SKY_DIR holds NAME.hdr at 1k.

ground/NAME.webp    colour, graded so its average is the colour given below
ground/NAME_n.webp  red, green = normal; blue = height, stretched to the full range
surface/NAME.jpg    red, green = normal; blue = brightness around a middle of 0.5, to be tinted by the model's own colour
sky/NAME.hdr        256 x 128, with the sun cut down: the game has its own
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

RAW, SKY = Path(sys.argv[1]), Path(sys.argv[2])
OUT = Path(__file__).resolve().parent.parent / 'assets'

# name: (source, average colour in sRGB, how much of the source's own hue differences to keep)
GROUND = {
    'grass': ('rocky_terrain_02', (92, 97, 55), 0.8), 'meadow': ('forrest_ground_01', (124, 120, 80), 0.75), 'mud': ('brown_mud_dry', (110, 90, 67), 0.9),
    'stone': ('rock_face_03', (126, 118, 105), 0.7), 'shingle': ('coast_sand_01', (150, 136, 110), 0.9),
    'sand': ('sandy_gravel_02', (184, 148, 109), 0.9), 'gravel': ('gravelly_sand', (166, 126, 90), 0.9), 'redsoil': ('red_laterite_soil_stones', (142, 96, 70), 0.9),
    'cliff': ('cliff_side', (150, 101, 70), 0.85), 'beach': ('aerial_beach_01', (184, 164, 136), 0.9),
    'snow': ('snow_02', (216, 221, 228), 0.6), 'thaw': ('snow_field_aerial', (172, 178, 188), 0.7), 'frozen': ('forest_ground_04', (108, 98, 88), 0.8),
    'granite': ('rock_boulder_dry', (112, 114, 118), 0.5), 'scree': ('gray_rocks', (124, 123, 120), 0.8),
}
SURFACE = {'paint': 'green_metal_rust', 'concrete': 'concrete_floor_worn_001', 'planks': 'weathered_planks', 'corrugated': 'corrugated_iron', 'rough': 'coast_sand_01', 'rust': 'rusty_metal_02'}

linear = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)


def read(name, tag, size, mode='RGB'):
    im = Image.open(RAW / f'{name}_{tag}.jpg')
    if im.mode not in ('RGB', 'L'):
        im = Image.fromarray((np.asarray(im, float) / 257).astype('uint8'))
    return np.asarray(im.convert(mode).resize((size, size), Image.LANCZOS), float) / 255


def stretch(a, low=1, high=99):
    lo, hi = np.percentile(a, [low, high])
    return np.clip((a - lo) / max(hi - lo, 1e-4), 0, 1)


def save(a, path, **kw):
    Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype('uint8')).save(path, **kw)


for name, (src, mean, hue) in GROUND.items():
    c, want = linear(read(src, 'diff', 1024)), linear(np.array(mean) / 255)
    grey = c @ [0.2126, 0.7152, 0.0722]
    c = c / c.mean((0, 1))
    c = (c * hue + (grey / grey.mean())[..., None] * (1 - hue)) * want
    save(srgb(c), OUT / 'ground' / f'{name}.webp', quality=80, method=6)
    n = read(src, 'nor', 1024)
    save(np.dstack([n[..., 0], n[..., 1], stretch(read(src, 'disp', 1024, 'L'))]), OUT / 'ground' / f'{name}_n.webp', quality=82, method=6)

def armour(size=512, seed=5):
    """Welded plates: grooves between them, a row of bolts along some edges. Returns depth, 0 to 1, and it repeats."""
    rng, d, yy, xx = np.random.default_rng(seed), np.zeros((size, size)), *np.mgrid[:size, :size]

    def split(x0, y0, x1, y1, level):
        w, h = x1 - x0, y1 - y0
        if level and max(w, h) > 110:
            k = rng.uniform(0.35, 0.65)
            if w > h:
                m = int(x0 + w * k); split(x0, y0, m, y1, level - 1); split(m, y0, x1, y1, level - 1)
            else:
                m = int(y0 + h * k); split(x0, y0, x1, m, level - 1); split(x0, m, x1, y1, level - 1)
            return
        for a, b, lo, hi, along in ((xx, yy, y0, y1, x0), (yy, xx, x0, x1, y0)):
            gap = np.abs((a - along + size / 2) % size - size / 2)
            d[:] = np.maximum(d, np.exp(-(gap / 1.7) ** 2) * ((b >= lo) & (b < hi)))
        if rng.random() < 0.6:
            for x in np.arange(x0 + 14, x1 - 8, 26):
                d[:] = np.minimum(d, np.where((xx - x) ** 2 + (yy - y0 - 13) ** 2 < 14, -0.8, 9))
    split(0, 0, size, size, 5)
    return d


for name, src in SURFACE.items():
    n, g = read(src, 'nor', 512), linear(read(src, 'diff', 512)) @ [0.2126, 0.7152, 0.0722]
    if name == 'rust':  # here the third channel says how rusty a spot is
        d = read(src, 'diff', 512)
        tone = stretch(d[..., 0] - d[..., 2], 5, 97)
    else:
        tone = 0.5 * np.sqrt(np.clip(g / g.mean(), 0, 4))
    if name == 'paint':
        d = armour()
        n[..., 0] += (np.roll(d, -1, 1) - np.roll(d, 1, 1)) * 0.42
        n[..., 1] -= (np.roll(d, -1, 0) - np.roll(d, 1, 0)) * 0.42
        tone *= 1 - 0.55 * np.clip(d, 0, 1)
    save(np.dstack([n[..., 0], n[..., 1], tone]), OUT / 'surface' / f'{name}.jpg', quality=88, subsampling=0)


def read_hdr(path):
    data = path.read_bytes()
    head, rest = data.split(b'\n\n', 1)
    size, rest = rest.split(b'\n', 1)
    h, w = int(size.split()[1]), int(size.split()[3])
    out, p = np.zeros((h, w, 4), 'uint8'), 0
    for y in range(h):
        p += 4  # new-style run-length header
        for k in range(4):
            x = 0
            while x < w:
                n = rest[p]
                if n > 128:
                    out[y, x:x + n - 128, k] = rest[p + 1]
                    x, p = x + n - 128, p + 2
                else:
                    out[y, x:x + n, k] = np.frombuffer(rest[p + 1:p + 1 + n], 'uint8')
                    x, p = x + n, p + 1 + n
    return out[..., :3] * np.exp2(out[..., 3:].astype(float) - 136)


def write_hdr(a, path):
    m = a.max(2)
    e = np.where(m > 1e-9, np.floor(np.log2(np.maximum(m, 1e-9))) + 1, 0)
    rgbe = np.dstack([np.clip(a * np.exp2(8 - e)[..., None], 0, 255), np.where(m > 1e-9, e + 128, 0)]).astype('uint8')
    path.write_bytes(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n' % a.shape[:2] + rgbe.tobytes())


for name, src in {'meadow': 'kloofendal_48d_partly_cloudy_puresky', 'desert': 'qwantani_noon_puresky', 'snow': 'snow_field_puresky'}.items():
    a = read_hdr(SKY / f'{src}.hdr')
    y, x = np.unravel_index(a.sum(2).argmax(), a.shape[:2])
    a = np.roll(a, a.shape[1] // 2 - x, 1)  # sun in the middle column, so the game can turn it to where its own sun is
    top = a[:a.shape[0] // 2]
    a = a / np.median(top.max(2)) * 0.8  # skies are shot at different exposures
    a = np.minimum(a, 6)
    a = a * 0.65 + a.mean(2, keepdims=True) * 0.35  # cameras exaggerate how blue sky light is on grey things
    a = a.reshape(128, a.shape[0] // 128, 256, a.shape[1] // 256, 3).mean((1, 3))
    write_hdr(a, OUT / 'sky' / f'{name}.hdr')
    print(name, 'sun row', round(y / 512, 2), 'mean', a[:64].mean((0, 1)).round(2), a[64:].mean((0, 1)).round(2))
