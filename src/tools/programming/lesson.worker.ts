/// <reference lib="webworker" />
// Runs one program of the JavaScript and TypeScript lessons, in the learner's browser: what it prints, the page it makes (a document kept
// here, drawn by ./page-view.tsx), and, for an exercise, how it compares with the answer. With a page the worker stays after the run
// and answers what the visitor does; otherwise it is thrown away (lib/js-runner.ts).
import { outputBuffer, type WorkerMessage } from '../../lib/code-runner';
import { judgeJs, type JsSpec } from '../../lib/js-judge';
import { clock, errorLine, errorText, runProgram } from '../../lib/js-program';
import { PageDocument, type PageAct } from '../../lib/mini-dom';
import { practiceFetch } from './practice-server';

type Start = { code: string; lines: boolean | number[]; check?: { page?: string; spec?: JsSpec } };
const post = (message: WorkerMessage) => postMessage(message);
const out = outputBuffer(item => post({ type: 'output', item }));
let code = '', lines: Start['lines'] = true, failed: { line?: number } | null = null;
let page: PageDocument | undefined, seen = 0, drawing = false;

const lineOf = (line: number | undefined) => (line === undefined ? undefined : Array.isArray(lines) ? lines[line - 1] : lines ? line : undefined);
function report(error: unknown, at = errorLine(error, code)) {
  failed ??= { line: at };
  const line = lineOf(at);
  out.flush();
  post({ type: 'output', item: { kind: 'error', text: line ? `${errorText(error)} (${line}行目)` : errorText(error), line } });
}
// The page as it is once everything due now has happened, however many changes that was.
function draw() {
  if (!page || drawing) return;
  drawing = true;
  queueMicrotask(() => { drawing = false; out.flush(); post({ type: 'page', view: page!.view(), seen }); });
}

// An engine says nothing of where a mistake in the grammar is, except to a script loaded from a file: this loads the code as one,
// inside a function that is never called.
const grammarLine = (text: string) => new Promise<number | undefined>(resolve => {
  let worker: Worker | null = null;
  const done = (line?: number) => { clearTimeout(timer); worker?.terminate(); resolve(line); };
  const timer = setTimeout(done, 1000);
  try {
    worker = new Worker(URL.createObjectURL(new Blob([`"use strict"; (async () => {${text}\n});`], { type: 'text/javascript' })));
    worker.onerror = event => { event.preventDefault(); done(event.lineno ? Math.min(event.lineno, text.split('\n').length) : undefined); };
  } catch { done(); }
});

self.addEventListener('unhandledrejection', event => { event.preventDefault(); report(event.reason); });
self.onmessage = async ({ data }: MessageEvent<Start | { act: PageAct; number: number }>) => {
  if ('act' in data) {
    seen = data.number;
    page?.act(data.act);
    draw();
    return;
  }
  ({ code, lines } = data);
  const { page: html, spec } = data.check ?? {};
  const time = clock(report);
  if (html !== undefined) page = new PageDocument(html, { changed: draw, report });
  draw();
  try {
    await runProgram(code, { write: (kind, text) => { out.write(kind, text); }, clock: time, page, fetch: practiceFetch(time) });
  } catch (error) {
    report(error, error instanceof SyntaxError && !errorLine(error, code) ? await grammarLine(code) : errorLine(error, code));
  }
  const check = !failed && spec ? await judgeJs(code, spec, practiceFetch) : undefined;
  out.flush();
  post({ type: 'done', result: failed ? { ok: false, line: (failed as { line?: number }).line } : { ok: true, check } });
};
