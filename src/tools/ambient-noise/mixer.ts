// The mixer's choices, and what is kept of them on this device.
import type { Sound } from "../../lib/ambient/synth";

export type Levels = Partial<Record<Sound, number>>;
export const GROUPS = [
  { id: "colours", sounds: ["white", "pink", "brown"] },
  { id: "nature", sounds: ["rain", "drips", "waves", "lake", "stream", "wind", "fire", "insects"] },
  { id: "rooms", sounds: ["aircon", "cabin", "bowl"] },
] as const satisfies readonly { id: string; sounds: readonly Sound[] }[];

export const PRESETS = {
  rainyRoom: { rain: 0.7, drips: 0.5, brown: 0.35 },
  seaside: { waves: 0.8, wind: 0.25 },
  nightFlight: { cabin: 0.85 },
  campfire: { fire: 0.75, stream: 0.3, wind: 0.2 },
  autumnNight: { insects: 0.6, stream: 0.35 },
  temple: { bowl: 0.7, rain: 0.35 },
  focus: { brown: 0.8, pink: 0.2 },
} as const satisfies Record<string, Levels>;
export type Preset = keyof typeof PRESETS;
export const PRESET_NAMES = Object.keys(PRESETS) as Preset[];
export const TIMERS = [0, 15, 30, 60, 90, 180] as const; // minutes; 0 plays on

const ALL = GROUPS.flatMap(group => group.sounds as readonly Sound[]);
const clamp = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
export function clean(levels: unknown): Levels {
  const from = (levels && typeof levels === "object" ? levels : {}) as Record<string, unknown>;
  return Object.fromEntries(ALL.map(sound => [sound, clamp(from[sound])]).filter(([, value]) => value)) as Levels;
}
export const presetOf = (levels: Levels): Preset | null =>
  PRESET_NAMES.find(name => { const p: Levels = PRESETS[name]; return ALL.every(sound => (p[sound] ?? 0) === (levels[sound] ?? 0)); }) ?? null;

// The strength of the sound in bands of equal ratio, from the analyser's many narrow ones (decibels in and out). The mean, not
// the sum, of each band: white noise then draws a level line, pink falls 3 dB and brown 6 dB with each octave.
export function bands(db: ArrayLike<number>, rate: number, count: number, low = 40, high = 14000): number[] {
  const width = rate / 2 / db.length;
  return Array.from({ length: count }, (_, i) => {
    const a = low * (high / low) ** (i / count), b = low * (high / low) ** ((i + 1) / count);
    const from = Math.max(1, Math.round(a / width)), to = Math.max(from + 1, Math.round(b / width));
    let power = 0;
    for (let k = from; k < to && k < db.length; k++) power += 10 ** (db[k] / 10);
    return 10 * Math.log10(power / (to - from) + 1e-13);
  });
}
