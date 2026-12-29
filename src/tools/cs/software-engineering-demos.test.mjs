import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PARTS, HOLES, STATES, EVENTS, affected, outcome } from './lesson-demos/software-engineering/design-math.ts';
import { FEATURES, LOSS, MOST, WORK as PERSON_MONTHS, count, factor, pairs, plain, real, total } from './lesson-demos/software-engineering/estimation-math.ts';
import { BASE, CHANGES, CULPRITS, MINE, START, YOURS, merge, middle, suspects, tryVersion } from './lesson-demos/software-engineering/maintenance-math.ts';
import { VELOCITY, WORK, months, points, rework, showings, sprints } from './lesson-demos/software-engineering/processes-math.ts';
import { AGES, CHARGE, EDGES, STATEMENTS, TESTS, TYPICAL, coverage, failures, fee, feeProgram, rightFee, runCharge, wrongLine } from './lesson-demos/software-engineering/testing-math.ts';

const lesson = item => JSON.parse(readFileSync(new URL(`./lessons/software-engineering/${item}.json`, import.meta.url), 'utf8'));

test('processes: the work done again is what the lesson says, and the months add up', () => {
  assert.deepEqual([12, 3, 1].map(every => rework(every, 4)), [9, 3, 1]);
  assert.equal(rework(2, 7), 2);
  for (const every of [12, 6, 3, 1]) {
    assert.equal(rework(every, null), 0);
    assert.equal(months(every, null).filter(cell => cell.shown).length, showings(every));
    let sum = 0;
    for (let changed = 1; changed <= WORK; changed++) {
      const cells = months(every, changed), of = kind => cells.filter(cell => cell.kind === kind).length;
      assert.equal(cells.length, WORK + rework(every, changed));
      assert.equal(of('waste'), of('redo'));
      sum += rework(every, changed);
    }
    assert.equal(sum / WORK, (every + 1) / 2, 'the mean of the last section');
  }
});

test('processes: a wish pushed into the sprint keeps it from its goal', () => {
  const [wait, push] = [false, true].map(sprints);
  assert.equal(wait.length, push.length);
  const review = states => states.find(state => state.event === 'スプリント1：レビュー').done.map(item => item.name);
  assert.ok(review(wait).includes('1品注文する'));
  assert.ok(!review(push).includes('1品注文する'));
  for (const states of [wait, push]) {
    for (const state of states.filter(({ event }) => event.endsWith('計画'))) assert.ok(points(state.sprint) <= VELOCITY);
    const all = state => [...state.product, ...state.sprint, ...state.done].map(item => item.name);
    for (const state of states) assert.equal(new Set(all(state)).size, all(state).length, 'nothing is in two lists');
  }
  assert.equal(points(wait.at(-1).done), 16);
});

test('design: four holes, and every event has an answer in every state', () => {
  assert.equal(HOLES.length, 4);
  for (const state of STATES) for (const event of EVENTS) assert.ok(outcome(state, event).say);
  let state = 'shelf';
  for (const event of ['borrow', 'reserve', 'return', 'borrow', 'return']) { const next = outcome(state, event); assert.equal(next.kind, 'move'); state = next.to; }
  assert.equal(state, 'shelf');
});

test('design: how far a change reaches', () => {
  const reach = (link, trouble) => affected(link, trouble).filter(Boolean).length;
  assert.deepEqual(['common', 'stamp', 'data'].map(link => reach(link, 'birth')), [4, 4, 1]);
  assert.deepEqual(['common', 'stamp', 'data'].map(link => reach(link, 'points')), [4, 1, 1]);
  assert.equal(affected('data', 'birth')[0], false, 'the delivery charge does not read the year of birth');
  assert.equal(PARTS.length, 4);
});

test('testing: what each choice of ages finds', () => {
  for (const [version, typical, edges] of [['A', true, true], ['B', false, true], ['C', false, true], ['D', false, false]]) {
    assert.equal(failures(version, TYPICAL).length > 0, typical, `${version} by one of each class`);
    assert.equal(failures(version, EDGES).length > 0, edges, `${version} at the edges`);
    assert.equal(failures(version, AGES).length > 0, wrongLine(version) !== null);
  }
  assert.ok(AGES.every(age => fee('D', age) === rightFee(age)));
  assert.equal(new Set(['A', 'B', 'C', 'D'].map(feeProgram)).size, 4);
});

test('testing: the coverage of the delivery charge, as the lesson counts it', () => {
  const shown = lesson('testing').steps[2].blocks[0].code;
  assert.equal(shown, CHARGE, 'the demo runs the program of the lesson');
  const at = chosen => { const { statement, decision, failed } = coverage(chosen); return [statement, decision, failed.length]; };
  assert.deepEqual(at([0]), [100, 50, 0]);
  assert.deepEqual(at([1]), [80, 50, 0]);
  assert.deepEqual(at([0, 3]), [100, 100, 1]);
  assert.deepEqual(at([1, 2]), [100, 100, 0], 'full decision coverage that misses the mistake');
  assert.deepEqual(TESTS.map(t => runCharge(t).result), [0, 500, 0, null]);
  assert.ok(TESTS.every(t => runCharge(t).lines.every(line => STATEMENTS.includes(line))));
});

test('maintenance: a merge takes either side\'s change and stops only at different ones', () => {
  for (let k = 0; k < 4 ** BASE.length; k++) {
    const mine = BASE.map((_, at) => (k >> (2 * at) & 1) === 1), yours = BASE.map((_, at) => (k >> (2 * at + 1) & 1) === 1);
    merge(mine, yours).forEach(({ text, from }, at) => {
      const both = mine[at] && yours[at], same = MINE[at] === YOURS[at];
      assert.equal(from, both ? (same ? 'both' : 'conflict') : mine[at] ? 'mine' : yours[at] ? 'yours' : 'base');
      assert.equal(text, both && !same ? null : mine[at] ? MINE[at] : yours[at] ? YOURS[at] : BASE[at]);
    });
  }
});

test('maintenance: the middle finds any culprit in four tries', () => {
  for (let culprit = 1; culprit <= CHANGES; culprit++) {
    let search = START;
    while (suspects(search) > 1) search = tryVersion(search, middle(search), culprit);
    assert.equal(search.bad, culprit);
    assert.equal(search.tried.length, 4);
  }
  assert.equal(tryVersion({ good: 8, bad: 16, tried: [8] }, 3, 11).tried.length, 1, 'a version already known is not tried');
  assert.ok(CULPRITS.every(culprit => culprit <= CHANGES));
});

test('estimation: people, lines and months', () => {
  assert.deepEqual([4, 5, 10, 16].map(pairs), [6, 10, 45, 120]);
  assert.equal(plain(4), 6);
  const all = Array.from({ length: MOST - 1 }, (_, k) => real(k + 2)), best = Math.min(...all);
  assert.ok(Math.abs(real(10) - best) < 1e-9 && Math.abs(real(11) - best) < 1e-9, 'ten or eleven people are the fastest');
  assert.equal(best.toFixed(2), '4.36');
  assert.ok(Math.abs((1 + LOSS) / (2 * LOSS) - 10.5) < 1e-9);
  assert.equal(PERSON_MONTHS, 24);
});

test('estimation: the points of the account app', () => {
  assert.equal(total(count([])), 0);
  assert.equal(total(count([0, 1])), 19);
  assert.equal(total(count(FEATURES.map((_, k) => k))), 48);
  assert.deepEqual([0, 35, 45, 70].map(n => factor(n).toFixed(2)), ['0.65', '1.00', '1.10', '1.35']);
});
