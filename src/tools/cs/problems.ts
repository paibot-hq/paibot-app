import { practiceBanks, type PracticeProblem } from '../../lib/practice';

// The computer science problems: ./data/<unit>.json, one bank per unit, bundled with the page (no database). A problem is published
// once scripts/verify_cs.py has worked its answer out again where a machine can (`check`: recomputed, its pseudocode or SQL run, its
// automaton run; docs/plans/cs-practice.md §4) and a reviewer who did not write it has solved it blind and found nothing wrong.
const banks = practiceBanks(import.meta.glob<{ problems: PracticeProblem[] }>('./data/*.json', { eager: true, import: 'default' }));
export const getCsSet = banks.set;
export const getPlayableCsSets = banks.playable;
export const getCsTestPool = banks.pool;
