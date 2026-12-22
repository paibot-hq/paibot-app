// 課題6「次の言葉を選ぶ」's sums. Lessons 1-3 count and choose by hand; lesson 4's word vectors are made up to be checked by
// hand; lesson 5's model is a real, very small one, trained beforehand and kept in ./nextword-model.json (weights in
// hundredths): 27 words, one attention head, 847 weights, taught 62 made-up sentences of the form 「朝 は パン を 食べる 。」 with
// 16 more kept back (「夜 は 本 を 読む」 among them), all of which it finishes with the right verb.

// Lesson 1: ten sentences to count in, words apart.
export const CORPUS = [
  '朝 は パン を 食べる 。', '朝 は コーヒー を 飲む 。', '昼 は カレー を 食べる 。', '昼 は パン を 食べる 。', '夜 は カレー を 食べる 。',
  '夜 は 本 を 読む 。', '夜 は お茶 を 飲む 。', '猫 は 魚 を 食べる 。', '猫 は 水 を 飲む 。', '猫 は 昼 に 寝る 。',
] as const;
export const START = '＜始＞';
export interface Option { word: string; p: number; count?: number }

// What follows `word` in the sentences, most frequent first.
export function countNext(word: string, sentences: readonly string[] = CORPUS): Option[] {
  const counts = new Map<string, number>();
  for (const sentence of sentences) {
    const words = [START, ...sentence.split(' ')];
    for (let i = 0; i + 1 < words.length; i++) if (words[i] === word) counts.set(words[i + 1], (counts.get(words[i + 1]) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((s, c) => s + c, 0);
  return [...counts].map(([next, count]) => ({ word: next, count, p: count / total })).sort((a, b) => b.p - a.p);
}

export function softmax(scores: readonly number[], temperature = 1): number[] {
  const top = Math.max(...scores);
  const e = scores.map(z => Math.exp((z - top) / temperature));
  const sum = e.reduce((s, v) => s + v, 0);
  return e.map(v => v / sum);
}
// `random` in [0, 1) picks an index with the probabilities p.
export function pick(p: readonly number[], random: number) {
  let left = random;
  for (let i = 0; i < p.length; i++) { left -= p[i]; if (left < 0) return i; }
  return p.length - 1;
}

// Lesson 4: words as (eating, roads and rivers), and what はし becomes after looking at its sentence.
export type Vector = readonly [number, number];
export const VECTORS: Record<string, Vector> = { ごはん: [3, 0], 川: [0, 3], はし: [1, 1], を: [0, 0], で: [0, 0], の: [0, 0] };
export const PHRASES = [['ごはん', 'を', 'はし', 'で'], ['川', 'の', 'はし', 'を']] as const;
export function attend(words: readonly string[], from: string) {
  const q = VECTORS[from];
  const scores = words.map(word => q[0] * VECTORS[word][0] + q[1] * VECTORS[word][1]);
  const weights = softmax(scores);
  const mixed = [0, 1].map(axis => weights.reduce((sum, w, i) => sum + w * VECTORS[words[i]][axis], 0)) as [number, number];
  return { scores, weights, mixed };
}

// Lesson 5: the real model.
export interface Model { words: string[]; sentences: string[]; embed: number[][]; place: number[][]; query: number[][]; key: number[][]; value: number[][]; out: number[][]; bias: number[] }
const times = (row: readonly number[], matrix: readonly (readonly number[])[]) => matrix[0].map((_, j) => row.reduce((sum, v, i) => sum + v * matrix[i][j] / 100, 0));
// The next word after `words` (START first is added here): its probabilities, and how much the last word looked at each one.
export function nextWord(model: Model, words: readonly string[]) {
  const ids = [START, ...words].map(word => model.words.indexOf(word));
  const h = ids.map((id, t) => model.embed[id].map((v, d) => (v + model.place[t][d]) / 100));
  const q = times(h[h.length - 1], model.query);
  const looks = softmax(h.map(row => times(row, model.key).reduce((sum, v, i) => sum + v * q[i], 0) / Math.sqrt(q.length)));
  const passed = h.map(row => times(row, model.value));
  const mixed = h[h.length - 1].map((v, d) => v + looks.reduce((sum, w, t) => sum + w * passed[t][d], 0));
  const p = softmax(times(mixed, model.out).map((z, i) => z + model.bias[i] / 100));
  return { looks, options: p.map((v, i) => ({ word: model.words[i], p: v })).sort((a, b) => b.p - a.p) as Option[] };
}
export const MAX_WORDS = 6;
