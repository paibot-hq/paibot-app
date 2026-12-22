// The queries behind databases/sql-queries' demos (./sql-queries.tsx), worked out by hand on the lesson's two tables. The tests
// (../../databases-sql-queries-demos.test.mjs) run the same SQL on SQLite and compare.

export interface Song { id: number; title: string; artist: string }
export interface Play { member: string; song: number | null; sec: number }
const songs: [number, string, string][] = [[1, '夜空', 'ミナト'], [2, '海風', 'ミナト'], [3, '花火', 'ナギ'], [4, '雪道', 'ナギ'], [5, '星屑', 'トワ'], [6, '朝霧', 'トワ']];
const plays: [string, number, number][] = [['ユイ', 1, 215], ['ユイ', 3, 180], ['ケン', 4, 25], ['ユイ', 2, 205], ['ケン', 4, 12], ['ケン', 1, 198], ['ユイ', 4, 8], ['ケン', 5, 240]];
export const SONGS: readonly Song[] = songs.map(([id, title, artist]) => ({ id, title, artist }));
export const PLAYS: readonly Play[] = plays.map(([member, song, sec]) => ({ member, song, sec }));

// order: how often each artist was played, clause by clause.
export type Clause = 'from' | 'where' | 'group' | 'having' | 'select' | 'order';
// The clauses as written, and the order they are evaluated in.
export const clauses = (minSec: number, minCount: number): { clause: Clause; text: string }[] => [
  { clause: 'select', text: 'SELECT artist,\n  COUNT(*) AS n' },
  { clause: 'from', text: 'FROM plays\n  JOIN songs ON song = id' },
  { clause: 'where', text: `WHERE sec >= ${minSec}` },
  { clause: 'group', text: 'GROUP BY artist' },
  { clause: 'having', text: `HAVING COUNT(*) >= ${minCount}` },
  { clause: 'order', text: 'ORDER BY n DESC' },
];
export const EVALUATED: readonly Clause[] = ['from', 'where', 'group', 'having', 'select', 'order'];

export type Cell = string | number;
// The table after a clause: its rows, and which of them the clause has just dropped (`dropped` is empty when none was).
export interface Stage { clause: Clause; head: readonly string[]; rows: readonly (readonly Cell[])[]; dropped: readonly boolean[] }
export function stages(minSec: number, minCount: number): Stage[] {
  const joined = PLAYS.map(play => ({ ...play, ...SONGS.find(song => song.id === play.song)! }));
  const kept = joined.filter(row => row.sec >= minSec);
  const groups = [...new Set(kept.map(row => row.artist))].map(artist => ({ artist, secs: kept.filter(row => row.artist === artist).map(row => row.sec) }));
  const passed = groups.filter(group => group.secs.length >= minCount);
  const all = joined.map(row => [row.member, row.title, row.artist, row.sec]), piles = groups.map(group => [group.artist, group.secs.join(', '), group.secs.length]);
  const chosen = passed.map(group => [group.artist, group.secs.length] as const), pileHead = ['artist', 'sec', 'COUNT(*)'];
  return [
    { clause: 'from', head: ['member', 'title', 'artist', 'sec'], rows: all, dropped: [] },
    { clause: 'where', head: ['member', 'title', 'artist', 'sec'], rows: all, dropped: joined.map(row => row.sec < minSec) },
    { clause: 'group', head: pileHead, rows: piles, dropped: [] },
    { clause: 'having', head: pileHead, rows: piles, dropped: groups.map(group => group.secs.length < minCount) },
    { clause: 'select', head: ['artist', 'n'], rows: chosen, dropped: [] },
    { clause: 'order', head: ['artist', 'n'], rows: [...chosen].sort((a, b) => b[1] - a[1]), dropped: [] },
  ];
}

// missing: the songs never played, asked song by song. The condition is true, false or unknown; only true keeps the row.
export type Method = 'exists' | 'in';
export type Truth = 'T' | 'F' | 'U';
export const played = (withNull: boolean): (number | null)[] => [...PLAYS.map(play => play.song), ...(withNull ? [null] : [])];
export function neverPlayed(method: Method, withNull: boolean): { song: Song; found: number; truth: Truth }[] {
  const numbers = played(withNull);
  return SONGS.map(song => {
    const found = numbers.filter(n => n === song.id).length;
    return { song, found, truth: found ? 'F' : method === 'in' && numbers.includes(null) ? 'U' : 'T' };
  });
}
export const missingSql = (method: Method) => method === 'exists'
  ? 'SELECT title\nFROM songs AS s\nWHERE NOT EXISTS\n  (SELECT * FROM plays\n   WHERE song = s.id);'
  : 'SELECT title\nFROM songs\nWHERE id NOT IN\n  (SELECT song FROM plays);';
