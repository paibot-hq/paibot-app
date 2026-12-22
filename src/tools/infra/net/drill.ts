// The subnet drill: questions made up from random numbers, each with its answer worked out and explained (./drill-view.tsx shows them).
// Answers are typed; whatever way of writing them means the same is right.
import { broadcastOf, ip6Text, ipText, isHost, maskOf, networkOf, parseIp, parseIp6, wildOf } from './ip.ts';

export type DrillKind = 'mask' | 'length' | 'network' | 'broadcast' | 'range' | 'hosts' | 'fit' | 'same' | 'wildcard' | 'split' | 'ipv6';
export const DRILL_KINDS: DrillKind[] = ['mask', 'length', 'network', 'broadcast', 'range', 'hosts', 'fit', 'same', 'wildcard', 'split', 'ipv6'];
export const DRILL_NAMES: Record<DrillKind, string> = { mask: '長さ → マスク', length: 'マスク → 長さ', network: 'ネットワークアドレス', broadcast: 'ブロードキャスト', range: '使える最後のアドレス', hosts: '使える台数', fit: '必要な長さ', same: '同じサブネットか', wildcard: 'ワイルドカードマスク', split: '分けた何番目か', ipv6: 'IPv6を短く書く' };
export interface DrillQuestion { kind: DrillKind; text: string; choices?: string[]; answer: string; hint: string; why: string[]; as: 'ip' | 'number' | 'length' | 'choice' | 'ip6' }

type Random = () => number;
const upTo = (random: Random, n: number) => Math.floor(random() * n);
const pick = <T>(random: Random, list: readonly T[]) => list[upTo(random, list.length)];
// An address of a private range, not at the edge of its subnet.
function someHost(random: Random, length: number): number {
  for (;;) {
    const ip = pick(random, [() => 0x0a000000 + upTo(random, 0x1000000), () => 0xac100000 + upTo(random, 0x100000), () => 0xc0a80000 + upTo(random, 0x10000)])() >>> 0;
    if (isHost(ip, length)) return ip;
  }
}
// The octet a mask cuts, and the size of its steps there.
export function cut(length: number) { const at = Math.min(3, Math.floor(length / 8)), step = 2 ** (8 * (at + 1) - length); return { at, step: Math.min(256, step) }; }
function block(ip: number, length: number): string[] {
  const { at, step } = cut(length), octet = (ip >>> (24 - at * 8)) & 255, from = Math.floor(octet / step) * step, nth = ['1つめ', '2つめ', '3つめ', '4つめ'][at];
  if (step === 256) return [`/${length} は、ちょうど${nth}の数の前で切れます。${nth}から後ろがホスト部です。`];
  return [`/${length} のマスクは ${ipText(maskOf(length))}。切れ目は${nth}の数にあり、${256 - step} なので、区切りの幅は 256 − ${256 - step} = ${step} です。`, `${nth}の数は ${octet}。${step} ずつ区切ると、${from} から ${from + step - 1} の区画に入ります。`];
}
const LENGTHS = [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30];

