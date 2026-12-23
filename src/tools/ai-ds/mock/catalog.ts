// The mocks of calculation and code for E資格 (/ai-ds/mock): three rounds of 30 four-choice problems of this site's own, 15 calculations
// and 15 blanks in NumPy or PyTorch code each, over the scope of the exam's syllabus. The problems are written and checked in
// scripts/ai-ds-mock/ (build.py recomputes every calculation and runs every code choice) and bundled from ./problems.json. This file is
// what the pages need without the problems.

export type MockKind = 'calc' | 'code';
export type MockArea = 'math' | 'ml' | 'basics' | 'apps' | 'ops';
export type MockBlock = { kind: 'text'; text: string } | { kind: 'code'; text: string }
  | { kind: 'table'; caption?: string; head: string[]; rows: string[][] };
export interface MockProblem {
  id: string; kind: MockKind; area: MockArea;
  // What it is about, shown only once answered (it can give the answer away), and the item whose lesson teaches it ("unit/item").
  topic: string; lesson: string;
  body: MockBlock[]; choices: string[]; answerIndex: number;
  // `why` has one reason per choice: why it is right, or which mistake leads to it.
  explanation: { point: string; steps: string[]; why: string[]; note?: string };
}

export const MOCKS_NAME = '計算とコードの模試';
export const MOCK_IDS = ['1', '2', '3'] as const;
export const MOCK_SIZE = 30;
// The real exam gives 120 minutes for about 100 problems; calculations and code take longer than its knowledge problems.
export const MOCK_MINUTES = 45;
export const MOCK_AREAS: Record<MockArea, string> = { math: '数学的基礎', ml: '機械学習', basics: '深層学習の基礎', apps: '深層学習の応用', ops: '開発・運用環境' };
export const MOCK_KINDS: Record<MockKind, string> = { calc: '計算', code: 'コード' };
export const mockPath = (id: string) => `/ai-ds/mock/${id}`;
export const mockTitle = (id: string) => `第${id}回`;
export const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}分${String(Math.floor(seconds % 60)).padStart(2, '0')}秒`;
