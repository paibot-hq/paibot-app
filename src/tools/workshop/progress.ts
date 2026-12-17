import { markPracticeDone, usePracticeDone } from '../../lib/practice-progress';
import { WORKSHOP_PROGRESS } from './catalog';

// The sessions finished in this browser, as "<workshop>/<session>" (kept like a practice book's finished sets).
export const useWorkshopDone = () => usePracticeDone(WORKSHOP_PROGRESS);
export const markSessionDone = (workshop: string, session: number) => markPracticeDone(WORKSHOP_PROGRESS, `${workshop}/${session}`);
