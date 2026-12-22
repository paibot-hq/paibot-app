// IPv4 and IPv6 addresses as the practice network (./net.ts) and the subnet drill (./drill.ts) use them: IPv4 as an unsigned number,
// IPv6 as a bigint.

export const parseIp = (text: string): number | null => {
  const parts = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text)?.slice(1).map(Number);
  return parts && parts.every(part => part <= 255) ? ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0 : null;
};
export const ipText = (ip: number) => [24, 16, 8, 0].map(shift => (ip >>> shift) & 255).join('.');
export const maskOf = (length: number) => length === 0 ? 0 : (0xffffffff << (32 - length)) >>> 0;
export const wildOf = (length: number) => ~maskOf(length) >>> 0;
// The length of a mask, or null when its ones are not all at the left.
export const lengthOf = (mask: number): number | null => { for (let length = 0; length <= 32; length++) if (maskOf(length) === mask) return length; return null; };
export const networkOf = (ip: number, length: number) => (ip & maskOf(length)) >>> 0;
export const broadcastOf = (ip: number, length: number) => (ip | wildOf(length)) >>> 0;
export const inNet = (ip: number, net: number, length: number) => networkOf(ip, length) === networkOf(net, length);
// Whether an address may be put on an interface: in use for hosts, and neither the subnet's own nor its broadcast address.
export const isHost = (ip: number, length: number) => ip >>> 24 !== 0 && ip >>> 24 !== 127 && ip >>> 24 < 224 && (length >= 31 || (ip !== networkOf(ip, length) && ip !== broadcastOf(ip, length)));
export const classful = (ip: number) => ip >>> 24 < 128 ? 8 : ip >>> 24 < 192 ? 16 : 24;
export const isPrivate = (ip: number) => inNet(ip, 0x0a000000, 8) || inNet(ip, 0xac100000, 12) || inNet(ip, 0xc0a80000, 16);

export function parseIp6(text: string): bigint | null {
  if (!/^[0-9a-f:]+$/i.test(text) || (text.match(/::/g) ?? []).length > 1 || /:::/.test(text)) return null;
  const [head, tail] = text.split('::');
  const a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
  const missing = 8 - a.length - b.length;
  if (tail === undefined ? missing !== 0 : missing < 1) return null;
  const groups = [...a, ...(tail === undefined ? [] : Array<string>(missing).fill('0')), ...b];
  if (groups.some(group => !/^[0-9a-f]{1,4}$/i.test(group))) return null;
  return groups.reduce((sum, group) => (sum << 16n) | BigInt(parseInt(group, 16)), 0n);
}
// RFC 5952: no leading zeros, the longest run of zero groups (two or more, the first when equal) as ::. IOS writes capitals.
export function ip6Text(ip: bigint, upper = true): string {
  const groups = Array.from({ length: 8 }, (_, i) => Number((ip >> BigInt(112 - i * 16)) & 0xffffn));
  let best = { at: -1, size: 1 };
  for (let i = 0; i < 8; i++) { let size = 0; while (i + size < 8 && groups[i + size] === 0) size++; if (size > best.size) best = { at: i, size }; }
  const hex = (list: number[]) => list.map(group => group.toString(16)).join(':');
  const text = best.at < 0 ? hex(groups) : `${hex(groups.slice(0, best.at))}::${hex(groups.slice(best.at + best.size))}`;
  return upper ? text.toUpperCase() : text;
}
const ONES = (1n << 128n) - 1n;
export const mask6 = (length: number) => (ONES << BigInt(128 - length)) & ONES;
export const network6 = (ip: bigint, length: number) => ip & mask6(length);
export const inNet6 = (ip: bigint, net: bigint, length: number) => network6(ip, length) === network6(net, length);
export const isLinkLocal = (ip: bigint) => ip >> 118n === 0x3fan;

// MAC addresses are kept as 12 hexadecimal digits.
export const macText = (mac: string) => `${mac.slice(0, 4)}.${mac.slice(4, 8)}.${mac.slice(8)}`;
export const parseMac = (text: string): string | null => { const hex = text.replace(/[.:-]/g, '').toLowerCase(); return /^[0-9a-f]{12}$/.test(hex) ? hex : null; };
// Modified EUI-64: ff:fe in the middle, the seventh bit turned over.
export const eui64 = (mac: string) => BigInt(`0x${mac.slice(0, 6)}fffe${mac.slice(6)}`) ^ (1n << 57n);
export const linkLocalOf = (mac: string) => (0xfe80n << 112n) | eui64(mac);
