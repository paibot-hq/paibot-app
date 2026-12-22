/// <reference lib="webworker" />
// Runs the Rust lessons' programs in the learner's browser (./miri.ts), and compares an exercise's with its answer (./judge.ts). Some 45 MB
// are loaded from this site first (/rust/<version>/, vite.config.ts); the browser keeps them.
import { outputBuffer, type WorkerMessage } from '../../../lib/code-runner';
import { judgeRust, type RustSpec } from './judge';
import { rust, unpack, type Rust } from './miri';

const post = (message: WorkerMessage) => postMessage(message);
declare const __RUST_VERSION__: string; // vite.config.ts
const BASE = `/rust/${__RUST_VERSION__}/`;
// Kept in the browser's cache storage, so that it is loaded once and not at every visit (where that is not allowed, it is just loaded).
const kept = (async () => {
  try {
    for (const name of await caches.keys()) if (name.startsWith('rust-') && name !== `rust-${__RUST_VERSION__}`) await caches.delete(name);
    return await caches.open(`rust-${__RUST_VERSION__}`);
  } catch { return null; }
})();
async function load(name: string) {
  const cache = await kept, url = BASE + name;
  let response = await cache?.match(url).catch(() => undefined);
  if (!response) {
    response = await fetch(url);
    if (!response.ok) throw new Error(`${name}: ${response.status}`);
    await cache?.put(url, response.clone()).catch(() => {});
  }
  return new Response(response.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
const machine: Promise<Rust> = (async () => {
  const [miri, core, std] = await Promise.all([
    load('miri.bin').then(bytes => WebAssembly.compile(bytes)), load('core.bin'), load('std.bin'),
  ]);
  return rust(miri, [...unpack(new Uint8Array(core)), ...unpack(new Uint8Array(std))]);
})();
machine.then(() => post({ type: 'ready' }), error => setTimeout(() => { throw error; }));

self.onmessage = async ({ data: { code, check } }: MessageEvent<{ code: string; check?: RustSpec }>) => {
  const made = await machine;
  // Each program has the page's whole time limit to itself, however many an exercise's judging runs.
  const timed: Rust = { run: (...given) => { post({ type: 'begin' }); return made.run(...given); } };
  const out = outputBuffer(item => post({ type: 'output', item }));
  // The run keeps this worker busy, so what is printed is passed on from here and not when a timer says.
  let last = performance.now();
  const run = timed.run(code, text => { out.write('stdout', text); if (performance.now() - last > 100) { out.flush(); last = performance.now(); } });
  out.flush();
  if (run.error) {
    const { text, line } = run.error;
    post({ type: 'output', item: { kind: 'error', text, line } });
    return post({ type: 'done', result: { ok: false, line } });
  }
  post({ type: 'done', result: { ok: true, ...(check && { check: judgeRust(timed, code, check, run) }) } });
};
