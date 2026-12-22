import assert from 'node:assert/strict';
import test from 'node:test';
import { MARK_MEANING, TASKS, TRANSFORMS, VERDICTS, verdict } from './lesson-demos/arch/augmentation-math.ts';

const marks = task => TRANSFORMS.map(t => VERDICTS[task][t.key][0]).join('');

test('label-check: every pair has a verdict and one sentence', () => {
  for (const task of TASKS) for (const t of TRANSFORMS) {
    const [mark, texts] = VERDICTS[task.key][t.key], why = texts.ja;
    assert.ok(['○', '△', '×'].includes(mark));
    assert.ok(why.endsWith('。') && why.split('。').length === 2, `${task.key}/${t.key}: one sentence`);
  }
});

test('label-check: the spec\'s marks (flipH, flipV, rot180, rot10, bright, crop)', () => {
  assert.equal(marks('pets'), '○△△○○○');
  assert.equal(marks('digits'), '△××○○○');
  assert.equal(marks('signs'), '×××○○○', 'the lesson\'s check: a flipped no-right-turn sign is wrong');
});

const JA = /[\u3040-\u30ff]/, CJK = /[\u3040-\u30ff\u3400-\u9fff]/;

test('label-check: the English and Chinese texts', () => {
  for (const task of TASKS) for (const t of TRANSFORMS) {
    assert.deepEqual(verdict(task.key, t.key), [VERDICTS[task.key][t.key][0], VERDICTS[task.key][t.key][1].ja], 'ja by default');
    const [mEn, en] = verdict(task.key, t.key, 'en'), [mZh, zh] = verdict(task.key, t.key, 'zh');
    assert.equal(mEn, VERDICTS[task.key][t.key][0]);
    assert.equal(mZh, mEn);
    assert.ok(!CJK.test(en) && en.endsWith('.'), `${task.key}/${t.key} en`);
    assert.ok(!JA.test(zh) && zh.endsWith('。'), `${task.key}/${t.key} zh`);
    for (const lang of ['en', 'zh']) for (const label of [task.label[lang], t.label[lang]]) assert.ok(!JA.test(label) && (lang === 'zh' || !CJK.test(label)), label);
  }
  for (const lang of ['en', 'zh']) for (const text of Object.values(MARK_MEANING[lang])) assert.ok(!JA.test(text) && (lang === 'zh' || !CJK.test(text)), text);
  assert.match(verdict('digits', 'rot180', 'en')[1], /6.*9/, 'the numbers kept');
  assert.match(verdict('digits', 'rot180', 'zh')[1], /6.*9/);
});
