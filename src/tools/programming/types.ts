// The programming lessons (/programming): short lessons in which the learner writes code and runs it on the page. A course is a
// language; its lessons are listed in ./catalog.ts and written in ./lessons/<course>/<lesson>.ts. Text is Japanese, with `code`,
// **bold** and $...$ TeX inline (./inline.tsx). Every sample and answer is run by programming.test.mjs (SQL, and the shape of all),
// javascript.test.mjs (JavaScript, TypeScript), rust.test.mjs (Rust) and scripts/verify_programming.py (Python), so what the text says a program prints is what it prints.

import type { Visit } from '../../lib/js-judge';

// What an exercise's answer is compared by. The expected values are never written down: the reference answer is run beside the
// learner's code (./judge.py, src/lib/sql-judge.ts, src/lib/js-judge.ts, ./rust/judge.ts), so any other way of writing it that gives the same results is right.

export interface PythonCheck {
  out?: true; // what it prints
  tests?: string[]; // expressions worked out after it: a variable ("total"), a call ("area(3, 4)")
  set?: Record<string, string>[]; // run again with the values given at the top of the starting code replaced
}
export interface SqlCheckSpec {
  order?: number[]; // the exercise asks for an order: the columns of the answer it is sorted on (positions)
  probe?: string; // for SQL that changes the database: a query run after it
}

// JavaScript and TypeScript (src/lib/js-judge.ts): out, tests and set as Python's, the page after each thing a visitor does, and, for
// TypeScript, code its types must allow (`ok`) and refuse (`no`), written after the learner's.
export interface JsCheck { visits?: Visit[]; types?: { ok?: string[]; no?: string[] } }

export interface Exercise {
  id: string; // unique in its lesson, never changed (progress is kept by it)
  title: string;
  task: string[];
  start: string; // the code in the editor at first
  answer: string;
  explain: string; // shown with the answer
  hints: string[]; // shown one at a time
  page?: string; // JavaScript: the HTML of the page the code works on
  check: PythonCheck & SqlCheckSpec & JsCheck;
  // For the checks only: other right ways of writing it (must pass) and usual mistakes (must not).
  right?: string[];
  wrong?: string[];
}
export interface PracticeExercise extends Exercise { level: 1 | 2 | 3 }

export type Block =
  | string // a paragraph
  // A program to run and change. `prints` is what the text says it prints, `fails` the error it is there to show (both checked);
  // for SQL it is the last table's rows, one a line with | between the cells. `page` (JavaScript) is the HTML it works on; `visits` are for
  // the checks only, with `look`, words the page must show after them.
  | { code: string; prints?: string; fails?: string; note?: string; page?: string; visits?: Visit[]; look?: string }
  | { tip: string }
  | { trap: string }
  // A question to answer before running it: when `code` is given, the answer is what it prints, unless `prints` says that instead.
  | { guess: string; page?: string; code?: string; prints?: string; choices: string[]; answer: string; why: string }
  | { steps: string[] }
  | { table: { head: string[]; rows: string[][] } };

export interface LessonStep { heading: string; blocks: Block[]; exercise: Exercise }
export interface Lesson {
  make: string; // what the learner has made by the end, in one line
  lead: string[];
  steps: LessonStep[];
  practice: PracticeExercise[];
  summary: string[];
  links?: { href: string; label: string; why: string }[]; // pages of this site to go on to
  next: string;
  // SQL that adds to the course's tables for this lesson only (./shop.ts).
  setup?: string;
}
