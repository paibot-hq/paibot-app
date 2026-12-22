import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PARTS, SOURCES, compile, lineText, link } from './lesson-demos/programming/translation-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/programming/translation.json', import.meta.url), 'utf8'));

// Runs the instructions, with a given.
function run(lines, a) {
  const at = { a }, value = text => /^\d+$/.test(text) ? Number(text) : at[text];
  for (const { to, a: x, op, b } of lines) at[to] = op === '+' ? value(x) + value(b) : op === '*' ? value(x) * value(b) : value(x);
  return at.x;
}

test('translation: every line that can be read gives the same answer at each step after the instructions are out', () => {
  for (const source of SOURCES.slice(0, 3)) {
    const { states, before, after, tree } = compile(source);
    assert.ok(tree);
    assert.ok(after < before);
    for (const a of [0, 1, 7]) {
      const want = new Function('a', `let x; ${source}; return x;`)(a);
      for (const state of states.filter(s => s.stage === 'optimize')) assert.equal(run(state.lines, a), want, `${source}: ${state.lines.map(lineText)}`);
    }
  }
  assert.deepEqual(compile(SOURCES[0]).states.at(-1).lines.map(lineText), ['x ← 14'], 'the hook: nothing left to work out');
  assert.equal(compile(SOURCES[0]).states.filter(s => s.stage === 'lex').at(-1).tokens.length, 7, 'the seven tokens of the lesson');
});

test('translation: the broken lines stop in the phase the demo says', () => {
  const [syntax, letters] = SOURCES.slice(3).map(source => compile(source).states.at(-1));
  assert.deepEqual([syntax.stage, syntax.error, syntax.tokens[syntax.now].text], ['tree', true, '*']);
  assert.deepEqual([letters.stage, letters.error, letters.tokens.length], ['lex', true, 5]);
});

test('translation: the linker fills every address, or says what is missing or there twice', () => {
  const whole = link([0, 1, 2, 3]);
  assert.equal(whole.result, 'ok');
  assert.equal(whole.size, 280);
  assert.deepEqual(whole.placed[0].calls, [{ name: 'total', at: 100 }, { name: 'show', at: 200 }]);
  assert.deepEqual(link([0, 1]).missing, ['show', 'tax']);
  assert.deepEqual(link([1, 2]).missing, ['main']);
  assert.deepEqual(link([0, 1, 2, 3, 4]).twice, ['tax']);
  assert.equal(link([]).result, 'empty');
  // Another order, other addresses, the same whole.
  const other = link([3, 2, 1, 0]);
  assert.equal(other.result, 'ok');
  for (const { calls } of other.placed) for (const { name, at } of calls) assert.equal(other.placed.find(one => one.from === at).part.defines, name);
  assert.equal(PARTS.filter(part => part.defines === 'tax').length, 2);
});

test('translation: the lesson uses both demos', () => {
  assert.deepEqual(lesson.steps.map(step => step.demo?.id).filter(Boolean), ['programming/translation:phases', 'programming/translation:link']);
});
