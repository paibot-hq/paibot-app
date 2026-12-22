import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Writes src/tools/workshop-stats/index.json, what the pages that list or link the statistics workshops need of them, from
// src/tools/workshop-stats/data/*.json (as scripts/workshop-index.mjs does for the AI workshops). Run it after changing one:
//   node scripts/workshop-stats-index.mjs
// workshop-stats.test.mjs fails while the index is not up to date.
const dir = new URL('../src/tools/workshop-stats/', import.meta.url);

export function statsIndex() {
  return readdirSync(new URL('data/', dir)).filter(name => name.endsWith('.json'))
    .map(name => JSON.parse(readFileSync(new URL(`data/${name}`, dir), 'utf8')))
    .sort((a, b) => a.number - b.number)
    .map(({ sessions, ...workshop }) => ({
      ...workshop,
      sessions: sessions.map(({ n, title, minutes, textbook }) => ({ n, title, minutes, textbook: textbook.map(link => link.href) })),
    }));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL('index.json', dir), `${JSON.stringify(statsIndex(), null, 1)}\n`);
}
