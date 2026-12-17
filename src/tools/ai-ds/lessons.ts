import { practiceLesson, type PracticeLesson } from '../../lib/practice';
import lessons from './lessons.json';

// The textbook text of an item page (lessons.json: つかむ and きっちり, lib/practice.ts PracticeLesson; written and checked by
// scripts/ai-ds-lessons.mjs, checked again by scripts/verify_ds.py and ./lessons.test.mjs), in Japanese.
export const getAiDsLesson = (unit: string, item: string) => practiceLesson(lessons as Record<string, PracticeLesson>, unit, item);
