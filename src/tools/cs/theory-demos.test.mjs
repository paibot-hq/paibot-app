import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ENDS, ODD, THREE, accepted, fromTheEnd, sets, subsets } from './lesson-demos/theory/automata-math.ts';
import { brackets, placesOf, reading } from './lesson-demos/theory/languages-math.ts';
import { ADD_ONE, CONTRARY, STOP, WANDER, contrary, runTape, written } from './lesson-demos/theory/computability-math.ts';
import { FRIENDS, THREE as THREE_GROUPS, TWO as TWO_GROUPS, clashes, follow, linesAmong, strangers, tryAll } from './lesson-demos/theory/complexity-classes-math.ts';
import { averageLength, codesOf, encode, flip, joining, lettersOf, pointed } from './lesson-demos/theory/coding-math.ts';

const lessonOf = item => JSON.parse(readFileSync(new URL(`./lessons/theory/${item}.json`, import.meta.url), 'utf8'));
// Every string over the letters, up to a length.
function* strings(letters, longest) {
  for (let layer = [''], n = 0; n <= longest; n++, layer = layer.flatMap(s => [...letters].map(c => s + c))) yield* layer;
}
const accepts = (machine, input) => accepted(machine, sets(machine, input).at(-1));

test('automata: each machine accepts just the strings its button names', () => {
  for (const s of strings('01', 9)) {
    assert.equal(accepts(ODD, s), [...s].filter(c => c === '1').length % 2 === 1, s);
    assert.equal(accepts(ENDS, s), s.endsWith('01'), s);
    assert.equal(sets(THREE, s).at(-1)[0], String((s ? parseInt(s, 2) : 0) % 3), s);
    for (const back of [2, 3]) {
      const m = fromTheEnd(back);
      assert.equal(accepts(m, s), s.at(-back) === '1', `${back} ${s}`);
      assert.equal(accepts(subsets(m), s), accepts(m, s), `${back} ${s}, made deterministic`);
    }
  }
  assert.deepEqual([2, 3, 4].map(back => subsets(fromTheEnd(back)).states.length), [4, 8, 16]);
});

test('automata: the lesson\'s tables are the demos\' machines', () => {
  const lesson = lessonOf('automata');
  const rows = block => block.table.slice(1).map(row => row.map(cell => cell.replace(/（.*?）/g, '')));
  const same = (block, machine) => assert.deepEqual(rows(block), machine.states.map(s => [s, machine.delta[s][0][0], machine.delta[s][1][0]]));
  same(lesson.steps[2].blocks[0], ENDS);
  same(lesson.steps[3].blocks[0], THREE);
  const sub = lesson.formal.find(s => s.heading.includes('部分集合')).blocks[0];
  const table = sub.table.slice(1).map(row => row.map(cell => cell.replace(/[^A-C]/g, '')));
  const m = subsets(fromTheEnd(2));
  assert.deepEqual(new Set(table.map(row => row.join(' '))), new Set(m.states.map(s => [s, m.delta[s][0][0], m.delta[s][1][0]].join(' '))));
  assert.deepEqual(sub.table.slice(1).filter(row => row[0].includes('受理')).map(row => row[0].replace(/[^A-C]/g, '')).sort(), [...m.accept].sort());
  assert.deepEqual(sets(ENDS, '0101').map(s => s[0]), ['A', 'B', 'C', 'B', 'C']);
});

test('languages: the places of an expression read just what the expression matches', () => {
  const demo = readFileSync(new URL('./lesson-demos/theory/languages.tsx', import.meta.url), 'utf8');
  const shown = [...demo.matchAll(/^  '([^']+)': \{ letters/gm)].map(m => m[1]);
  assert.equal(shown.length, 4);
  for (const regex of [...shown, 'a(b|c)*d', '(a|b)*abb', '(b|ab*a)*', 'b*(ab*ab*)*']) {
    const places = placesOf(regex), whole = new RegExp(`^(?:${regex})$`);
    for (const s of strings('abc', 6)) assert.equal(reading(places, s).at(-1).some(p => places.last.includes(p)), whole.test(s), `${regex} ${s}`);
  }
  assert.deepEqual(reading(placesOf('a*ab'), 'a').at(-1), [1, 2], 'two places at once');
});

test('languages: a stack finds every wrong bracket, a count only some', () => {
  const end = (text, memory) => brackets(text, memory).at(-1).result === 'match';
  const right = text => { let t = text; for (let was; was !== t;) { was = t; t = t.replace(/\(\)|\[\]/g, ''); } return t === ''; };
  for (const text of strings('()[]', 6)) assert.equal(end(text, 'stack'), right(text), text);
  assert.deepEqual(['([])()', '([)]', '(()', '())'].map(t => [end(t, 'stack'), end(t, 'count')]), [[true, true], [false, true], [false, false], [false, false]]);
  assert.equal(brackets('([)]', 'stack').at(-1).read, 3);
});

