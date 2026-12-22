// The Rust lessons (programming.test.mjs checks the shape of every course): every program runs as in the learner's browser, in the same
// interpreter, and prints what the text says, and every answer passes (./rust/check.mjs). LESSONS=borrow,slices also gives the judge the
// starting code, the other right ways and the usual mistakes of these lessons; LESSONS=all does so for every one (minutes).
import assert from 'node:assert/strict';
import test from 'node:test';
import { rustLibrary, rustMiri } from '../../../scripts/lib/rust-files.mjs';
import { explainError } from './explain-error.ts';
import { checkLessons, lessonIds } from './rust/check.mjs';
import { alike, judgeRust, replaceLets } from './rust/judge.ts';
import { rust, unpack } from './rust/miri.ts';

const miri = new WebAssembly.Module(rustMiri()), library = rustLibrary().map(([name, bytes]) => [name, shared(bytes)]);
function shared(bytes) { const kept = new Uint8Array(new SharedArrayBuffer(bytes.length)); kept.set(bytes); return kept; }
const machine = rust(miri, library);

test('Rust: every program prints what the text says, and every answer passes', async () => {
  const only = process.env.LESSONS;
  const { wrong } = await checkLessons(!only || only === 'all' ? lessonIds() : only.split(','), { miri, library }, Boolean(only));
  assert.equal(wrong.length, 0, `\n${wrong.join('\n')}`);
});

test('Rust: errors name their line and are explained, a program that gives up keeps what it printed', () => {
  const moved = machine.run('fn main() {\n    let a = String::from("x");\n    let b = a;\n    println!("{a}{b}");\n}').error;
  assert.deepEqual([moved.kind, moved.line], ['compile', 4]);
  assert.ok(moved.text.startsWith('error[E0382]') && !/aborting|originates in the macro/.test(moved.text));
  assert.ok(explainError('rust', moved.text).includes('a の値は'));
  const { out, error } = machine.run('fn main() {\n    let v = vec![1, 2];\n    let i = v.len();\n    println!("はい");\n    println!("{}", v[i]);\n}');
  assert.deepEqual([out, error.kind, error.line], ['はい\n', 'panic', 5]);
  assert.ok(!/Miri|unsupported/.test(error.text) && explainError('rust', error.text).includes('長さは 2'));
  assert.equal(machine.run('fn main() { std::process::exit(3); }').error, undefined);
});

test('Rust: the judge', () => {
  assert.ok(alike('0.3 a', '0.30000000000000004  a\n') && !alike('9:05', '9:5') && !alike('3.5', '3.50') && !alike('1', '2'));
  const spec = { solution: 'fn len(s: &str) -> usize { s.len() }\nfn main() { println!("{}", len("abc")); }', out: true, tests: ['len("ab")', '{ let s = String::from("a"); let n = len(&s); (s, n) } // 貸したあとも使える'] };
  assert.ok(judgeRust(machine, spec.solution, spec).ok);
  assert.ok(judgeRust(machine, 'fn len(s: &str) -> usize { println!("数えます"); s.bytes().count() }\nfn main() { println!("3"); }', spec).ok, 'what a tested function prints is not output');
  const taken = judgeRust(machine, 'fn len(s: String) -> usize { s.len() }\nfn main() { println!("3"); }', spec);
  assert.ok(!taken.ok && taken.items[0].ok && taken.items.length === 2 && taken.note.includes('受け取る型'));
  assert.ok(judgeRust(machine, 'fn main() { println!("3"); }', spec).note.includes('len という名前'));
  const broken = judgeRust(machine, 'fn len(s: &str) -> usize { if s.len() < 3 { panic!("短い") } else { 3 } }\nfn main() { println!("3"); }', spec);
  assert.ok(!broken.ok && broken.items[1].got.text.includes('短い'));
  assert.equal(replaceLets('fn main() {\n    let mut a: i32 = 1; // はじめ\n    let ab = 2;\n}', { a: '5', ab: '6' }), 'fn main() {\n    let mut a: i32 = 5;\n    let ab = 6;\n}');
  assert.equal(replaceLets('fn main() {}', { a: '5' }), null);
});

test('Rust: a pack is read as it was made', () => {
  const pack = Buffer.concat([Buffer.from([2, 0, 0, 0, 3, 0, 0, 0]), Buffer.from('ab123')]);
  assert.deepEqual(unpack(new Uint8Array(pack)).map(([name, bytes]) => [name, [...bytes]]), [['ab', [49, 50, 51]]]);
});
