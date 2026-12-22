// Compares the practice network (src/tools/infra/net) with real software on random networks: routes, OSPF and pings with FRR, spanning tree
// with the Linux kernel's bridge. Needs a running privileged container `frr` with FRR, iproute2, ping and Python 3 (real.py says more).
//
//   node scripts/infra/net/compare/compare.mjs [--routing 40] [--tree 40] [--from 1] [--at-once 24] [--only r7,t12] [--keep file.json] [--again file.json]
//
// --keep writes the cases with what the real software made of them; --again compares such a file once more, without the container.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { differences, routingCase, treeCase } from './cases.mjs';

const option = (name, other) => { const at = process.argv.indexOf(`--${name}`); return at < 0 ? other : process.argv[at + 1]; };
let pairs;
if (option('again')) pairs = JSON.parse(readFileSync(option('again'), 'utf8'));
else {
  const from = Number(option('from', 1)), run = (n, make) => Array.from({ length: Number(n) }, (_, k) => make(from + k));
  const cases = option('only') ? option('only').split(',').map(id => (id[0] === 'r' ? routingCase : treeCase)(Number(id.slice(1)))) : [...run(option('routing', 40), routingCase), ...run(option('tree', 40), treeCase)];
  const where = '/tmp/real.py', began = Date.now();
  execFileSync('docker', ['cp', new URL('./real.py', import.meta.url).pathname, `frr:${where}`], { stdio: 'ignore' });
  const real = JSON.parse(execFileSync('docker', ['exec', '-i', 'frr', 'python3', '-I', where, option('at-once', '24')], { input: JSON.stringify(cases), maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'inherit'] }));
  console.log(`${cases.length} networks built in ${Math.round((Date.now() - began) / 1000)} s`);
  pairs = cases.map((c, n) => ({ case: c, real: real[n] }));
  if (option('keep')) writeFileSync(option('keep'), JSON.stringify(pairs));
}
const sum = {}, kinds = { routing: [0, 0], tree: [0, 0] };
let open = 0, known = [];
for (const { case: c, real } of pairs) {
  kinds[c.kind][1]++;
  if (real.error || !real.settled) { console.log(`${c.id}: ${real.error ?? 'did not settle'}`); continue; }
  const found = differences(c, real);
  for (const [name, n] of Object.entries(found.count)) sum[name] = (sum[name] ?? 0) + n;
  open += found.open.length; known.push(...found.known.map(text => `${c.id} ${text}`));
  if (!found.out.length) kinds[c.kind][0]++; else console.log(`${c.id}:\n  ${found.out.join('\n  ')}`);
}
if (known.length) console.log(`known differences (nearOnly and ownDefault in cases.mjs): ${known.join('; ')}`);
console.log(`the same: routing ${kinds.routing.join(' of ')}, spanning tree ${kinds.tree.join(' of ')} (${Object.entries(sum).map(([name, n]) => `${n} ${name}`).join(', ')}; ${open} pings left out, their answer hangs on which equal way is taken or on a known difference)`);
if (kinds.routing[0] < kinds.routing[1] || kinds.tree[0] < kinds.tree[1]) process.exitCode = 1;
