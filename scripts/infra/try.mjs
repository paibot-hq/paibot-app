// Types command lines on a fresh practice computer and prints what comes out, for whoever writes or checks the Linux book.
//   node scripts/infra/try.mjs [--real] [--cluster | --cluster=nodes | --cluster=bare | --cluster=old] [--root] [--on server01] [--cwd dir] [--setup 'script run by root'] 'line' ['line' ...]
// A line may end in ' <<< typed' + 'typed' for its prompts or its screen: 'vi memo <<< ihello<Esc>:wq<Enter>'.
// --real: on a real Ubuntu 24.04 too (a new container; scripts/infra/real/Dockerfile), below the practice one where they differ.
import { spawnSync } from 'node:child_process';
import { asRoot, clusterWorld, newWorld } from '../../src/tools/infra/lab.ts';
import { openScript, runLines } from '../../src/tools/infra/shell/driver.ts';
import { normal } from './normal.mjs';

const argv = process.argv.slice(2);
const options = { user: 'student', machine: 'pc01', cwd: '', setup: '' };
let real = false, cluster = false;
while (argv[0]?.startsWith('--')) {
  const flag = argv.shift();
  if (flag === '--real') real = true; else if (flag === '--cluster') cluster = true; else if (/^--cluster=(nodes|bare|old)$/.test(flag)) cluster = flag.slice(10); else if (flag === '--root') options.user = 'root'; else if (flag === '--on') options.machine = argv.shift(); else if (flag === '--cwd') options.cwd = argv.shift(); else if (flag === '--setup') options.setup = argv.shift(); else throw new Error(`unknown ${flag}`);
}
const lines = argv.map(line => { const [run, ...type] = line.split(' <<< '); return { run, ...(type.length && { type }) }; });
const world = cluster ? await clusterWorld(cluster === true ? options.machine : 'pc01', cluster) : newWorld();
if (options.setup) { const { out } = await asRoot(world, options.setup, options.machine); if (out) console.log(`[setup prints] ${out}`); }
const { sh, host } = await openScript(world, options);
const mine = await runLines(sh, host, lines);
let theirs = [];
if (real) {
  const run = (...args) => spawnSync('docker', args, { encoding: 'utf8', ...(args[0] === 'exec' && { input: JSON.stringify({ ...options, lines }) }) }).stdout.trim();
  const id = run('run', '-d', '--rm', '--label', 'linux-verify=init', '--hostname', 'pc01', '--privileged', '--cgroupns=private', '--tmpfs', '/run', process.env.LINUX_REAL ?? 'linux-real');
  for (let n = 0; n < 100 && !/running|degraded/.test(run('exec', id, 'systemctl', 'is-system-running')); n++) await new Promise(resolve => setTimeout(resolve, 200));
  try { theirs = JSON.parse(run('exec', '-i', id, 'python3', '/drive.py')); } finally { run('rm', '-f', id); }
}
mine.forEach((r, i) => {
  console.log(`${options.user === 'root' ? '#' : '$'} ${r.run}\n${r.out.replace(/\n?$/, '\n').replace(/^\n$/, '')}${r.status ? `[status ${r.status}]\n` : ''}`.trimEnd());
  if (host.lastView.length && lines[i].type) console.log(`[last screen]\n${host.lastView.join('\n').trimEnd()}`);
  const t = theirs[i];
  if (real && (!t || normal(t.out).trimEnd() !== normal(r.out).trimEnd() || t.status !== r.status)) console.log(`  ≠ REAL: ${t ? `${t.out.trimEnd()}${t.status ? `\n[status ${t.status}]` : ''}` : 'nothing'}`);
});
