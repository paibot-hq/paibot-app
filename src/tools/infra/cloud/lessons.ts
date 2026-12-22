import { shownLesson, type PracticeLesson } from '../../../lib/practice';
import type { CloudLabs } from './lab/types';

// An item's lesson (./lessons/<unit>/<item>.json, lib/practice.ts PracticeLesson) and its labs (./labs/<unit>/<item>.json,
// ./lab/types.ts), both in Japanese, loaded when the page is asked for. Checked by scripts/verify_infra.py --book cloud (shape and
// wording) and scripts/infra/cloud/verify.mjs (the labs are solved, the calculations worked out).
const lessons = import.meta.glob<PracticeLesson>('./lessons/*/*.json', { import: 'default' });
const labs = import.meta.glob<CloudLabs>('./labs/*/*.json', { import: 'default' });

export const getCloudLesson = async (unit = '', item = '') => shownLesson(await lessons[`./lessons/${unit}/${item}.json`]?.());
export const getCloudLabs = async (unit = '', item = ''): Promise<CloudLabs | null> => await labs[`./labs/${unit}/${item}.json`]?.() ?? null;
