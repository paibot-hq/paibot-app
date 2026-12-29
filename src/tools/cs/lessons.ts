import { shownLesson, type PracticeLesson } from '../../lib/practice';

// The textbook text of an item page, in Japanese: ./lessons/<unit>/<item>.json, one file per item (lib/practice.ts
// PracticeLesson: つかむ and きっちり), loaded when its page is asked for. Checked by scripts/verify_cs.py (shape, wording, the
// worked examples and quick checks recomputed or run) and ./lessons.test.mjs (every formula renders).
const files = import.meta.glob<PracticeLesson>('./lessons/*/*.json', { import: 'default' });

export async function getCsLesson(unit = '', item = '') {
  return shownLesson(await files[`./lessons/${unit}/${item}.json`]?.());
}
