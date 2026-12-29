// node scripts/infra/compare.mjs [--record] <container> <case file .json>...
// Runs each case on the practice shell and in a real Ubuntu container (./real/Dockerfile) and shows where the output or the exit
// status differs. A case file is a list of {name, setup?, user?, cwd?, lines: ["command" | {run, type?: ["typed at a prompt"], skip?: "why
// it differs on purpose"}], ignore?: ["regex of what may differ", ...], machine?: "server01" (the practice shell's; the real one is the same), real?: [...]}. --record keeps what the real one printed in the
// file (`real`), which src/tools/infra/shell.test.mjs then compares with, without Docker.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import '../../src/tools/infra/shell/commands/index.ts';
import { makeWorld, openScript, runLines, runSetup } from '../../src/tools/infra/shell/driver.ts';
import { normal } from './normal.mjs';
const argv = process.argv.slice(2);
const record = argv[0] === '--record' && argv.shift();
const [container, ...files] = argv;
const reset = "pkill -KILL -u student 2>/dev/null; rm -rf /home/student /tmp/* ; mkdir /home/student; cp -r /etc/skel/. /home/student; touch /home/student/.sudo_as_admin_successful; chown -R student:student /home/student; chmod 750 /home/student; ";
let bad = 0, total = 0;
for (const file of files) {
  const cases = JSON.parse(readFileSync(file, 'utf8'));
  for (const c of cases) await one(c);
  if (record) writeFileSync(file, `${JSON.stringify(cases, null, 1)}\n`);
}
console.log(`${total} lines, ${bad} differ`);

async function one(c) {
  const world = makeWorld();
  const noise = c.setup ? await runSetup(world, c.setup, c.machine) : '';
  if (noise.trim()) console.log(`!! ${c.name}: setup printed on the practice shell:\n${noise}`);
  const { sh, host } = await openScript(world, { machine: c.machine, user: c.user, cwd: c.cwd });
  let sim;
  try { sim = await runLines(sh, host, c.lines); } catch (error) { console.log(`!! ${c.name}: practice shell crashed: ${error.stack}`); bad++; return; }
  const r = spawnSync('docker', ['exec', '-i', container, 'python3', '/drive.py'], { input: JSON.stringify({ ...c, setup: reset + (c.setup ?? '') }), encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.stderr.trim()) console.log(`!! ${c.name}: real: ${r.stderr.trim().slice(0, 600)}`);
  let real; try { real = JSON.parse(r.stdout); } catch { console.log(`!! ${c.name}: no result ${r.stdout}`); bad++; return; }
  if (record) c.real = real.map(({ out, status }) => ({ out: normal(out, c.ignore), status }));
  sim.forEach((s, i) => {
    total++;
    const q = real[i]; if (!q) return;
    const a = normal(s.out, c.ignore), b = normal(q.out, c.ignore);
    if (a === b && s.status === q.status) return;
    if ((c.lines[i].skip ?? false)) return;
    bad++;
    console.log(`--- ${c.name} $ ${s.run}\n[practice ${s.status}]\n${a}\n[real ${q.status}]\n${b}`);
  });
}
