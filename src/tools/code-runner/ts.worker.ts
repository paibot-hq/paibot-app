/// <reference lib="webworker" />
// Type-checks the TypeScript runner's code and turns it into JavaScript, with the TypeScript compiler (5.9, the last
// version written in JavaScript; the app's own typecheck uses 7). It stays loaded between runs: the compiler and its
// standard library are read once. The run itself happens in src/lib/js-run.worker.ts, or, for the programming lessons
// (`lesson`), in src/tools/programming/lesson.worker.ts.
import ts from "typescript5";
import { LESSON_GLOBALS, typeChecker } from "./ts-check";

const LIBS = import.meta.glob("/node_modules/typescript5/lib/lib.{es,decorators}*.d.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const MESSAGES = import.meta.glob("/node_modules/typescript5/lib/{ja,zh-cn}/diagnosticMessages.generated.json", { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;

let checker: ReturnType<typeof typeChecker>;

type Message = { type: "init"; locale: string; lesson?: boolean } | { type: "check"; code: string; solution?: string; snippets?: string[] };
self.onmessage = async ({ data }: MessageEvent<Message>) => {
  if (data.type === "init") {
    const folder = data.locale === "ja" ? "ja" : data.locale === "zh" ? "zh-cn" : null;
    const load = folder ? MESSAGES[`/node_modules/typescript5/lib/${folder}/diagnosticMessages.generated.json`] : undefined;
    if (load && folder) {
      const text = await load();
      ts.validateLocaleAndSetLanguage(folder, {
        getExecutingFilePath: () => "/lib/typescript.js",
        resolvePath: path => path,
        fileExists: path => path.endsWith(`${folder}/diagnosticMessages.generated.json`),
        readFile: path => (path.endsWith(`${folder}/diagnosticMessages.generated.json`) ? text : undefined),
      });
    }
    checker = typeChecker(ts, LIBS, data.lesson ? LESSON_GLOBALS : undefined);
    checker.problems("");
    postMessage({ type: "ready" });
    return;
  }
  const { code, solution, snippets } = data;
  const problems = checker.problems(code);
  postMessage({
    type: "checked", problems, ...checker.compile(code),
    // An exercise: the answer as JavaScript too, and what the learner's types make of each snippet (once they have no problem of their own).
    ...(solution !== undefined && { solution: checker.compile(solution).js, snippets: problems.length || !snippets?.length ? [] : checker.snippets(code, snippets) }),
  });
};
