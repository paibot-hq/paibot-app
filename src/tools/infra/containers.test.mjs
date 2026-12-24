import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import katex from 'katex';
import { CONTAINERS_AREAS, CONTAINERS_CATALOG, findContainersItem } from './containers/catalog.ts';
import { isUnpublishedInfraPath } from './linux/catalog.ts';

// The containers book's names, lessons, labs and problems as the pages use them. Wording is checked by scripts/verify_infra.py, and
// what the commands do by scripts/infra/verify.mjs --book containers.
const read = path => { const url = new URL(path, import.meta.url); return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null; };
const messages = Object.fromEntries(['ja', 'en', 'zh'].map(locale => [locale, read(`../../../messages/${locale}.json`).App.infraContainers]));
const items = CONTAINERS_CATALOG.flatMap(unit => unit.items.map(item => ({ unit: unit.id, item, key: `${unit.id}/${item.id}` })));
const banks = Object.fromEntries(readdirSync(new URL('./containers/data/', import.meta.url)).map(name => [name.slice(0, -5), read(`./containers/data/${name}`).problems]));

test('every unit and item has a unique id, an exam and its names in all three languages', () => {
  assert.equal(new Set(items.map(entry => entry.key)).size, items.length);
  for (const { unit, item, key } of items) {
    assert.ok(item.exams.length > 0 && item.exams.every(exam => CONTAINERS_AREAS.includes(exam)), `${key}: exams`);
    for (const [locale, m] of Object.entries(messages)) assert.ok(m.units[unit]?.title && m.units[unit].items[item.id]?.title && m.units[unit].items[item.id]?.topics, `${locale}: ${key}`);
  }
  for (const [locale, m] of Object.entries(messages)) {
    assert.deepEqual(Object.entries(m.units).flatMap(([unit, { items: names }]) => Object.keys(names).map(item => `${unit}/${item}`)).sort(), items.map(entry => entry.key).sort(), `${locale}: no extra items`);
  }
});

// The book is being written: an item is all there or not at all, and the pages show the rest as not ready.
const ready = items.filter(({ unit, item }) => banks[unit].some(p => p.item === item.id));
test('an item that is there has five problems, a reviewed lesson, its labs and its names translated', () => {
  assert.deepEqual(Object.keys(banks).sort(), CONTAINERS_CATALOG.map(unit => unit.id).sort());
  assert.ok(ready.length >= 3);
  for (const { key } of items) if (!ready.some(entry => entry.key === key)) for (const part of ['lessons', 'labs']) assert.ok(!existsSync(new URL(`./containers/${part}/${key}.json`, import.meta.url)), `${key}: ${part} without problems`);
  for (const [unit, problems] of Object.entries(banks)) {
    assert.equal(new Set(problems.map(p => p.id)).size, problems.length, `${unit}: duplicate ids`);
    for (const p of problems) {
      assert.ok(findContainersItem(unit, p.item)?.sets.some(set => set.id === p.setId), `${p.id}: no set ${p.item}/${p.setId}`);
      assert.ok(p.published, `${p.id}: only reviewed problems are kept`);
      assert.match(p.reviewedAt ?? '', /^\d{4}-\d{2}-\d{2}$/, p.id);
    }
  }
  for (const { unit, item, key } of ready) {
    const mine = banks[unit].filter(p => p.item === item.id), lesson = read(`./containers/lessons/${key}.json`), labs = read(`./containers/labs/${key}.json`);
    assert.deepEqual(mine.map(p => p.position).sort(), [1, 2, 3, 4, 5], `${key}: problems`);
    assert.match(lesson?.reviewedAt ?? '', /^\d{4}-\d{2}-\d{2}$/, `${key}: a reviewed lesson`);
    assert.equal(lesson.summary.length, 3, key);
    for (const locale of ['en', 'zh']) assert.doesNotMatch(messages[locale].units[unit].items[item.id].topics, /[\u3041-\u30ff]/, `${locale}: ${key} topics`);
    if (item.check === 'cluster') {
      assert.ok(mine.filter(p => p.check).length >= 3, `${key}: at least three problems carry a check`);
      assert.ok((labs?.drill?.tasks ?? labs?.drill?.cards)?.length >= 4, `${key}: a drill`);
    }
    const used = lesson.steps.map(step => step.demo?.id).filter(Boolean).sort();
    assert.deepEqual(used, Object.keys(labs?.demos ?? {}).map(name => `${key}:${name}`).sort(), `${key}: the lesson's terminals`);
  }
});

test('every formula renders', () => {
  const inline = (where, value) => {
    if (typeof value === 'string') for (const [, tex] of value.replace(/`[^`]+`/g, '').matchAll(/\$([^$]+)\$/g)) assert.doesNotThrow(() => katex.renderToString(tex, { throwOnError: true, strict: 'ignore' }), `${where}: ${tex}`);
    else if (value && typeof value === 'object') for (const [name, part] of Object.entries(value)) if (!['code', 'run', 'check', 'answerIndex'].includes(name)) inline(`${where}.${name}`, part);
  };
  for (const { key } of ready) inline(key, read(`./containers/lessons/${key}.json`));
  for (const problems of Object.values(banks)) for (const p of problems) inline(p.id, p);
});

test('the pages stay out of search results until they are published', () => {
  for (const path of ['/ja/infra/containers', '/en/infra/containers/basics/pods/1']) assert.ok(isUnpublishedInfraPath(path), path);
});
