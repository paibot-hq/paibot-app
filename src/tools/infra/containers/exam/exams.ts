import type { Exam, ExamBook } from '../../exam/exams.ts';
import { CONTAINERS_BOOK, type ContainersArea } from '../catalog.ts';

// The full-length test (/infra/containers/exam/kcna, drawn by ../../exam/). Read on 2026-12-23 (docs/plans/containers-practice.md): 90 minutes,
// multiple choice, 75% to pass, and the areas' shares (44, 28, 16, 12%) on the Linux Foundation's pages. How many questions the real one has
// was not found there; 60 is what unofficial pages say, and the page says so. The hands-on exam for administrators has no paper of this kind.
export interface ContainersExam extends Exam<ContainersArea> { id: 'kcna'; passPercent: number }
export const CONTAINERS_EXAMS: readonly ContainersExam[] = [
  // Of each area: 60 × its share, rounded to add up to 60.
  { id: 'kcna', code: 'KCNA', certification: 'Kubernetes and Cloud Native Associate', minutes: 90, passPercent: 75, areas: { k1: 26, k2: 17, k3: 10, k4: 7 } },
];
export const CONTAINERS_EXAM_BOOK: ExamBook<ContainersExam> = { book: CONTAINERS_BOOK, exams: CONTAINERS_EXAMS, storage: 'containers-exam:v1' };
