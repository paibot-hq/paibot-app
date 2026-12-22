import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// Shared by the workshops' tests: the lessons as written, and whether a quick check's answer is what the lab's sums give.
export const readWorkshop = id => JSON.parse(readFileSync(new URL(`./data/${id}.json`, import.meta.url), 'utf8'));
export const allWorkshops = () => readdirSync(new URL('./data/', import.meta.url)).filter(name => name.endsWith('.json'))
  .map(name => readWorkshop(name.slice(0, -5))).sort((a, b) => a.number - b.number);
export const close = (x, y, eps = 1e-9) => Math.abs(x - y) < eps;

// answers: { '<session>-<step>': value }, counted from 1. A typed answer is compared as a number (to `eps`), a choice as text.
export function checkAnswers(workshop, answers, eps = 1e-9) {
  for (const [at, value] of Object.entries(answers)) {
    const [n, step] = at.split('-').map(Number);
    const { quick } = workshop.sessions[n - 1].steps[step - 1];
    if (typeof value === 'number') assert.ok(close(Number(quick.answer), value, eps), `${workshop.id} ${at}: ${quick.answer}, the sums give ${value}`);
    else assert.equal(quick.answer, value, `${workshop.id} ${at}`);
  }
  // Every typed answer is one of those checked.
  for (const session of workshop.sessions) session.steps.forEach((step, i) => {
    if (!step.quick.choices) assert.ok(`${session.n}-${i + 1}` in answers, `${workshop.id} ${session.n}-${i + 1}: a typed answer no test checks`);
  });
}
