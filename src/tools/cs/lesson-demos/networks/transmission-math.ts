// The arithmetic of the transmission demos (./transmission.tsx): how long a file takes, and where its first and last bit are on the way.

// Seconds to send: megabytes and megabits a second (1M is 10^6), the efficiency in percent.
export const megabits = (megabytes: number) => megabytes * 8;
export const sendSeconds = (megabytes: number, mbps: number, percent: number) => megabits(megabytes) / (mbps * percent / 100);

export const LIGHT_IN_FIBRE = 2e8; // metres a second, about two thirds of the speed in a vacuum
export interface Trip { send: number; travel: number; total: number }
export const trip = (bytes: number, bps: number, km: number): Trip => {
  const send = bytes * 8 / bps, travel = km * 1000 / LIGHT_IN_FIBRE;
  return { send, travel, total: send + travel };
};
// Where the first and the last bit are at time t, as a share of the way (0 at the sender, 1 arrived).
export const place = ({ send, travel }: Trip, t: number) => {
  const share = (x: number) => Math.max(0, Math.min(1, x / travel));
  return { head: share(t), tail: share(t - send) };
};

// Seconds, in words.
export function duration(seconds: number): string {
  const three = (x: number) => Number(x.toPrecision(3)).toLocaleString('ja-JP');
  return seconds >= 0.9995 ? `${three(seconds)} 秒` : `${three(seconds * 1000)} ミリ秒`;
}
