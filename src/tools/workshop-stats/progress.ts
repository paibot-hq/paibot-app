import { markPracticeDone, usePracticeDone } from '../../lib/practice-progress';

// The sessions finished in this browser, as "<workshop>/<session>", apart from the AI workshops'.
const BOOK = 'workshop-stats';
export const useStatsDone = () => usePracticeDone(BOOK);
export const markStatsDone = (workshop: string, session: number) => markPracticeDone(BOOK, `${workshop}/${session}`);
