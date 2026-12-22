import type { Levels } from "../../lib/ambient/player.client";

// The weather and the season as the numbers the picture is drawn from.

export const WEATHERS = ["clear", "fair", "cap", "cloudy", "mist", "rain", "snow"] as const;
export type Weather = (typeof WEATHERS)[number];

export type Air = {
  cloud: [cover: number, base: number, thickness: number, density: number];
  high: number; cap: number; sheet: number;
  haze: number;
  fog: [lake: number, scale: number, everywhere: number, patchy: number];
  rain: number; snow: number;
  // How much of the daylight reaches the ground, for the exposure.
  light: number;
};

// Where the cloud slider stands when a weather is chosen.
export const CLOUDS: Record<Weather, number> = { clear: 0, fair: 0.45, cap: 0.1, cloudy: 0.9, mist: 0.15, rain: 1, snow: 0.95 };
export const WINDS: Record<Weather, number> = { clear: 0.25, fair: 0.4, cap: 0.55, cloudy: 0.35, mist: 0.05, rain: 0.35, snow: 0.2 };

export function airFor(weather: Weather, cloud: number): Air {
  const sheet = weather === "cloudy" || weather === "rain" || weather === "snow";
  const wet = weather === "rain" || weather === "snow";
  return {
    cloud: sheet ? [cloud, wet ? 1.05 : 1.75, wet ? 1.1 : 0.9, wet ? 16 : 12] : [cloud * 0.9, 1.25, 1.35, 42],
    high: weather === "clear" ? 0.35 : weather === "fair" ? 0.45 : weather === "cap" ? 0.5 : weather === "mist" ? 0.25 : 0,
    cap: weather === "cap" ? 1 : 0,
    sheet: sheet ? 1 : 0,
    haze: weather === "clear" ? 0.8 : wet ? 2 : 1.3,
    fog: weather === "mist" ? [1.5, 0.06, 0.003, 0.8] : weather === "rain" ? [0.12, 0.5, 0.11, 0.2] : weather === "snow" ? [0.08, 0.5, 0.12, 0.2] : [0.02, 0.06, 0, 0.3],
    rain: weather === "rain" ? 1 : 0,
    snow: weather === "snow" ? 1 : 0,
    light: sheet ? 1 - 0.72 * cloud * (wet ? 1 : 0.85) : 1,
  };
}

export type Season = { snowLine: number; autumn: number; bare: number };
// By month: the snow line in kilometres above the lake (3 is above the summit), autumn colour and bare trees, 0 to 1.
const SNOW_LINE = [1.25, 1.1, 1.2, 1.55, 2.05, 2.75, 3.6, 3.6, 3.5, 2.75, 2.1, 1.6];
const AUTUMN = [0, 0, 0, 0, 0, 0, 0, 0, 0.05, 0.6, 1, 0.3];
const BARE = [1, 1, 0.9, 0.45, 0, 0, 0, 0, 0, 0, 0.35, 0.85];

// month: 1 to 12, with a fraction for the day.
export function seasonAt(month: number): Season {
  const m = (((month - 1.5) % 12) + 12) % 12, i = Math.floor(m), f = m - i;
  const at = (list: number[]) => list[i] * (1 - f) + list[(i + 1) % 12] * f;
  return { snowLine: at(SNOW_LINE), autumn: at(AUTUMN), bare: at(BARE) };
}

// The share of windows with a light on: most in the evening, few after midnight.
export function windowsLit(minute: number): number {
  const points: [number, number][] = [[0, 0.16], [120, 0.05], [270, 0.05], [360, 0.3], [450, 0.2], [960, 0.12], [1080, 0.42], [1260, 0.45], [1380, 0.28], [1440, 0.16]];
  for (let i = 1; i < points.length; i++) if (minute <= points[i][0]) {
    const [a, x] = points[i - 1], [b, y] = points[i];
    return x + (y - x) * (minute - a) / (b - a);
  }
  return points[0][1];
}

// What is heard on the shore: the lake, the wind and the rain, and on autumn evenings the insects.
export function soundsFor(weather: Weather, wind: number, month: number, sunAlt: number): Levels {
  const night = Math.max(0, Math.min(1, (1 - sunAlt) / 6)), autumn = Math.max(0, 1 - Math.abs(month - 9.3) / 1.7);
  const dry = weather !== "rain" && weather !== "snow";
  return {
    lake: 0.42 + 0.4 * wind, wind: wind > 0.1 ? 0.15 + 0.6 * wind : 0, rain: weather === "rain" ? 0.8 : 0, drips: weather === "rain" ? 0.35 : 0,
    insects: dry && wind < 0.75 ? 0.6 * Math.sqrt(night * autumn) : 0,
  };
}
