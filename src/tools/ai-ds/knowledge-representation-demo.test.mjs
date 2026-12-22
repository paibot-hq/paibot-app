import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BASE_FACTS, INITIAL_FACTS, ISA, NET_NODES, OWN_PROPS, RULES, backward, backwardStepText, derivedIsa, forwardTrace, goalView, inherit, termText,
} from './lesson-demos/history/knowledge-representation-math.ts';

const end = states => states[states.length - 1];

test('inference-chain: forward from the first facts', () => {
  const t = forwardTrace(INITIAL_FACTS);
  const s = end(t);
  assert.equal(s.checks, 8, 'two passes of four rules');
  assert.deepEqual(s.added, ['鳥である', 'ペンギンである']);
  assert.ok(s.done);
  assert.ok(t[1].last.added && t[2].last.added, 'R1 and R2 fire in the first pass');
  assert.equal(t[5].round, 2);
  assert.equal(t[5].last.holds, true, 'R1 still holds in the second pass, but adds nothing');
  assert.equal(t[5].last.added, false);
});

test('inference-chain: forward with no facts, and with a zebra', () => {
  const none = end(forwardTrace([]));
  assert.equal(none.checks, 4);
  assert.deepEqual(none.added, []);
  const zebra = end(forwardTrace(['毛がある', '縞模様がある', 'ひづめがある']));
  assert.deepEqual(zebra.added, ['哺乳類である', 'シマウマである']);
  assert.equal(zebra.checks, 8);
});

test('inference-chain: backward', () => {
  const penguin = backward('ペンギンである', INITIAL_FACTS);
  assert.equal(penguin.tree.status, 'ok');
  assert.deepEqual(penguin.used.map(i => RULES[i].id), ['R2', 'R1']);
  assert.equal(penguin.steps, 5);
  assert.equal(goalView(penguin.tree, 0), 'pending');
  assert.equal(goalView(penguin.tree, 1), 'checking');
  assert.equal(goalView(penguin.tree, 5), 'ok');
  const zebra = backward('シマウマである', INITIAL_FACTS);
  assert.equal(zebra.tree.status, 'fail');
  assert.deepEqual(zebra.used.map(i => RULES[i].id), ['R4', 'R3']);
  assert.deepEqual(zebra.tree.children.map(c => c.status), ['fail', 'skip', 'skip']);
  const nothing = backward('ペンギンである', []);
  assert.equal(nothing.tree.status, 'fail');
});

test('semantic-net: inheritance and the exception', () => {
  const canary = inherit('カナリア', false).map(p => `${p.prop}/${p.from}`);
  assert.deepEqual(canary, ['黄色い/カナリア', '翼を持つ/鳥', '飛べる/鳥', '呼吸する/動物']);
  const plain = inherit('ペンギン', false);
  assert.ok(plain.find(p => p.prop === '飛べる').wrong);
  const fixed = inherit('ペンギン', true);
  assert.equal(fixed[0].prop, '飛べない');
  assert.ok(fixed.find(p => p.prop === '飛べる').overridden);
  assert.ok(!inherit('カナリア', true).some(p => p.overridden), 'the exception is only ペンギン\'s');
  assert.ok(derivedIsa().some(([a, b]) => a === 'カナリア' && b === '動物'));
  assert.ok(derivedIsa().some(([a, b]) => a === '柴犬' && b === '動物'));
  assert.ok(!derivedIsa().some(([a, b]) => a === 'カナリア' && b === '鳥'), 'a direct link is not derived');
});

test('inference-chain: what each backward step says', () => {
  const r = backward('ペンギンである', INITIAL_FACTS);
  assert.equal(backwardStepText(r, 1), '1 手目：「ペンギンである」を R2 でさかのぼり、条件3つをサブゴールにしました。');
  assert.equal(backwardStepText(r, 3), '3 手目：「羽毛がある」は事実にあります（成り立つ）。これで「鳥である」も成り立ちます。');
  assert.equal(backwardStepText(r, 4), '4 手目：「泳ぐ」は事実にあります（成り立つ）。');
  const no = backward('ペンギンである', ['羽毛がある', '飛べない']);
  assert.equal(backwardStepText(no, 4), '4 手目：「泳ぐ」は事実にありません（不成立）。「ペンギンである」は成り立たないので、残りの条件は確かめません。');
  const z = backward('シマウマである', ['毛がある', '縞模様がある']);
  assert.equal(backwardStepText(z, 5), '5 手目：「ひづめがある」は事実にありません（不成立）。「シマウマである」は成り立ちません。');
  // every step has its sentence
  for (const g of ['ペンギンである', 'シマウマである']) for (const on of [INITIAL_FACTS, [], ['毛がある', '縞模様がある', 'ひづめがある']]) {
    const b = backward(g, on);
    for (let t = 1; t <= b.steps; t++) assert.match(backwardStepText(b, t), new RegExp(`^${t} 手目：`));
  }
});

const JA = /[\u3040-\u30ff]/, CJK = /[\u3040-\u30ff\u3400-\u9fff]/;

test('inference-chain and semantic-net: en and zh words', () => {
  const words = [...BASE_FACTS, ...RULES.map(r => r.then), ...NET_NODES, ...Object.values(OWN_PROPS).flat(), '飛べない'];
  for (const w of words) {
    assert.equal(termText(w), w, 'ja: the word itself');
    assert.doesNotMatch(termText(w, 'en'), CJK, w);
    assert.doesNotMatch(termText(w, 'zh'), JA, w);
  }
  assert.equal(termText('ペンギン', 'en'), 'penguin');
  const r = backward('ペンギンである', INITIAL_FACTS);
  assert.equal(backwardStepText(r, 1, RULES, 'en'), 'Step 1: worked back from "is a penguin" with R2 and made its 3 conditions subgoals.');
  assert.equal(backwardStepText(r, 3, RULES, 'en'), 'Step 3: "has feathers" is among the facts (holds). So "is a bird" holds too.');
  assert.equal(backwardStepText(r, 3, RULES, 'zh'), '第 3 步：“有羽毛”在事实中（成立）。这样“是鸟”也成立了。');
  const no = backward('ペンギンである', ['羽毛がある', '飛べない']);
  assert.equal(backwardStepText(no, 4, RULES, 'en'), 'Step 4: "swims" is not among the facts (fails). "is a penguin" doesn\'t hold, so the remaining conditions aren\'t checked.');
  for (const g of ['ペンギンである', 'シマウマである']) for (const on of [INITIAL_FACTS, [], ['毛がある', '縞模様がある', 'ひづめがある']]) {
    const b = backward(g, on);
    for (let t = 1; t <= b.steps; t++) {
      const en = backwardStepText(b, t, RULES, 'en'), zh = backwardStepText(b, t, RULES, 'zh');
      assert.match(en, new RegExp(`^Step ${t}: `));
      assert.match(zh, new RegExp(`^第 ${t} 步：`));
      assert.doesNotMatch(en, CJK);
      assert.doesNotMatch(zh, JA);
    }
  }
  assert.ok(Object.keys(ISA).every(n => !JA.test(termText(n, 'zh'))));
});
