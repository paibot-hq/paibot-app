import type { WorkshopSession } from '../workshop/catalog';
import index from './index.json';

// 「作って学ぶ統計」: the statistics workshops, the same kind of lesson as 作って学ぶAI (../workshop/): a question from daily
// life, about five ten-minute sessions, and the statistics just before it is needed. The lessons are data/<id>.json
// (./content.server.ts sends a page the one session it shows); here is only the index of them (index.json, written by
// scripts/workshop-stats-index.mjs). Text is Japanese only, plain with $...$ TeX. A trial (試作中): not in the app catalog,
// and kept out of search results with the rest of /workshop (../workshop/paths.ts).

// Data a session took from a real survey or paper, named with a link to it. Data the lessons made up says so where it is shown.
export interface StatsSource { label: string; href: string }
export type StatsSession = WorkshopSession & { sources?: StatsSource[] };

export interface StatsWorkshop {
  id: string;
  number: number;
  title: string;
  tagline: string;
  goal: string;
  // The statistics it teaches, and the tool the reader has at the end.
  learns: string[];
  makes: string;
  sessions: StatsSession[];
}

export type StatsSessionEntry = Pick<StatsSession, 'n' | 'title' | 'minutes'> & { textbook: string[] };
export type StatsWorkshopEntry = Omit<StatsWorkshop, 'sessions'> & { sessions: StatsSessionEntry[] };

export const STATS_WORKSHOPS: readonly StatsWorkshopEntry[] = index;

// Under /workshop, beside the AI workshops' /workshop/<id>: no AI workshop may take the id "stats".
export const STATS_BASE = '/workshop/stats';
export const statsPath = (id: string, session?: number) => `${STATS_BASE}/${id}${session ? `/${session}` : ''}`;
export const findStatsWorkshop = (id: string | undefined) => STATS_WORKSHOPS.find(w => w.id === id) ?? null;
export const nextStatsWorkshop = (number: number) => STATS_WORKSHOPS.find(w => w.number === number + 1) ?? null;

// The sessions that link a textbook page (its path without the locale).
export function statsWorkshopsUsing(href: string) {
  return STATS_WORKSHOPS.flatMap(workshop => workshop.sessions
    .filter(session => session.textbook.includes(href))
    .map(session => ({ workshop, session })));
}
