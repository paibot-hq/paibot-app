// How the kubelet and the network look into a container: a command for a probe, and what answers on a port. The shell and the programs that run there are in
// ./pod-shell.ts, the files in ./files.ts.
import type { Box, Cluster, Container, Thing } from './cluster.ts';
import { answer, runIn } from './pod-shell.ts';

export { REASONS } from './pod-shell.ts';
export interface World { k: Cluster; pod: Thing; c: Container; box: Box; at: number }
// What answers on a port of a pod, asked from inside it or by the kubelet.
export const inPod = ({ k, pod, at }: { k: Cluster; pod: Thing; at: number }, port: number, path = '/', inner = false): { page: string; status?: number } | { error: 'refused' } => answer(k, pod, port, path, at, inner) ?? { error: 'refused' };
// A command for a probe: its status and what it said, or null when it would still be running after `limit`.
export function ask(w: World, words: string[], limit: number): { status: number; said: string } | null {
  const { status, out, took } = runIn(w.k, w.pod, w.c, { ...w.box, busy: {} }, words);
  return took * 1000 > limit ? null : { status, said: out.trim() };
}
