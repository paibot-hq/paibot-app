// Relational algebra for databases/relational's demos (./relational.tsx): a relation is its attributes and its tuples, a set (no
// tuple twice). Apart so that the tests can check it against SQLite and the lesson (../../databases-relational-demos.test.mjs).

export type Value = string | number;
export interface Relation { attrs: readonly string[]; rows: readonly (readonly Value[])[] }

export const ANIMALS: Relation = {
  attrs: ['個体番号', '名前', '種', '水槽番号'],
  rows: [[11, 'ハナ', 'ラッコ', 'A'], [12, 'ソラ', 'ラッコ', 'A'], [13, 'ハナ', 'アシカ', 'B'], [14, 'リク', 'アシカ', 'B'], [15, 'モモ', 'カメ', 'C']],
};
export const TANKS: Relation = {
  attrs: ['水槽番号', '場所', '水温'],
  rows: [['A', '本館', 12], ['B', '別館', 12], ['C', '本館', 25], ['D', '別館', 25]],
};

const distinct = (rows: readonly (readonly Value[])[]) => rows.filter((row, at) => rows.findIndex(other => other.every((x, i) => x === row[i])) === at);

export const select = (r: Relation, attr: string, value: Value): Relation => ({ attrs: r.attrs, rows: r.rows.filter(row => row[r.attrs.indexOf(attr)] === value) });
export const project = (r: Relation, attrs: readonly string[]): Relation => ({ attrs, rows: distinct(r.rows.map(row => attrs.map(a => row[r.attrs.indexOf(a)]))) });
export const naturalJoin = (r: Relation, s: Relation): Relation => {
  const shared = r.attrs.filter(a => s.attrs.includes(a)), rest = s.attrs.filter(a => !shared.includes(a));
  const rows = r.rows.flatMap(x => s.rows.filter(y => shared.every(a => x[r.attrs.indexOf(a)] === y[s.attrs.indexOf(a)])).map(y => [...x, ...rest.map(a => y[s.attrs.indexOf(a)])]));
  return { attrs: [...r.attrs, ...rest], rows };
};

// The animals after some moved to another tank (`tanks`: the tank of each row), and the tanks nobody is in.
export const moved = (tanks: readonly string[]): Relation => ({ attrs: ANIMALS.attrs, rows: ANIMALS.rows.map((row, i) => [...row.slice(0, 3), tanks[i]]) });
export const vacant = (tanks: readonly string[]) => TANKS.rows.map(row => String(row[0])).filter(tank => !tanks.includes(tank));

// The operations of the build demo, applied one after another to the animals.
export type Op = { kind: 'join' } | { kind: 'select'; attr: string; value: Value } | { kind: 'project'; attr: string };
export const OPS = {
  join: { kind: 'join' },
  cold: { kind: 'select', attr: '水温', value: 12 },
  sealion: { kind: 'select', attr: '種', value: 'アシカ' },
  species: { kind: 'project', attr: '種' },
  name: { kind: 'project', attr: '名前' },
  degrees: { kind: 'project', attr: '水温' },
} as const satisfies Record<string, Op>;
export type OpName = keyof typeof OPS;

// Why an operation cannot be applied now, or null.
export function refusal(now: Relation, op: Op, done: readonly OpName[]): string | null {
  if (op.kind === 'join') {
    if (done.includes('join')) return '水槽の表とは、もうつないであります。';
    return now.attrs.includes('水槽番号') ? null : '「水槽番号」の列が消えているので、水槽の表とつなぐ手がかりがありません。1つ戻りましょう。';
  }
  if (now.attrs.includes(op.attr)) return null;
  const inTanks = TANKS.attrs.includes(op.attr) && !done.includes('join');
  return `いまの表に「${op.attr}」の列がありません。${!inTanks ? '前の射影で落としてしまいました。1つ戻りましょう。' : now.attrs.includes('水槽番号') ? '水槽の表にある列です。' : '水槽の表にある列ですが、つなぐ手がかりの水槽番号を、前の射影で落としてしまいました。1つ戻りましょう。'}`;
}

export interface Step { op: OpName | null; relation: Relation; merged: number }
export function run(names: readonly OpName[]): Step[] {
  const steps: Step[] = [{ op: null, relation: ANIMALS, merged: 0 }];
  for (const name of names) {
    const op: Op = OPS[name], now = steps[steps.length - 1].relation;
    const relation = op.kind === 'join' ? naturalJoin(now, TANKS) : op.kind === 'select' ? select(now, op.attr, op.value) : project(now, [op.attr]);
    steps.push({ op: name, relation, merged: op.kind === 'project' ? now.rows.length - relation.rows.length : 0 });
  }
  return steps;
}

// The questions: what is asked for and the conditions it needs. An answer with the right values but other conditions is a coincidence.
export const TASKS = [
  { id: 'species', text: '12℃ の水槽にいるのは、どんな種？', attr: '種', needs: ['cold'] },
  { id: 'names', text: '12℃ の水槽にいる生き物の名前は？', attr: '名前', needs: ['cold'] },
  { id: 'degrees', text: 'アシカのいる水槽の水温は？', attr: '水温', needs: ['sealion'] },
] as const satisfies readonly { id: string; text: string; attr: string; needs: readonly OpName[] }[];
export type Task = (typeof TASKS)[number];
export const answerOf = (task: Task) => project(run(['join', ...task.needs]).at(-1)!.relation, [task.attr]);

export type Verdict = 'going' | 'right' | 'lucky' | 'wrong';
export function verdict(task: Task, names: readonly OpName[]): Verdict {
  const now = run(names).at(-1)!.relation;
  if (now.attrs.length > 1) return 'going';
  if (now.attrs[0] !== task.attr) return 'wrong';
  const chosen = [...new Set(names.filter(name => OPS[name].kind === 'select'))].sort().join();
  const want = answerOf(task), same = want.rows.length === now.rows.length && want.rows.every(row => now.rows.some(other => other[0] === row[0]));
  return chosen === [...task.needs].sort().join() ? 'right' : same ? 'lucky' : 'wrong';
}
