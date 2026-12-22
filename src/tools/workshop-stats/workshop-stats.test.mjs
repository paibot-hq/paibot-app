import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import katex from 'katex';
import { statsIndex } from '../../../scripts/workshop-stats-index.mjs';
import { MATH_CATALOG } from '../../lib/math-catalog.ts';
import { judgeAnswer } from '../../lib/practice-answer.ts';
import { findAiDsItem } from '../ai-ds/catalog.ts';
import { readStats } from './checks.mjs';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const workshops = readdirSync(new URL('./data/', import.meta.url)).map(name => readStats(name.slice(0, -5))).sort((a, b) => a.number - b.number);

test('index.json is up to date (node scripts/workshop-stats-index.mjs)', () => {
  assert.deepEqual(JSON.parse(read('./index.json')), statsIndex());
  assert.deepEqual(workshops.map(w => w.number), [1, 2, 3, 4, 5, 6]);
});

for (const workshop of workshops) {
  test(`${workshop.id}: every session has its question, three steps with a quick check, textbook links and a three-line summary`, () => {
    assert.ok(workshop.title && workshop.tagline && workshop.goal && workshop.makes && workshop.learns.length > 0);
    assert.deepEqual(workshop.sessions.map(s => s.n), [1, 2, 3, 4, 5]);
    for (const session of workshop.sessions) {
      const name = `${workshop.id}/${session.n}`;
      assert.ok(session.title && session.question.title && session.question.lead.length > 0, name);
      assert.equal(session.steps.length, 3, name);
      for (const { heading, paragraphs, predict, demo, quick } of session.steps) {
        assert.ok(heading && paragraphs.length > 0, name);
        assert.equal(!!predict, !!demo, `${name}: a demo has a guess before it`);
        assert.ok(quick.q && quick.answer && quick.why, name);
        if (quick.choices) {
          assert.equal(quick.choices.filter(c => c === quick.answer).length, 1, quick.q);
          assert.equal(new Set(quick.choices).size, quick.choices.length, quick.q);
        } else assert.equal(judgeAnswer(quick.answer, quick.answer), 'right', quick.q);
      }
      assert.equal(session.summary.length, 3, name);
      assert.ok(session.textbook.length > 0 && session.next, name);
      for (const { label, href } of session.sources ?? []) assert.ok(label && href.startsWith('https://'), name);
    }
    // Choices are shown as written, so the right one must not keep to one place.
    const places = workshop.sessions.flatMap(s => s.steps.map(({ quick }) => quick.choices?.indexOf(quick.answer) ?? -1)).filter(at => at >= 0);
    assert.equal(new Set(places).size, 4, `${workshop.id}: the answers sit in ${[...new Set(places)]}`);
  });

  test(`${workshop.id}: its lab has the demos the steps name, and no other`, () => {
    const block = /export const lab: WorkshopLab = \{\s*demos: \{([^}]*)\}/.exec(read(`./labs/${workshop.id}.tsx`));
    assert.ok(block, 'exports `lab`');
    const names = [...block[1].matchAll(/([\w-]+):/g)].map(match => match[1]);
    assert.deepEqual([...new Set(workshop.sessions.flatMap(s => s.steps.map(step => step.demo).filter(Boolean)))].sort(), names.sort());
  });

  test(`${workshop.id}: the textbook links lead to existing items`, () => {
    for (const { href } of workshop.sessions.flatMap(s => s.textbook)) {
      const [, book, unit, item] = href.split('/');
      if (book === 'math') assert.ok(MATH_CATALOG.find(u => u.id === unit)?.items.some(i => i.id === item), href);
      else assert.ok(book === 'ai-ds' && findAiDsItem(unit, item), href);
    }
  });

  test(`${workshop.id}: every formula renders`, () => {
    const walk = value => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(walk) : []);
    for (const text of walk(workshop)) {
      const parts = text.split('$');
      assert.equal(parts.length % 2, 1, `unbalanced $ in ${text}`);
      for (let i = 1; i < parts.length; i += 2) katex.renderToString(parts[i], { throwOnError: true, strict: 'ignore' });
    }
  });
}
