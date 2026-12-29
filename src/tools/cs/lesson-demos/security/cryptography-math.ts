// What the demos of security/cryptography (./cryptography.tsx) compute; ./authentication-math.ts signs with the same small RSA.

export function powMod(base: number, exponent: number, modulus: number): number {
  let result = 1, square = base % modulus;
  for (let e = exponent; e > 0; e = Math.floor(e / 2)) {
    if (e % 2) result = result * square % modulus;
    square = square * square % modulus;
  }
  return result;
}

// RSA with numbers small enough to follow by hand.
export interface RsaKeys { p: number; q: number; n: number; e: number; d: number }
export function rsaKeys(p: number, q: number, e: number): RsaKeys {
  const phi = (p - 1) * (q - 1);
  let d = 1;
  while (d < phi && e * d % phi !== 1) d++;
  if (e * d % phi !== 1) throw new Error('e and (p-1)(q-1) share a factor');
  return { p, q, n: p * q, e, d };
}
export const LOCK = rsaKeys(3, 11, 3);
// Numbers that do not encrypt to themselves.
export const SECRETS = [4, 7, 14, 29] as const;
// What each way of opening the ciphertext gives.
export type Opener = 'public' | 'private' | 'factor';
export function openWith(opener: Opener, cipher: number, keys: RsaKeys): number {
  return powMod(cipher, opener === 'public' ? keys.e : keys.d, keys.n);
}
export function smallestFactor(n: number): number {
  let k = 2;
  while (n % k) k++;
  return k;
}

// SHA-256 (FIPS 180-4) of a text in UTF-8: 32 bytes.
const primes: number[] = [];
for (let x = 2; primes.length < 64; x++) if (primes.every(p => x % p)) primes.push(x);
const fraction = (x: number) => ((x - Math.floor(x)) * 2 ** 32) | 0;
const K = primes.map(p => fraction(Math.cbrt(p))), H0 = primes.slice(0, 8).map(p => fraction(Math.sqrt(p)));
const turn = (x: number, by: number) => (x >>> by) | (x << (32 - by));
export function sha256(text: string): number[] {
  const bytes = [...new TextEncoder().encode(text)], bits = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let at = 7; at >= 0; at--) bytes.push(Math.floor(bits / 2 ** (8 * at)) % 256);
  const h = [...H0];
  for (let start = 0; start < bytes.length; start += 64) {
    const w: number[] = [];
    for (let t = 0; t < 64; t++) {
      if (t < 16) { const at = start + 4 * t; w.push((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]); continue; }
      const a = w[t - 15], b = w[t - 2];
      w.push((w[t - 16] + (turn(a, 7) ^ turn(a, 18) ^ (a >>> 3)) + w[t - 7] + (turn(b, 17) ^ turn(b, 19) ^ (b >>> 10))) | 0);
    }
    let [a, b, c, d, e, g, i, j] = h;
    for (let t = 0; t < 64; t++) {
      const one = (j + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & g) ^ (~e & i)) + K[t] + w[t]) | 0;
      const two = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      j = i; i = g; g = e; e = (d + one) | 0; d = c; c = b; b = a; a = (one + two) | 0;
    }
    [a, b, c, d, e, g, i, j].forEach((x, at) => { h[at] = (h[at] + x) | 0; });
  }
  return h.flatMap(x => [x >>> 24, (x >>> 16) & 255, (x >>> 8) & 255, x & 255]);
}
export const hex = (bytes: readonly number[]) => bytes.map(b => b.toString(16).padStart(2, '0')).join('');

// A fingerprint too simple to trust: the bytes added up, the remainder by 256.
export const sumHash = (text: string): number[] => [[...new TextEncoder().encode(text)].reduce((sum, b) => (sum + b) % 256, 0)];
export const bitsOf = (bytes: readonly number[]) => bytes.flatMap(b => Array.from({ length: 8 }, (_, at) => (b >> (7 - at)) & 1));
export const changedBits = (a: readonly number[], b: readonly number[]) => bitsOf(a).filter((bit, at) => bit !== bitsOf(b)[at]).length;

export const ORIGINAL = '受け渡しは12時、駅前で';
export const EDITS = [
  { label: '13時に', text: '受け渡しは13時、駅前で' },
  { label: '21時に', text: '受け渡しは21時、駅前で' },
  { label: '元に戻す', text: ORIGINAL },
] as const;
