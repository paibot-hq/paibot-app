// The rules behind history/debates's demos (./debates.tsx), apart so that the tests can check them
// (../../debates-demo.test.mjs).

// --- chinese-room: a rule book that maps strings of shapes to strings of shapes ------------------------------------------

export interface RoomRule { in: string; out: string; inJa: string; outJa: string }

export const ROOM_RULES: readonly RoomRule[] = [
  { in: '你好吗？', out: '我很好，谢谢。', inJa: 'お元気ですか？', outJa: '元気です、ありがとう。' },
  { in: '你喜欢喝茶吗？', out: '我很喜欢。', inJa: 'お茶は好きですか？', outJa: 'とても好きです。' },
  { in: '今天天气怎么样？', out: '今天天气很好。', inJa: '今日の天気はどうですか？', outJa: '今日はいい天気です。' },
];
export const FALLBACK = { out: '请再说一遍。', outJa: 'もう一度言ってください。' } as const;

export const ROOM_INPUTS: readonly { text: string; ja: string; label: string }[] = [
  ...ROOM_RULES.map(r => ({ text: r.in, ja: r.inJa, label: r.in })),
  { text: '你叫什么名字？', ja: 'お名前は何ですか？', label: '規則集にない文（你叫什么名字？）' },
];

// The rule whose shapes match the whole string (−1: none, so the last line answers).
export const matchRule = (text: string) => ROOM_RULES.findIndex(r => r.in === text);

export function reply(text: string) {
  const i = matchRule(text);
  return i >= 0 ? { rule: i, out: ROOM_RULES[i].out, outJa: ROOM_RULES[i].outJa } : { rule: -1, out: FALLBACK.out, outJa: FALLBACK.outJa };
}

// A string as the shapes the person inside sees, one card a character.
export const shapes = (text: string) => Array.from(text);

// --- frame-robot: checking things before acting, 30 seconds to go -------------------------------------------------------

export const TIME_LIMIT = 30;
export const ITEMS = [
  'ワゴンを引くと爆弾も一緒に動くか',
  'ワゴンの色は変わるか',
  '壁の色は変わるか',
  '天井の高さは変わるか',
  '部屋の電気は消えるか',
  '床に傷はつくか',
  '外の天気は変わるか',
  '隣の部屋の時計は進むか',
] as const;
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
