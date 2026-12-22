import type { CheckItem } from '../../lib/code-runner';
import type { Snippet } from '../code-runner/ts-check';

const NO_NAME = [2304, 2552, 2503]; // "Cannot find name": the snippet was refused for want of a name, not by its type

// What an exercise's types make of a piece of code they must allow (or refuse), as one of the things compared.
export function typeItem({ code, problem }: Snippet, allowed: boolean): CheckItem {
  const missing = problem !== null && NO_NAME.includes(problem.code);
  return {
    label: `型の確認：${code}`,
    ok: allowed ? problem === null : problem !== null && !missing,
    want: { text: allowed ? '型のエラーにならない' : '型のエラーになる' },
    got: { text: problem ? problem.text : '型のエラーにならない' },
  };
}
