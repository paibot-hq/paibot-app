import { asRoot } from '../../lab.ts';
import type { World } from '../../shell/machine.ts';
import type { TaskCheck } from './tasks.ts';

// Each check of a task on its own copy of the computers as they stand, so that looking changes nothing. Loaded with the terminal's shell.
export async function gradeTask(world: World, checks: readonly TaskCheck[]): Promise<boolean[]> {
  const marks: boolean[] = [];
  for (const { state, on } of checks) {
    try { marks.push((await asRoot(world.clone(), state, on)).status === 0); } catch (error) { console.error(error); marks.push(false); }
  }
  return marks;
}
