import assert from 'node:assert/strict';
import test from 'node:test';
import { RIVAL, STAGES, START, clocksOf, milliseconds, mips, pipelined, schedule, verdict } from './lesson-demos/architecture/performance-math.ts';

test('performance: 4 GHz loses to 3 GHz, and more MIPS can lose too, with the lesson\'s numbers', () => {
  assert.ok(Math.abs(milliseconds(START) - 500) < 1e-9 && Math.abs(milliseconds(RIVAL) - 400) < 1e-9);
  assert.ok(START.clock > RIVAL.clock);
  assert.equal(mips(START), 2000);
  const busy = { clock: 5, cpi: 1.6, count: 16 };
  assert.ok(mips(busy) > mips(RIVAL) && milliseconds(busy) > milliseconds(RIVAL));
});

test('performance: the sentence under the race is true at every setting', () => {
  const seen = new Set();
  for (let clock = 2; clock <= 5; clock += 0.5) for (let c = 10; c <= 30; c += 2) for (let count = 6; count <= 16; count += 2) {
    const a = { clock, cpi: c / 10, count }, { won, text } = verdict(a), gap = milliseconds(a) - milliseconds(RIVAL);
    assert.equal(won, Math.abs(gap) < 0.5 ? 'draw' : gap < 0 ? 'a' : 'b');
    if (text.includes('クロックは A のほうが高い')) assert.ok(clock > RIVAL.clock);
    if (text.includes('クロックで負けていて') || text.includes('低さ')) assert.ok(clock < RIVAL.clock);
    if (text.includes('1命令にかかる')) assert.ok(a.cpi > RIVAL.cpi);
    if (text.includes('命令の数')) assert.ok(count > RIVAL.count);
    if (text.includes('MIPS')) assert.ok(mips(a) > mips(RIVAL));
    if (text.includes('全部同じ')) assert.deepEqual(a, RIVAL);
    seen.add(text.replace(/\d+ ミリ秒/, ''));
  }
  assert.ok(seen.size >= 8, [...seen].join(' / '));
});

test('performance: the ways of running four instructions', () => {
  assert.deepEqual(['single', 'pipeline', 'data', 'branch', 'wide'].map(way => clocksOf(schedule(way))), [16, 7, 9, 9, 5]);
  assert.equal(pipelined(4, 4), 7);
  assert.equal(pipelined(5, 4), 8);
  assert.equal(pipelined(100, 5), 104);
  assert.equal(pipelined(20, 5, 2), 14);
  for (const way of ['single', 'pipeline', 'data', 'branch', 'wide']) {
    const rows = schedule(way), useful = rows.filter(row => row.useful);
    assert.equal(useful.length, 4);
    for (const row of useful) {
      assert.deepEqual(row.slots.filter(slot => slot.kind === 'work').map(slot => slot.text), [...STAGES]);
      row.slots.forEach((slot, i) => assert.equal(slot.clock, row.slots[0].clock + i, 'an instruction is somewhere at every clock'));
    }
    // A stage holds as many instructions at a clock as there are pipelines.
    const seen = {};
    for (const { slots } of rows) for (const { clock, text, kind } of slots) if (kind !== 'wait') seen[`${clock} ${text}`] = (seen[`${clock} ${text}`] ?? 0) + 1;
    assert.equal(Math.max(...Object.values(seen)), way === 'wide' ? 2 : 1, way);
  }
  // Instruction 2 is decoded only after instruction 1 has written its answer.
  const [first, second] = schedule('data');
  assert.ok(second.slots.find(slot => slot.text === '解').clock > first.slots.at(-1).clock);
});
