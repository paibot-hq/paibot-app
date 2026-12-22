// Tools for writing and reviewing the English lessons (docs/plans/english.md), run by hand:
//   node scripts/english-review.mjs check <step/item> ...           what a machine can check (src/tools/english/check.ts)
//   node scripts/english-review.mjs blind <step/item>               the quiz without answers or notes, for a reviewer to solve
//   node scripts/english-review.mjs grade <step/item> '["am",...]'  compares the reviewer's answers with the key
//   node scripts/english-review.mjs pass <step/item> ...            marks an item reviewed today (only if check passes)
import { readFileSync, writeFileSync } from 'node:fs';
import { findItem } from '../src/tools/english/catalog.ts';
import { contentProblems } from '../src/tools/english/check.ts';
import { isRightOrder, shuffledTokens } from '../src/tools/english/text.ts';

const [command, ...args] = process.argv.slice(2);
const fileOf = path => new URL(`../src/tools/english/data/${path}.json`, import.meta.url);
const read = path => JSON.parse(readFileSync(fileOf(path), 'utf8'));
const problems = path => {
  const item = findItem(...path.split('/'));
  return item ? contentProblems(read(path), item.kind) : [`${path} is not in the catalog`];
};

if (command === 'check' || command === 'pass') {
  let failed = false;
  for (const path of args) {
    const found = problems(path);
    if (found.length) failed = true;
    else if (command === 'pass') writeFileSync(fileOf(path), `${JSON.stringify({ ...read(path), reviewedAt: new Date().toISOString().slice(0, 10) }, null, 2)}\n`);
    console.log(found.length ? `${path}\n  ${found.join('\n  ')}` : `${path}: ok`);
  }
  if (failed) process.exitCode = 1;
} else if (command === 'blind') {
  const content = read(args[0]);
  if (content.passage) console.log(JSON.stringify(content.passage.lines.map(line => line.who ? `${line.who}: ${line.en}` : line.en), null, 1));
  content.quiz.forEach((question, n) => {
    const { type, ja, end, tokens, answers, en, lines, say, q } = question;
    const shown = type === 'order' ? { ja, words: shuffledTokens(tokens, answers), end }
      : { ...(en && { en, ja }), ...(lines && { lines }), ...(say && { say }), ...(q && { q }), choices: question.choices.map(choice => choice.text) };
    console.log(n + 1, type, JSON.stringify(shown));
  });
} else if (command === 'grade') {
  const { quiz } = read(args[0]);
  const given = JSON.parse(args[1]);
  if (given.length !== quiz.length) throw new Error(`${quiz.length} answers, please`);
  quiz.forEach((question, n) => {
    const right = question.type === 'order' ? isRightOrder([given[n].replace(/[.!?]$/, '')], question.answers) : given[n] === question.answer;
    console.log(n + 1, right ? 'same' : `DIFFERENT: ${given[n]} / key ${question.answer ?? question.answers.join(' | ')}`);
  });
} else {
  console.error('check | blind | grade | pass');
  process.exitCode = 1;
}
