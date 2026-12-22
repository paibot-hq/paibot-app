import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import katex from 'katex';
import { isUnpublishedInfraPath } from './linux/catalog.ts';
import { findNetworkItem, NETWORK_AREAS, NETWORK_CATALOG } from './network/catalog.ts';

// The network book's names, lessons, labs and problems as the pages use them. Wording is checked by scripts/verify_infra.py, and
// what the commands do by scripts/infra/net/verify.mjs.
const read = path => { const url = new URL(path, import.meta.url); return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : null; };
const messages = Object.fromEntries(['ja', 'en', 'zh'].map(locale => [locale, read(`../../../messages/${locale}.json`).App.infraNetwork]));
const items = NETWORK_CATALOG.flatMap(unit => unit.items.map(item => ({ unit: unit.id, item, key: `${unit.id}/${item.id}` })));
const banks = Object.fromEntries(readdirSync(new URL('./network/data/', import.meta.url)).map(name => [name.slice(0, -5), read(`./network/data/${name}`).problems]));

test('every unit and item has a unique id, an exam and its names in all three languages', () => {
  assert.equal(new Set(items.map(entry => entry.key)).size, items.length);
  for (const { unit, item, key } of items) {
    assert.ok(item.exams.length > 0 && item.exams.every(exam => NETWORK_AREAS.includes(exam)), `${key}: exams`);
    for (const [locale, m] of Object.entries(messages)) assert.ok(m.units[unit]?.title && m.units[unit].items[item.id]?.title && m.units[unit].items[item.id]?.topics, `${locale}: ${key}`);
  }
  for (const [locale, m] of Object.entries(messages)) {
    assert.deepEqual(Object.entries(m.units).flatMap(([unit, { items: names }]) => Object.keys(names).map(item => `${unit}/${item}`)).sort(), items.map(entry => entry.key).sort(), `${locale}: no extra items`);
  }
});

test('every item has five problems, a reviewed lesson and its labs', () => {
  assert.deepEqual(Object.keys(banks).sort(), NETWORK_CATALOG.map(unit => unit.id).sort());
  for (const [unit, problems] of Object.entries(banks)) {
    assert.equal(new Set(problems.map(p => p.id)).size, problems.length, `${unit}: duplicate ids`);
    assert.equal(new Set(problems.map(p => `${p.item}/${p.setId}/${p.position}`)).size, problems.length, `${unit}: duplicate positions`);
    for (const p of problems) {
      assert.ok(findNetworkItem(unit, p.item)?.sets.some(set => set.id === p.setId), `${p.id}: no set ${p.item}/${p.setId}`);
      assert.ok(p.published, `${p.id}: only reviewed problems are kept`);
      assert.match(p.reviewedAt ?? '', /^\d{4}-\d{2}-\d{2}$/, p.id);
    }
  }
  for (const { unit, item, key } of items) {
    const mine = banks[unit].filter(p => p.item === item.id), lesson = read(`./network/lessons/${key}.json`), labs = read(`./network/labs/${key}.json`);
    assert.equal(mine.length, 5, `${key}: problems`);
    assert.match(lesson?.reviewedAt ?? '', /^\d{4}-\d{2}-\d{2}$/, `${key}: a reviewed lesson`);
    assert.equal(lesson.summary.length, 3, key);
    if (item.check === 'lab') {
      assert.ok(mine.filter(p => p.check).length >= 3, `${key}: at least three problems carry a check`);
      assert.ok(labs?.drill?.tasks.length >= 4, `${key}: a drill`);
    }
    const used = lesson.steps.map(step => step.demo?.id).filter(Boolean).sort();
    assert.deepEqual(used, Object.keys({ ...labs?.demos, ...labs?.drills }).map(name => `${key}:${name}`).sort(), `${key}: the lesson's labs and drills`);
  }
});

test('the pages never carry the name of an exam or a company in lessons, labs or problems', () => {
  for (const { key } of items) for (const part of ['lessons', 'labs']) assert.doesNotMatch(JSON.stringify(read(`./network/${part}/${key}.json`) ?? {}), /CCNA|200-301|シスコ/, `${part}/${key}`);
  assert.doesNotMatch(JSON.stringify(banks), /CCNA|200-301|シスコ/);
});

test('every formula renders', () => {
  const inline = (where, value) => {
    if (typeof value === 'string') for (const [, tex] of value.replace(/`[^`]+`/g, '').matchAll(/\$([^$]+)\$/g)) assert.doesNotThrow(() => katex.renderToString(tex, { throwOnError: true, strict: 'ignore' }), `${where}: ${tex}`);
    else if (value && typeof value === 'object') for (const [name, part] of Object.entries(value)) if (!['code', 'run', 'check', 'answerIndex'].includes(name)) inline(`${where}.${name}`, part);
  };
  for (const { key } of items) inline(key, read(`./network/lessons/${key}.json`));
  for (const problems of Object.values(banks)) for (const p of problems) inline(p.id, p);
});

test('the pages stay out of search results until they are published', () => {
  for (const path of ['/ja/infra/network', '/en/infra/network/routing/static/1', '/zh/infra/network.data', '/ja/infra/network/drill']) assert.ok(isUnpublishedInfraPath(path), path);
  for (const path of ['/ja/infrared', '/ja/network']) assert.ok(!isUnpublishedInfraPath(path), path);
});
