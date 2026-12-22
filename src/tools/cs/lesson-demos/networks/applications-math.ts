// The runs of the applications demos (./applications.tsx): a resolver that remembers for a while, and a shop that knows its visitors
// only by the number their browser sends back.

export const NAMES = ['www.example.com', 'api.example.com', 'www.example.org'] as const;
export type Name = typeof NAMES[number];
export const RECORD_MINUTES = 5;
export const REFERRAL_MINUTES = 60 * 24;
const FIRST: Readonly<Record<Name, string>> = { 'www.example.com': '192.0.2.10', 'api.example.com': '192.0.2.20', 'www.example.org': '198.51.100.30' };
export const MOVED = '203.0.113.99';

export interface Remembered { key: string; value: string; until: number }
export interface Asked { step: 1 | 2 | 3; who: string; answer: string }
export interface DnsState {
  now: number; moved: boolean; cache: readonly Remembered[]; total: number;
  last: { name: Name; asked: readonly Asked[]; answer: string; stale: boolean; left: number } | null;
}
export const DNS_START: DnsState = { now: 0, moved: false, cache: [], total: 0, last: null };

export const addressNow = (s: DnsState, name: Name) => s.moved && name === 'www.example.com' ? MOVED : FIRST[name];
const live = (s: DnsState) => s.cache.filter(entry => entry.until > s.now);

// One name looked up: from the nearest server the resolver still knows of, down to the one that holds the record.
export function lookUp(s: DnsState, name: Name): DnsState {
  const cache = [...live(s)], find = (key: string) => cache.find(entry => entry.key === key);
  const known = find(name);
  if (known) return { ...s, cache, last: { name, asked: [], answer: known.value, stale: known.value !== addressNow(s, name), left: known.until - s.now } };
  const domain = name.slice(name.indexOf('.') + 1), top = domain.slice(domain.indexOf('.') + 1);
  const asked: Asked[] = [];
  if (!find(domain)) {
    if (!find(top)) {
      asked.push({ step: 1, who: 'ルート', answer: `${top} の担当を紹介` });
      cache.push({ key: top, value: '担当サーバ', until: s.now + REFERRAL_MINUTES });
    }
    asked.push({ step: 2, who: `${top} の担当`, answer: `${domain} の担当を紹介` });
    cache.push({ key: domain, value: '担当サーバ', until: s.now + REFERRAL_MINUTES });
  }
  const answer = addressNow(s, name);
  asked.push({ step: 3, who: `${domain} の担当`, answer });
  cache.push({ key: name, value: answer, until: s.now + RECORD_MINUTES });
  return { ...s, cache, total: s.total + asked.length, last: { name, asked, answer, stale: false, left: RECORD_MINUTES } };
}
export const wait = (s: DnsState, minutes: number): DnsState => { const next = { ...s, now: s.now + minutes, last: null }; return { ...next, cache: live(next) }; };
export const move = (s: DnsState): DnsState => ({ ...s, moved: true, last: null });

// The shop. Each answer hands out a new number when the request carries none it knows; the browser keeps it, or not.
export type Act = 'add' | 'see' | 'typo';
export interface ShopState { cookie: number | null; carts: readonly number[]; last: { act: Act; request: readonly string[]; response: readonly string[]; stranger: boolean; count: number } | null }
export const SHOP_START: ShopState = { cookie: null, carts: [], last: null };
export function ask(s: ShopState, act: Act, keeps: boolean): ShopState {
  const sent = keeps ? s.cookie : null;
  const request = [act === 'add' ? 'POST /cart HTTP/1.1' : act === 'see' ? 'GET /cart HTTP/1.1' : 'GET /catr HTTP/1.1', 'Host: shop.example.com', ...(sent ? [`Cookie: id=${sent}`] : []), ...(act === 'add' ? ['', 'item=apple'] : [])];
  if (act === 'typo') return { ...s, last: { act, request, response: ['HTTP/1.1 404 Not Found', '', 'そのページはありません'], stranger: false, count: 0 } };
  const id = sent ?? s.carts.length + 1, count = (s.carts[id - 1] ?? 0) + (act === 'add' ? 1 : 0);
  const carts = [...s.carts]; carts[id - 1] = count;
  const response = ['HTTP/1.1 200 OK', ...(sent ? [] : [`Set-Cookie: id=${id}`]), '', `カゴの中：りんご ${count} 個`];
  return { cookie: keeps ? id : s.cookie, carts, last: { act, request, response, stranger: !sent, count } };
}
export const forget = (s: ShopState): ShopState => ({ ...s, cookie: null, last: null });
