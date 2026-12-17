import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import katex from 'katex';
import { findAiDsItem } from '../ai-ds/catalog.ts';
import { MATH_CATALOG } from '../../lib/math-catalog.ts';
import { BEST, MEAN_RENT, ROOMS, errors, leastSquares, mse, predict, total } from './rent-math.ts';

const rent = JSON.parse(readFileSync(new URL('./rent.json', import.meta.url), 'utf8'));
const DEMOS = new Set(['predictor', 'data', 'line', 'errors', 'squares', 'fit']);
const close = (x, y, eps = 1e-9) => Math.abs(x - y) < eps;

test('the eight rooms fit y = 0.2x + 2 exactly, and the flat line at the mean rent has errors adding up to 0', () => {
  const fit = leastSquares();
  assert.ok(close(fit.a, BEST.a) && close(fit.b, BEST.b), `least squares gives ${fit.a}, ${fit.b}`);
  assert.equal(ROOMS.length, 8);
  assert.ok(close(MEAN_RENT, 8.65));
  assert.ok(close(total(errors(0, MEAN_RENT)), 0));
  assert.ok(close(total(errors(BEST.a, BEST.b)), 0));
  assert.ok(close(mse(BEST.a, BEST.b), 0.1575));
  // No line on the demo's grid (a by 0.01, b by 0.05) does better than the best one.
  for (let a = -10; a <= 40; a++) for (let b = 0; b <= 200; b++) assert.ok(mse(a / 100, b / 20) >= mse(BEST.a, BEST.b) - 1e-12);
});

test('every session has its question, three steps with a quick check, textbook links and a three-line summary', () => {
  assert.deepEqual(rent.sessions.map(s => s.n), [1, 2, 3, 4, 5]);
  for (const session of rent.sessions) {
    assert.ok(session.question.title && session.question.lead.length > 0, `session ${session.n}`);
    assert.equal(session.steps.length, 3, `session ${session.n}`);
    for (const step of session.steps) {
      assert.ok(step.heading && step.paragraphs.length > 0);
      if (step.demo) assert.ok(DEMOS.has(step.demo), step.demo);
      const { quick } = step;
      assert.ok(quick.q && quick.answer && quick.why);
      if (quick.choices) assert.equal(quick.choices.filter(c => c === quick.answer).length, 1, quick.q);
      else assert.ok(Number.isFinite(Number(quick.answer)), quick.q);
    }
    assert.equal(session.summary.length, 3);
    assert.ok(session.textbook.length > 0 && session.next);
  }
});

test('the textbook links lead to existing items', () => {
  for (const { href } of rent.sessions.flatMap(s => s.textbook)) {
    const [, book, unit, item] = href.split('/');
    if (book === 'math') assert.ok(MATH_CATALOG.find(u => u.id === unit)?.items.some(i => i.id === item), href);
    else assert.ok(book === 'ai-ds' && findAiDsItem(unit, item), href);
  }
});

test('the quick checks about the predictor give what the data gives', () => {
  const answer = (n, step) => rent.sessions[n - 1].steps[step].quick.answer;
  assert.equal(answer(1, 0), `${predict(BEST.a, BEST.b, 30)}万円`);
  assert.ok(close(Number(answer(1, 2)), predict(BEST.a, BEST.b, 40) - predict(BEST.a, BEST.b, 30)));
  assert.ok(close(Number(answer(2, 0)), predict(BEST.a, BEST.b, 25)));
  assert.ok(close(Number(answer(2, 2)), predict(0.25, 1, 40)));
  const room40 = ROOMS.find(r => r.area === 40);
  assert.ok(close(Number(answer(3, 0)), room40.rent - predict(BEST.a, BEST.b, 40), 1e-9));
  assert.ok(close(Number(answer(3, 1)), 0.4 - 0.2 - 0.5));
  assert.ok(close(Number(answer(3, 2)), (0.4 - 0.2 - 0.5) / 3));
  assert.equal(Number(answer(4, 1)), (1 + 9) / 2);
  assert.equal(answer(5, 0), String(BEST.a));
  assert.ok(close(Number(answer(5, 2)), predict(BEST.a, BEST.b, 28)));
});

test('every formula renders', () => {
  const texts = [];
  const walk = value => {
    if (typeof value === 'string') texts.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  walk(rent);
  for (const text of texts) {
    const parts = text.split('$');
    assert.equal(parts.length % 2, 1, `unbalanced $ in ${text}`);
    for (let i = 1; i < parts.length; i += 2) katex.renderToString(parts[i], { throwOnError: true, strict: 'ignore' });
  }
});
