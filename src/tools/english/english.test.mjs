import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { ENGLISH_STEPS } from './catalog.ts';
import { contentProblems } from './check.ts';
import { fillBlank, isRightOrder, markedParts, plain, shuffledTokens } from './text.ts';

const dir = new URL('./data/', import.meta.url);
const items = ENGLISH_STEPS.flatMap(step => step.items.map(item => ({ step: step.id, item, file: new URL(`${step.id}/${item.id}.json`, dir) })));
const written = items.filter(entry => existsSync(entry.file)).map(entry => ({ ...entry, content: JSON.parse(readFileSync(entry.file, 'utf8')) }));

test('ids are unique within a step, and every data file belongs to an item of the catalog', () => {
  for (const step of ENGLISH_STEPS) assert.equal(new Set(step.items.map(item => item.id)).size, step.items.length, step.id);
  const known = new Set(items.map(entry => `${entry.step}/${entry.item.id}.json`));
  for (const step of readdirSync(dir)) for (const file of readdirSync(new URL(`${step}/`, dir))) assert.ok(known.has(`${step}/${file}`), `${step}/${file}`);
});

for (const { step, item, content } of written) {
  test(`${step}/${item.id}: the lesson, the drill and the quiz are whole`, () => assert.deepEqual(contentProblems(content, item.kind), []));
}

test('the pages never name a test whose name is a registered trademark', () => {
  for (const { step, item, content } of written) assert.doesNotMatch(JSON.stringify(content), /英検|EIKEN|TOEIC|TOEFL/i, `${step}/${item.id}`);
  assert.doesNotMatch(JSON.stringify(ENGLISH_STEPS), /英検|EIKEN|TOEIC|TOEFL/i);
});

test('marked text, blanks and word order', () => {
  assert.deepEqual(markedParts('I [am] Ken.'), [{ text: 'I ', marked: false }, { text: 'am', marked: true }, { text: ' Ken.', marked: false }]);
  assert.equal(plain('I [am] Ken.'), 'I am Ken.');
  assert.equal(fillBlank('She ___ it.', 'likes'), 'She likes it.');
  assert.ok(isRightOrder(['My dog', 'is', 'big'], ['My dog is big']));
  const tokens = ['My dog', 'is', 'very', 'big'];
  const shown = shuffledTokens(tokens, ['My dog is very big']);
  assert.deepEqual([...shown].sort(), [...tokens].sort());
  assert.ok(!isRightOrder(shown, ['My dog is very big']));
});
