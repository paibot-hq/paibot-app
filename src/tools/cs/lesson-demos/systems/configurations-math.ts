// What the configurations demos compute (./configurations.tsx).

// rule: five shops whose terminals, or one server, work out a member's price from the price kept in the database.
export type Place = 'terminal' | 'server';
export const SHOPS = ['1', '2', '3', '4', '5'] as const;
export const PRICE = 1000, OLD_OFF = 5, NEW_OFF = 10;
export const priceWith = (off: number) => PRICE * (100 - off) / 100;
export const machinesOf = (place: Place): string[] => place === 'server' ? [...SHOPS, 'AP', 'DB'] : [...SHOPS, 'DB'];
// The machines that hold the program for the discount.
export const rulesOf = (place: Place): string[] => place === 'server' ? ['AP'] : [...SHOPS];
// What a shop's screen shows: a price, or null when one of the machines its answer needs is stopped.
export function screenOf(place: Place, shop: string, updated: readonly string[], stopped: readonly string[]): number | null {
  const needs = place === 'server' ? [shop, 'AP', 'DB'] : [shop, 'DB'];
  if (needs.some(id => stopped.includes(id))) return null;
  return priceWith(updated.includes(place === 'server' ? 'AP' : shop) ? NEW_OFF : OLD_OFF);
}

// boxes: a server's memory filled with applications, each in a virtual machine of its own or in a container (sizes in GB).
export type Way = 'vm' | 'container';
export const MEMORY = 32, BASE = 2, APP = 2, GUEST = 1;
export type Use = 'base' | 'guest' | 'app' | 'free';
export const capacity = (way: Way) => Math.floor((MEMORY - BASE) / (APP + (way === 'vm' ? GUEST : 0)));
// Every GB of the memory with `count` applications asked for (those that do not fit are left out).
export function memoryMap(way: Way, count: number): Use[] {
  const cells: Use[] = Array.from({ length: BASE }, () => 'base');
  for (let k = 0; k < Math.min(count, capacity(way)); k++) {
    if (way === 'vm') for (let g = 0; g < GUEST; g++) cells.push('guest');
    for (let a = 0; a < APP; a++) cells.push('app');
  }
  while (cells.length < MEMORY) cells.push('free');
  return cells;
}
