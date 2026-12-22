import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { workshopIndex } from '../../../scripts/workshop-index.mjs';
import { MATH_CATALOG } from '../../lib/math-catalog.ts';
import { findAiDsItem } from '../ai-ds/catalog.ts';
import { allWorkshops } from './checks.mjs';

const workshops = allWorkshops();
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');

test('index.json is up to date (node scripts/workshop-index.mjs)', () => {
  assert.deepEqual(JSON.parse(read('./index.json')), workshopIndex());
  assert.deepEqual(workshops.map(w => w.number), workshops.map((_, i) => i + 1));
});

for (const workshop of workshops) {
  test(`${workshop.id}: every session has its question, three steps with a quick check, textbook links and a three-line summary`, () => {
    assert.ok(workshop.title && workshop.tagline && workshop.goal && workshop.ai && workshop.math.length > 0);
    assert.deepEqual(workshop.sessions.map(s => s.n), [1, 2, 3, 4, 5]);
    for (const session of workshop.sessions) {
      const name = `${workshop.id}/${session.n}`;
      assert.ok(session.title && session.question.title && session.question.lead.length > 0, name);
      assert.equal(session.steps.length, 3, name);
      assert.ok(session.steps.some(step => step.demo), `${name}: something to move`);
      for (const { heading, paragraphs, predict, demo, quick } of session.steps) {
        assert.ok(heading && paragraphs.length > 0, name);
        if (predict) assert.ok(demo, `${name}: a guess comes before a demo`);
        assert.ok(quick.q && quick.answer && quick.why, name);
        if (quick.choices) {
          assert.equal(quick.choices.filter(c => c === quick.answer).length, 1, quick.q);
          assert.equal(new Set(quick.choices).size, quick.choices.length, quick.q);
        } else assert.ok(Number.isFinite(Number(quick.answer)), quick.q);
      }
      assert.equal(session.summary.length, 3, name);
      assert.ok(session.textbook.length > 0 && session.next, name);
    }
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
}
