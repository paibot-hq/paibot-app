// The envelopes of the layers demos (./layers.tsx): what each layer puts on a message and takes off again (wrapRun), and how far
// each machine on the way opens them (JOURNEY).

export interface Part { name: 'ether' | 'ip' | 'tcp' | 'data' | 'fcs'; bytes: number }
// What the four layers hold on the way down, the application's first: TCP and IPv4 headers without options, an Ethernet header and its FCS.
export function packed(data: number): Part[][] {
  const app: Part[] = [{ name: 'data', bytes: data }];
  const segment: Part[] = [{ name: 'tcp', bytes: 20 }, ...app];
  const packet: Part[] = [{ name: 'ip', bytes: 20 }, ...segment];
  return [app, segment, packet, [{ name: 'ether', bytes: 14 }, ...packet, { name: 'fcs', bytes: 4 }]];
}
export const bytesOf = (parts: readonly Part[]) => parts.reduce((sum, part) => sum + part.bytes, 0);

// One state for each layer reached: the sender's from the top (0) to the bottom (3), then the receiver's from the bottom up. A frame
// damaged on the line is found by the check at the receiver's lowest layer and thrown away there.
export interface WrapState { side: 'send' | 'receive'; layer: number; lost: boolean }
export function wrapRun(damaged: boolean): WrapState[] {
  const down = [0, 1, 2, 3].map(layer => ({ side: 'send' as const, layer, lost: false }));
  const up = [3, 2, 1, 0].map(layer => ({ side: 'receive' as const, layer, lost: false }));
  return damaged ? [...down, { side: 'receive', layer: 3, lost: true }] : [...down, ...up];
}

// The way from the PC to the server. `opens`: how many layers from the bottom the machine opens; `next`: whose MAC address is on the
// frame it sends out.
export interface Stop { id: string; name: string; opens: number; next: string | null }
export const journey = (wireless: boolean): Stop[] => [
  { id: 'PC', name: 'パソコン', opens: 4, next: 'ルータA' },
  wireless ? { id: 'AP', name: 'アクセスポイント', opens: 1, next: 'ルータA' } : { id: 'SW', name: 'スイッチ', opens: 1, next: 'ルータA' },
  { id: 'A', name: 'ルータA', opens: 2, next: 'ルータB' },
  { id: 'B', name: 'ルータB', opens: 2, next: 'サーバ' },
  { id: 'SV', name: 'サーバ', opens: 4, next: null },
];
// The outer envelope on the hop that leaves stop `at`.
export const linkOf = (at: number, wireless: boolean) => wireless && at === 0 ? '無線LAN' : '有線LAN';
export const SERVER_IP = '192.0.2.7';
export const SERVER_PORT = 443;
