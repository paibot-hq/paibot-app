// Judges an exercise of the JavaScript and TypeScript lessons (src/tools/programming): the learner's code and the reference answer run
// side by side, and what they give is compared, so any way of writing it that gives the right results is right and no expected value is
// written down. TypeScript is judged after it is compiled; what its types must allow and refuse is checked by the compiler
// (ts-check.ts). Runs in the worker and in the tests (Node).
import type { CheckItem, CheckReport } from "./code-runner.ts";
import { inspect } from "./js-inspect.ts";
import { clock, errorText, runProgram, type Given } from "./js-program.ts";
import { PageDocument, type PageAct } from "./mini-dom.ts";

// One thing a visitor does; elements are found by selector.
export type Visit = { click: string } | { input: [string, string] } | { check: [string, boolean] } | { key: [string, string] };
export interface JsSpec {
  solution: string; // JavaScript
  out?: boolean; // what it prints
  tests?: string[]; // expressions worked out after it, awaited: a variable ("total"), a call ("area(3, 4)"); " // " and words are shown in its place
  set?: Record<string, string>[]; // run again with the values given at the top replaced
  page?: string; // the page's HTML: how it looks is compared, at first and after each visit
  visits?: Visit[];
}

const lines = (text: string) => {
  const list = text.split("\n").map(line => line.normalize("NFKC").split(/\s+/).filter(Boolean).join(" "));
  while (list.length && !list.at(-1)) list.pop();
  while (list.length && !list[0]) list.shift();
  return list;
};
const NUMBER = /[-+]?\d+(?:\.\d+)?(?:e[-+]?\d+)?/g;
const close = (a: number, b: number) => a === b || (Number.isFinite(a) && Number.isFinite(b)) && Math.abs(a - b) <= Math.max(1e-9 * Math.max(Math.abs(a), Math.abs(b)), 1e-12);

export function sameText(want: string, got: string) {
  const a = lines(want), b = lines(got);
  return a.length === b.length && a.every((line, at) => line === b[at] || (line.replace(NUMBER, "#") === b[at].replace(NUMBER, "#")
    && (line.match(NUMBER) ?? []).every((n, i) => close(Number(n), Number(b[at].match(NUMBER)![i])))));
}

export function same(want: unknown, got: unknown, depth = 0): boolean {
  if (typeof want === "number" && typeof got === "number") return (Number.isNaN(want) && Number.isNaN(got)) || close(want, got);
  if (want === got) return true;
  if (typeof want === "function" && typeof got === "function") return true;
  if (typeof want !== "object" || typeof got !== "object" || !want || !got || depth > 20) return false;
  if (Array.isArray(want) !== Array.isArray(got)) return false;
  if (Array.isArray(want) && Array.isArray(got)) return want.length === got.length && want.every((value, at) => same(value, got[at], depth + 1));
  if (want instanceof Error || got instanceof Error) return want instanceof Error && got instanceof Error && want.message === got.message;
  if (want instanceof Map || want instanceof Set) return Object.getPrototypeOf(want) === Object.getPrototypeOf(got) && same([...want], [...got as Map<unknown, unknown>], depth + 1);
  if (want instanceof Promise || got instanceof Promise) return false;
  // A property left out and one that is undefined are alike; the order of the names does not matter.
  const keys = new Set([...Object.keys(want), ...Object.keys(got)]);
  return [...keys].every(key => same((want as Record<string, unknown>)[key], (got as Record<string, unknown>)[key], depth + 1));
}

