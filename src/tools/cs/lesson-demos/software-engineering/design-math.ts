// The logic of the requirements and design demos (./design.tsx).

// holes: the states of a library book, as the requirements describe them. An event moves the book, cannot happen, changes nothing, or
// is a hole: something that can happen and that nobody decided.
export type BookState = 'shelf' | 'lent' | 'wanted' | 'held';
export type BookEvent = 'borrow' | 'return' | 'reserve' | 'wait';
export const STATES: readonly BookState[] = ['shelf', 'lent', 'wanted', 'held'];
export const EVENTS: readonly BookEvent[] = ['borrow', 'return', 'reserve', 'wait'];
export const STATE_NAME: Record<BookState, string> = { shelf: '棚', lent: '貸出中', wanted: '予約待ち', held: '取り置き' };
export const EVENT_NAME: Record<BookEvent, string> = { borrow: '借りる', return: '返す', reserve: '予約', wait: '1週間' };
export type Outcome = { kind: 'move'; to: BookState; say: string } | { kind: 'never' | 'same' | 'hole'; say: string };
const move = (to: BookState, say: string): Outcome => ({ kind: 'move', to, say });
const TABLE: Record<BookState, Record<BookEvent, Outcome>> = {
  shelf: {
    borrow: move('lent', '棚の本が借りられ、「貸出中」になりました。'),
    return: { kind: 'never', say: '棚にある本は、返しようがありません。起こらない組合せです。' },
    reserve: { kind: 'hole', say: '決めていませんでした！ 棚にある本も、家から予約できるのでしょうか。' },
    wait: { kind: 'same', say: '1週間たっても、棚の本は棚にあるだけです。' },
  },
  lent: {
    borrow: { kind: 'never', say: '手元に本が無いので、借りられません。起こらない組合せです。' },
    return: move('shelf', '返ってきたので、「棚」に戻しました。'),
    reserve: move('wanted', '次に借りたい人が予約し、「予約待ち」になりました。まだ、前の人が借りています。'),
    wait: { kind: 'same', say: '1週間たちましたが、貸出中のままです。' },
  },
  wanted: {
    borrow: { kind: 'never', say: '前の人がまだ借りているので、借りられません。起こらない組合せです。' },
    return: move('held', '返ってきた本を、予約した人のために「取り置き」にしました。'),
    reserve: { kind: 'hole', say: '決めていませんでした！ 2人目の予約は、受け付けるのでしょうか、断るのでしょうか。' },
    wait: { kind: 'same', say: '1週間たちましたが、まだ返ってきません。' },
  },
  held: {
    borrow: move('lent', '予約した人が受け取り、「貸出中」になりました。'),
    return: { kind: 'never', say: 'もう返ってきている本です。起こらない組合せです。' },
    reserve: { kind: 'hole', say: '決めていませんでした！ 取り置き中の本を、さらに別の人が予約したらどうしますか。' },
    wait: { kind: 'hole', say: '決めていませんでした！ 予約した人が取りに来ません。いつまで取っておくのでしょう。' },
  },
};
export const outcome = (state: BookState, event: BookEvent): Outcome => TABLE[state][event];
export const HOLES = STATES.flatMap(state => EVENTS.filter(event => TABLE[state][event].kind === 'hole').map(event => `${state} ${event}`));

// coupling: what an order hands to four parts, and which of them have to be looked at when something changes or goes wrong.
export type Link = 'common' | 'stamp' | 'data';
export type Trouble = 'birth' | 'address' | 'points';
export const PARTS = [
  { name: '送料', uses: ['address'] }, { name: 'ポイント', uses: ['points'] }, { name: 'メール', uses: ['name'] }, { name: '年代集計', uses: ['birth'] },
] as const;
export const HANDED = ['住所', 'ポイント', '氏名', '生年'] as const;
// birth, address: the form of that field changes, and every part that knows the whole record has to be checked. points: its value is
// wrong, and every part that can write it is a suspect (a record or a value handed over is a copy: only its own part gives it back).
export function affected(link: Link, trouble: Trouble): boolean[] {
  return PARTS.map(({ uses }) => {
    const own = (uses as readonly string[]).includes(trouble);
    return link === 'common' || own || (link === 'stamp' && trouble !== 'points');
  });
}
