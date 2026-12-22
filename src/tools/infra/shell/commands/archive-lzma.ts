// How many bytes xz would make of some data: LZMA's own model (which bit is likely after which) run over the matches a simple
// parser finds, adding up the cost of each bit instead of writing it. Real xz weighs its matches better and is a little smaller.
const COST = Float64Array.from({ length: 2049 }, (_, p) => p === 0 ? 11 : -Math.log2(p / 2048));
const probs = (n: number) => new Uint16Array(n).fill(1024);

class Model {
  bits = 0;
  bit(table: Uint16Array, at: number, bit: number) {
    const p = table[at];
    if (bit) { this.bits += COST[2048 - p]; table[at] = p - (p >> 5); } else { this.bits += COST[p]; table[at] = p + ((2048 - p) >> 5); }
  }
  tree(table: Uint16Array, base: number, width: number, value: number) { let m = 1; for (let i = width - 1; i >= 0; i--) { const bit = (value >> i) & 1; this.bit(table, base + m, bit); m = m * 2 + bit; } }
  reverse(table: Uint16Array, base: number, width: number, value: number) { let m = 1; for (let i = 0; i < width; i++) { const bit = (value >> i) & 1; this.bit(table, base + m, bit); m = m * 2 + bit; } }
}
class Lengths {
  choice = probs(2); low = probs(64); mid = probs(64); high = probs(256);
  add(to: Model, length: number, pos: number) {
    const n = length - 2;
    if (n < 8) { to.bit(this.choice, 0, 0); to.tree(this.low, pos * 8, 3, n); } else { to.bit(this.choice, 0, 1); if (n < 16) { to.bit(this.choice, 1, 0); to.tree(this.mid, pos * 8, 3, n - 8); } else { to.bit(this.choice, 1, 1); to.tree(this.high, 0, 8, n - 16); } }
  }
}

