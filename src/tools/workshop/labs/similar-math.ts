// 課題5「似ている文章を探す」's sums. Lessons 2-4 count words by hand: a text is (words about food, words about travel). Lessons 1
// and 5 show a real embedding model's numbers, worked out beforehand and kept in ./similar-embeddings.json: the cosines of
// "paraphrase-multilingual-MiniLM-L12-v2" (sentence-transformers, Apache 2.0, 384 numbers a text) between a few questions and
// an FAQ's titles, and between thirteen short sentences, with their places on a map (principal components, as in 課題7).

export type Vector = readonly [number, number];
export const FOOD = ['カレー', 'ラーメン', '寿司', 'おいしい', '食べ'] as const;
export const TRAVEL = ['駅', '電車', '旅館', '温泉', '旅行'] as const;
const count = (text: string, words: readonly string[]) => words.reduce((sum, word) => sum + text.split(word).length - 1, 0);
export const toVector = (text: string): Vector => [count(text, FOOD), count(text, TRAVEL)];

export const TEXTS = ['カレーもラーメンもおいしい', '電車で温泉旅館へ', '旅行先で寿司を食べた', '電車で旅行。駅で寿司とカレーを食べ、温泉へ'] as const;

export const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1];
export const length = (a: Vector) => Math.sqrt(dot(a, a));
export const cosine = (a: Vector, b: Vector) => dot(a, b) / (length(a) * length(b));

// Lesson 3 and 4: what we look for, and the texts it is compared with.
export const WANTED = { name: '旅行先で寿司を食べた', at: [2, 1] as Vector };
export const CANDIDATES: readonly { name: string; at: Vector }[] = [
  { name: '短いメモ「駅のカレーがおいしい」', at: [2, 1] },
  { name: '長い旅行記（食べ物 3回、旅 9回）', at: [3, 9] },
  { name: '「カレーもラーメンもおいしい」', at: [3, 0] },
];

// Searching by words: the kanji or katakana words (two letters or more) that a question shares with a title.
const wordsOf = (text: string) => text.match(/[一-龠]{2,}|[ァ-ヶー]{2,}/g) ?? [];
export const sharedWords = (question: string, title: string) => wordsOf(question).filter(word => title.includes(word));
