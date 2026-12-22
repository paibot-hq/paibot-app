import { shownLesson, type PracticeBlock, type PracticeLesson } from '../../../lib/practice';
import { shownBlocks } from '../linux/lessons';
import type { NetLabs } from '../net/lab-types';
import type { DrillKind } from '../net/drill';

// An item's lesson (./lessons/<unit>/<item>.json, lib/practice.ts PracticeLesson), and its labs and drills (./labs/<unit>/<item>.json,
// ../net/lab-types.ts), both in Japanese, loaded when the page is asked for. Checked by scripts/infra/net/shape.py (shape and wording)
// and scripts/infra/net/verify.mjs (everything shown is tried).
const lessons = import.meta.glob<PracticeLesson>('./lessons/*/*.json', { import: 'default' });
const labs = import.meta.glob<ItemLabs>('./labs/*/*.json', { import: 'default' });
// `drills`: questions made up on the spot (../net/drill.tsx), by the name a lesson's step gives them.
export interface ItemLabs extends NetLabs { drills?: Record<string, DrillKind[]> }

export async function getNetworkLesson(unit = '', item = '') {
  const lesson = shownLesson(await lessons[`./lessons/${unit}/${item}.json`]?.());
  if (!lesson) return null;
  const clean = <T extends { blocks?: PracticeBlock[] }>(part: T): T => part.blocks ? { ...part, blocks: shownBlocks(part.blocks) } : part;
  return { ...lesson, steps: lesson.steps.map(clean), formal: lesson.formal.map(clean), examples: lesson.examples.map(clean) };
}
export async function getNetworkLabs(unit = '', item = ''): Promise<ItemLabs | null> {
  return await labs[`./labs/${unit}/${item}.json`]?.() ?? null;
}
