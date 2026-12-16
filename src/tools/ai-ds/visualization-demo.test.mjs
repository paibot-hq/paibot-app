import assert from 'node:assert/strict';
import test from 'node:test';
import { AGES, CHART_KINDS, SCENES, SCENE_FIRST_ORDER, axisRatios, boxStats, histogram, maxStart } from './lesson-demos/data/visualization-math.ts';

test('axis-start: what a raised baseline does', () => {
  const r = axisRatios(52, 48, 46);
  assert.deepEqual([r.visible.toFixed(2), r.actual.toFixed(2), r.exaggeration.toFixed(2)], ['3.00', '1.08', '2.77']);
  assert.equal(axisRatios(48, 52, 46).visible.toFixed(2), '3.00', 'larger over smaller, whichever is A');
  assert.equal(axisRatios(52, 48, 0).exaggeration, 1);
  assert.equal(axisRatios(70, 60, 50).visible, 2, 'the lesson\'s check');
  assert.deepEqual(axisRatios(50, 50, 20), { visible: 1, actual: 1, exaggeration: 1, equal: true });
  assert.equal(maxStart(52, 48), 47);
  assert.equal(maxStart(2, 9), 1);
  assert.ok(Number.isFinite(axisRatios(2, 3, 5).visible), 'a baseline above the limit is held at it');
});

test('chart-picker: every scene has its answer drawn and a reason for each wrong chart', () => {
  assert.equal(SCENES.length, 6);
  assert.deepEqual(SCENES.map(s => s.answer), ['bar', 'line', 'pie', 'hist', 'scatter', 'box']);
  for (const scene of SCENES) {
    assert.ok(scene.charts[scene.answer].data, `${scene.text}: the answer is drawn`);
    for (const kind of CHART_KINDS) {
      const chart = scene.charts[kind];
      if (kind !== scene.answer) assert.ok(chart.why.length > 0, `${scene.text} / ${kind}: a reason`);
      if (chart.data?.type === 'pie') assert.ok(chart.data.values.length <= 5, 'a pie has five slices at most');
    }
  }
  // Shown in a fixed order that is not the buttons' order, and never the next button after the last answer.
  assert.deepEqual([...SCENE_FIRST_ORDER].sort((x, y) => x - y), [...Array(6).keys()]);
  const answers = SCENE_FIRST_ORDER.map(i => CHART_KINDS.indexOf(SCENES[i].answer));
  assert.ok(answers.every((a, k) => k === 0 || a !== answers[k - 1] + 1));
  // The overtime histogram is not one peak, so its reason does not say so.
  assert.ok(!SCENES[5].charts.hist.why.includes('山'));
  // The spec's examples of wrong charts that are still drawn, and one that is not.
  assert.ok(SCENES[0].charts.line.data && SCENES[1].charts.pie.data && SCENES[3].charts.box.data);
  assert.equal(SCENES[3].charts.scatter.data, null);
  assert.equal(AGES.length, 1000);
  const counts = histogram(AGES, 15, 5, 13);
  assert.equal(counts.reduce((s, x) => s + x, 0), 1000);
  // Two peaks (the 20s and the 50s) with a dip between them.
  assert.ok(counts[2] > counts[5] && counts[8] > counts[5]);
  const box = boxStats([1, 2, 3, 4, 100]);
  assert.deepEqual([box.q1, box.median, box.q3, box.high], [2, 3, 4, 4]);
  assert.deepEqual(box.outliers, [100]);
});
