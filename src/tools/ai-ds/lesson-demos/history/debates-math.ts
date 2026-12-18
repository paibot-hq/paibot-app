// The rules behind history/debates's demos (./debates.tsx), apart so that the tests can check them
// (../../debates-demo.test.mjs).

import type { Lang } from '../lang';

// --- chinese-room: a rule book that maps strings of shapes to strings of shapes ------------------------------------------

// The sentences are Chinese in every language of the page (the thought experiment's); their meaning is glossed under them
// in Japanese or English. A Chinese reader reads them directly, so there is no gloss in zh (glossOf gives null).
export type Gloss = Readonly<Record<'ja' | 'en', string>>;
export const glossOf = (g: Gloss, lang: Lang = 'ja'): string | null => (lang === 'zh' ? null : g[lang]);

export interface RoomRule { in: string; out: string; inGloss: Gloss; outGloss: Gloss }

export const ROOM_RULES: readonly RoomRule[] = [
  { in: '你好吗？', out: '我很好，谢谢。', inGloss: { ja: 'お元気ですか？', en: 'How are you?' }, outGloss: { ja: '元気です、ありがとう。', en: 'I\'m fine, thank you.' } },
  { in: '你喜欢喝茶吗？', out: '我很喜欢。', inGloss: { ja: 'お茶は好きですか？', en: 'Do you like tea?' }, outGloss: { ja: 'とても好きです。', en: 'I like it very much.' } },
  { in: '今天天气怎么样？', out: '今天天气很好。', inGloss: { ja: '今日の天気はどうですか？', en: 'How is the weather today?' }, outGloss: { ja: '今日はいい天気です。', en: 'The weather is nice today.' } },
];
export const FALLBACK = { out: '请再说一遍。', outGloss: { ja: 'もう一度言ってください。', en: 'Please say that again.' } } as const satisfies { out: string; outGloss: Gloss };

export const ROOM_INPUTS: readonly { text: string; gloss: Gloss; label: Readonly<Record<Lang, string>> }[] = [
  ...ROOM_RULES.map(r => ({ text: r.in, gloss: r.inGloss, label: { ja: r.in, en: r.in, zh: r.in } })),
  { text: '你叫什么名字？', gloss: { ja: 'お名前は何ですか？', en: 'What is your name?' },
    label: { ja: '規則集にない文（你叫什么名字？）', en: 'A sentence not in the rulebook (你叫什么名字？)', zh: '规则手册里没有的句子（你叫什么名字？）' } },
];

// The rule whose shapes match the whole string (−1: none, so the last line answers).
export const matchRule = (text: string) => ROOM_RULES.findIndex(r => r.in === text);

export function reply(text: string): { rule: number; out: string; outGloss: Gloss } {
  const i = matchRule(text);
  return i >= 0 ? { rule: i, out: ROOM_RULES[i].out, outGloss: ROOM_RULES[i].outGloss } : { rule: -1, out: FALLBACK.out, outGloss: FALLBACK.outGloss };
}

// A string as the shapes the person inside sees, one card a character.
export const shapes = (text: string) => Array.from(text);

// --- frame-robot: checking things before acting, 30 seconds to go -------------------------------------------------------

export const TIME_LIMIT = 30;
export const ITEMS: readonly Readonly<Record<Lang, string>>[] = [
  { ja: 'ワゴンを引くと爆弾も一緒に動くか', en: 'Will the bomb move too if the wagon is pulled?', zh: '拉动推车时，炸弹会不会一起动' },
  { ja: 'ワゴンの色は変わるか', en: 'Will the color of the wagon change?', zh: '推车的颜色会不会变' },
  { ja: '壁の色は変わるか', en: 'Will the color of the walls change?', zh: '墙的颜色会不会变' },
  { ja: '天井の高さは変わるか', en: 'Will the height of the ceiling change?', zh: '天花板的高度会不会变' },
  { ja: '部屋の電気は消えるか', en: 'Will the lights in the room go off?', zh: '房间的灯会不会灭' },
  { ja: '床に傷はつくか', en: 'Will the floor get scratched?', zh: '地板会不会被划伤' },
  { ja: '外の天気は変わるか', en: 'Will the weather outside change?', zh: '外面的天气会不会变' },
  { ja: '隣の部屋の時計は進むか', en: 'Will the clock in the next room move forward?', zh: '隔壁房间的钟会不会走' },
];
export const RELEVANT = 0; // only the first matters

export type Robot = 'r1' | 'r2' | 'r3' | 'custom';
// Seconds a check takes: 3号 only judges "is it irrelevant?" (4 s); every other check works out the side effect (8 s).
export const secondsPerItem = (robot: Robot) => (robot === 'r3' ? 4 : 8);
export const PRESETS: Readonly<Record<Exclude<Robot, 'custom'>, readonly boolean[]>> = {
  r1: ITEMS.map(() => false),
  r2: ITEMS.map(() => true),
  r3: ITEMS.map(() => true),
};

export const planned = (checks: readonly boolean[], robot: Robot) => checks.filter(Boolean).length * secondsPerItem(robot);

export type Outcome = 'success' | 'bomb' | 'timeout';
export interface Run {
  order: number[]; // the items checked, top to bottom
  left: number[]; // the timer after each of them (never below 0)
  outcome: Outcome;
  stopAt: number; // how many of `order` were checked before it ended (all of them, unless time ran out)
}

// Checking the ticked items top to bottom, each taking its seconds off the timer: past 30 s in all, it is out of time;
// otherwise it succeeds only if the bomb's item was among them (else the wagon goes out with the bomb on it).
export function runRobot(checks: readonly boolean[], robot: Robot): Run {
  const order = checks.flatMap((on, i) => (on ? [i] : []));
  const per = secondsPerItem(robot), left: number[] = [];
  let used = 0;
  for (let k = 0; k < order.length; k++) {
    used += per;
    left.push(Math.max(0, TIME_LIMIT - used));
    if (used > TIME_LIMIT) return { order, left, outcome: 'timeout', stopAt: k + 1 };
  }
  return { order, left, outcome: order.includes(RELEVANT) ? 'success' : 'bomb', stopAt: order.length };
}
