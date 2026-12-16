import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { lessonDemoFile } from './lesson-demos/ids.ts';
import { eigen2, judge, lineDiff, snapAngle, svd2 } from './lesson-demos/linalg/eigen-math.ts';

const lessons = JSON.parse(readFileSync(new URL('./lessons.json', import.meta.url), 'utf8'));
const used = new Set(Object.values(lessons).flatMap(lesson => lesson.steps.map(step => step.demo?.id).filter(Boolean)));
const demoDir = new URL('./lesson-demos/', import.meta.url);

test('a demo id names its file and the name in it', () => {
  assert.deepEqual(lessonDemoFile('linalg/eigen:eigen-circle:find'), { file: './linalg/eigen.tsx', name: 'eigen-circle:find' });
  assert.equal(lessonDemoFile('site:linalg/eigen'), null);
  assert.equal(lessonDemoFile('eigen-circle'), null);
});

test('every lesson demo is an id the lessons use, in its own item\'s file', () => {
  for (const unit of readdirSync(demoDir, { withFileTypes: true }).filter(entry => entry.isDirectory())) {
    for (const file of readdirSync(new URL(`${unit.name}/`, demoDir)).filter(name => name.endsWith('.tsx'))) {
      const source = readFileSync(new URL(`${unit.name}/${file}`, demoDir), 'utf8');
      const block = /export const demos: LessonDemos = \{([\s\S]*?)\n\};/.exec(source);
      assert.ok(block, `${unit.name}/${file}: exports \`demos\``);
      const names = [...block[1].matchAll(/^\s*'([^']+)':/gm)].map(match => match[1]);
      assert.ok(names.length > 0, `${unit.name}/${file}: names its demos`);
      for (const name of names) {
        const id = `${unit.name}/${file.slice(0, -4)}:${name}`;
        assert.ok(used.has(id), `${id} is not a demo of any lesson step`);
      }
    }
  }
});

test('every "site:" demo is one of the demos the item pages had', () => {
  const sources = readdirSync(new URL('./demos/', import.meta.url)).filter(name => name.endsWith('.tsx'))
    .map(name => readFileSync(new URL(`./demos/${name}`, import.meta.url), 'utf8')).join('\n');
  const keys = new Set([...sources.matchAll(/case '([a-z0-9-]+\/[a-z0-9-]+)':/g)].map(match => match[1]));
  for (const id of used) {
    if (id.startsWith('site:')) assert.ok(keys.has(id.slice(5)), `${id}: no such demo`);
    else assert.ok(lessonDemoFile(id), `${id}: not a demo id`);
  }
  assert.ok(existsSync(new URL('./linalg/eigen.tsx', demoDir)));
});

test('the eigen-circle numbers', () => {
  const a = eigen2([4, 1, 2, 3]);
  assert.equal(a.kind, 'real');
  assert.ok(Math.abs(a.l1 - 5) < 1e-9 && Math.abs(a.l2 - 2) < 1e-9);
  // [[4,1],[2,3]] (1, 1) = 5 (1, 1): the first eigenvector lies on the 45° line.
  assert.ok(lineDiff(Math.atan2(a.vecs[0][1], a.vecs[0][0]) * 180 / Math.PI, 45) < 1e-6);
  assert.equal(eigen2([0, -1, 1, 0]).kind, 'complex', 'a 90° rotation has no real eigenvector');
  assert.ok(eigen2([2, 0, 0, 2]).all, 'λI: every direction');
  assert.ok(Math.abs(svd2([1, 1, 0, 1]).s1 - (1 + Math.sqrt(5)) / 2) < 1e-9, 'a shear stretches most by the golden ratio');
  const onIt = judge([4, 1, 2, 3], 45);
  assert.ok(onIt.aligned && Math.abs(onIt.lam - 5) < 1e-9, 'v on (1, 1) is an eigenvector of λ = 5');
  assert.equal(judge([4, 1, 2, 3], 60).aligned, false);
  assert.ok(Math.abs(snapAngle([4, 1, 2, 3], 47, 4) - 45) < 1e-9, 'within 4° it snaps');
  assert.equal(snapAngle([4, 1, 2, 3], 60, 4), 60, 'farther it does not');
});
