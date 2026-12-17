import type { PracticeLessonQuick } from '../../lib/practice';
import rent from './rent.json';

// Workshops (ワークショップ): new lessons for adults who want to learn AI but are not sure of their math. Each workshop
// builds one small AI in about five ten-minute sessions, and teaches the math just before it is needed; the textbooks
// (/math, /ai-ds) stay as they are, and each session links the textbook pages it leans on (which link back, WorkshopLinks).
// The same shape is meant for computer science later. Text is Japanese only, plain with $...$ TeX. A trial (試作中): not in
// the app catalog, and kept out of search results like the books not yet published.

export interface WorkshopStep {
  heading: string;
  paragraphs: string[];
  // A guess to make before touching the demo (予想してから動かす).
  predict?: string;
  // A demo of this workshop's lab (rent-lab.tsx), drawn after the first paragraph.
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

export const WORKSHOPS: readonly Workshop[] = [rent as Workshop];
// Workshops planned next, shown as "準備中" without a page.
export const WORKSHOPS_PLANNED: readonly { number: number; title: string }[] = [{ number: 2, title: '予測を良くする' }];

export const WORKSHOP_BASE = '/workshop';
export const workshopPath = (id: string, session?: number) => `${WORKSHOP_BASE}/${id}${session ? `/${session}` : ''}`;
export const findWorkshop = (id: string | undefined) => WORKSHOPS.find(w => w.id === id) ?? null;
export function findSession(id: string | undefined, n: string | undefined) {
  const workshop = findWorkshop(id);
  if (!workshop || !n || !/^\d+$/.test(n)) return null;
  const session = workshop.sessions.find(s => s.n === Number(n));
  return session ? { workshop, session } : null;
}

// The sessions that link a textbook page (its path without the locale), for the page's "この単元を使うワークショップ".
export function workshopsUsing(href: string) {
  return WORKSHOPS.flatMap(workshop => workshop.sessions
    .filter(session => session.textbook.some(link => link.href === href))
    .map(session => ({ workshop, session })));
}

// Progress in this browser (lib/practice-progress.ts), as "<workshop>/<session>".
export const WORKSHOP_PROGRESS = 'workshop';

export { isUnpublishedWorkshopPath } from './paths';
