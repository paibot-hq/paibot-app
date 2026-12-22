import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Writes src/tools/workshop/index.json, what the pages that list or link the workshops need of them (titles, sessions and the
// textbook pages each session links), from src/tools/workshop/data/*.json. Run it after changing one of those:
//   node scripts/workshop-index.mjs
// workshop.test.mjs fails while the index is not up to date.
const dir = new URL('../src/tools/workshop/', import.meta.url);

export function workshopIndex() {
  return readdirSync(new URL('data/', dir)).filter(name => name.endsWith('.json'))
    .map(name => JSON.parse(readFileSync(new URL(`data/${name}`, dir), 'utf8')))
    .sort((a, b) => a.number - b.number)
    .map(({ sessions, ...workshop }) => ({
      ...workshop,
      sessions: sessions.map(({ n, title, minutes, textbook }) => ({ n, title, minutes, textbook: textbook.map(link => link.href) })),
    }));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL('index.json', dir), `${JSON.stringify(workshopIndex(), null, 1)}\n`);
}
