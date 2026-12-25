import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { findContainersItem } from './containers/catalog.ts';
import { gradeTask } from './containers/exam/tasks-grade.ts';
import { better, finishTasks, markTask, newTaskRun, parseTasks } from './containers/exam/tasks-progress.ts';
import { areaOf, canDrawTasks, drawTasks, freshPaper, FULL, paperAfter, score, SLOTS, TASK_AREAS, TASK_EXAM, worth } from './containers/exam/tasks.ts';
import { isPaper } from './exam/exams.ts';
import { openLab } from './lab.ts';
import { runLines, ScriptHost } from './shell/driver.ts';

// The hands-on test of the containers book (./containers/exam/tasks.ts). That every task's answer wins all its points, and nothing none, is
// scripts/infra/verify.mjs --book containers exam's to check.
const folder = new URL('./containers/exam/tasks/', import.meta.url);
const files = readdirSync(folder).sort().map(name => [name.slice(0, -5), JSON.parse(readFileSync(new URL(name, folder), 'utf8')).tasks]);
const tasks = files.flatMap(([, list]) => list);

test('a paper is worth 100 points, in the shares of the exam', () => {
  const share = { a1: 30, a2: 25, a3: 20, a4: 15, a5: 10 }, count = { a1: 5, a2: 4, a3: 3, a4: 2, a5: 2 };
  assert.deepEqual([FULL, TASK_EXAM.size, TASK_EXAM.minutes, TASK_EXAM.passPercent], [100, 16, 120, 66]);
  assert.deepEqual([...TASK_AREAS], Object.keys(share));
  for (const area of TASK_AREAS) {
    const slots = SLOTS.filter(slot => slot.area === area);
    assert.deepEqual([slots.length, slots.reduce((sum, slot) => sum + slot.points, 0)], [count[area], share[area]], area);
  }
});

test('every slot has two tasks at least, each whole and with an item to go back to', () => {
  assert.equal(new Set(tasks.map(task => task.id)).size, tasks.length);
  for (const slot of SLOTS) assert.ok(tasks.filter(task => task.slot === slot.id).length >= 2, slot.id);
  for (const [area, list] of files) for (const task of list) {
    assert.equal(areaOf(task), area, task.id);
    assert.ok(task.id.startsWith(`${area}-`), task.id);
    assert.equal(worth(task), SLOTS.find(slot => slot.id === task.slot).points, `${task.id}: points`);
    assert.ok(task.checks.length >= 2 && task.checks.every(check => check.points > 0 && check.what && check.state), `${task.id}: more than one thing is marked`);
    assert.ok(findContainersItem(...task.item.split('/'))?.exams.includes(area), `${task.id}: ${task.item}`);
    assert.ok(task.title && task.ask && task.why && task.needs.length >= 2 && task.answer.length, task.id);
    assert.ok([true, 'nodes', 'old', 'bare'].includes(task.cluster), task.id);
    assert.equal(typeof task.published, 'boolean', task.id);
    if (task.published) assert.match(task.reviewedAt ?? '', /^\d{4}-\d{2}-\d{2}$/, `${task.id}: done blind before it is published`);
  }
});

const names = list => list.map(task => task.id);
test('a paper has one task of each slot, the same ones for the same name, and the one after it has others', () => {
  // The name of a paper goes on drawing what it drew, or the runs under way would change.
  const made = SLOTS.flatMap(slot => ['x', 'y'].map(n => ({ id: `${slot.id}-${n}`, slot: slot.id })));
  assert.equal(names(drawTasks('x7k2q9a0', made)).slice(0, 4).join(' '), 'claims-y connectivity-x policies-y classes-y');
  for (let i = 0; i < 200; i++) {
    const paper = freshPaper(), drawn = drawTasks(paper, tasks), next = paperAfter(paper);
    assert.ok(isPaper(paper) && isPaper(next));
    assert.deepEqual(drawn.map(task => task.slot).sort(), SLOTS.map(slot => slot.id).sort());
    assert.deepEqual(names(drawTasks(paper, [...tasks].reverse())), names(drawn));
    assert.ok(drawTasks(next, tasks).every(task => !drawn.includes(task)), paper);
    assert.equal(paperAfter(next).at(-1), '0');
  }
  assert.ok(canDrawTasks(tasks) && !canDrawTasks([]) && !canDrawTasks(tasks.filter(task => task.slot !== 'claims')));
});

test('marks are kept, never lost by opening a task again, and only a whole paper makes a result', () => {
  const task = { id: 'a', checks: [{ points: 4 }, { points: 3 }] };
  assert.deepEqual([score(task, [true, false]), score(task, null), score(task, [])], [4, 0, 0]);
  assert.deepEqual(better(task, [true, false], [false, true]), [true, false]);
  assert.deepEqual(better(task, [false, true], [true, true]), [true, true]);
  assert.deepEqual([better(task, null, [false, false]), better(task, [true, true], null)], [[false, false], [true, true]]);
  const run = markTask(newTaskRun('abc1230', 'exam', ['a', 'b']), task, [true, false]);
  assert.deepEqual(run.marks, [[true, false], null]);
  const done = finishTasks({ run, result: null });
  assert.deepEqual([done.run, done.result.marks], [null, run.marks]);
  assert.equal(finishTasks({ run: newTaskRun('abc1230', 'again', ['b']), result: done.result }).result, done.result);
  assert.deepEqual(parseTasks(JSON.stringify({ run, result: done.result })), { run, result: done.result });
  for (const broken of [{ at: 2 }, { marks: [null] }, { marks: [[1], null] }, { ids: ['a', 'a'] }, { paper: '../x' }, { mode: 'study' }, { seconds: -1 }]) assert.equal(parseTasks(JSON.stringify({ run: { ...run, ...broken }, result: null })).run, null, JSON.stringify(broken));
  for (const text of [null, '', 'x', '[]', '{}']) assert.deepEqual(parseTasks(text), { run: null, result: null });
});

test('a cluster is marked as it stands, part by part, and looking changes nothing', async () => {
  const task = tasks.find(entry => entry.id === 'a1-09'), host = new ScriptHost();
  const run = await openLab({ title: task.title, cluster: task.cluster, setup: task.setup, tasks: [] }, host);
  assert.deepEqual(await gradeTask(run.world, task.checks), [false, false]);
  await runLines(run.sh, host, ['kubectl -n inn set selector service booking app=booking']);
  const clock = run.world.clock;
  assert.deepEqual(await gradeTask(run.world, task.checks), [true, false]);
  assert.equal(run.world.clock, clock);
  await runLines(run.sh, host, ['kubectl -n inn delete service booking', 'kubectl -n inn expose deployment booking --port=80 --target-port=8080']);
  assert.deepEqual(await gradeTask(run.world, task.checks), [true, true]);
});
