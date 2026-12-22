// Types on a fresh practice network and prints what comes out, for whoever writes or checks the network book.
//   node scripts/infra/net/try.mjs <unit>/<item>#<topology> [--setup R1 'configuration'] [--fresh] @R1 'command' 'command' @PC1 'ping 10.0.0.1'
//   (a topology in the item's labs; a path ending in .json is a file that holds one). A line that starts with "> " answers a question.
//   Routers and switches start in privileged mode; --fresh: as a learner finds them.
//   node scripts/infra/net/try.mjs --calc "network('10.1.2.3/20')"
import { readFileSync } from 'node:fs';
import { calc, Play, read } from './play.mjs';

const argv = process.argv.slice(2);
if (argv[0] === '--calc') { for (const expr of argv.slice(1)) console.log(`${expr} = ${calc(expr)}`); process.exit(0); }
const [where, ...rest] = argv, [key, name] = where.split('#');
const topology = where.endsWith('.json') ? JSON.parse(readFileSync(where, 'utf8')) : read(`labs/${key}.json`)?.topologies?.[name];
if (!topology) { console.error(`no topology ${where}`); process.exit(1); }
const setup = {}; let fresh = false, on = null; const steps = [];
for (let i = 0; i < rest.length; i++) { if (rest[i] === '--setup') { setup[rest[i + 1]] = rest[i + 2]; i += 2; } else if (rest[i] === '--fresh') fresh = true; else if (/^@[\w-]+$/.test(rest[i])) steps.push([on = rest[i].slice(1)]); else steps.at(-1).push(rest[i]); }
const play = new Play(topology, setup);
for (const text of play.wrong) console.log(`! the setup is refused: ${text}`);
for (const { prompt, line, out } of play.type(steps, !fresh)) process.stdout.write(`${prompt}${line.replace(/^> /, '')}\n${out}`);
