import { readFileSync } from 'node:fs';

// Shared by the statistics workshops' tests; checkAnswers and close are the AI workshops' (../workshop/checks.mjs).
export const readStats = id => JSON.parse(readFileSync(new URL(`./data/${id}.json`, import.meta.url), 'utf8'));
export { checkAnswers, close } from '../workshop/checks.mjs';
