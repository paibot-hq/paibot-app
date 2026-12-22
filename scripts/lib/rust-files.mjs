// What the Rust lessons (/programming/rust) load into the learner's browser: Miri, the interpreter made by the Rust project, compiled to
// WebAssembly, and what the compiler knows of the standard library, both from the npm package @live-codes/wasm-rustc. An interpreter
// needs only the descriptions in the library's files (lib.rmeta), not the machine code beside them, so they are packed again without it
// (and without the crates no lesson uses), in two files because a static asset may be 25 MiB at most. vite.config.ts serves them, and the
// tests read them, from here.
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const dir = dirname(createRequire(import.meta.url).resolve('@live-codes/wasm-rustc/package.json'));
export const RUST_VERSION = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version;
const LIBRARY = join(dir, 'lib/rustlib/x86_64-unknown-linux-gnu/lib');
const MIRI = join(dir, 'bin', readdirSync(join(dir, 'bin')).find(name => name.startsWith('miri')));
const UNUSED = /^lib(test|proc_macro|getopts|unicode_width|sysroot)-/;

// The lib.rmeta of an archive (ar), as an archive of its own.
function descriptions(archive) {
  for (let at = 8; at < archive.length;) {
    const name = archive.toString('latin1', at, at + 16).trim(), size = Number(archive.toString('latin1', at + 48, at + 58));
    if (name.startsWith('lib.rmeta')) {
      const end = at + 60 + size;
      return Buffer.concat([archive.subarray(0, 8), archive.subarray(at, end), size % 2 ? Buffer.from('\n') : Buffer.alloc(0)]);
    }
    at += 60 + size + size % 2;
  }
  throw new Error('no lib.rmeta');
}
export function rustLibrary() {
  return readdirSync(LIBRARY).filter(name => name.endsWith('.rlib.gz') && !UNUSED.test(name)).sort()
    .map(name => [name.slice(0, -3), descriptions(gunzipSync(readFileSync(join(LIBRARY, name))))]);
}
export const rustMiri = () => gunzipSync(readFileSync(MIRI));

// A pack is, for each file, the lengths of its name and its content (32 bits each, little-endian), the name, the content; all are gzipped (called .bin so that no server
// takes that for how it is sent).
const pack = files => gzipSync(Buffer.concat(files.flatMap(([name, bytes]) => {
  const head = Buffer.alloc(8);
  head.writeUInt32LE(name.length, 0);
  head.writeUInt32LE(bytes.length, 4);
  return [head, Buffer.from(name), bytes];
})), { level: 9 });
let made;
// The files as they are served, by name (src/tools/programming/rust/miri.ts reads them).
export function rustFiles() {
  if (made) return made;
  const library = rustLibrary(), core = library.filter(([name]) => name.startsWith('libcore-'));
  return made = { 'miri.bin': readFileSync(MIRI), 'core.bin': pack(core), 'std.bin': pack(library.filter(file => !core.includes(file))) };
}
