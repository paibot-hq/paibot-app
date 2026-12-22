import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import './shell/commands/index.ts';
import { newWorld } from './lab.ts';
import { openScript, runLines, runSetup } from './shell/driver.ts';
import { normal } from '../../../scripts/infra/normal.mjs';

// The practice shell prints what a real Ubuntu 24.04 printed (`real` in each case, kept by scripts/infra/compare.mjs --record).
const dir = new URL('./cases/', import.meta.url);
for (const file of readdirSync(dir).filter(name => name.endsWith('.json'))) {
  for (const c of JSON.parse(readFileSync(new URL(file, dir), 'utf8'))) {
    test(`${file.slice(0, -5)}: ${c.name}`, async () => {
      const world = newWorld();
      if (c.setup) await runSetup(world, c.setup, c.machine);
      const { sh, host } = await openScript(world, { machine: c.machine, user: c.user, cwd: c.cwd });
      const results = await runLines(sh, host, c.lines);
      results.forEach(({ run, out, status }, i) => {
        if (c.lines[i].skip) return;
        assert.ok(c.real?.[i], `$ ${run}: not recorded yet`);
        assert.equal(normal(out, c.ignore), c.real[i].out, `$ ${run}`);
        assert.equal(status, c.real[i].status, `$ ${run}: exit status`);
      });
    });
  }
}
