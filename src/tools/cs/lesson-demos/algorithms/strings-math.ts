// The runs of the strings demos (./strings.tsx): one comparison of a character with a character is a state. Positions are 1-based,
// as in the lesson.

export type Method = 'naive' | 'bm';
export interface MatchState {
  // Where the word's first letter lies, and the letter of the word being compared (1 to m; null before the first comparison).
  start: number; j: number | null;
  same: boolean;
  // The letters of the word already found equal at this place.
  equal: readonly number[];
  compared: number; places: number;
  // After a comparison that failed: how far the word moves, and the letter of the text that decides it (bm).
  move: number | null; by: string | null;
  result: 'going' | 'found' | 'missing';
}

// How far the word may move when the text's letter under its right end is c: until the last c among the letters before the
// right end comes under it, or the whole word when there is none.
export function shiftFor(word: readonly string[], c: string): number {
  const m = word.length;
  for (let k = m - 1; k >= 1; k--) if (word[k - 1] === c) return m - k;
  return m;
}

export function matchRun(text: string, pattern: string, method: Method): MatchState[] {
  const t = [...text], p = [...pattern], n = t.length, m = p.length;
  const states: MatchState[] = [{ start: 1, j: null, same: false, equal: [], compared: 0, places: 0, move: null, by: null, result: 'going' }];
  let start = 1, compared = 0, places = 0;
  while (start + m - 1 <= n) {
    places++;
    const order = p.map((_, k) => method === 'naive' ? k + 1 : m - k), equal: number[] = [];
    let failed = false;
    for (const j of order) {
      compared++;
      const same = t[start + j - 2] === p[j - 1];
      if (same) {
        equal.push(j);
        states.push({ start, j, same, equal: [...equal], compared, places, move: null, by: null, result: equal.length === m ? 'found' : 'going' });
        continue;
      }
      const end = t[start + m - 2], move = method === 'naive' ? 1 : shiftFor(p, end);
      states.push({ start, j, same, equal: [...equal], compared, places, move, by: method === 'naive' ? null : end, result: start + move + m - 1 > n ? 'missing' : 'going' });
      start += move; failed = true;
      break;
    }
    if (!failed) return states;
  }
  return states;
}

// The word's letters and how far each lets it move, for the table beside the figure.
export function shiftTable(pattern: string): { letter: string; move: number }[] {
  const p = [...pattern];
  return [...new Set(p)].map(letter => ({ letter, move: shiftFor(p, letter) }));
}

export const MATCHES = [
  { id: 'news', label: 'しんぶん', text: 'しんかんせんでしんぶんをよむ', pattern: 'しんぶん' },
  { id: 'learn', label: 'がくしゅう', text: 'あたらしいきかいがくしゅう', pattern: 'がくしゅう' },
  { id: 'near', label: 'AAAB', text: 'AAAAAAAAAAAA', pattern: 'AAAB' },
  { id: 'far', label: 'BAAA', text: 'AAAAAAAAAAAA', pattern: 'BAAA' },
] as const;

// -- counting -------------------------------------------------------------------------------------------------------------------

export interface Count { key: string; times: number }
// The boxes after reading the first `read` letters (or neighbouring pairs), in the order they first appear.
export function countUnits(units: readonly string[], read: number = units.length): Count[] {
  const boxes = new Map<string, number>();
  for (const unit of units.slice(0, read)) boxes.set(unit, (boxes.get(unit) ?? 0) + 1);
  return [...boxes].map(([key, times]) => ({ key, times }));
}
export const pairsOf = (tokens: readonly string[]) => tokens.slice(0, -1).map((token, k) => `${token}|${tokens[k + 1]}`);
// The most frequent; of equals, the one that appeared first.
export const topOf = (counts: readonly Count[]) => counts.reduce<Count | null>((best, count) => !best || count.times > best.times ? count : best, null);
// The pair written as one unit, wherever it appears, from the left.
export function mergePair(tokens: readonly string[], pair: string): string[] {
  const [a, b] = pair.split('|'), out: string[] = [];
  for (let k = 0; k < tokens.length; k++) {
    if (tokens[k] === a && tokens[k + 1] === b) { out.push(a + b); k++; } else out.push(tokens[k]);
  }
  return out;
}

export const TWISTERS = [
  { id: 'scroll', label: '赤巻紙', text: 'あかまきがみあおまきがみきまきがみ' },
  { id: 'patent', label: '東京特許許可局', text: 'とうきょうとっきょきょかきょく' },
  { id: 'raw', label: '生麦生米', text: 'なまむぎなまごめなまたまご' },
] as const;
