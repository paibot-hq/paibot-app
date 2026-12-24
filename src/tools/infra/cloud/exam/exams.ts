import type { Exam, ExamBook } from '../../exam/exams.ts';
import { CLOUD_BOOK, type CloudArea } from '../catalog.ts';

// The full-length tests (/infra/cloud/exam/<clf|saa>, drawn by ../../exam/): as many problems and minutes as the real exams. Checked on
// 2026-12-23: 65 questions (50 scored, 15 not) in 90 and 130 minutes on the two certifications' pages; the shares, and 700 and 720 out of
// 1,000 to pass, in the exam guides. The real exams also have questions with several right answers, which these do not.
export interface CloudExam extends Exam<CloudArea> { id: 'clf' | 'saa'; pass: number }
// Of each area: 65 × its share (24, 30, 34, 12% and 30, 26, 24, 20%), rounded to add up to 65.
export const CLOUD_EXAMS: readonly CloudExam[] = [
  { id: 'clf', code: 'CLF-C02', certification: 'AWS Certified Cloud Practitioner', minutes: 90, pass: 700, areas: { c1: 16, c2: 19, c3: 22, c4: 8 } },
  { id: 'saa', code: 'SAA-C03', certification: 'AWS Certified Solutions Architect - Associate', minutes: 130, pass: 720, areas: { s1: 19, s2: 17, s3: 16, s4: 13 } },
];
export const CLOUD_EXAM_BOOK: ExamBook<CloudExam> = { book: CLOUD_BOOK, exams: CLOUD_EXAMS, storage: 'cloud-exam:v1' };
