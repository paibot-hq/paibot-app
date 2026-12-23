import { practiceBanks, type PracticeProblem } from '../../../lib/practice';

// The cloud problems: ./data/<unit>.json, one bank per unit, bundled with the page (no database). A problem is published once its answer
// has been worked out or tried on the book's models where it can be, and a reviewer other than its writer has solved it blind.
const banks = practiceBanks(import.meta.glob<{ problems: PracticeProblem[] }>('./data/*.json', { eager: true, import: 'default' }));
export const getCloudSet = banks.set;
export const getPlayableCloudSets = banks.playable;
export const getCloudTestPool = banks.pool;