test('computability: the tape machines do what their buttons say', () => {
  for (const s of strings('01', 7)) {
    if (s) {
      const { moments, halted } = runTape(ADD_ONE, s, 100);
      assert.ok(halted);
      const [got, want] = [written(moments.at(-1)), parseInt(s, 2) + 1];
      assert.equal(parseInt(got, 2), want, s);
      assert.ok(got.length === s.length || got.length === s.length + 1);
    }
    // On the way right the first 1 sends it back: it stops only when that 1 is the first letter, or there is none.
    assert.equal(runTape(WANDER, s, 100).halted, !s.slice(1).includes('1') || s[0] === '1', s);
  }
  assert.deepEqual(['000', '001', '1'].map(s => runTape(WANDER, s).halted), [true, false, true]);
  assert.ok(['1011', '111', '100'].every(s => runTape(ADD_ONE, s).halted), 'the demo shows each to its end');
});

test('computability: the lesson shows the demos\' rules and program', () => {
  const lesson = lessonOf('computability'), blocks = lesson.formal.flatMap(s => s.blocks ?? []);
  const table = blocks.find(b => b.caption?.startsWith('2進数に1を足す')).table.slice(1);
  assert.deepEqual(table, ADD_ONE.map(r => [r.state, r.read || '空白', r.write || '空白', { 1: 'R', [-1]: 'L', 0: 'N' }[r.move], r.next]));
  assert.ok(ADD_ONE.some(r => r.next === STOP));
  assert.equal(blocks.find(b => b.code?.startsWith('○contrary')).code, CONTRARY);
  assert.deepEqual(['stops', 'runs', 'silent'].map(v => contrary(v).at(-1).end), ['forever', 'stopped', 'waiting']);
  assert.match(CONTRARY.split('\n')[5], /出力する/);
});

test('complexity classes: two groups follow from one person, three have to be searched for', () => {
  const { groups, order, possible } = follow(TWO_GROUPS);
  assert.ok(possible && order.length === 8 && clashes(TWO_GROUPS, groups).length === 0);
  assert.equal(new Set(order).size, 8);
  assert.equal(follow(THREE_GROUPS).possible, false);
  assert.deepEqual(tryAll(THREE_GROUPS, 2), { groups: null, tried: 256 });
  const found = tryAll(THREE_GROUPS, 3);
  assert.ok(found.groups && clashes(THREE_GROUPS, found.groups).length === 0 && found.tried > 1000);
  assert.equal(THREE_GROUPS.lines.length, 13, 'as the lesson says');
});

test('complexity classes: four friends are four without a line in the other picture', () => {
  const other = strangers(FRIENDS), four = [];
  assert.equal(other.lines.length + FRIENDS.lines.length, 21);
  for (let mask = 0; mask < 128; mask++) {
    const chosen = FRIENDS.names.filter((_, i) => mask >> i & 1), pairs = chosen.length * (chosen.length - 1) / 2 + 0;
    assert.equal(linesAmong(FRIENDS, chosen).length + linesAmong(other, chosen).length, pairs);
    if (chosen.length >= 4 && linesAmong(other, chosen).length === 0) four.push(chosen.join(''));
  }
  assert.deepEqual(four, ['BDEG'], 'one answer, and no five');
});

test('coding: joining the two lightest gives the lesson\'s codes, and nothing is shorter', () => {
  const codes = mix => codesOf(joining(lettersOf(mix)).at(-1).piles[0]);
  const table = lessonOf('coding').formal.flatMap(s => s.blocks ?? []).find(b => b.caption?.startsWith('5文字のハフマン')).table.slice(1, -1);
  assert.deepEqual(codes('some'), Object.fromEntries(table.map(row => [row[0], row[2]])));
  assert.deepEqual(table.map(row => Math.round(Number(row[1]) * 100)), lettersOf('some').map(l => l.weight));
  assert.deepEqual(['some', 'much', 'none'].map(mix => averageLength(lettersOf(mix), codes(mix)).toFixed(2)), ['2.00', '1.38', '2.40']);
  // Every way to choose five lengths that a prefix code can have (Kraft), against Huffman's.
  for (const mix of ['some', 'much', 'none']) {
    const letters = lettersOf(mix), best = averageLength(letters, codes(mix));
    for (let k = 0; k < 5 ** 5; k++) {
      const lengths = letters.map((_, i) => Math.floor(k / 5 ** i) % 5 + 1);
      if (lengths.reduce((sum, l) => sum + 2 ** -l, 0) <= 1) assert.ok(letters.reduce((sum, l, i) => sum + l.weight * lengths[i], 0) / 100 >= best - 1e-9);
    }
  }
});

test('coding: the three groups point at the one broken place, and at a wrong one when two are broken', () => {
  for (let k = 0; k < 16; k++) {
    const sent = encode([8, 4, 2, 1].map(b => k & b ? 1 : 0));
    assert.equal(pointed(sent), 0);
    for (let a = 1; a <= 7; a++) {
      assert.equal(pointed(flip(sent, a)), a);
      for (let b = a + 1; b <= 7; b++) {
        const at = pointed(flip(flip(sent, a), b));
        assert.ok(at !== 0 && at !== a && at !== b);
      }
    }
  }
  assert.equal(encode([1, 0, 1, 1]).join(''), '0110011', 'the second worked example');
});
