// Digests and checksums over bytes (a string of characters 0–255), as md5sum, sha256sum and the others print them. The constants
// are worked out from their definitions rather than written down.
const PRIMES: number[] = [];
for (let n = 2; PRIMES.length < 80; n++) if (PRIMES.every(p => n % p)) PRIMES.push(n);
const root = (value: bigint, power: bigint): bigint => {
  let low = 0n, high = 1n << BigInt(Math.ceil(value.toString(2).length / Number(power)) + 1);
  while (low < high) { const mid = (low + high + 1n) >> 1n; if (mid ** power <= value) low = mid; else high = mid - 1n; }
  return low;
};
const MASK = (1n << 64n) - 1n;
let tables: { k: bigint[]; h: bigint[] } | null = null;
// The first 64 bits after the point of the cube roots (k) and square roots (h) of the primes.
const sha2 = () => tables ??= { k: PRIMES.map(p => root(BigInt(p) << 192n, 3n) & MASK), h: PRIMES.slice(0, 16).map(p => root(BigInt(p) << 128n, 2n) & MASK) };

// The message with its closing 1 bit, zeros and length.
function padded(data: string, block: 64 | 128, little = false): Uint8Array {
  const size = block / 8, total = Math.ceil((data.length + 1 + size) / block) * block, out = new Uint8Array(total);
  for (let i = 0; i < data.length; i++) out[i] = data.charCodeAt(i);
  out[data.length] = 0x80;
  let bits = data.length * 8;
  for (let i = 0; i < 8; i++) { out[little ? total - 8 + i : total - 1 - i] = bits % 256; bits = Math.floor(bits / 256); }
  return out;
}
const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
const left = (x: number, n: number) => (x << n) | (x >>> (32 - n));
const right = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function md5(data: string): string {
  const view = new DataView(padded(data, 64, true).buffer), shifts = [[7, 12, 17, 22], [5, 9, 14, 20], [4, 11, 16, 23], [6, 10, 15, 21]];
  const k = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));
  let [a0, b0, c0, d0] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let at = 0; at < view.byteLength; at += 64) {
    let [a, b, c, d] = [a0, b0, c0, d0];
    for (let i = 0; i < 64; i++) {
      const round = i >> 4;
      const f = round === 0 ? (b & c) | (~b & d) : round === 1 ? (d & b) | (~d & c) : round === 2 ? b ^ c ^ d : c ^ (b | ~d);
      const g = round === 0 ? i : round === 1 ? (5 * i + 1) % 16 : round === 2 ? (3 * i + 5) % 16 : (7 * i) % 16;
      const sum = (a + f + k[i] + view.getUint32(at + g * 4, true)) | 0;
      [a, d, c, b] = [d, c, b, (b + left(sum, shifts[round][i % 4])) | 0];
    }
    a0 = (a0 + a) | 0; b0 = (b0 + b) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
  }
  return [a0, b0, c0, d0].map(n => hex(n).match(/../g)!.reverse().join('')).join('');
}
export function sha1(data: string): string {
  const view = new DataView(padded(data, 64).buffer), h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0], w = new Int32Array(80);
  for (let at = 0; at < view.byteLength; at += 64) {
    for (let i = 0; i < 80; i++) w[i] = i < 16 ? view.getInt32(at + i * 4) : left(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let [a, b, c, d, e] = h;
    for (let i = 0; i < 80; i++) {
      const [f, k] = i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6];
      const sum = (left(a, 5) + f + e + k + w[i]) | 0;
      [e, d, c, b, a] = [d, c, left(b, 30), a, sum];
    }
    [a, b, c, d, e].forEach((v, i) => { h[i] = (h[i] + v) | 0; });
  }
  return h.map(hex).join('');
}
function sha256With(data: string, start: number[], words: number): string {
  const view = new DataView(padded(data, 64).buffer), k = sha2().k.slice(0, 64).map(v => Number(v >> 32n)), h = [...start], w = new Int32Array(64);
  for (let at = 0; at < view.byteLength; at += 64) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) { w[i] = view.getInt32(at + i * 4); continue; }
      const x = w[i - 15], y = w[i - 2];
      w[i] = (w[i - 16] + (right(x, 7) ^ right(x, 18) ^ (x >>> 3)) + w[i - 7] + (right(y, 17) ^ right(y, 19) ^ (y >>> 10))) | 0;
    }
    let [a, b, c, d, e, f, g, last] = h;
    for (let i = 0; i < 64; i++) {
      const one = (last + (right(e, 6) ^ right(e, 11) ^ right(e, 25)) + ((e & f) ^ (~e & g)) + k[i] + w[i]) | 0;
      const two = ((right(a, 2) ^ right(a, 13) ^ right(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [last, g, f, e, d, c, b, a] = [g, f, e, (d + one) | 0, c, b, a, (one + two) | 0];
    }
    [a, b, c, d, e, f, g, last].forEach((v, i) => { h[i] = (h[i] + v) | 0; });
  }
  return h.slice(0, words).map(hex).join('');
}
export const sha256 = (data: string) => sha256With(data, sha2().h.slice(0, 8).map(v => Number(v >> 32n)), 8);
export const sha224 = (data: string) => sha256With(data, sha2().h.slice(8).map(v => Number(v & 0xffffffffn)), 7);
function sha512With(data: string, start: bigint[], words: number): string {
  const view = new DataView(padded(data, 128).buffer), { k } = sha2(), h = [...start], w: bigint[] = [];
  const turn = (x: bigint, n: bigint) => ((x >> n) | (x << (64n - n))) & MASK;
  for (let at = 0; at < view.byteLength; at += 128) {
    for (let i = 0; i < 80; i++) {
      if (i < 16) { w[i] = view.getBigUint64(at + i * 8); continue; }
      const x = w[i - 15], y = w[i - 2];
      w[i] = (w[i - 16] + (turn(x, 1n) ^ turn(x, 8n) ^ (x >> 7n)) + w[i - 7] + (turn(y, 19n) ^ turn(y, 61n) ^ (y >> 6n))) & MASK;
    }
    let [a, b, c, d, e, f, g, last] = h;
    for (let i = 0; i < 80; i++) {
      const one = (last + (turn(e, 14n) ^ turn(e, 18n) ^ turn(e, 41n)) + ((e & f) ^ (~e & MASK & g)) + k[i] + w[i]) & MASK;
      const two = ((turn(a, 28n) ^ turn(a, 34n) ^ turn(a, 39n)) + ((a & b) ^ (a & c) ^ (b & c))) & MASK;
      [last, g, f, e, d, c, b, a] = [g, f, e, (d + one) & MASK, c, b, a, (one + two) & MASK];
    }
    [a, b, c, d, e, f, g, last].forEach((v, i) => { h[i] = (h[i] + v) & MASK; });
  }
  return h.slice(0, words).map(v => v.toString(16).padStart(16, '0')).join('');
}
export const sha512 = (data: string) => sha512With(data, sha2().h.slice(0, 8), 8);
export const sha384 = (data: string) => sha512With(data, sha2().h.slice(8), 6);

// cksum's CRC (the length goes in after the data) and sum's rolling 16 bits.
export function crc(data: string): number {
  let n = 0;
  const feed = (byte: number) => { n ^= byte << 24; for (let i = 0; i < 8; i++) n = n & 0x80000000 ? (n << 1) ^ 0x04c11db7 : n << 1; };
  for (let i = 0; i < data.length; i++) feed(data.charCodeAt(i));
  for (let left_ = data.length; left_; left_ = Math.floor(left_ / 256)) feed(left_ & 255);
  return ~n >>> 0;
}
export function bsdSum(data: string): number {
  let n = 0;
  for (let i = 0; i < data.length; i++) n = (((n >> 1) | ((n & 1) << 15)) + data.charCodeAt(i)) & 0xffff;
  return n;
}
