// Needs: a running preview.
// The containers book (/infra/containers, not a registered tool yet): kubectl answers in a lesson's terminal and the tasks are marked, the exams
// it covers stand at the top, the full-length tests (of problems, and of tasks at a terminal) run once there is enough published for them, and every
// item that is written fits a phone.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { browser, drawn, errors, fits, load, open } from './lib/lab-pages.mjs';
import { CONTAINERS_CATALOG } from '../../src/tools/infra/containers/catalog.ts';
import { CONTAINERS_EXAMS } from '../../src/tools/infra/containers/exam/exams.ts';
import { canDraw } from '../../src/tools/infra/exam/exams.ts';
import { canDrawTasks } from '../../src/tools/infra/containers/exam/tasks.ts';

const problemsOf = unit => JSON.parse(readFileSync(new URL(`../../src/tools/infra/containers/data/${unit.id}.json`, import.meta.url), 'utf8')).problems;
const published = CONTAINERS_CATALOG.flatMap(unit => problemsOf(unit).filter(p => p.published).map(p => ({ unit: unit.id, item: p.item, question: p })));
const written = CONTAINERS_CATALOG.flatMap(unit => {
  const problems = problemsOf(unit);
  return unit.items.filter(item => problems.some(p => p.item === item.id)).map(item => `/ja/infra/containers/${unit.id}/${item.id}`);
});
const TASKS = new URL('../../src/tools/infra/containers/exam/tasks/', import.meta.url);
const tasks = readdirSync(TASKS).flatMap(name => JSON.parse(readFileSync(new URL(name, TASKS), 'utf8')).tasks);
try {
  const phone = await open({ width: 360, height: 780 }, 'light', true);
  await load(phone, '/ja/infra/containers');
  for (const name of ['KCNA', 'CKA']) await phone.getByText(name, { exact: true }).first().waitFor();
  await load(phone, '/ja/infra/containers/basics/pods');
  const lab = phone.locator('[data-lab]').first();
  await lab.getByRole('button', { name: '端末を開く' }).click();
  const input = lab.locator('input');
  await input.waitFor();
  await phone.waitForFunction(() => document.querySelector('[data-lab] label')?.textContent.includes('student@pc01'));
  const type = async line => { await input.fill(line); await input.press('Enter'); };
  await type('kubectl run hello --image=nginx:1.29');
  await lab.getByText('1 / 3 できました').waitFor();
  // The practice clock goes with the real one here: the pod needs a few seconds until it runs.
  await phone.waitForTimeout(5000);
  await type('kubectl get pods');
  await lab.getByText('2 / 3 できました').waitFor();
  await type('kubectl get pods -o wide');
  await lab.getByText('全部できました').waitFor();
  assert.match(await lab.locator('[role=log]').textContent(), /hello\s+1\/1\s+Running/);
  await drawn(lab, 'after kubectl');
  // The full-length test: answered, ended early and marked in per cent; or, with too few problems, no way in and a page that says so.
  const exam = '/ja/infra/containers/exam/kcna', link = phone.locator('[data-containers-exam=kcna]');
  if (canDraw(CONTAINERS_EXAMS[0], CONTAINERS_CATALOG, published)) {
    for (const path of ['/ja/infra/containers', '/ja/infra/containers/test']) { await load(phone, path); await link.waitFor(); }
    await link.click();
    const view = phone.locator('[data-exam-view]');
    await phone.locator('[data-exam-start=exam]:enabled').waitFor();
    await drawn(view, 'the test, its start');
    await phone.locator('[data-exam-start=exam]').click();
    await phone.locator('[data-exam-number="1"]').waitFor();
    await phone.locator('[data-choice="1"]').click();
    await drawn(view, 'the test, a problem');
    await fits(phone, 'the test, a problem');
    await phone.getByText('問題の一覧').click();
    await phone.locator('[data-exam-end]').click();
    await phone.getByText('まだ答えていない問題が59問あります').waitFor();
    await phone.locator('[data-exam-finish-anyway]').click();
    assert.match(await phone.locator('[data-exam-score]').textContent(), /^(0%（60問中0|2%（60問中1)問 正解）$/);
    await drawn(view, 'the test, its result');
    await fits(phone, 'the test, its result');
  } else {
    for (const path of ['/ja/infra/containers', '/ja/infra/containers/test']) { await load(phone, path); await phone.getByText('通しのテストは準備中です').waitFor(); assert.equal(await link.count(), 0, path); }
    for (const path of [exam, `${exam}?paper=abc123`]) { await load(phone, path); await phone.locator('[data-exam-preparing]').waitFor(); assert.equal(await phone.locator('[data-exam-start]').count(), 0, path); }
  }
  // The hands-on one: a task done at its terminal is marked when the learner goes on, kept over a reload, and explained at the end; time running out
  // ends the test.
  const hands = '/ja/infra/containers/exam/cka', way = phone.locator('[data-containers-exam=cka]');
  if (canDrawTasks(tasks.filter(task => task.published))) {
    await load(phone, '/ja/infra/containers/test');
    await way.click();
    const view = phone.locator('[data-exam-view]'), at = n => phone.locator(`[data-exam-number="${n}"]`);
    await phone.locator('[data-exam-start=exam]:enabled').waitFor();
    await fits(phone, 'the hands-on test, its start');
    await phone.locator('[data-exam-start=exam]').click();
    await at(1).waitFor();
    // One that is done by typing lines at the first shell.
    const easy = task => task.cluster === true && task.answer.every(line => typeof line === 'string' && !line.includes('\n') && !/^sleep [3-9]\d/.test(line));
    let number = 1, task;
    for (; ; number++) {
      const id = await phone.locator('[data-exam-task]').getAttribute('data-exam-task');
      task = tasks.find(entry => entry.id === id);
      if (easy(task)) break;
      await phone.locator('[data-exam-next]').click();
      await at(number + 1).waitFor();
    }
    await phone.locator('[data-exam-open]').click();
    const line = phone.locator('[data-lab] input');
    await phone.waitForFunction(() => document.querySelector('[data-lab] label')?.textContent.includes('student@pc01'));
    await drawn(phone.locator('[data-lab]'), 'the hands-on test, a terminal');
    await fits(phone, 'the hands-on test, a task');
    for (const text of task.answer) {
      await phone.waitForFunction(() => document.querySelector('[data-lab] label')?.textContent.includes('$'), null, { timeout: 60000 });
      await line.fill(text); await line.press('Enter');
    }
    await phone.waitForFunction(() => document.querySelector('[data-lab] label')?.textContent.includes('$'), null, { timeout: 60000 });
    await phone.locator('[data-exam-leave]').click();
    await phone.locator('[data-exam-resume]').waitFor({ timeout: 60000 });
    const kept = async () => JSON.parse(await phone.evaluate(() => localStorage.getItem('containers-exam:v1:cka')));
    assert.deepEqual((await kept()).run.marks[number - 1], task.checks.map(() => true), `${task.id} as marked in the page`);
    await load(phone, hands);
    // The longest stretch of the explanation without code in it.
    const said = task.why.split('`').filter((_, part) => part % 2 === 0).sort((a, b) => b.length - a.length)[0].trim();
    assert.ok(said.length > 5 && !(await phone.locator('body').innerText()).includes(said), 'no answer before the end');
    // Two seconds before the end.
    await phone.evaluate(() => { const key = 'containers-exam:v1:cka', state = JSON.parse(localStorage.getItem(key)); state.run.seconds = 7198; localStorage.setItem(key, JSON.stringify(state)); });
    await phone.reload();
    await phone.locator('[data-exam-resume]:enabled').click();
    await phone.getByText('時間が来たので').waitFor();
    assert.equal(await phone.locator('[data-exam-score]').textContent(), `${task.checks.reduce((sum, check) => sum + check.points, 0)} / 100点`);
    await drawn(view, 'the hands-on test, its result');
    await phone.locator('details summary').first().click();
    await phone.locator('[data-exam-explained]').first().waitFor();
    await fits(phone, 'the hands-on test, an explanation');
    await phone.locator('[data-exam-retry]').click();
    await at(1).waitFor();
    assert.match(await at(1).textContent(), /\/ 15$/, 'only the others are done again');
  } else {
    for (const path of ['/ja/infra/containers', '/ja/infra/containers/test']) { await load(phone, path); await phone.getByText('時間を計る実技は準備中です').waitFor(); assert.equal(await way.count(), 0, path); }
    for (const path of [hands, `${hands}?paper=abc1230`]) { await load(phone, path); await phone.locator('[data-exam-preparing]').waitFor(); assert.equal(await phone.locator('[data-exam-start]').count(), 0, path); }
  }
  for (const path of ['/ja/infra/containers', '/en/infra/containers', '/ja/infra/containers/test', hands, '/en/infra/containers/exam/cka', exam, '/en/infra/containers/exam/kcna', ...written.flatMap(item => [item, `${item}/1`])]) { await load(phone, path); await fits(phone, path); }
  assert.deepEqual(errors, []);
  console.log('PASS: the containers book works and fits a phone');
} finally { await browser.close(); }
