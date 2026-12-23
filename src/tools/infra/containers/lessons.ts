import { shownLesson, type PracticeBlock, type PracticeLesson } from '../../../lib/practice';
import type { ItemLabs } from '../lab-types';
import { shownBlocks } from '../linux/lessons';

// An item's lesson (./lessons/<unit>/<item>.json, lib/practice.ts PracticeLesson) and its labs (./labs/<unit>/<item>.json, ../lab.ts), both in
// Japanese, loaded when the page is asked for. Checked by scripts/verify_infra.py --book containers (shape and wording) and
// scripts/infra/verify.mjs --book containers (every command shown is run on the practice cluster).
const lessons = import.meta.glob<PracticeLesson>('./lessons/*/*.json', { import: 'default' });
const labs = import.meta.glob<ItemLabs>('./labs/*/*.json', { import: 'default' });

export async function getContainersLesson(unit = '', item = '') {
  const lesson = shownLesson(await lessons[`./lessons/${unit}/${item}.json`]?.());
  if (!lesson) return null;
  const clean = <T extends { blocks?: PracticeBlock[] }>(part: T): T => part.blocks ? { ...part, blocks: shownBlocks(part.blocks) } : part;
  return { ...lesson, steps: lesson.steps.map(clean), formal: lesson.formal.map(clean), examples: lesson.examples.map(clean) };
}
export const getContainersLabs = async (unit = '', item = ''): Promise<ItemLabs | null> => await labs[`./labs/${unit}/${item}.json`]?.() ?? null;
