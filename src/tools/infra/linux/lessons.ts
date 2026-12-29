import { shownLesson, type PracticeBlock, type PracticeLesson } from '../../../lib/practice';
import type { ItemLabs } from '../lab-types';

// An item's lesson (./lessons/<unit>/<item>.json, lib/practice.ts PracticeLesson) and its labs (./labs/<unit>/<item>.json, ../lab.ts),
// both in Japanese, loaded when the page is asked for. Checked by scripts/verify_infra.py (shape and wording) and
// scripts/infra/verify.mjs (every command shown is run).
const lessons = import.meta.glob<PracticeLesson>('./lessons/*/*.json', { import: 'default' });
const labs = import.meta.glob<ItemLabs>('./labs/*/*.json', { import: 'default' });

export async function getLinuxLesson(unit = '', item = '') {
  const lesson = shownLesson(await lessons[`./lessons/${unit}/${item}.json`]?.());
  if (!lesson) return null;
  const clean = <T extends { blocks?: PracticeBlock[] }>(part: T): T => part.blocks ? { ...part, blocks: shownBlocks(part.blocks) } : part;
  return { ...lesson, steps: lesson.steps.map(clean), formal: lesson.formal.map(clean), examples: lesson.examples.map(clean) };
}
// Blocks without `run`, which only the checks read. A shell session is drawn as text: numbering the lines of a screen means nothing.
export const shownBlocks = (blocks: PracticeBlock[]) => blocks.map(({ run: _, ...block }: PracticeBlock & { run?: unknown }) => ('lang' in block && block.lang === 'shell' ? { ...block, lang: 'text' } : block) as PracticeBlock);
export async function getLinuxLabs(unit = '', item = ''): Promise<ItemLabs | null> {
  return await labs[`./labs/${unit}/${item}.json`]?.() ?? null;
}
