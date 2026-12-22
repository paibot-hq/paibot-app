import type tsModule from "typescript5";

// Type-checks one TypeScript program and turns it into JavaScript, with the compiler and its library files given by the caller: the
// worker (ts.worker.ts) has them from the build, the tests from node_modules.
type Ts = typeof tsModule;

// What the runner provides beyond the language: console, standard input and the timers.
const GLOBALS = `
declare var console: { log(...data: any[]): void; info(...data: any[]): void; debug(...data: any[]): void; warn(...data: any[]): void; error(...data: any[]): void; table(...data: any[]): void; dir(...data: any[]): void; count(label?: string): void; assert(condition?: boolean, ...data: any[]): void };
/** One line of the standard input box, or null when there is no more. */
declare function input(): string | null;
declare function prompt(): string | null;
declare function require(name: "fs"): { readFileSync(path: "/dev/stdin" | 0, encoding?: string): string };
declare function setTimeout(handler: (...args: any[]) => void, timeout?: number, ...args: any[]): number;
declare function clearTimeout(id?: number): void;
declare function setInterval(handler: (...args: any[]) => void, timeout?: number, ...args: any[]): number;
declare function clearInterval(id?: number): void;
declare function queueMicrotask(callback: () => void): void;
declare function structuredClone<T>(value: T): T;
declare var performance: { now(): number };
`;
// The programming lessons' instead: no standard input (so a learner may use those names), and their practice server's fetch.
export const LESSON_GLOBALS = `${GLOBALS.split("\n").filter(line => !/function (input|prompt|require)|standard input/.test(line)).join("\n")}
declare function fetch(url: string, options?: { method?: string; headers?: Record<string, string>; body?: string }): Promise<{ ok: boolean; status: number; json(): Promise<any>; text(): Promise<string> }>;
`;

const LIB = "lib.es2023.d.ts";
// Top-level await is allowed: the code runs inside an async function, not as a module.
const IGNORED = new Set([1375, 1378]);
const base = (name: string) => name.slice(name.lastIndexOf("/") + 1);

export type Problem = { line?: number; code: number; text: string };
export type Snippet = { code: string; problem: Problem | null };

export function typeChecker(ts: Ts, libs: Record<string, string>, globals = GLOBALS) {
  const files = new Map<string, string>(Object.entries(libs).map(([path, text]) => [base(path), text]));
  files.set("globals.d.ts", globals);
  const options: tsModule.CompilerOptions = { target: ts.ScriptTarget.ES2022, lib: [LIB], strict: true, noEmit: true, types: [], skipDefaultLibCheck: true };
  const parsed = new Map<string, tsModule.SourceFile>();

  function problems(code: string): Problem[] {
    const host: tsModule.CompilerHost = {
      getSourceFile(name, language) {
        if (base(name) === "main.ts") return ts.createSourceFile("main.ts", code, language);
        const key = base(name), text = files.get(key);
        if (text === undefined) return undefined;
        if (!parsed.has(key)) parsed.set(key, ts.createSourceFile(key, text, language));
        return parsed.get(key);
      },
      getDefaultLibFileName: () => LIB,
      getDefaultLibLocation: () => "",
      writeFile() {},
      getCurrentDirectory: () => "",
      getCanonicalFileName: name => name,
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => "\n",
      fileExists: name => base(name) === "main.ts" || files.has(base(name)),
      readFile: name => (base(name) === "main.ts" ? code : files.get(base(name))),
    };
    const program = ts.createProgram(["main.ts", "globals.d.ts"], options, host);
    const diagnostics = ts.getPreEmitDiagnostics(program).filter(d => !IGNORED.has(d.code) && (!d.file || d.file.fileName === "main.ts"));
    return diagnostics.map(d => {
      const line = d.file && d.start !== undefined ? d.file.getLineAndCharacterOfPosition(d.start).line + 1 : undefined;
      return { line, code: d.code, text: `${line ? `${line}: ` : ""}TS${d.code}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}` };
    });
  }
  // The JavaScript, and the code's line for each of its lines (a type that is erased takes its lines with it).
  function compile(code: string): { js: string; lines: number[] } {
    const { outputText, sourceMapText } = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, removeComments: false, sourceMap: true }, reportDiagnostics: false });
    return { js: outputText.replace(/\n\/\/# sourceMappingURL=.*\s*$/, "\n"), lines: lineMap(JSON.parse(sourceMapText!).mappings) };
  }
  // Pieces of code written after the program, each checked by itself (on a line of its own): its first problem, or null.
  function snippets(code: string, list: string[]): Snippet[] {
    const before = code.split("\n").length;
    const found = problems(`${code}\n${list.map(text => `{ ${text.replace(/\n/g, " ")} }`).join("\n")}`);
    return list.map((text, at) => {
      const problem = found.find(one => one.line === before + 1 + at);
      return { code: text, problem: problem ? { ...problem, line: undefined, text: problem.text.replace(/^\d+: /, "") } : null };
    });
  }
  return { problems, compile, snippets };
}

// A source map's `mappings`: for each line of the output, the source line of its first mapping (the line before's when it has none).
function lineMap(mappings: string): number[] {
  const DIGITS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let source = 0;
  return mappings.split(";").map(line => {
    let first: number | null = null;
    for (const segment of line.split(",").filter(Boolean)) {
      const numbers: number[] = [];
      let value = 0, shift = 0;
      for (const char of segment) {
        const digit = DIGITS.indexOf(char);
        value |= (digit & 31) << shift;
        if (digit & 32) shift += 5; else { numbers.push(value & 1 ? -(value >> 1) : value >> 1); value = shift = 0; }
      }
      if (numbers.length >= 4) { source += numbers[2]; first ??= source; }
    }
    return (first ?? source) + 1;
  });
}