export function makeQuestion(kind: DrillKind, random: Random = Math.random): DrillQuestion {
  const length = pick(random, LENGTHS), ip = someHost(random, length), at = `${ipText(ip)}/${length}`;
  switch (kind) {
    case 'mask': { const n = 8 + upTo(random, 23), { at: octet, step } = cut(n); return { kind, as: 'ip', text: `/${n} をサブネットマスクで書くと？`, answer: ipText(maskOf(n)), hint: '例：255.255.255.0', why: [`左から ${n} 個が 1、残りの ${32 - n} 個が 0 です。`, step === 256 ? `8 で割り切れるので、255 が ${octet} 個並び、残りは 0 です。` : `255 が ${octet} 個並び、次の数は 1 が ${n % 8} 個なので 256 − ${step} = ${256 - step} です。`] }; }
    case 'length': { const n = 8 + upTo(random, 23), { at: octet, step } = cut(n); return { kind, as: 'length', text: `${ipText(maskOf(n))} を /○ の形で書くと？`, answer: `/${n}`, hint: '例：/24', why: [`255 は 1 が 8 個。それが ${octet} 個で ${octet * 8}。`, step === 256 ? `残りは 0 なので、/${n} です。` : `${256 - step} は、2進数で ${(256 - step).toString(2)} で、1 が ${n % 8} 個。合わせて ${n} です。`] }; }
    case 'network': return { kind, as: 'ip', text: `${at} のネットワークアドレスは？`, answer: ipText(networkOf(ip, length)), hint: '例：192.168.1.0', why: [...block(ip, length), `ホスト部をすべて 0 にした、区画の先頭が答えです。`] };
    case 'broadcast': return { kind, as: 'ip', text: `${at} のブロードキャストアドレスは？`, answer: ipText(broadcastOf(ip, length)), hint: '例：192.168.1.255', why: [...block(ip, length), '区画の最後のアドレスが答えです。切れ目より後ろの数は、すべて 255 になります。'] };
    case 'range': return { kind, as: 'ip', text: `${at} のサブネットで、機器に付けられる最後のアドレスは？`, answer: ipText(broadcastOf(ip, length) - 1), hint: '例：192.168.1.254', why: [...block(ip, length), `最後の ${ipText(broadcastOf(ip, length))} はブロードキャストなので、1つ手前です。`] };
    case 'hosts': { const n = 20 + upTo(random, 11); return { kind, as: 'number', text: `/${n} のサブネットで、機器に付けられるアドレスはいくつ？`, answer: String(2 ** (32 - n) - 2), hint: '数だけ', why: [`ホスト部は 32 − ${n} = ${32 - n} ビット。2 を ${32 - n} 回かけると ${2 ** (32 - n)} です。`, 'ネットワークアドレスとブロードキャストアドレスの 2 つを引きます。'] }; }
    case 'fit': { const bits = 3 + upTo(random, 8), need = 2 ** bits - 1 + upTo(random, 2 ** bits - 1), n = 32 - bits - 1; return { kind, as: 'length', text: `機器を ${need} 台つなぐ。いちばん小さいサブネットの長さは？`, answer: `/${n}`, hint: '例：/26', why: [`2 つ足して ${need + 2} 個以上のアドレスが要ります。`, `${2 ** bits} では足りず、${2 ** (bits + 1)} なら足ります。ホスト部は ${bits + 1} ビットなので、32 − ${bits + 1} = ${n} です。`] }; }
    case 'same': {
      const same = random() < .5, size = 2 ** (32 - length), base = networkOf(ip, length);
      let other = ip;
      while (other === ip || !isHost(other, length)) other = ((same ? base : base + (random() < .5 ? size : -size)) + upTo(random, size)) >>> 0;
      return { kind, as: 'choice', choices: ['同じ', '違う'], text: `${ipText(ip)} と ${ipText(other)} は、/${length} なら同じサブネット？`, answer: same ? '同じ' : '違う', hint: '', why: [...block(ip, length), `${ipText(other)} の区画は ${ipText(networkOf(other, length))} から始まり、${ipText(ip)} の区画は ${ipText(base)} から始まります。`] };
    }
    case 'wildcard': return { kind, as: 'ip', text: `${ipText(networkOf(ip, length))}/${length} を指すワイルドカードマスクは？`, answer: ipText(wildOf(length)), hint: '例：0.0.0.255', why: [`サブネットマスクは ${ipText(maskOf(length))}。`, `255.255.255.255 から引くと ${ipText(wildOf(length))} です。`] };
    case 'split': { const from = pick(random, [16, 20, 22, 24]), more = 2 + upTo(random, 3), to = Math.min(30, from + more), parts = 2 ** (to - from), nth = 2 + upTo(random, parts - 1), base = networkOf(someHost(random, from), from), size = 2 ** (32 - to); return { kind, as: 'ip', text: `${ipText(base)}/${from} を /${to} に分ける。前から ${nth} 番目のネットワークアドレスは？`, answer: ipText(base + size * (nth - 1)), hint: '例：10.0.1.0', why: [`/${to} の1区画はアドレス ${size} 個分で、全部で ${parts} 個できます。`, `1番目は ${ipText(base)}。そこから ${size} 個分を ${nth - 1} 回進めます。`] }; }
    case 'ipv6': {
      const groups = [0x2001, 0xdb8, ...Array.from({ length: 6 }, () => random() < .55 ? 0 : 1 + upTo(random, random() < .5 ? 0xff : 0xffff))];
      const value = groups.reduce((sum, group) => (sum << 16n) | BigInt(group), 0n), full = groups.map(group => group.toString(16).padStart(4, '0')).join(':');
      return { kind, as: 'ip6', text: `${full} をいちばん短く書くと？`, answer: ip6Text(value, false), hint: '例：2001:db8::1', why: ['各区切りの頭の 0 を取ります。0000 は 0 です。', '0 の区切りが2つ以上続く所を、1か所だけ :: にします。続く長さが違えばいちばん長い所、同じなら左の所です。'] };
    }
  }
}
export function judge(q: DrillQuestion, typed: string): boolean {
  const text = typed.trim().replace(/[．。]/g, '.').replace(/[／]/g, '/').replace(/[：]/g, ':').replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
  if (q.as === 'ip') { const ip = parseIp(text.replace(/\/\d+$/, '')); return ip !== null && ipText(ip) === q.answer; }
  if (q.as === 'number') return text.replace(/[,個台つ]/g, '') === q.answer;
  if (q.as === 'length') return `/${text.replace(/^\//, '')}` === q.answer;
  // The shortest way itself is asked for.
  if (q.as === 'ip6') return text.toLowerCase() === q.answer && parseIp6(text) !== null;
  return text === q.answer;
}
