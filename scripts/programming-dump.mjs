// The Python lessons of /programming as JSON, for scripts/verify_programming.py: { "<lesson>": Lesson, ... }.
import { readdirSync } from 'node:fs';

const dir = new URL('../src/tools/programming/lessons/python/', import.meta.url);
const out = {};
for (const file of readdirSync(dir).filter(name => name.endsWith('.ts')).sort()) out[file.slice(0, -3)] = (await import(new URL(file, dir))).default;
process.stdout.write(JSON.stringify(out));
