import assert from 'node:assert/strict';
import test from 'node:test';
import './shell/commands/index.ts';
import { layout, MAN_WIDTH, wrap } from './shell/commands/man.ts';
import { textWidth } from './shell/commands/text-lib.ts';
import { makeWorld, openScript, runLines } from './shell/driver.ts';
import { MAN_PAGES } from './shell/man-pages.ts';

test('every page has all its parts, in lines that fit', () => {
  const seen = new Set();
  for (const page of MAN_PAGES) {
    const id = `${page.name}(${page.section})`;
    assert.ok(!seen.has(id), `${id} twice`);
    seen.add(id);
    for (const part of ['synopsis', 'options', 'examples', 'see']) assert.ok(page[part].length, `${id}: no ${part}`);
    assert.ok(page.title && page.description.endsWith('。'), `${id}: title and description`);
    for (const [what, text] of [...page.options, ...page.examples]) assert.ok(what && text.endsWith('。'), `${id}: ${what}`);
    for (const see of page.see) assert.match(see, /^[\w.+-]+\(\d\)$/, `${id}: ${see}`);
    const text = layout(page);
    for (const heading of ['名前', '書式', '説明', page.part ?? 'よく使うオプション', '例', '関連項目']) assert.ok(text.includes(`\n${heading}\n`), `${id}: ${heading}`);
    for (const line of text.split('\n')) assert.ok(textWidth(line) <= MAN_WIDTH, `${id}: ${textWidth(line)} wide: ${line}`);
  }
  assert.ok(seen.size >= 90);
});

test('lines do not begin with closing marks', () => {
  for (const line of wrap('あ、'.repeat(60) + '（い）'.repeat(40), 71)) { assert.ok(textWidth(line) <= 71); assert.doesNotMatch(line, /^[、。）]|（$/); }
});

test('man, whatis and apropos answer as man-db does', async () => {
  const { sh, host } = await openScript(makeWorld());
  const run = async line => (await runLines(sh, host, [line]))[0];
  assert.deepEqual(await run('man nosuch 2>&1 | cat'), { run: 'man nosuch 2>&1 | cat', out: 'No manual entry for nosuch\n', status: 0 });
  assert.equal((await run('man nosuch')).status, 16);
  assert.equal((await run('man 5 ls')).out, 'No manual entry for ls in section 5\n');
  assert.equal((await run('man')).out, "What manual page do you want?\nFor example, try 'man man'.\n");
  assert.equal((await run('man -w 5 passwd')).out, '/usr/share/man/man5/passwd.5.gz\n');
  assert.equal((await run('whatis passwd')).out, 'passwd (1)           - パスワードを変える\npasswd (5)           - 利用者の一覧のファイル\n');
  assert.equal((await run('man -f passwd')).out, (await run('whatis passwd')).out);
  assert.match((await run('man -k コピー')).out, /^cp \(1\) /m);
  assert.deepEqual((await run('whatis nosuch')), { run: 'whatis nosuch', out: 'nosuch: nothing appropriate.\n', status: 16 });
  assert.match((await run('man 5 passwd | head -n 1')).out, /^PASSWD\(5\) .* PASSWD\(5\)$/m);
  await run({ run: 'man ls', type: ['q'] });
  assert.match(host.lastView[0], /^LS\(1\)/);
  assert.match(host.lastView.at(-1), /Manual page ls\(1\) line 1/);
  assert.match((await run('man cd')).out, /help cd/);
});
