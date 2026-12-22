// The rules behind ml/recommendation's cold-start demo (./recommendation.tsx), apart so that the tests can check them
// (../../recommendation-demo.test.mjs). Only whether a score can be computed is decided, never the score itself.

import type { Lang } from '../lang';

export type Genre = 'アクション' | '恋愛' | 'SF';
// A genre tag as shown (the Genre itself is the Japanese name, kept as the data's id).
const GENRE_NAMES: Record<Genre, Record<Lang, string>> = {
  'アクション': { ja: 'アクション', en: 'Action', zh: '动作' },
  '恋愛': { ja: '恋愛', en: 'Romance', zh: '爱情' },
  'SF': { ja: 'SF', en: 'Sci-fi', zh: '科幻' },
};
export const genreText = (g: Genre, lang: Lang = 'ja') => GENRE_NAMES[g][lang];
// A list of names joined as the language does (・ in Japanese).
export const joinText = (names: readonly string[], lang: Lang = 'ja') => names.join(lang === 'en' ? ', ' : lang === 'zh' ? '、' : '・');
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

const REASONS = {
  ja: {
    noHistory: (user: string) => `${user} は1本も評価していないので、似たユーザーを探せません。`,
    noRaters: (name: string) => `${name} はまだ誰も評価していないので、協調フィルタリングでは手がかりがありません。`,
    sep: '',
    noOverlap: (name: string, user: string) => `${name} を評価した人の中に、${user} と共通に評価した作品をもつ人がいません。`,
    similar: (name: string, users: string, user: string) => `${name} を評価した ${users} が、${user} と共通に評価した作品をもっています。`,
    noProfile: (user: string) => `${user} は1本も評価しておらず、好きなジャンルも申告していないので、好みのプロファイルがありません。`,
    noTags: (name: string) => `${name} にはジャンルの札がないので、好みと比べられません。`,
    ratedGenres: (user: string) => `${user} が評価した作品のジャンル`,
    declared: (user: string, genre: string) => `${user} が申告したジャンル（${genre}）`,
    compare: (profile: string, name: string, tags: string) => `${profile}と、${name} の札（${tags}）を比べられます。`,
  },
  en: {
    noHistory: (user: string) => `${user} hasn't rated a single title, so there's no way to find similar users.`,
    noRaters: (name: string) => `Nobody has rated ${name} yet, so collaborative filtering has nothing to go on.`,
    sep: ' ',
    noOverlap: (name: string, user: string) => `None of the people who rated ${name} has a title in common with ${user}.`,
    similar: (name: string, users: string, user: string) => `${name} was rated by ${users}, who rated some of the same titles as ${user}.`,
    noProfile: (user: string) => `${user} hasn't rated a single title or stated a favorite genre, so there's no taste profile.`,
    noTags: (name: string) => `${name} has no genre tags, so it can't be compared with anyone's taste.`,
    ratedGenres: (user: string) => `The genres of the titles ${user} rated`,
    declared: (user: string, genre: string) => `The genre ${user} stated (${genre})`,
    compare: (profile: string, name: string, tags: string) => `${profile} can be compared with ${name}'s tags (${tags}).`,
  },
  zh: {
    noHistory: (user: string) => `${user} 连 1 部作品都没有评价过，所以找不到相似的用户。`,
    noRaters: (name: string) => `${name} 还没有任何人评价过，所以协同过滤没有线索。`,
    sep: '',
    noOverlap: (name: string, user: string) => `评价过 ${name} 的人当中，没有人与 ${user} 有共同评价过的作品。`,
    similar: (name: string, users: string, user: string) => `评价过 ${name} 的 ${users} 与 ${user} 有共同评价过的作品。`,
    noProfile: (user: string) => `${user} 连 1 部作品都没有评价过，也没有申报喜欢的类型，所以没有偏好画像。`,
    noTags: (name: string) => `${name} 没有类型标签，所以无法与偏好比较。`,
    ratedGenres: (user: string) => `${user} 评价过的作品的类型`,
    declared: (user: string, genre: string) => `${user} 申报的类型（${genre}）`,
    compare: (profile: string, name: string, tags: string) => `可以把${profile}与 ${name} 的标签（${tags}）进行比较。`,
  },
} satisfies Record<Lang, Record<string, unknown>>;

// User-based collaborative filtering: some other user who rated the item shares at least one rated item with this user.
export function collaborative(m: Matrix, u: number, item: number, lang: Lang = 'ja'): Verdict {
  const t = REASONS[lang];
  const user = m.users[u], name = m.items[item];
  const mine = rated(m, u);
  const raters = m.users.map((_, v) => v).filter(v => v !== u && m.ratings[v][item] !== null);
  const reasons: string[] = [];
  if (mine.length === 0) reasons.push(t.noHistory(user));
  if (raters.length === 0) reasons.push(t.noRaters(name));
  if (reasons.length) return { ok: false, reason: reasons.join(t.sep) };
  const similar = raters.filter(v => mine.some(i => m.ratings[v][i] !== null));
  if (similar.length === 0) return { ok: false, reason: t.noOverlap(name, user) };
  return { ok: true, reason: t.similar(name, joinText(similar.map(v => m.users[v]), lang), user) };
}

// Content-based: the user has a profile (a rated item or a declared genre) and the item has tags.
export function contentBased(m: Matrix, u: number, item: number, lang: Lang = 'ja'): Verdict {
  const t = REASONS[lang];
  const user = m.users[u], name = m.items[item];
  const mine = rated(m, u), genre = m.declared[u];
  if (mine.length === 0 && !genre) return { ok: false, reason: t.noProfile(user) };
  if (m.tags[item].length === 0) return { ok: false, reason: t.noTags(name) };
  const profile = mine.length ? t.ratedGenres(user) : t.declared(user, genreText(genre!, lang));
  return { ok: true, reason: t.compare(profile, name, joinText(m.tags[item].map(g => genreText(g, lang)), lang)) };
}
