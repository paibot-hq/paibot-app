import { practiceBanks, type PracticeProblem } from '../../../lib/practice';
import { shownBlocks } from './lessons';

// The Linux problems: ./data/<unit>.json, one bank per unit, bundled with the page (no database). A problem is published once its
// answer has been run on the practice shell and on a real Linux where it can be, and a reviewer other than its writer has solved it blind.
const banks = practiceBanks(import.meta.glob<{ problems: PracticeProblem[] }>('./data/*.json', { eager: true, import: 'default' }));
const clean = <T extends { blocks?: Parameters<typeof shownBlocks>[0] }>(question: T): T => question.blocks ? { ...question, blocks: shownBlocks(question.blocks) } : question;
export const getLinuxSet = (...key: Parameters<typeof banks.set>) => banks.set(...key).map(clean);
export const getPlayableLinuxSets = banks.playable;
export const getLinuxTestPool = () => banks.pool().map(problem => ({ ...problem, question: clean(problem.question) }));
