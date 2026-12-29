// What the demos of security/authentication (./authentication.tsx) compute.
import { hex, powMod, rsaKeys, sha256, type RsaKeys } from './cryptography-math.ts';

// leak: a stolen list of passwords, kept in four ways, against a small dictionary.
export type Store = 'plain' | 'hash' | 'salt' | 'slow';
export const PEOPLE = [
  { name: 'さくら', password: 'sakura2024', salt: '7c1e' },
  { name: 'けん', password: 'password', salt: 'b09a' },
  { name: 'ゆい', password: 'sakura2024', salt: '25f4' },
  { name: 'そうた', password: 'dragon', salt: 'e83d' },
  { name: 'あおい', password: '雨の月曜は青い傘と珈琲', salt: '4a67' },
] as const;
export const WORDS = ['123456', 'password', 'qwerty', 'sakura2024', 'iloveyou', 'dragon'] as const;
export const digest = (text: string) => hex(sha256(text)).slice(0, 8);
// The slow way hashes the result again and again (20 times here, tens of thousands and more for real).
function hashAs(store: Store, word: string, salt: string): string {
  let value = digest(store === 'hash' ? word : salt + word);
  if (store === 'slow') for (let round = 1; round < 20; round++) value = digest(salt + value);
  return value;
}
export const stored = (store: Store, who: number) => {
  const { password, salt } = PEOPLE[who];
  return store === 'plain' ? password : hashAs(store, password, salt);
};
// Who is found out after the first `tried` words, by hashing each word as the store does and comparing.
export function cracked(store: Store, tried: number): boolean[] {
  if (store === 'plain') return PEOPLE.map(() => true);
  return PEOPLE.map((person, who) => WORDS.slice(0, tried).some(word => hashAs(store, word, person.salt) === stored(store, who)));
}
// Without salts one calculation serves every person; with them each word is hashed again for each person.
export const calculations = (store: Store, words: number) => store === 'plain' ? 0 : store === 'hash' ? words : words * PEOPLE.length;
export const BIG = 100_000_000, FAST_PER_SECOND = 10_000_000_000, SLOW_SECONDS = 0.1;
export const bigSeconds = (store: Store) => calculations(store, BIG) * (store === 'slow' ? SLOW_SECONDS : 1 / FAST_PER_SECOND);
export function howLong(seconds: number): string {
  const year = 365.25 * 86400;
  return seconds >= year ? `約${(seconds / year).toFixed(1)}年` : `${Number(seconds.toFixed(3))}秒`;
}

// sign: a signed order, four things that can happen to it, and what the receiver finds.
export const SENDER = rsaKeys(5, 11, 3), FAKE = rsaKeys(5, 17, 3), AUTHORITY = rsaKeys(3, 17, 3);
// A hash small enough for the small keys: 0 to 49.
export const smallHash = (text: string) => { const [a, b] = sha256(text); return (a * 256 + b) % 50; };
export const signWith = (keys: RsaKeys, hash: number) => powMod(hash, keys.d, keys.n);
export const recover = (keys: RsaKeys, signature: number) => powMod(signature, keys.e, keys.n);
export type Trouble = 'none' | 'edit' | 'forge' | 'swap';
export const ORDER = 'Cさんへ1万円送って', EDITED = 'Cさんへ9万円送って';
const certified = (keys: RsaKeys) => smallHash(`Aさん ${keys.n} ${keys.e}`);
export interface Received { text: string; signature: number; key: RsaKeys; hash: number; recovered: number; match: boolean; certificate: boolean }
export function receive(trouble: Trouble): Received {
  const text = trouble === 'none' ? ORDER : EDITED;
  const signature = trouble === 'none' || trouble === 'edit' ? signWith(SENDER, smallHash(ORDER)) : signWith(FAKE, smallHash(EDITED));
  // The key the receiver was handed as "A's": the impostor's own one when it was swapped.
  const key = trouble === 'swap' ? FAKE : SENDER;
  // Its certificate: the authority signed A's key; for a swapped key the impostor can only sign it himself.
  const seal = signWith(trouble === 'swap' ? FAKE : AUTHORITY, certified(key));
  const hash = smallHash(text), recovered = recover(key, signature);
  return { text, signature, key, hash, recovered, match: hash === recovered, certificate: recover(AUTHORITY, seal) === certified(key) };
}
