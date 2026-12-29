// The tables and the rules of the normalization demos (./normalization.tsx).

// One sheet with everything: who (member) saw what (video), the stars, the member's plan and the plan's monthly fee.
export const COLUMNS = ['会員番号', '動画番号', '評価', 'プラン', '月額'] as const;
// The same, short enough for five columns on a phone.
export const HEAD = ['会員', '動画', '評価', 'プラン', '月額'] as const;
export const ROWS: readonly (readonly string[])[] = [
  ['M1', 'V1', '5', '標準', '900'],
  ['M1', 'V2', '3', '標準', '900'],
  ['M2', 'V1', '4', '標準', '900'],
  ['M3', 'V3', '5', '上位', '1500'],
  ['M4', 'V2', '4', '上位', '1500'],
];
// What the service has decided, as opposed to what these five rows happen to show.
export const RULES: readonly (readonly [readonly number[], number])[] = [[[0, 1], 2], [[0], 3], [[3], 4]];

// The columns settled by some columns, by the rules.
export function settledBy(left: readonly number[], rules = RULES): number[] {
  const known = new Set(left);
  for (let grew = true; grew;) {
    grew = false;
    for (const [from, to] of rules) if (!known.has(to) && from.every(c => known.has(c))) { known.add(to); grew = true; }
  }
  return [...known].sort((a, b) => a - b);
}

// Two rows equal on the left and different on the right, or null when these rows do not contradict left → right.
export function contradiction(left: readonly number[], right: number, rows = ROWS): [number, number] | null {
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    if (left.every(c => rows[i][c] === rows[j][c]) && rows[i][right] !== rows[j][right]) return [i, j];
  }
  return null;
}
// Whether two rows share the left side at all: with none, the rows neither show nor contradict anything.
export const compared = (left: readonly number[], rows = ROWS) => rows.some((r, i) => rows.some((s, j) => i < j && left.every(c => r[c] === s[c])));

// The three changes, on the one sheet and on the split tables, as states to step through.
export type Form = 'one' | 'split';
export type Change = 'price' | 'delete' | 'join';
export interface Sheet { name: string; head: readonly string[]; rows: readonly (readonly string[])[]; marks: Record<string, 'ok' | 'bad' | 'now'> }
export interface AnomalyState { sheets: Sheet[]; text: string; tone?: 'ok' | 'warn' }

const one = (rows: readonly (readonly string[])[], marks: Sheet['marks'] = {}): Sheet[] => [{ name: '視聴記録', head: HEAD, rows, marks }];
const MEMBERS = [['M1', '標準'], ['M2', '標準'], ['M3', '上位'], ['M4', '上位']], PLANS = [['標準', '900'], ['上位', '1500']], VIEWS = ROWS.map(row => row.slice(0, 3));
const split = (change: { plans?: string[][]; members?: string[][]; views?: string[][]; marks?: Sheet['marks'][] }): Sheet[] => [
  { name: 'プラン', head: ['プラン', '月額'], rows: change.plans ?? PLANS, marks: change.marks?.[0] ?? {} },
  { name: '会員', head: ['会員番号', 'プラン'], rows: change.members ?? MEMBERS, marks: change.marks?.[1] ?? {} },
  { name: '視聴', head: ['会員番号', '動画番号', '評価'], rows: change.views ?? VIEWS, marks: change.marks?.[2] ?? {} },
];

export const NEW_FEE = '1000';
export function anomaly(form: Form, change: Change): AnomalyState[] {
  if (change === 'price') {
    if (form === 'split') return [
      { sheets: split({}), text: '標準プランを900円から1,000円に上げます。直すのは何か所でしょう。' },
      { sheets: split({ plans: [['標準', NEW_FEE], PLANS[1]], marks: [{ '0 1': 'ok' }] }), text: '「プラン」の表を1か所直して、おしまいです。', tone: 'ok' },
    ];
    const targets = ROWS.flatMap((row, r) => row[3] === '標準' ? [r] : []);
    return [
      { sheets: one(ROWS), text: '標準プランを900円から1,000円に上げます。直すのは何か所でしょう。' },
      ...targets.map((_, k): AnomalyState => {
        const done = targets.slice(0, k + 1), left = targets.length - done.length;
        const rows = ROWS.map((row, r) => done.includes(r) ? [...row.slice(0, 4), NEW_FEE] : row);
        const marks = Object.fromEntries(targets.map(r => [`${r} 4`, done.includes(r) ? 'ok' as const : 'bad' as const]));
        return left ? { sheets: one(rows, marks), text: `${done.length}か所直しました。いま止めると、標準プランの月額が2通りになります。`, tone: 'warn' }
          : { sheets: one(rows, marks), text: `${targets.length}か所直して、ようやくそろいました。会員が増えるほど、直す行も増えます。` };
      }),
    ];
  }
  if (change === 'delete') {
    const gone = ROWS.findIndex(row => row[0] === 'M3');
    if (form === 'split') return [
      { sheets: split({ marks: [{}, {}, { [`${gone} 0`]: 'now', [`${gone} 1`]: 'now', [`${gone} 2`]: 'now' }] }), text: 'M3さんに頼まれて、V3を見た記録を消します。' },
      { sheets: split({ views: VIEWS.filter((_, r) => r !== gone), marks: [{}, { '2 0': 'ok', '2 1': 'ok' }] }), text: '見た記録だけが消えました。M3さんが上位プランだという事実は残っています。', tone: 'ok' },
    ];
    return [
      { sheets: one(ROWS, Object.fromEntries(COLUMNS.map((_, c) => [`${gone} ${c}`, 'now' as const]))), text: 'M3さんに頼まれて、V3を見た記録を消します。' },
      { sheets: one(ROWS.filter((_, r) => r !== gone)), text: '行ごと消すと、M3さんがどのプランだったかも、表のどこにも無くなりました。', tone: 'warn' },
    ];
  }
  if (form === 'split') return [
    { sheets: split({}), text: 'M5さんが標準プランに入会しました。まだ何も見ていません。' },
    { sheets: split({ members: [...MEMBERS, ['M5', '標準']], marks: [{}, { '4 0': 'ok', '4 1': 'ok' }] }), text: '「会員」の表に1行足すだけ。見た記録はまだ無くて構いません。', tone: 'ok' },
  ];
  return [
    { sheets: one(ROWS), text: 'M5さんが標準プランに入会しました。まだ何も見ていません。' },
    { sheets: one([...ROWS, ['M5', '？', '？', '標準', '900']], { '5 1': 'bad', '5 2': 'bad' }), text: '動画番号に書くものがありません。行を特定するための列が空なので、登録できません。', tone: 'warn' },
  ];
}
