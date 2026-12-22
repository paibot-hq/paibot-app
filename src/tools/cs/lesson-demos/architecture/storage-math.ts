// The runs of the storage demos (./storage.tsx). disk: four blocks read from a turning platter, in a row or scattered, as seeks,
// waits and reads. raid: what each disk of a RAID holds and what can be told of a broken one.

export const TRACKS = 4, SECTORS = 8, SEEK_START = 2;
// A turn takes 8 ms, so a sector passes the head in 1 ms: at time t the head is over the start of sector t mod 8.
export type Placing = 'row' | 'scattered';
export interface Block { track: number; sector: number }
export const BLOCKS: Record<Placing, readonly Block[]> = {
  row: [{ track: 2, sector: 0 }, { track: 2, sector: 1 }, { track: 2, sector: 2 }, { track: 2, sector: 3 }],
  scattered: [{ track: 2, sector: 0 }, { track: 0, sector: 2 }, { track: 3, sector: 4 }, { track: 1, sector: 6 }],
};
export interface DiskEvent { phase: 'seek' | 'wait' | 'read'; block: number; from: number; to: number; track: number }

export function diskRun(placing: Placing): DiskEvent[] {
  const events: DiskEvent[] = [];
  let t = 0, at = 0;
  BLOCKS[placing].forEach(({ track, sector }, block) => {
    const add = (phase: DiskEvent['phase'], length: number) => { if (length) { events.push({ phase, block, from: t, to: t + length, track }); t += length; } };
    if (track !== at) add('seek', SEEK_START + Math.abs(track - at));
    at = track;
    add('wait', ((sector - t) % SECTORS + SECTORS) % SECTORS);
    add('read', 1);
  });
  return events;
}
export const spent = (events: readonly DiskEvent[], phase: DiskEvent['phase']) => events.filter(e => e.phase === phase).reduce((sum, e) => sum + e.to - e.from, 0);

export type Level = '0' | '1' | '5';
export interface RaidCell { bits: string; parity: boolean }
const xor = (texts: readonly string[]) => [...texts[0]].map((_, k) => texts.reduce((sum, t) => sum + Number(t[k]), 0) % 2).join('');
const DATA = ['1011', '0110', '1100', '0101', '1110', '0011', '1001', '0111', '1010', '0010', '1101', '0100'];

// Row after row (a stripe), what each disk holds.
export function raidLayout(level: Level): RaidCell[][] {
  const data = (bits: string): RaidCell => ({ bits, parity: false });
  if (level === '0') return [0, 1, 2].map(r => DATA.slice(r * 4, r * 4 + 4).map(data));
  if (level === '1') return [0, 1, 2].map(r => [data(DATA[r]), data(DATA[r])]);
  return [0, 1, 2].map(r => {
    const row = DATA.slice(r * 3, r * 3 + 3), cells = row.map(data);
    cells.splice(3 - r, 0, { bits: xor(row), parity: true });
    return cells;
  });
}

// The disks' contents worked out from the disks that are left: null where that cannot be done.
export function recover(level: Level, broken: readonly number[]): (string | null)[][] {
  return raidLayout(level).map(row => {
    const left = row.map((cell, disk) => broken.includes(disk) ? null : cell.bits), alive = left.filter(bits => bits !== null);
    return left.map(bits => bits ?? (level === '1' ? alive[0] ?? null : level === '5' && alive.length === row.length - 1 ? xor(alive) : null));
  });
}
// How many disks' worth of data fits.
export const usable = (level: Level) => ({ 0: 4, 1: 1, 5: 3 })[level];
