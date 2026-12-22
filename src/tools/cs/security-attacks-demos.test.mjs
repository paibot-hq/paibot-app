import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { GENUINE, INPUTS, LINKS, ORDERS, lookUp, readLink } from './lesson-demos/security/attacks-math.ts';

const lesson = JSON.parse(readFileSync(new URL('./lessons/security/attacks.json', import.meta.url), 'utf8'));

test('attacks: a link goes to the last two labels of its host, wherever the bank\'s name is written', () => {
  assert.deepEqual(LINKS.map(url => readLink(url).site), ['check-id.test', GENUINE, 'check-id.test', 'minato-bank-help.example', 'rninato-bank.example']);
  assert.deepEqual(LINKS.map(url => readLink(url).genuine), [false, true, false, false, false]);
  for (const url of LINKS) {
    const { scheme, host, path, labels } = readLink(url);
    assert.equal(scheme + host + path, url);
    assert.equal(host, new URL(url).host);
    assert.equal(labels.join('.'), host);
  }
  assert.ok(lesson.steps[1].paragraphs.join('').includes(GENUINE));
  const quick = lesson.steps[1].quick;
  assert.ok(quick.answer.startsWith(readLink(/https:[^」]+/.exec(quick.q)[0]).site));
  assert.equal(readLink('https://a.test').site, 'a.test', 'a link without a path');
});

test('attacks: joined into the statement a quote spills over; handed over as a value nothing does', () => {
  const rows = (input, method) => { const { result, shown } = lookUp(input, method); return result === 'error' ? 'error' : shown.filter(Boolean).length; };
  assert.deepEqual(['plain', 'quote', 'crafted'].map(input => rows(input, 'join')), [1, 'error', ORDERS.length]);
  assert.deepEqual(['plain', 'quote', 'crafted'].map(input => rows(input, 'bind')), [1, 1, 0]);
  for (const input of ['plain', 'quote', 'crafted']) {
    const joined = lookUp(input, 'join').pieces;
    assert.equal(joined.map(piece => piece.text).join(''), `SELECT 品名 FROM 注文 WHERE 会員名 = '${INPUTS[input]}'`);
    assert.equal(joined.some(piece => piece.as === 'leak'), INPUTS[input].includes("'"));
    assert.ok(lookUp(input, 'bind').pieces.every(piece => piece.as === 'command'));
  }
  const spilled = lookUp('quote', 'join').pieces;
  assert.equal(spilled.find(piece => piece.as === 'value').text, 'O');
  assert.equal(spilled.find(piece => piece.as === 'leak').text, "'Brien");
  const shown = lesson.formal.flatMap(section => section.blocks ?? []).find(block => block.lang === 'sql').code;
  assert.equal(shown.replace(/\s+/g, ' '), spilled.map(piece => piece.text).join(''));
});
