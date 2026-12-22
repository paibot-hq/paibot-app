import assert from 'node:assert/strict';
import test from 'node:test';
import katex from 'katex';
import { allWorkshops } from './checks.mjs';

test('every formula of the workshops renders', () => {
  const texts = [];
  const walk = value => {
    if (typeof value === 'string') texts.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  walk(allWorkshops());
  for (const text of texts) {
    const parts = text.split('$');
    assert.equal(parts.length % 2, 1, `unbalanced $ in ${text}`);
    for (let i = 1; i < parts.length; i += 2) katex.renderToString(parts[i], { throwOnError: true, strict: 'ignore' });
  }
});
