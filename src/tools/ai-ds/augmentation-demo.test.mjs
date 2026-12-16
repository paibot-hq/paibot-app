import assert from 'node:assert/strict';
import test from 'node:test';
import { TASKS, TRANSFORMS, VERDICTS } from './lesson-demos/arch/augmentation-math.ts';

const marks = task => TRANSFORMS.map(t => VERDICTS[task][t.key][0]).join('');

test('label-check: every pair has a verdict and one sentence', () => {
  for (const task of TASKS) for (const t of TRANSFORMS) {
    const [mark, why] = VERDICTS[task.key][t.key];
    assert.ok(['○', '△', '×'].includes(mark));
    assert.ok(why.endsWith('。') && why.split('。').length === 2, `${task.key}/${t.key}: one sentence`);
  }
});

test('label-check: the spec\'s marks (flipH, flipV, rot180, rot10, bright, crop)', () => {
  assert.equal(marks('pets'), '○△△○○○');
  assert.equal(marks('digits'), '△××○○○');
  assert.equal(marks('signs'), '×××○○○', 'the lesson\'s check: a flipped no-right-turn sign is wrong');
});
