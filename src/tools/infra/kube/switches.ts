// `practice-cluster`: how a lab's setup (run by root) makes the cluster the lesson needs: parts put in that a new cluster does not have, parts taken out.
// Not a command of the real world, and never shown to a learner. A family adds its own switches here.
import { programs, type Ctx } from '../shell/shell.ts';
import { cluster, step, type Cluster } from './cluster.ts';
import { Refused } from './manifest.ts';

export const SWITCHES: Record<string, { help: string; run: (k: Cluster, words: string[], ctx: Ctx) => void }> = {};
programs({
  'practice-cluster': (ctx, args) => {
    const k = cluster(ctx.m), [name, ...words] = args;
    if (!k) return ctx.fail('練習用のクラスタが用意されていません', 1);
    if (!SWITCHES[name]) { ctx.err(`practice-cluster: ${name ?? '名前を書いてください'}\n${Object.entries(SWITCHES).map(([key, { help }]) => `  ${key.padEnd(16)}${help}\n`).join('')}`); return 2; }
    try { SWITCHES[name].run(k, words, ctx); step(k); return 0; } catch (error) { if (error instanceof Refused) { ctx.err(`practice-cluster: ${error.message}\n`); return 1; } throw error; }
  },
});
