// Rust in the browser: Miri, the Rust project's own interpreter, compiled to WebAssembly (scripts/lib/rust-files.mjs). It is the real
// compiler up to the point where machine code would be made (types, ownership and borrowing are checked, with its own messages), and then
// runs the program step by step. Used by the lessons' worker (./rust.worker.ts) and by the tests.
import { Exit, wasi, type Tree } from './wasi.ts';

export interface RustRun {
  out: string;
  // What went wrong: the program does not compile, or it panicked; `text` is what Rust says, `line` where (the first).
  error?: { kind: 'compile' | 'panic' | 'crash'; text: string; line?: number };
}
export interface Rust { run: (code: string, listen?: (text: string) => void) => RustRun }

const TARGET = 'x86_64-unknown-linux-gnu';
const FLAGS = ['--edition=2021', '--target', TARGET, '-Awarnings', '-Cdebug-assertions=on', '-Zmiri-ignore-leaks', '-Zmiri-disable-stacked-borrows', '-Zmiri-disable-validation',
  '-Zmiri-disable-alignment-check', '-Zmiri-preemption-rate=0', '-Zmir-opt-level=3', '-Cpanic=abort'];

export function rust(miri: WebAssembly.Module, library: [string, Uint8Array][]): Rust {
  const folder = (...entries: [string, Uint8Array | Tree][]): Tree => new Map(entries);
  const sys = folder(['lib', folder(['rustlib', folder([TARGET, folder(['lib', new Map(library)])])])]);
  return {
    run(code, listen) {
      const root = folder(['sys', sys], ['tmp', folder()], ['main.rs', new TextEncoder().encode(code)]);
      const streams = { 1: { text: '', decoder: new TextDecoder() }, 2: { text: '', decoder: new TextDecoder() } };
      // Another number each time, so that a HashMap's order is as unsettled as it really is.
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const { imports, attach } = wasi({ args: ['miri', '--sysroot', '/sys', 'main.rs', ...FLAGS, `-Zmiri-seed=${seed}`], root,
        write(stream, bytes) {
          const { decoder } = streams[stream], text = decoder.decode(bytes, { stream: true });
          if (streams[stream].text.length < 400_000) streams[stream].text += text;
          if (stream === 1 && text) listen?.(text);
        } });
      let status = 0, crash: unknown;
      try {
        const { exports } = new WebAssembly.Instance(miri, imports);
        attach(exports.memory as WebAssembly.Memory);
        (exports._start as () => void)();
      } catch (error) { if (error instanceof Exit) status = error.code; else crash = error; }
      const out = streams[1].text, said = streams[2].text;
      const error = explain(said);
      // A panic ends the interpreter with an error of its own, after the panic's words.
      if (crash !== undefined && error?.kind !== 'panic') return { out, error: { kind: 'crash', text: String(crash) } };
      return { out, ...((crash !== undefined || status !== 0) && error && { error }) };
    },
  };
}

// Rust's words without the ones about the tool that says them.
function explain(said: string): RustRun['error'] {
  const panic = /thread '([^']*)' panicked at main\.rs:(\d+):\d+:\n([\s\S]*?)\n(?:note: |thread '|error: |$)/.exec(said);
  if (panic) return { kind: 'panic', text: `thread '${panic[1]}' panicked at main.rs:${panic[2]}:\n${panic[3]}`, line: Number(panic[2]) };
  const elsewhere = /thread '([^']*)' panicked at \S+:\d+:\d+:\n([\s\S]*?)\n(?:note: |thread '|error: |$)/.exec(said);
  if (elsewhere) return { kind: 'panic', text: `thread '${elsewhere[1]}' panicked:\n${elsewhere[2]}` };
  const text = said.replace(/\n*error: aborting due to[\s\S]*$/, '').replace(/^ *= note: this error originates in the macro .*\n?/gm, '').trimEnd();
  if (!text) return undefined;
  const line = /^ *--> main\.rs:(\d+):/m.exec(text);
  return { kind: 'compile', text, ...(line && { line: Number(line[1]) }) };
}

// The files of a pack (scripts/lib/rust-files.mjs), its bytes shared.
export function unpack(pack: Uint8Array): [string, Uint8Array][] {
  const view = new DataView(pack.buffer, pack.byteOffset, pack.byteLength), files: [string, Uint8Array][] = [];
  for (let at = 0; at < pack.length;) {
    const name = view.getUint32(at, true), size = view.getUint32(at + 4, true);
    files.push([new TextDecoder().decode(pack.subarray(at + 8, at + 8 + name)), pack.subarray(at + 8 + name, at + 8 + name + size)]);
    at += 8 + name + size;
  }
  return files;
}
