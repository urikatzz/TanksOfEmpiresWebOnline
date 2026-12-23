/**
 * Trigonometry that gives bit-identical results in every browser. The language leaves the
 * last digits of Math.sin, Math.hypot and friends to each engine, and in an online match one
 * different digit is enough for two copies of the battle to drift apart. Only + - * / and
 * Math.sqrt are exact everywhere, so everything here is built from those. Polynomials: fdlibm.
 */
const PI_2 = Math.PI / 2, PI_2_LO = 6.123233995736766e-17;

const kSin = (x) => { const z = x * x; return x + x * z * (-1.66666666666666324348e-1 + z * (8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10))))); };
const kCos = (x) => { const z = x * x; return 1 - z / 2 + z * z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11))))); };

/** sin(x + quarter * 90 degrees), after folding x into the central eighth of the circle. */
function wave(x, quarter) {
  const n = Math.round(x / PI_2), r = x - n * PI_2 - n * PI_2_LO, q = (((n + quarter) % 4) + 4) % 4;
  return q === 0 ? kSin(r) : q === 1 ? kCos(r) : q === 2 ? -kSin(r) : -kCos(r);
}
export const sin = (x) => wave(x, 0);
export const cos = (x) => wave(x, 1);

const AT = [3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.11111104054623557880e-1, 9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2, 4.97687799461593236017e-2, -3.65315727442169155270e-2, 1.62858201153657823623e-2];
/** Arctangent for 0..1, split so the polynomial only ever sees small values. */
function atan01(v) {
  let base = 0, x = v;
  if (v >= 0.6875) { base = Math.PI / 4; x = (v - 1) / (v + 1); } else if (v >= 0.4375) { base = 0.46364760900080609; x = (2 * v - 1) / (2 + v); }
  const z = x * x; let s = 0;
  for (let i = AT.length - 1; i >= 0; i--) s = s * z + AT[i];
  return base + (x - x * z * s);
}
export function atan2(y, x) {
  const ay = y < 0 ? -y : y, ax = x < 0 ? -x : x;
  if (ax === 0 && ay === 0) return 0;
  let a = ay > ax ? PI_2 - atan01(ax / ay) : atan01(ay / ax);
  if (x < 0) a = Math.PI - a;
  return y < 0 ? -a : a;
}
export const hypot = (a, b) => Math.sqrt(a * a + b * b);
