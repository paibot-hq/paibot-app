import type { StatsSession, StatsWorkshop } from './catalog';

// The lessons themselves (data/<workshop>.json), read on the server only: a page is sent the one session it shows.
const files = import.meta.glob<StatsWorkshop>('./data/*.json', { import: 'default' });

export async function loadStatsSession(id: string, n: number): Promise<StatsSession | null> {
  const load = files[`./data/${id}.json`];
  return load ? (await load()).sessions.find(session => session.n === n) ?? null : null;
}
