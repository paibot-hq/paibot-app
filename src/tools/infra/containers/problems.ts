import { practiceBanks, type PracticeProblem } from '../../../lib/practice';
import { canDraw } from '../exam/exams';
import { shownBlocks } from '../linux/lessons';
import { CONTAINERS_CATALOG } from './catalog';
import { CONTAINERS_EXAMS } from './exam/exams';
import { canDrawTasks, TASK_EXAM } from './exam/tasks';
import { getPublishedTasks } from './exam/tasks-bank';

// The problems of the containers book: ./data/<unit>.json, one bank per unit, bundled with the page (no database). A problem is published once its
// answer has been run on the practice cluster where it can be, and a reviewer other than its writer has solved it blind.
const banks = practiceBanks(import.meta.glob<{ problems: PracticeProblem[] }>('./data/*.json', { eager: true, import: 'default' }));
const clean = <T extends { blocks?: Parameters<typeof shownBlocks>[0] }>(question: T): T => question.blocks ? { ...question, blocks: shownBlocks(question.blocks) } : question;
export const getContainersSet = (...key: Parameters<typeof banks.set>) => banks.set(...key).map(clean);
export const getPlayableContainersSets = banks.playable;
export const getContainersTestPool = () => banks.pool().map(problem => ({ ...problem, question: clean(problem.question) }));
// What ./exams.tsx says of the book as it stands: how many items can be studied, and the full-length tests there are problems enough for.
export function containersExamsData() {
  const pool = banks.pool();
  return { ready: new Set(pool.map(problem => `${problem.unit}/${problem.item}`)).size,
    open: [...CONTAINERS_EXAMS.filter(exam => canDraw(exam, CONTAINERS_CATALOG, pool)).map(exam => exam.id), ...(canDrawTasks(getPublishedTasks()) ? [TASK_EXAM.id] : [])] as string[] };
}
