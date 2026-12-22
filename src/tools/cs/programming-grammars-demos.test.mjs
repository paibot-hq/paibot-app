import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { AS_REGEX, GOALS, KEYS, NEXT, RULES, SAMPLES, START, canReach, leftmost, replaceLeftmost, ride, showForm, walk } from './lesson-demos/programming/grammars-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/programming/grammars.json', import.meta.url), 'utf8'));

// Every form up to `longest` symbols, by trying every rule on the leftmost variable.
function made(from, longest) {
  const done = new Set(), seen = new Set(), todo = [from];
  while (todo.length) {
    const form = todo.pop(), key = showForm(form);
    if (seen.has(key) || form.length > longest) continue;
    seen.add(key);
    const at = leftmost(form);
    if (at < 0) done.add(key);
    else for (const rule of RULES.filter(r => r.from === form[at].variable)) todo.push(replaceLeftmost(form, rule));
  }
  return done;
}

test('grammars: "cannot be reached" is said exactly when no rules lead to the goal', () => {
  assert.deepEqual([...GOALS].filter(goal => !canReach(START, goal)), ['1a'], 'only 1a cannot be made');
  const first = RULES.filter(r => r.from === '名前').map(rule => replaceLeftmost(START, rule));
  const second = first.flatMap(form => RULES.filter(r => r.from === form[leftmost(form)].variable).map(rule => replaceLeftmost(form, rule)));
  for (const form of [START, ...first, ...second]) {
    const words = made(form, 3);
    for (const goal of GOALS) assert.equal(canReach(form, goal), words.has(goal), `${showForm(form)} to ${goal}`);
  }
});

test('grammars: the diagram and the regular expression take the same strings', () => {
  const regex = new RegExp(`^(?:${AS_REGEX})$`);
  let layer = [''];
  for (let length = 0; length <= 5; length++) {
    for (const text of layer) assert.equal(ride(text).atExit, regex.test(text), JSON.stringify(text));
    layer = layer.flatMap(text => KEYS.map(key => text + key));
  }
  assert.deepEqual(SAMPLES.filter(text => ride(text).atExit), ['-3.14']);
  for (const place of Object.keys(NEXT)) {
    assert.deepEqual(new Set(KEYS.map(key => walk(place, key)?.box).filter(Boolean)), new Set(NEXT[place]), `${place}: the lit boxes are the ones a key leads to`);
  }
});

test('grammars: the lesson uses both demos and writes the diagram as the demo does', () => {
  assert.deepEqual(lesson.steps.map(step => step.demo?.id).filter(Boolean), ['programming/grammars:derive', 'programming/grammars:track']);
  assert.ok(JSON.stringify(lesson.steps).includes(AS_REGEX));
});
