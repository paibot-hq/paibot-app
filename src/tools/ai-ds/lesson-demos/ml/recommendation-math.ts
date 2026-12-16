// The rules behind ml/recommendation's cold-start demo (./recommendation.tsx), apart so that the tests can check them
// (../../recommendation-demo.test.mjs). Only whether a score can be computed is decided, never the score itself.

export type Genre = 'アクション' | '恋愛' | 'SF';
export type Rating = number | null; // stars 1-5, null for a blank

export interface Matrix {
  users: string[];
  items: string[];
  tags: Genre[][]; // each item's genre tags
  ratings: Rating[][]; // ratings[user][item]
  declared: (Genre | null)[]; // a genre each user chose when signing up
}

export function initialMatrix(): Matrix {
  return {
    users: ['U1', 'U2', 'U3', 'U4'],
    items: ['M1', 'M2', 'M3', 'M4', 'M5'],
    tags: [['アクション'], ['アクション', 'SF'], ['アクション'], ['恋愛'], ['恋愛', 'SF']],
    ratings: [
      [5, 4, null, 1, null],
      [4, 5, 5, null, 1],
      [1, null, 2, 5, 4],
      [null, 1, 1, 4, 5],
    ],
    declared: [null, null, null, null],
  };
}

export const NEW_USER = 'U5', NEW_ITEM = 'M6';
export const NEW_ITEM_TAGS: Genre[] = ['SF'];
export const NEW_USER_GENRE: Genre = 'アクション';

export const hasNewUser = (m: Matrix) => m.users.includes(NEW_USER);
export const hasNewItem = (m: Matrix) => m.items.includes(NEW_ITEM);

export function addUser(m: Matrix): Matrix {
  if (hasNewUser(m)) return m;
  return { ...m, users: [...m.users, NEW_USER], ratings: [...m.ratings, m.items.map(() => null)], declared: [...m.declared, null] };
}

export function addItem(m: Matrix): Matrix {
  if (hasNewItem(m)) return m;
  return { ...m, items: [...m.items, NEW_ITEM], tags: [...m.tags, NEW_ITEM_TAGS], ratings: m.ratings.map(row => [...row, null]) };
}

export function declareGenre(m: Matrix, user = NEW_USER, genre: Genre = NEW_USER_GENRE): Matrix {
  const u = m.users.indexOf(user);
  if (u < 0) return m;
  return { ...m, declared: m.declared.map((g, i) => i === u ? genre : g) };
}

const rated = (m: Matrix, u: number) => m.ratings[u].flatMap((r, i) => r === null ? [] : [i]);

export interface Verdict { ok: boolean; reason: string }

// User-based collaborative filtering: some other user who rated the item shares at least one rated item with this user.
export function collaborative(m: Matrix, u: number, item: number): Verdict {
  const user = m.users[u], name = m.items[item];
  const mine = rated(m, u);
  const raters = m.users.map((_, v) => v).filter(v => v !== u && m.ratings[v][item] !== null);
  const reasons: string[] = [];
  if (mine.length === 0) reasons.push(`${user} は1本も評価していないので、似たユーザーを探せません。`);
  if (raters.length === 0) reasons.push(`${name} はまだ誰も評価していないので、協調フィルタリングでは手がかりがありません。`);
  if (reasons.length) return { ok: false, reason: reasons.join('') };
  const similar = raters.filter(v => mine.some(i => m.ratings[v][i] !== null));
  if (similar.length === 0) return { ok: false, reason: `${name} を評価した人の中に、${user} と共通に評価した作品をもつ人がいません。` };
  return { ok: true, reason: `${name} を評価した ${similar.map(v => m.users[v]).join('・')} が、${user} と共通に評価した作品をもっています。` };
}

// Content-based: the user has a profile (a rated item or a declared genre) and the item has tags.
export function contentBased(m: Matrix, u: number, item: number): Verdict {
  const user = m.users[u], name = m.items[item];
  const mine = rated(m, u), genre = m.declared[u];
  if (mine.length === 0 && !genre) return { ok: false, reason: `${user} は1本も評価しておらず、好きなジャンルも申告していないので、好みのプロファイルがありません。` };
  if (m.tags[item].length === 0) return { ok: false, reason: `${name} にはジャンルの札がないので、好みと比べられません。` };
  const profile = mine.length ? `${user} が評価した作品のジャンル` : `${user} が申告したジャンル（${genre}）`;
  return { ok: true, reason: `${profile}と、${name} の札（${m.tags[item].join('・')}）を比べられます。` };
}
