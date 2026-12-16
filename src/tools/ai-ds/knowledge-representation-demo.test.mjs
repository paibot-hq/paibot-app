import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INITIAL_FACTS, RULES, backward, derivedIsa, forwardTrace, goalView, inherit,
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
