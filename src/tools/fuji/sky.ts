// Where the sun, the moon and the stars stand over Lake Kawaguchi, from short series (the sun to about 0.01 degrees, the
// moon to about 0.3), which is finer than the eye can tell in the picture.

export const LAT = 35.517, LON = 138.748;
export const AHEAD = 186; // the direction straight ahead (Mount Fuji's summit), degrees from north through east
const RAD = Math.PI / 180;
const DAY = 86400000;
export const JST = 9 * 3600000;

export type Vec = [number, number, number];
export type Body = { az: number; alt: number; dir: Vec };
export type Sky = { sun: Body; moon: Body & { lit: number; phase: number; limb: number; radius: number }; stars: number[] };

const days = (ms: number) => ms / DAY + 2440587.5 - 2451545;
const sin = (d: number) => Math.sin(d * RAD), cos = (d: number) => Math.cos(d * RAD);
const wrap = (d: number) => ((d % 360) + 360) % 360;
const obliquity = (d: number) => 23.4393 - 3.563e-7 * d;
export const siderealDeg = (ms: number) => wrap(280.46061837 + 360.98564736629 * days(ms) + LON);

function equatorial(lon: number, lat: number, d: number): Vec {
  const e = obliquity(d), x = cos(lat) * cos(lon), y = cos(lat) * sin(lon), z = sin(lat);
  return [x, y * cos(e) - z * sin(e), y * sin(e) + z * cos(e)];
}

export function sunEcliptic(d: number) {
  const g = 357.529 + 0.98560028 * d, q = 280.459 + 0.98564736 * d;
  return { lon: wrap(q + 1.915 * sin(g) + 0.02 * sin(2 * g)), lat: 0 };
}

export function moonEcliptic(d: number) {
  const L = 218.316 + 13.176396 * d, M = 134.963 + 13.064993 * d, F = 93.272 + 13.22935 * d;
  const D = 297.85 + 12.190749 * d, S = 357.529 + 0.98560028 * d;
  const lon = L + 6.289 * sin(M) + 1.274 * sin(2 * D - M) + 0.658 * sin(2 * D) + 0.214 * sin(2 * M) - 0.186 * sin(S) - 0.114 * sin(2 * F)
    + 0.059 * sin(2 * D - 2 * M) + 0.057 * sin(2 * D - S - M) + 0.053 * sin(2 * D + M) + 0.046 * sin(2 * D - S) - 0.041 * sin(S - M) - 0.035 * sin(D) - 0.031 * sin(S + M);
  const lat = 5.128 * sin(F) + 0.281 * sin(M + F) + 0.278 * sin(M - F) + 0.173 * sin(2 * D - F) + 0.055 * sin(2 * D + F - M) + 0.046 * sin(2 * D - F - M);
  const far = 385001 - 20905 * cos(M) - 3699 * cos(2 * D - M) - 2956 * cos(2 * D) - 570 * cos(2 * M);
  return { lon: wrap(lon), lat, km: far };
}

// The rows turn a direction in the picture (x right, y up, z ahead) into the equatorial frame.
function toSky(ms: number): number[] {
  const t = siderealDeg(ms);
  const east: Vec = [-sin(t), cos(t), 0];
  const north: Vec = [-sin(LAT) * cos(t), -sin(LAT) * sin(t), cos(LAT)];
  const up: Vec = [cos(LAT) * cos(t), cos(LAT) * sin(t), sin(LAT)];
  const mix = (a: number): Vec => [0, 1, 2].map(i => north[i] * cos(a) + east[i] * sin(a)) as Vec;
  const ahead = mix(AHEAD), right = mix(AHEAD + 90);
  return [0, 1, 2].flatMap(i => [right[i], up[i], ahead[i]]);
}

