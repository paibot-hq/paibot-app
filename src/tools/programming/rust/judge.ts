// Judges an exercise of the Rust lessons: the learner's program and the reference answer run side by side and what they give is compared,
// as src/lib/js-judge.ts does for JavaScript. A test is an expression ("area(3, 4)", "{ let mut v = vec![1]; add(&mut v); v }"); it is
// worked out by a `main` written after the learner's code, whose own `main` is set aside, and compared as Rust's {:?} writes it. So a test
// also says what a function may take: one that takes ownership of what the test goes on using does not compile there.
import type { CheckItem, CheckReport } from '../../../lib/code-runner.ts';
import { sameText } from '../../../lib/js-judge.ts';
import type { Rust, RustRun } from './miri.ts';

export interface RustSpec {
  solution: string;
  out?: boolean; // what it prints
  tests?: string[]; // expressions; words after " // " are shown in their place
  set?: Record<string, string>[]; // run again with the values given by `let` replaced
}

const START = '\u0001', END = '\u0002';
// The program that works the tests out, one a line, so that an error's line says which test it is.
export function testProgram(code: string, tests: string[]) {
  const top = `${code.replace(/\bfn\s+main\s*\(/, 'fn main_of_the_learner(')}\nfn main() {`;
  const program = `${top}\n${tests.map((test, at) => `print!("${START}${at} {:?}${END}", ${bare(test)});`).join('\n')}\n}\n`;
  return { program, first: top.split('\n').length + 1 };
}
const bare = (test: string) => test.split(' // ')[0];
const words = (test: string) => test.split(' // ')[1] ?? test;

// The program with the value of a name given by `let` replaced; null when it is no longer given on a line of its own.
export function replaceLets(code: string, values: Record<string, string>): string | null {
  const list = code.split('\n');
  for (const [name, value] of Object.entries(values)) {
    const pattern = new RegExp(`^(\\s*let\\s+(?:mut\\s+)?${name}\\s*(?::[^=]+)?=\\s*).+;\\s*(?://.*)?$`);
    const at = list.findIndex(line => pattern.test(line));
    if (at < 0) return null;
    list[at] = list[at].replace(pattern, (_, start) => `${start}${value};`);
  }
  return list.join('\n');
}

// The same text, spaces aside. A number is the same when it is written the same (05 is not 5, 3.50 not 3.5: how to show it is asked for),
// but for what adding up in another order leaves far behind the point (0.30000000000000004).
const NUMBER = /\d+(?:\.\d+)?/g, LONG = /\.\d{10}/;
export function alike(want: string, got: string) {
  if (!sameText(want, got)) return false;
  const a = want.normalize('NFKC').match(NUMBER) ?? [], b = got.normalize('NFKC').match(NUMBER) ?? [];
  return a.every((n, at) => n === b[at] || LONG.test(n) || LONG.test(b[at]));
}

const show = (text: string, limit = 600) => (text.length <= limit ? text : `${text.slice(0, limit)} …`);
const failure = (error: NonNullable<RustRun['error']>) => error.kind === 'compile' ? `コンパイルできません\n${error.text.split('\n\n')[0]}` : error.text;

export function judgeRust(rust: Rust, code: string, spec: RustSpec, mine: RustRun = rust.run(code)): CheckReport {
  const items: CheckItem[] = [];
  let note: string | undefined;
  const add = (label: string, ok: boolean, want: string, got: string) => items.push({ label, ok, want: { text: want || '（何も出ない）' }, got: { text: got || '（何も出ていない）' } });
  if (mine.error) return { ok: false, items: [{ label: '実行', ok: false, want: { text: 'エラーなく動く' }, got: { text: failure(mine.error) } }] };
  if (spec.out) {
    const want = rust.run(spec.solution).out, ok = alike(want, mine.out);
    add('画面に出る文字', ok, show(want.trimEnd()), show(mine.out.trimEnd()));
    if (!ok && !mine.out.trim()) note = '何も表示されていません。println!( ) で表示しましたか？';
    else if (!ok && alike(want.replace(/[ \t]/g, ''), mine.out.replace(/[ \t]/g, ''))) note = '空白の入れ方だけが違います。';
  }
  if (spec.tests?.length) {
    const values = (program: string) => { const run = rust.run(program); return { run, got: [...run.out.matchAll(new RegExp(`${START}(\\d+) ([\\s\\S]*?)${END}`, 'g'))].map(match => match[2]) }; };
    const want = values(testProgram(spec.solution, spec.tests).program).got;
    const { program, first } = testProgram(code, spec.tests), { run, got } = values(program);
    const compile = run.error?.kind === 'compile' ? run.error : undefined;
    const broken = compile ? spec.tests.findIndex((_, at) => compile.text.includes(`main.rs:${first + at}:`)) : -1;
    spec.tests.forEach((test, at) => {
      if (at < got.length) return add(words(test), alike(want[at], got[at]), show(want[at]), show(got[at]));
      // Only the test that broke is told; the ones after it were not reached, the ones before it (a program that does not compile) may be right.
      if (compile ? at !== Math.max(broken, 0) : at > got.length) return;
      add(words(test), false, show(want[at] ?? ''), run.error ? failure(run.error) : '（途中で終わりました）');
    });
    if (compile && !note) {
      const missing = /cannot find (?:function|value|struct|type|tuple struct\/variant|function, tuple struct or tuple variant|struct, variant or union type|associated type)[^`]*`(\w+)`|no (?:method|field|function or associated item|variant or associated item)[^`]*`(\w+)`/.exec(compile.text);
      const name = missing && (missing[1] ?? missing[2]);
      note = name ? `${name} という名前が見つかりません。問題文と同じ名前で作ってください。` : 'あなたのプログラムは動きましたが、作ったものを確かめのために使うと、コンパイルできませんでした。受け取る型と返す型が、問題文のとおりか見てください。';
    }
  }
  for (const values of spec.set ?? []) {
    const changed = replaceLets(code, values);
    if (changed === null) continue;
    const want = rust.run(replaceLets(spec.solution, values)!), got = rust.run(changed);
    add(`${Object.entries(values).map(([name, value]) => `${name} = ${value}`).join('、')} に変えたとき`, !got.error && alike(want.out, got.out), show(want.out.trimEnd()), got.error ? failure(got.error) : show(got.out.trimEnd()));
  }
  const ok = items.length > 0 && items.every(item => item.ok);
  if (!ok && !note && items[0]?.ok && spec.set && !spec.tests) note = '最初の値では合っていますが、値を変えると違う結果になりました。';
  return { ok, items, ...(note && !ok && { note }) };
}
