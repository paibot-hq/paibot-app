// What the characters demos (./characters.tsx) work out: a code point packed into UTF-8, and a text saved in one encoding and read as
// another. The bytes are cut as browsers cut them (the WHATWG encoding standard); the unit's test compares the results with TextDecoder.

export const hex = (byte: number) => byte.toString(16).toUpperCase().padStart(2, '0');
export const uPlus = (code: number) => `U+${code.toString(16).toUpperCase().padStart(4, '0')}`;

// The shapes of UTF-8: `lead` is the fixed start of the first byte; every later byte starts with 10.
export const FORMS = [
  { bytes: 1, last: 0x7F, lead: '0', room: 7 },
  { bytes: 2, last: 0x7FF, lead: '110', room: 11 },
  { bytes: 3, last: 0xFFFF, lead: '1110', room: 16 },
  { bytes: 4, last: 0x10FFFF, lead: '11110', room: 21 },
] as const;
export const formOf = (code: number) => FORMS.find(form => code <= form.last)!;

// Each byte as its fixed marks and the bits of the code point that go into it.
export interface Packed { mark: string; bits: string; byte: number }
export function pack(code: number): Packed[] {
  const form = formOf(code), bits = code.toString(2).padStart(form.room, '0');
  const first = 8 - form.lead.length;
  return Array.from({ length: form.bytes }, (_, at) => {
    const mark = at === 0 ? form.lead : '10', part = at === 0 ? bits.slice(0, first) : bits.slice(first + 6 * (at - 1), first + 6 * at);
    return { mark, bits: part, byte: parseInt(mark + part, 2) };
  });
}

export type Encoding = 'utf-8' | 'shift_jis';
export const LOST = '\uFFFD';

// Two-byte characters of Shift_JIS (as Windows and browsers read it): only those the demo's texts come across.
const PAIRS: Readonly<Record<string, number>> = {
  こ: 0x82B1, ん: 0x82F1, に: 0x82C9, ち: 0x82BF, は: 0x82CD, 文: 0x95B6, 字: 0x8E9A, 化: 0x89BB, け: 0x82AF, 入: 0x93FC, 門: 0x96E5,
  縺: 0xE381, 薙: 0x93E3, ｓ: 0x8293, ゑ: 0x82EF, 譁: 0xE696, 怜: 0x97E5, 喧: 0x8C96, 蜈: 0xE585, 髢: 0xE996,
};
const LETTERS = new Map(Object.entries(PAIRS).map(([letter, pair]) => [pair, letter]));

// One character as it was read, with the bytes it was read from. `letter` is LOST where they mean nothing.
export interface Piece { letter: string; bytes: readonly number[] }

export function encode(text: string, encoding: Encoding): number[] {
  return [...text].flatMap(letter => {
    const code = letter.codePointAt(0)!;
    if (encoding === 'utf-8') return pack(code).map(part => part.byte);
    if (code < 0x80) return [code];
    if (code >= 0xFF61 && code <= 0xFF9F) return [code - 0xFF61 + 0xA1];
    const pair = PAIRS[letter];
    // What Shift_JIS has no place for is saved as "?".
    return pair === undefined ? [0x3F] : [pair >> 8, pair & 0xFF];
  });
}

function decodeShiftJis(bytes: readonly number[]): Piece[] {
  const pieces: Piece[] = [];
  for (let at = 0; at < bytes.length;) {
    const byte = bytes[at], next = bytes[at + 1];
    if (byte < 0x80) { pieces.push({ letter: String.fromCharCode(byte), bytes: [byte] }); at++; continue; }
    if (byte >= 0xA1 && byte <= 0xDF) { pieces.push({ letter: String.fromCharCode(byte - 0xA1 + 0xFF61), bytes: [byte] }); at++; continue; }
    const letter = next === undefined ? undefined : LETTERS.get(byte << 8 | next);
    // A pair that means nothing: an ASCII second byte is read again by itself.
    const taken = next === undefined || (letter === undefined && next < 0x80) ? 1 : 2;
    pieces.push({ letter: letter ?? LOST, bytes: bytes.slice(at, at + taken) });
    at += taken;
  }
  return pieces;
}

function decodeUtf8(bytes: readonly number[]): Piece[] {
  const pieces: Piece[] = [];
  for (let at = 0; at < bytes.length;) {
    const lead = bytes[at], need = lead < 0x80 ? 1 : lead >= 0xC2 && lead <= 0xDF ? 2 : lead >= 0xE0 && lead <= 0xEF ? 3 : lead >= 0xF0 && lead <= 0xF4 ? 4 : 0;
    let got = 1;
    while (got < need) {
      const byte = bytes[at + got];
      const low = got > 1 ? 0x80 : lead === 0xE0 ? 0xA0 : lead === 0xF0 ? 0x90 : 0x80, high = got > 1 ? 0xBF : lead === 0xED ? 0x9F : lead === 0xF4 ? 0x8F : 0xBF;
      if (byte === undefined || byte < low || byte > high) break;
      got++;
    }
    const part = bytes.slice(at, at + got);
    const code = need === 1 ? lead : part.slice(1).reduce((sum, byte) => sum << 6 | byte & 0x3F, lead & 0xFF >> need + 1);
    pieces.push({ letter: need && got === need ? String.fromCodePoint(code) : LOST, bytes: part });
    at += got;
  }
  return pieces;
}

export const decode = (bytes: readonly number[], encoding: Encoding) => encoding === 'utf-8' ? decodeUtf8(bytes) : decodeShiftJis(bytes);
export const textOf = (pieces: readonly Piece[]) => pieces.map(piece => piece.letter).join('');

// A text saved in one encoding, read as another, saved again as it was read, and read once more the right way.
export function roundTrip(text: string, saved: Encoding, read: Encoding) {
  const bytes = encode(text, saved), seen = decode(bytes, read), again = encode(textOf(seen), read), back = decode(again, saved);
  return { bytes, seen, again, back, same: textOf(seen) === text, restored: textOf(back) === text };
}

export const TEXTS = ['こんにちは', '文字化け', 'AI入門'] as const;
