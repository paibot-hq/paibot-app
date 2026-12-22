import { usePracticeDone } from '../../lib/practice-progress';
import { PROGRAMMING_PROGRESS } from './catalog';

// The exercises solved in this browser, as "<course>/<lesson>/<exercise>"; a lesson is done when those of its steps are, however many
// of its practice problems were done.
export const useSolved = () => usePracticeDone(PROGRAMMING_PROGRESS);
export const solvedIn = (solved: readonly string[], course: string, lesson: string) => solved.filter(id => id.startsWith(`${course}/${lesson}/`)).length;
