import assert from 'node:assert/strict';
import test from 'node:test';
import { newWorld } from './lab.ts';
import { complete } from './shell/complete.ts';
import { openScript, runSetup } from './shell/driver.ts';
import { pieces, screenPieces, TermBuffer } from './term-buffer.ts';

const shown = (...texts) => { const buffer = new TermBuffer(); for (const text of texts) buffer.write(text); return buffer.lines.map(line => pieces(line)); };
const text = lines => lines.map(line => line.map(piece => piece.text).join(''));

test('the terminal shows text, colours and what a carriage return writes over', () => {
  assert.deepEqual(text(shown('a\tb\nc\r\nab\rX\n')), ['a       b', 'c', 'Xb', '']);
  assert.deepEqual(shown('\x1b[01;34mdir\x1b[0m x'), [[{ text: 'dir', style: { bold: true, fg: 'blue' } }, { text: ' x', style: null }]]);
  assert.deepEqual(text(shown('one\ntwo\x1b[H\x1b[2J', 'new')), ['new']);
  // A code cut in two by the way it was written.
  assert.deepEqual(shown('\x1b[3', '1mred'), [[{ text: 'red', style: { fg: 'red' } }]]);
  assert.deepEqual(text(shown('\x1b]0;title\x07ok \udce3')), ['ok \ufffd']);
  assert.deepEqual(screenPieces('\x1b[7mab\x1b[0m'), [{ text: 'ab', style: { reverse: true } }]);
});

test('Tab completes commands and file names', async () => {
  const world = newWorld();
  await runSetup(world, 'cd /home/student; mkdir docs downloads "my dir"; touch notes.txt docs/a.md; chown -R student: .');
  const { sh } = await openScript(world);
  assert.equal(complete(sh, 'cat no').line, 'cat notes.txt ');
  assert.deepEqual(complete(sh, 'ls do'), { line: 'ls do', choices: ['docs/', 'downloads/'] });
  assert.equal(complete(sh, 'cat ~/docs/').line, 'cat ~/docs/a.md ');
  assert.equal(complete(sh, 'cd my').line, 'cd my\\ dir/');
  assert.equal(complete(sh, 'sudo systemc').line, 'sudo systemctl ');
  assert.equal(complete(sh, 'cat nosuch').line, 'cat nosuch');
  assert.deepEqual(complete(sh, 'cd n').choices, []);
});