// The code with the value of a name given at its top replaced; null when the code no longer gives it on a line of its own.
export function replaceValues(code: string, values: Record<string, string>): string | null {
  const list = code.split("\n");
  for (const [name, value] of Object.entries(values)) {
    const pattern = new RegExp(`^(const|let|var)\\s+${name}\\s*(?::[^=]+)?=(?!=)\\s*(.+)$`);
    const at = list.findIndex(line => pattern.test(line));
    if (at < 0) return null;
    const [, word, rest] = pattern.exec(list[at])!;
    const bare = rest.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g, "0").replace(/\/\/.*$/, "").trim();
    // Its value goes on to the next line, or something else follows on this one.
    if (/;\s*\S/.test(bare) || count(bare, /[([{]/g) !== count(bare, /[)\]}]/g) || /[,([{=+\-*/]$/.test(bare)) return null;
    list[at] = `${word} ${name} = ${value};`;
  }
  return list.join("\n");
}
const count = (text: string, what: RegExp) => (text.match(what) ?? []).length;

const say = (visit: Visit, page: PageDocument): [PageAct, string] => {
  const name = (selector: string) => page.querySelector(selector)?.textContent.trim().replace(/\s+/g, " ").slice(0, 20) || selector;
  if ("click" in visit) return [{ type: "click", at: visit.click }, `「${name(visit.click)}」を押したあとの画面`];
  if ("input" in visit) return [{ type: "input", at: visit.input[0], value: visit.input[1] }, visit.input[1] === "" ? "入力を空にしたあとの画面" : `「${visit.input[1]}」と入れたあとの画面`];
  if ("check" in visit) return [{ type: "check", at: visit.check[0], value: visit.check[1] }, `チェックを${visit.check[1] ? "入れた" : "外した"}あとの画面`];
  return [{ type: "key", at: visit.key[0], value: visit.key[1] }, `${visit.key[1]} キーを押したあとの画面`];
};

export type Fetcher = (given: Pick<Given["clock"], "setTimeout">) => NonNullable<Given["fetch"]>;
interface Run { out: string; looks: { label: string; look: string }[]; values: { value?: unknown; error?: unknown }[]; error?: unknown }

export async function runOnce(code: string, spec: Pick<JsSpec, "tests" | "page" | "visits">, fetcher?: Fetcher): Promise<Run> {
  let out = "", open = true, error: unknown, failed = false;
  const report = (caught: unknown) => { if (!failed) { failed = true; error = caught; } };
  const time = clock(report, { jumps: true });
  const page = spec.page === undefined ? undefined : new PageDocument(spec.page, { report });
  const run: Run = { out: "", looks: [], values: [] };
  let tests: (() => Promise<unknown>)[] = [];
  try { tests = await runProgram(code, { write: (_, text) => { if (open && out.length < 200_000) out += text; }, clock: time, page, fetch: fetcher?.(time) }, spec.tests); } catch (caught) { report(caught); }
  if (page) {
    run.looks.push({ label: "はじめの画面", look: page.look() });
    for (const visit of spec.visits ?? []) {
      const [act, label] = say(visit, page);
      const done = page.act(act);
      await time.idle();
      run.looks.push({ label, look: done ? page.look() : `（${typeof act.at === "string" ? act.at : ""} が見つからないか、使えない状態です）` });
    }
  }
  run.out = out;
  // What the functions asked for print while they are tried is not the learner's output.
  open = false;
  for (const test of tests) {
    const result: { value?: unknown; error?: unknown } = { error: new Error("（結果が返ってきません）") };
    const waiting = test().then(value => { delete result.error; result.value = value; }, caught => { result.error = caught; });
    await Promise.race([waiting, time.idle()]);
    run.values.push({ ...result });
  }
  if (failed) run.error = error;
  return run;
}

const show = (text: string, limit = 600) => (text.length <= limit ? text : `${text.slice(0, limit)} …`);
const display = (value: unknown) => show(typeof value === "string" ? inspect([value]).slice(2, -2) : inspect(value));

export async function judgeJs(code: string, spec: JsSpec, fetcher?: Fetcher): Promise<CheckReport> {
  const items: CheckItem[] = [];
  let note: string | undefined;
  const add = (label: string, ok: boolean, want: string, got: string) => items.push({ label, ok, want: { text: want || "（何も出ない）" }, got: { text: got || "（何も出ていない）" } });
  const answer = await runOnce(spec.solution, spec, fetcher), mine = await runOnce(code, spec, fetcher);
  if (mine.error !== undefined) return { ok: false, items: [{ label: "実行", ok: false, want: { text: "エラーなく動く" }, got: { text: errorText(mine.error) } }] };
  if (spec.out) {
    const ok = sameText(answer.out, mine.out);
    add("画面に出る文字", ok, show(answer.out.trimEnd()), show(mine.out.trimEnd()));
    if (!ok && !mine.out.trim()) note = "何も表示されていません。console.log( ) で表示しましたか？";
    else if (!ok && sameText(answer.out.replace(/[ \t]/g, ""), mine.out.replace(/[ \t]/g, ""))) note = "空白の入れ方だけが違います。console.log( ) に , でならべると、間に空白が入ります。";
  }
  answer.looks.forEach(({ label, look }, at) => add(label, look === mine.looks[at].look, show(look, 900), show(mine.looks[at].look, 900)));
  (spec.tests ?? []).forEach((test, at) => {
    const label = test.split(" // ")[1] ?? test;
    const want = answer.values[at] ?? {}, got = mine.values[at] ?? { error: new Error("（調べられませんでした）") };
    if (got.error !== undefined) {
      add(label, false, display(want.value), errorText(got.error));
      const missing = got.error instanceof ReferenceError && /^(\S+) is not defined|variable: (\S+)/.exec(got.error.message);
      const name = missing && (missing[1] ?? missing[2]);
      if (!note && name && test.includes(name)) note = `${name} という名前が見つかりません。問題文と同じ名前で作ってください。`;
      return;
    }
    add(label, same(want.value, got.value), display(want.value), display(got.value));
    if (got.value === undefined && want.value !== undefined && !note && test.includes("(")) note = "関数が undefined（何もない）を返しています。return を書きましたか？";
  });
  for (const values of spec.set ?? []) {
    const changed = replaceValues(code, values);
    if (changed === null) continue;
    const want = await runOnce(replaceValues(spec.solution, values)!, {}, fetcher), got = await runOnce(changed, {}, fetcher);
    add(`${Object.entries(values).map(([name, value]) => `${name} = ${value}`).join("、")} に変えたとき`, got.error === undefined && sameText(want.out, got.out),
      show(want.out.trimEnd()), got.error === undefined ? show(got.out.trimEnd()) : errorText(got.error));
  }
  const ok = items.every(item => item.ok);
  if (!ok && !note && items[0].ok && spec.set && !spec.tests && !spec.page) note = "最初の値では合っていますが、値を変えると違う結果になりました。";
  return { ok, items, ...(note && !ok && { note }) };
}
