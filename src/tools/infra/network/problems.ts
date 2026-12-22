import { practiceBanks, type PracticeProblem } from '../../../lib/practice';
import { shownBlocks } from '../linux/lessons';

// The network problems: ./data/<unit>.json, one bank per unit, bundled with the page (no database). A problem is published once its
// answer has been worked out or tried on the practice network where it can be, and a reviewer other than its writer has solved it blind.
const banks = practiceBanks(import.meta.glob<{ problems: PracticeProblem[] }>('./data/*.json', { eager: true, import: 'default' }));
const clean = <T extends { blocks?: Parameters<typeof shownBlocks>[0] }>(question: T): T => question.blocks ? { ...question, blocks: shownBlocks(question.blocks) } : question;
export const getNetworkSet = (...key: Parameters<typeof banks.set>) => banks.set(...key).map(clean);
export const getPlayableNetworkSets = banks.playable;
export const getNetworkTestPool = () => banks.pool().map(problem => ({ ...problem, question: clean(problem.question) }));
