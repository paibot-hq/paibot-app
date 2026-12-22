import type { Workshop, WorkshopSession } from './catalog';

// The lessons themselves (data/<workshop>.json), read on the server only: a page is sent the one session it shows, and the
// pages that only list or link workshops use the light ./index.json (catalog.ts).
const files = import.meta.glob<Workshop>('./data/*.json', { import: 'default' });

export async function loadSession(id: string, n: number): Promise<WorkshopSession | null> {
  const load = files[`./data/${id}.json`];
  return load ? (await load()).sessions.find(session => session.n === n) ?? null : null;
}
