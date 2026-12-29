import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { COLUMNS, NEW_FEE, ROWS, anomaly, contradiction, settledBy } from './lesson-demos/databases/normalization-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/databases/normalization.json', import.meta.url), 'utf8'));
const at = name => COLUMNS.indexOf(name);

test('normalization: the split tables join back to the one sheet', () => {
  const [plans, members, views] = anomaly('split', 'price')[0].sheets.map(sheet => sheet.rows);
  const joined = views.map(([member, video, stars]) => {
    const plan = members.find(row => row[0] === member)[1];
    return [member, video, stars, plan, plans.find(row => row[0] === plan)[1]];
  });
  assert.deepEqual(joined, ROWS);
});

test('normalization: each change needs one place when split, and goes wrong on one sheet', () => {
  for (const change of ['price', 'delete', 'join']) {
    const split = anomaly('split', change);
    assert.equal(split.length, 2);
    assert.equal(split.at(-1).tone, 'ok');
    assert.ok(anomaly('one', change).some(state => state.tone === 'warn'));
  }
  const price = anomaly('one', 'price');
  const standard = ROWS.filter(row => row[3] === '標準').length;
  assert.equal(price.length, standard + 1);
  for (const [n, state] of price.entries()) {
    const fees = new Set(state.sheets[0].rows.filter(row => row[3] === '標準').map(row => row[4]));
    assert.equal(fees.size, n > 0 && n < standard ? 2 : 1, 'two fees for one plan until every row is changed');
  }
  assert.deepEqual([...new Set(price.at(-1).sheets[0].rows.filter(row => row[3] === '標準').map(row => row[4]))], [NEW_FEE]);
  assert.ok(!anomaly('one', 'delete').at(-1).sheets[0].rows.some(row => row[0] === 'M3'));
  assert.ok(anomaly('split', 'delete').at(-1).sheets[1].rows.some(row => row[0] === 'M3' && row[1] === '上位'));
});

test('normalization: the rows agree with the rules, and with what the lesson says of them', () => {
  for (let mask = 1; mask < 2 ** COLUMNS.length; mask++) {
    const left = COLUMNS.map((_, c) => c).filter(c => mask & 1 << c);
    for (const right of settledBy(left)) assert.equal(contradiction(left, right), null);
    // Only the member and the video together settle everything (and what contains them).
    assert.equal(settledBy(left).length === COLUMNS.length, left.includes(at('会員番号')) && left.includes(at('動画番号')));
  }
  assert.ok(contradiction([at('会員番号')], at('評価')), 'a member does not settle the stars');
  // The lesson: no two rows contradict fee → plan, but nothing promises it.
  assert.equal(contradiction([at('月額')], at('プラン')), null);
  assert.ok(!settledBy([at('月額')]).includes(at('プラン')));
  assert.match(lesson.steps[2].paragraphs[2], /「月額 → プラン」.*この5行では食い違いません/);
  assert.match(lesson.formal[2].formulas[0], /会員番号.*プラン.*月額/);
  assert.deepEqual(settledBy([at('会員番号')]).map(c => COLUMNS[c]), ['会員番号', 'プラン', '月額']);
});
