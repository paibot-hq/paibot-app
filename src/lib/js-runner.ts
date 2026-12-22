import type { CheckItem, OutputItem, PageShown, Runner, RunResult, WorkerMessage } from "./code-runner";
import { createJsWorker } from "./js-run-worker.client";
import type { PageAct } from "./mini-dom";

// Runs JavaScript in a new worker each time (src/lib/js-run.worker.ts): starting one is quick, and stopping a run is ending it.
// `compile` turns the code into JavaScript first (TypeScript), reporting what it found along the way; null when it was stopped.
// Its line numbers are not the code's: `lines` gives the code's line for each of the JavaScript's, and without it a run-time error of
// compiled code is not pinned to a line. `check` is an exercise's, whose items (what the types allow) join those of the run.
export type Compiled = { js: string; result?: RunResult; lines?: number[]; check?: unknown; items?: CheckItem[] };
export type Compile = (code: string, emit: (item: OutputItem) => void, check?: unknown) => Promise<Compiled | null>;

// With `limit` (ms), code still running that long after it began is stopped (an endless loop), and the result says timedOut. `create`
// makes another worker than the code runner's (the programming lessons': src/tools/programming/lesson.worker.ts), which may show a page:
// it then stays after the run, to answer what the visitor does, until that page is closed.
export function jsRunner(compile?: { prepare: () => Promise<void>; compile: Compile; stop: () => void }, { create = createJsWorker, limit }: { create?: () => Worker; limit?: number } = {}): Runner {
  let worker: Worker | null = null;
  let finish: ((result: RunResult) => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const end = (result: RunResult, keep = false) => { clearTimeout(timer); const done = finish; finish = null; if (!keep) worker?.terminate(); worker = null; done?.(result); };
  return {
    prepare: compile?.prepare,
    async run(code, stdin, emit, check) {
      let js = code, compiled: Compiled | null = null;
      if (compile) {
        compiled = await compile.compile(code, emit, check);
        if (!compiled) return { ok: false };
        ({ js } = compiled);
      }
      return new Promise<RunResult>(resolve => {
        finish = result => {
          const line = result.line !== undefined && compiled ? compiled.lines?.[result.line - 1] : result.line;
          if (!result.ok) resolve({ ...result, line });
          else if (compiled?.result) resolve(compiled.result);
          else if (result.check && compiled?.items) resolve({ ok: true, check: { ...result.check, ok: result.check.ok && compiled.items.every(item => item.ok), items: [...result.check.items, ...compiled.items] } });
          else resolve(result);
        };
        const mine = worker = create();
        let shown = false;
        const page = pageOf(mine, limit, emit);
        mine.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
          if (data.type === "output") emit(data.item);
          else if (data.type === "page") { shown = true; emit({ kind: "page", view: data.view, seen: data.seen, page }); page.answered(data.seen); }
          else if (data.type === "done" && worker === mine) end(data.result, shown && data.result.ok);
        };
        mine.onerror = event => { event.preventDefault(); emit({ kind: "error", text: event.message }); if (worker === mine) end({ ok: false }); };
        if (limit) timer = setTimeout(() => end({ ok: false, timedOut: true }), limit);
        mine.postMessage({ code: js, stdin, lines: compiled ? compiled.lines ?? false : true, check: compiled ? compiled.check : check });
      });
    },
    stop() {
      compile?.stop();
      end({ ok: false });
    },
  };
}

// The page a worker shows: what the visitor does is sent to it, numbered so that its answer can be told apart from an earlier one.
function pageOf(worker: Worker, limit: number | undefined, emit: (item: OutputItem) => void): PageShown & { answered: (seen: number) => void } {
  let sent = 0, timer: ReturnType<typeof setTimeout> | undefined;
  return {
    send(act: PageAct) {
      worker.postMessage({ act, number: ++sent });
      if (limit) {
        clearTimeout(timer);
        timer = setTimeout(() => { worker.terminate(); emit({ kind: "error", text: "Stopped: it did not end." }); }, limit);
      }
      return sent;
    },
    answered(seen) { if (seen >= sent) clearTimeout(timer); },
    close() { clearTimeout(timer); worker.terminate(); },
  };
}
