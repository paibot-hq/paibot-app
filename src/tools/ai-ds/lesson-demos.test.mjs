import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { lessonDemoFile } from './lesson-demos/ids.ts';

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
});