function place(eq: Vec, m: number[], drop = 0): Body {
  const [x, y, z] = [0, 1, 2].map(j => eq[0] * m[j] + eq[1] * m[3 + j] + eq[2] * m[6 + j]);
  let alt = Math.asin(Math.max(-1, Math.min(1, y))) / RAD;
  alt -= drop * cos(alt);
  // The air lifts what is near the horizon.
  if (alt > -1.5) alt += 0.0167 / Math.tan((alt + 7.31 / (alt + 4.4)) * RAD) * (alt > -0.6 ? 1 : Math.max(0, (alt + 1.5) / 0.9));
  const rel = Math.atan2(x, z) / RAD;
  return { az: wrap(rel + AHEAD), alt, dir: [sin(rel) * cos(alt), sin(alt), cos(rel) * cos(alt)] };
}

export const sunAlt = (ms: number) => { const d = days(ms), s = sunEcliptic(d); return place(equatorial(s.lon, 0, d), toSky(ms)).alt; };

export function skyAt(ms: number): Sky {
  const d = days(ms), m = toSky(ms), s = sunEcliptic(d), l = moonEcliptic(d);
  const sun = place(equatorial(s.lon, 0, d), m), moon = place(equatorial(l.lon, l.lat, d), m, 0.95);
  const apart = sun.dir[0] * moon.dir[0] + sun.dir[1] * moon.dir[1] + sun.dir[2] * moon.dir[2];
  const phase = -apart; // the cosine of the angle at the moon, near enough: 1 full, -1 new
  // The bright limb faces the sun: its direction in the picture, across and up from the moon.
  const r: Vec = norm(cross([0, 1, 0], moon.dir)), u = cross(moon.dir, r);
  const limb = Math.atan2(dot(sun.dir, u), dot(sun.dir, r));
  return { sun, moon: { ...moon, lit: (1 + phase) / 2, phase, limb, radius: 1737.4 / l.km }, stars: m };
}

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec): Vec => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export const dayStart = (ms: number) => Math.floor((ms + JST) / DAY) * DAY - JST; // 00:00 in Japan
export const minuteOfDay = (ms: number) => Math.floor((ms - dayStart(ms)) / 60000);
export const monthOf = (ms: number) => new Date(ms + JST).getUTCMonth() + 1;

// Sunrise and sunset (the upper edge on a level horizon) on the day in Japan that holds ms, in minutes after midnight.
export function sunTimes(ms: number): { rise: number; set: number } {
  const start = dayStart(ms), up = (m: number) => sunAlt(start + m * 60000) > -0.27;
  const find = (from: number, to: number, want: boolean) => { let a = from, b = to; while (b - a > 0.5) { const m = (a + b) / 2; if (up(m) === want) b = m; else a = m; } return Math.round(b); };
  return { rise: find(120, 720, true), set: find(720, 1320, false) };
}

// How far the picture is opened up, as a power of ten, by the height of the sun. The skies of the model were measured and the
// values set so that dusk still looks darker than day, and night darker than dusk.
const OPEN: [number, number][] = [[-14, 5.7], [-12, 5.4], [-9, 4.55], [-7, 3.65], [-5, 2.76], [-3, 2.14], [-1, 1.66], [0, 1.5], [1, 1.38], [3, 1.22], [6, 1.1], [10, 1.02], [20, 0.95], [31, 0.9], [50, 0.84], [90, 0.8]];
export const MOON_LIGHT = 2.6e-6; // the full moon, the sun being one
export const NIGHT = 1.6e-7; // starlight, airglow and the glow of towns
export function moonLight(sky: Sky) {
  return MOON_LIGHT * sky.moon.lit ** 2.2 * Math.max(0, Math.min(1, (sky.moon.alt + 1) / 2));
}
// light: how much of the daylight the weather lets through, one under a clear sky.
export function exposureFor(sky: Sky, light = 1): number {
  const alt = sky.sun.alt;
  let open = OPEN[OPEN.length - 1][1];
  if (alt <= OPEN[0][0]) open = OPEN[0][1];
  else for (let i = 1; i < OPEN.length; i++) if (alt <= OPEN[i][0]) {
    const [a, x] = OPEN[i - 1], [b, y] = OPEN[i];
    open = x + (y - x) * (alt - a) / (b - a);
    break;
  }
  open = Math.min(open, OPEN[0][1] - 0.25 * moonLight(sky) / MOON_LIGHT);
  return 10 ** open * light ** -0.8;
}
