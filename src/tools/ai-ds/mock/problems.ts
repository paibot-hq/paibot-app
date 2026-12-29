import type { MockProblem } from './catalog';
import bank from './problems.json';

// Only a loader imports this, so that the problems of the other mocks stay out of the page.
export const getMock = (id: string | undefined) => bank.mocks.find(mock => mock.id === id) as { id: string; problems: MockProblem[] } | undefined;
