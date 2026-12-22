import type { Compile } from "../../lib/js-runner";
import type { Problem, Snippet } from "./ts-check";
import { createTsWorker } from "./worker.client";

export type Checked = { type: "checked"; problems: Problem[]; js: string; lines: number[]; solution?: string; snippets?: Snippet[] };

// The TypeScript compiler's worker (ts.worker.ts), loaded once; a stopped run only ends the program's own worker, unless
// it was still being checked. The programming lessons give `lesson`: what an exercise asks the compiler for, and what of its answer the
// run needs.
export function compiler(locale: string, lesson?: { ask: (check: unknown) => { solution?: string; snippets?: string[] }; take: (check: unknown, data: Checked) => Pick<NonNullable<Awaited<ReturnType<Compile>>>, "check" | "items"> }) {
  let worker: Worker | null = null;
  let ready: Promise<void> | null = null;
  let giveUp: ((error: Error) => void) | null = null;
  let pending: ((data: Checked | null) => void) | null = null;
  const start = () => {
    worker = createTsWorker();
    ready = new Promise((resolve, reject) => {
      giveUp = reject;
      worker!.onmessage = ({ data }: MessageEvent<{ type: "ready" } | Checked>) => {
        if (data.type === "ready") { giveUp = null; resolve(); }
        else { const done = pending; pending = null; done?.(data); }
      };
      worker!.onerror = event => { event.preventDefault(); reject(new Error(event.message)); };
    });
    worker.postMessage({ type: "init", locale, lesson: Boolean(lesson) });
    return ready;
  };
  const prepare = () => ready ?? start();
  const compile: Compile = async (code, emit, check) => {
    await prepare();
    const data = await new Promise<Checked | null>(resolve => { pending = resolve; worker!.postMessage({ type: "check", code, ...lesson?.ask(check) }); });
    if (!data) return null;
    for (const problem of data.problems) emit({ kind: "error", text: problem.text, line: problem.line });
    // Type errors do not stop the run (as in the TypeScript playground), but the run is reported as having them.
    return { js: data.js, result: data.problems.length ? { ok: false, line: data.problems[0].line } : undefined, ...(lesson && { lines: data.lines, ...lesson.take(check, data) }) };
  };
  const stop = () => {
    if (!pending && !(lesson && giveUp)) return;
    worker?.terminate();
    worker = null;
    ready = null;
    giveUp?.(new Error("stopped"));
    giveUp = null;
    const done = pending;
    pending = null;
    done?.(null);
  };
  return { prepare, compile, stop };
}