function compressed(data: Uint8Array): number {
  const n = data.length, model = new Model();
  const isMatch = probs(192), isRep = probs(12), isRep0 = probs(12), isRep1 = probs(12), isRep2 = probs(12), isLong = probs(192), literals = probs(0x300 * 8), slots = probs(256), special = probs(4 * 32 * 4), align = probs(16), lengths = new Lengths(), repLengths = new Lengths();
  const last = new Int32Array(1 << 16).fill(-1), before = new Int32Array(n);
  const hash = (i: number) => (((data[i] << 8) ^ (data[i + 1] << 4) ^ (data[i + 2] * 157)) * 40503 >>> 4) & 0xffff;
  const enter = (i: number) => { if (i + 2 < n) { const h = hash(i); before[i] = last[h]; last[h] = i; } };
  const same = (i: number, distance: number) => { if (distance > i) return 0; const end = Math.min(273, n - i); let k = 0; while (k < end && data[i + k] === data[i + k - distance]) k++; return k; };
  const longest = (i: number): [number, number] => {
    let best = 0, far = 0;
    if (i + 2 >= n) return [0, 0];
    for (let j = last[hash(i)], tries = 48; j >= 0 && tries-- > 0; j = before[j]) {
      if (best && data[j + best] !== data[i + best]) continue;
      const k = same(i, i - j);
      // A little longer is not worth a much greater distance.
      if (k > best && !(best && k === best + 1 && (i - j) >> 7 > far)) { best = k; far = i - j; if (k >= 64) break; }
    }
    return best < 3 ? [0, 0] : [best, far];
  };
  const reps = [1, 1, 1, 1];
  let state = 0, found: [number, number] = longest(0);
  const literal = (i: number) => {
    const base = 0x300 * ((i ? data[i - 1] : 0) >> 5), byte = data[i];
    let m = 1;
    if (state < 7) { while (m < 256) { const bit = (byte >> (7 - Math.floor(Math.log2(m)))) & 1; model.bit(literals, base + m, bit); m = m * 2 + bit; } } else {
      let match = data[i - reps[0]], offset = 0x100;
      for (let k = 7; k >= 0; k--) { match <<= 1; const other = match & offset, bit = (byte >> k) & 1; model.bit(literals, base + offset + other + m, bit); m = m * 2 + bit; offset &= bit ? other : ~other; }
    }
    state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6;
  };
  for (let i = 0; i < n;) {
    const pos = i & 3;
    let rep = 0, repAt = 0;
    if (i) reps.forEach((distance, k) => { const length = same(i, distance); if (length > rep) { rep = length; repAt = k; } });
    const [length, distance] = found;
    let taken = 0;
    if (rep >= 2 && (rep >= 64 || rep + 1 >= length || (rep + 2 >= length && distance > 512) || (rep + 3 >= length && distance > 32768))) {
      model.bit(isMatch, state * 16 + pos, 1); model.bit(isRep, state, 1);
      if (repAt === 0) { model.bit(isRep0, state, 0); model.bit(isLong, state * 16 + pos, 1); } else { model.bit(isRep0, state, 1); if (repAt === 1) model.bit(isRep1, state, 0); else { model.bit(isRep1, state, 1); model.bit(isRep2, state, repAt - 2); } }
      reps.unshift(...reps.splice(repAt, 1));
      repLengths.add(model, rep, pos);
      state = state < 7 ? 8 : 11; taken = rep;
    } else if (length >= 3) {
      enter(i);
      const next = longest(i + 1);
      if (!(next[0] > length + 1 || (next[0] === length + 1 && distance >> 7 <= next[1]) || (next[0] === length && next[1] < distance >> 7))) {
        model.bit(isMatch, state * 16 + pos, 1); model.bit(isRep, state, 0); lengths.add(model, length, pos);
        const d = distance - 1, top = 31 - Math.clz32(d || 1), slot = d < 4 ? d : top * 2 + ((d >> (top - 1)) & 1), at = Math.min(length - 2, 3);
        model.tree(slots, at * 64, 6, slot);
        if (slot >= 4) { const extra = (slot >> 1) - 1, low = d & ((1 << extra) - 1); if (slot < 14) model.reverse(special, slot * 32, extra, low); else { model.bits += extra - 4; model.reverse(align, 0, 4, low & 15); } }
        reps.unshift(distance); reps.pop();
        state = state < 7 ? 7 : 10; taken = length;
        for (let k = 1; k < length; k++) enter(i + k);
        i += length; found = longest(i);
        continue;
      }
      found = next;
      model.bit(isMatch, state * 16 + pos, 0); literal(i); i++;
      continue;
    } else if (i && data[i] === data[i - reps[0]]) { model.bit(isMatch, state * 16 + pos, 1); model.bit(isRep, state, 1); model.bit(isRep0, state, 0); model.bit(isLong, state * 16 + pos, 0); state = state < 7 ? 9 : 11; taken = 1; } else { model.bit(isMatch, state * 16 + pos, 0); literal(i); taken = 1; }
    for (let k = 0; k < taken; k++) enter(i + k);
    i += taken; found = longest(i);
  }
  return Math.ceil(model.bits / 8) + 5;
}
// The whole file: the header, one block with its check, the index and the footer. `raw`: the data's real size, when only a part of
// it is given.
export function lzmaSize(data: Uint8Array, raw = data.length): number {
  if (!raw) return 32;
  const body = compressed(data) * raw / Math.max(1, data.length), dense = body >= raw;
  const number = (n: number) => { let bytes = 1; while (n >= 128) { n = Math.floor(n / 128); bytes++; } return bytes; }, four = (n: number) => Math.ceil(n / 4) * 4;
  const packed = Math.round(dense ? raw + 3 * Math.ceil(raw / 65536) : body + 6 * Math.ceil(Math.max(body / 65536, raw / 2097152))) + 1, block = 12 + packed + 8;
  return 12 + 12 + four(packed) + 8 + four(2 + number(block) + number(raw)) + 4 + 12;
}
