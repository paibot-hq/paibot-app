// The logic of the development process demos (./processes.tsx).

// feedback: twelve months of work, a month a cell. The customer sees the product after every `every` months. Their wish changes at the
// start of month `changed` (null: never), and the makers learn of it only at the next showing: what was made in between is done again.
export const WORK = 12;
export interface MonthCell { kind: 'good' | 'waste' | 'redo'; work: number | null; shown: boolean }
export function showings(every: number): number { return WORK / every; }
export function rework(every: number, changed: number | null): number {
  return changed === null ? 0 : Math.ceil(changed / every) * every - changed + 1;
}
export function months(every: number, changed: number | null): MonthCell[] {
  const again = rework(every, changed), seen = changed === null ? 0 : changed + again - 1, cells: MonthCell[] = [];
  for (let m = 1; m <= WORK; m++) {
    cells.push({ kind: changed !== null && m >= changed && m <= seen ? 'waste' : 'good', work: m, shown: m % every === 0 });
    if (changed !== null && m === seen) for (let k = 0; k < again; k++) cells.push({ kind: 'redo', work: null, shown: false });
  }
  return cells;
}

// sprint: two sprints of a team that finishes 8 points a sprint. In the middle of the first a new wish arrives; it waits in the product
// backlog, or is pushed into the running sprint.
export interface Task { name: string; points: number }
export interface Item extends Task { fresh?: boolean }
export interface SprintState { event: string; say: string; product: Item[]; sprint: Item[]; done: Item[]; tone?: 'ok' | 'warn' }
export const VELOCITY = 8;
export const BACKLOG: readonly Task[] = [
  { name: 'メニューを見る', points: 3 }, { name: '1品注文する', points: 5 }, { name: 'カード払い', points: 5 }, { name: '注文の履歴', points: 3 }, { name: 'クーポン', points: 2 },
];
export const REQUEST: Task = { name: '混み具合の表示', points: 3 };
export const REVIEW_WISH: Task = { name: 'アレルギー表示', points: 3 };
export const points = (items: readonly Task[]) => items.reduce((sum, item) => sum + item.points, 0);

// What a sprint takes on: from the top, whatever still fits in it.
export function plan(product: readonly Item[]): { sprint: Item[]; rest: Item[] } {
  const sprint: Item[] = [], rest: Item[] = [];
  for (const item of product) (points(sprint) + item.points <= VELOCITY ? sprint : rest).push(item);
  return { sprint, rest };
}
export function sprints(push: boolean): SprintState[] {
  const states: SprintState[] = [];
  let product: Item[] = [...BACKLOG], sprint: Item[] = [], done: Item[] = [];
  const add = (event: string, say: string, tone?: SprintState['tone']) => states.push({ event, say, product, sprint, done, tone });
  add('始める前', 'ほしいものを、大事な順に上から並べました。数字は作業量の見積りで、このチームは1回に8まで終えられます。');
  ({ sprint, rest: product } = plan(product));
  add('スプリント1：計画', '上から8に収まるだけ選び、「アプリから1品注文できる」を今回のゴールに決めました。');
  if (push) sprint = [...sprint, { ...REQUEST, fresh: true }]; else product = [...product, { ...REQUEST, fresh: true }];
  add('スプリント1：途中の要望', push
    ? `「${REQUEST.name}」を割り込ませました。引き受けた量は ${points(sprint)} に増え、8を超えています。`
    : `「${REQUEST.name}」は、ほしいものの一覧に加えました。今回のゴールに向けた作業は、そのまま続きます。`, push ? 'warn' : undefined);
  if (push) {
    const unfinished = sprint[1];
    done = [sprint[0], sprint[2]]; product = [unfinished, ...product]; sprint = [];
    add('スプリント1：レビュー', '時間切れで「1品注文する」が終わらず、ゴールに届きません。客は、注文を試せませんでした。', 'warn');
  } else {
    done = sprint; sprint = []; product = [{ ...REVIEW_WISH, fresh: true }, ...product];
    add('スプリント1：レビュー', `動くアプリで注文を試した客から、「${REVIEW_WISH.name}」がほしいと声が出ました。大事なので、一覧の先頭に置きます。`, 'ok');
  }
  add('スプリント1：ふりかえり', push ? '「途中の要望は、まず一覧に入れよう」と、進め方の直しを決めました。' : '「客に見せる前に、チームの中で一度触ってみよう」と、進め方の直しを決めました。');
  ({ sprint, rest: product } = plan(product));
  add('スプリント2：計画', `次も上から見て、8に収まるものを選びます。今回は${sprint.map(item => `「${item.name}」`).join('と')}です。`);
  done = [...done, ...sprint]; sprint = [];
  add('スプリント2：レビュー', push ? `ここまでで終えたのは、合わせて ${points(done)}。ようやく注文を試してもらえました。` : `ここまでで終えたのは、合わせて ${points(done)}。最初の計画に無かった「${REVIEW_WISH.name}」も、もう動いています。`, 'ok');
  return states;
}
