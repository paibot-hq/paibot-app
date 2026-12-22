// Servers against demand over a day: a fixed number of them, or one that follows the demand between a smallest and a largest. They are
// spread evenly over `zones` Availability Zones, one of which can fail (the one with the most of them), and are not replaced.
export interface CapacityState {
  // Demand for each stretch of time, and what one server handles, in the same unit.
  demand: number[]; labels: string[]; unit: string; each: number;
  // Hours in a stretch. Left out: 1.
  hours?: number;
  auto: boolean;
  // How many when fixed; the smallest and largest when it follows.
  count: number; min?: number; max?: number;
  zones: number; fail?: boolean;
  price?: number;
}
export interface CapacityWant { short?: 0; shortMin?: number; hoursMax?: number; zonesMin?: number; zonesMax?: number; auto?: boolean; fail?: boolean }
export interface Stretch { label: string; demand: number; servers: number; alive: number; capacity: number; short: number }
export function run(state: CapacityState): { stretches: Stretch[]; short: number; serverHours: number; cost: number } {
  const hours = state.hours ?? 1;
  const stretches = state.demand.map((demand, n) => {
    const servers = state.auto ? Math.min(state.max ?? Infinity, Math.max(state.min ?? 1, Math.ceil(demand / state.each))) : state.count;
    const alive = state.fail ? servers - Math.ceil(servers / state.zones) : servers, capacity = alive * state.each;
    return { label: state.labels[n], demand, servers, alive, capacity, short: Math.max(0, demand - capacity) };
  });
  const serverHours = stretches.reduce((sum, s) => sum + s.servers * hours, 0);
  return { stretches, short: stretches.filter(s => s.short > 0).length, serverHours, cost: Math.round(serverHours * (state.price ?? 0) * 100) / 100 };
}
export function capacityHolds(state: CapacityState, want: CapacityWant) {
  const { short, serverHours } = run(state);
  return (want.short === undefined || short === 0) && (want.shortMin === undefined || short >= want.shortMin) && (want.hoursMax === undefined || serverHours <= want.hoursMax)
    && state.zones >= (want.zonesMin ?? 0) && state.zones <= (want.zonesMax ?? Infinity) && (want.auto === undefined || state.auto === want.auto) && (want.fail === undefined || Boolean(state.fail) === want.fail);
}
