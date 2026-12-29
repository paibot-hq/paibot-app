export type SoundscapeId =
  | "laundromat-3h"
  | "kyoto-3h"
  | "kyoto-8h-black"
  | "laundromat-10h-black"
  | "tokyo-blackhole-1h";

export type Soundscape = {
  key: SoundscapeId;
  videoId: string;
  hours: number;
  blackScreen: boolean;
  noMusic: boolean;
};

export const CHANNEL_URL = "https://www.youtube.com/@UnordinaryJapanSounds";
export const PLAYLIST_URL = "https://www.youtube.com/playlist?list=PLG3o2JAvhimw";

export const SOUNDSCAPES: readonly Soundscape[] = [
  { key: "laundromat-3h", videoId: "R_-GuqTRmPI", hours: 3, blackScreen: false, noMusic: true },
  { key: "kyoto-3h", videoId: "iCWSMD0ZPsM", hours: 3, blackScreen: false, noMusic: true },
  { key: "kyoto-8h-black", videoId: "_wyJwE-sWZA", hours: 8, blackScreen: true, noMusic: true },
  { key: "laundromat-10h-black", videoId: "SHg6ZQc2n9A", hours: 10, blackScreen: true, noMusic: true },
  { key: "tokyo-blackhole-1h", videoId: "MkZaSYB7TTE", hours: 1, blackScreen: false, noMusic: false },
];

export const TIMER_PRESETS_MIN = [0, 15, 30, 60, 120] as const;

/**
 * Privacy-enhanced YouTube embed URL without autoplay (strictly user-initiated playback).
 */
export function embedUrl(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0&modestbranding=1`;
}

export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function formatTimer(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}
