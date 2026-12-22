import type { PracticeLessonQuick } from '../../lib/practice';
import index from './index.json';

// Workshops (ワークショップ): new lessons for adults who want to learn AI but are not sure of their math. Each workshop
// builds one small AI in about five ten-minute sessions, and teaches the math just before it is needed; the textbooks
// (/math, /ai-ds) stay as they are, and each session links the textbook pages it leans on (which link back, WorkshopLinks).
// The same shape is meant for computer science later. The lessons are data/<id>.json (./content.server.ts sends a page the one
// session it shows); here is only the index of them (index.json, written by scripts/workshop-index.mjs). Text is Japanese only, plain with $...$ TeX. A trial (試作中): not in
// the app catalog, and kept out of search results like the books not yet published.

export interface WorkshopStep {
  heading: string;
  paragraphs: string[];
  // A guess to make before touching the demo (予想してから動かす).
  predict?: string;
  // A demo of this workshop's lab (labs/<id>.tsx), drawn after the first paragraph.
  demo?: string;
  quick: PracticeLessonQuick;
}

export interface WorkshopTextbookLink { href: string; label: string; why: string }

export interface WorkshopSession {
  n: number;
  title: string;
  minutes: number;
  question: { title: string; lead: string[] };
  steps: WorkshopStep[];
  textbook: WorkshopTextbookLink[];
  summary: string[];
  next: string;
}

export interface Workshop {
  id: string;
  number: number;
  title: string;
  tagline: string;
  goal: string;
  math: string[];
  ai: string;
  sessions: WorkshopSession[];
}

// What a page that lists or links a workshop needs of it.
export type WorkshopSessionEntry = Pick<WorkshopSession, 'n' | 'title' | 'minutes'> & { textbook: string[] };
export type WorkshopEntry = Omit<Workshop, 'sessions'> & { sessions: WorkshopSessionEntry[] };

export const WORKSHOPS: readonly WorkshopEntry[] = index;
// The AI workshops planned next, if any, shown on /workshop as "準備中" without a page: what each builds on.
export const WORKSHOPS_PLANNED: readonly { number: number; title: string; math: string; ai: string }[] = [];
// Shown names: the 学ぶ section is 作って学ぶ (one box per subject), the AI one is 作って学ぶAI; a statistics one is planned.
export const WORKSHOPS_SECTION = '作って学ぶ';
export const WORKSHOPS_NAME = '作って学ぶAI';
export const WORKSHOPS_STATS_NAME = '作って学ぶ統計';

export const WORKSHOP_BASE = '/workshop';
export const workshopPath = (id: string, session?: number) => `${WORKSHOP_BASE}/${id}${session ? `/${session}` : ''}`;
export const findWorkshop = (id: string | undefined) => WORKSHOPS.find(w => w.id === id) ?? null;
export const nextWorkshop = (number: number) => WORKSHOPS.find(w => w.number === number + 1) ?? null;

// The sessions that link a textbook page (its path without the locale), for the page's "この単元を使う課題".
export function workshopsUsing(href: string) {
  return WORKSHOPS.flatMap(workshop => workshop.sessions
    .filter(session => session.textbook.some(link => link === href))
    .map(session => ({ workshop, session })));
}

// Progress in this browser (lib/practice-progress.ts), as "<workshop>/<session>".
export const WORKSHOP_PROGRESS = 'workshop';

export { isUnpublishedWorkshopPath } from './paths';
