import { useState, type ReactNode } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, MiniTable, Note, PressGrid, Segments, Status, f } from '../kit';
import { ANIMALS, OPS, TANKS, TASKS, moved, naturalJoin, refusal, run, vacant, verdict, type OpName } from './relational-math';

// databases/relational's demos. pairs (step 5): the Cartesian product as a grid, the join as the cells whose numbers agree; a press
// moves an animal to another tank. build (step 6): join, select and project in any order, to answer a question.

const tankIds = TANKS.rows.map(row => String(row[0]));
const home = ANIMALS.rows.map(row => String(row[3]));
// The long attribute names on two lines, so that six columns fit a phone.
const heads: Record<string, ReactNode> = { 個体番号: <>個体<br />番号</>, 水槽番号: <>水槽<br />番号</> };

function Pairs() {
  const [mode, setMode] = useState<'all' | 'match'>('all');
  const [tanks, setTanks] = useState<readonly string[]>(home);
  const [last, setLast] = useState<string | null>(null);
  const matching = mode === 'match', joined = naturalJoin(moved(tanks), TANKS), empty = vacant(tanks);
  const pick = (row: number, column: number) => {
    const to = tankIds[column];
    setMode('match');
    setLast(to === tanks[row] ? `${ANIMALS.rows[row][1]}（${ANIMALS.rows[row][0]}番）は、もう ${to} にいます。` : `${ANIMALS.rows[row][1]}（${ANIMALS.rows[row][0]}番）の水槽番号を ${to} に書き換えました。`);
    setTanks(tanks.map((tank, i) => i === row ? to : tank));
  };
  const show = (next: 'all' | 'match') => { setMode(next); setLast(null); };
  return <DemoCard title="番号の合う組だけを残す">
    <Segments label="残す組" value={mode} onChange={show} options={[{ value: 'all', label: '全部の組（直積）' }, { value: 'match', label: '番号が合う組（結合）' }]} />
    <PressGrid label="生き物と水槽の組" corner="水槽" rows={ANIMALS.rows.map((row, i) => `${row[0]} ${row[1]}（${tanks[i]}）`)} columns={tankIds} onPick={pick}
      name={(r, c) => `${ANIMALS.rows[r][0]}番の${ANIMALS.rows[r][1]}と水槽 ${tankIds[c]} の組`}
      cell={(r, c) => tanks[r] === tankIds[c] ? { text: '○', tone: matching ? 'on' : undefined } : { text: matching ? '' : '×', tone: matching ? 'dim' : undefined }} />
    <Status>{last ?? (matching ? `${ANIMALS.rows.length * tankIds.length} 組のうち、番号が合うのは ${joined.rows.length} 組です。` : `${ANIMALS.rows.length} × ${tankIds.length} ＝ ${ANIMALS.rows.length * tankIds.length} 組。番号が合う組は ○、合わない組は × です。`)}</Status>
    {matching && <>
      <MiniTable compact label="つないだ表" head={joined.attrs.map(a => heads[a] ?? a)} rows={joined.rows} tone={(_, c) => c === 3 ? 'on' : undefined} />
      <Note>{empty.length ? `結果に出てこない水槽：${empty.join('、')}（指している生き物がいない）` : 'どの水槽にも生き物がいるので、全部の水槽が結果に出ています。'}</Note>
    </>}
    <Note>マスを押すと、その生き物が、その列の水槽へ引っ越します。</Note>
  </DemoCard>;
}

const groups: { label: string; ops: { name: OpName; text: string }[] }[] = [
  { label: '結合', ops: [{ name: 'join', text: '水槽の表とつなぐ' }] },
  { label: '選択', ops: [{ name: 'cold', text: '水温＝12 の行' }, { name: 'sealion', text: '種＝アシカ の行' }] },
  { label: '射影', ops: [{ name: 'species', text: '種の列' }, { name: 'name', text: '名前の列' }, { name: 'degrees', text: '水温の列' }] },
];

// The expression so far, each operation around the ones before it: π種(σ水温=12(生き物 ⋈ 水槽)).
const expression = (names: readonly OpName[]) => names.reduce<ReactNode>((inside, name) => {
  const op = OPS[name];
  return op.kind === 'join' ? <>{inside} ⋈ 水槽</> : op.kind === 'select' ? <>σ<sub>{op.attr}＝{op.value}</sub>({inside})</> : <>π<sub>{op.attr}</sub>({inside})</>;
}, '生き物');

function Build() {
  const [taskId, setTaskId] = useState<(typeof TASKS)[number]['id']>('species');
  const [names, setNames] = useState<readonly OpName[]>([]);
  const [error, setError] = useState<string | null>(null);
  const task = TASKS.find(t => t.id === taskId)!;
  const steps = run(names), now = steps[steps.length - 1], result = verdict(task, names);
  const set = (next: readonly OpName[]) => { setNames(next); setError(null); };
  const press = (name: OpName) => {
    const why = refusal(now.relation, OPS[name], names);
    if (why) setError(why); else set([...names, name]);
  };
  const size = `${now.relation.rows.length}行${now.relation.attrs.length}列`;
  const op = now.op && OPS[now.op];
  const happened = !op ? '生き物の表から始めます。'
    : op.kind === 'join' ? `水槽の表とつながり、${size}になりました。`
      : op.kind === 'select' ? (now.relation.rows.length ? `${op.attr}が ${op.value} の行だけを残して、${size}です。` : `${op.attr}が ${op.value} の行はありません。`)
        : now.merged ? `${op.attr}の列だけを残しました。同じ行が重なったので、${now.merged + now.relation.rows.length}行が ${now.relation.rows.length}行にまとまりました。` : `${op.attr}の列だけを残して、${size}です。`;
  const judged = result === 'right' ? '正解です。' : result === 'lucky' ? '値は答えと同じですが、たまたまです。お題の条件で選んでいないので、データが変われば外れます。' : result === 'wrong' ? 'でも、お題の答えにはなっていません。1つ戻って考え直しましょう。' : '';
  return <DemoCard title="技を重ねて、答えを出す">
    <Segments label="お題" value={taskId} onChange={next => { setTaskId(next); set([]); }} options={[{ value: 'species', label: 'お題1' }, { value: 'names', label: 'お題2' }, { value: 'degrees', label: 'お題3' }]} />
    <p style={{ margin: 0, fontWeight: 700 }}>{task.text}</p>
    {groups.map(group => <div key={group.label} style={{ display: 'grid', gap: '.25rem' }}>
      <span style={{ fontSize: '.85rem', fontWeight: 600, color: 'var(--muted)' }}>{group.label}</span>
      <div className={f.row} role="group" aria-label={group.label}>
        {group.ops.map(({ name, text }) => <button key={name} type="button" className={f.button} style={{ paddingInline: '.6rem' }} onClick={() => press(name)}>{text}</button>)}
      </div>
    </div>)}
    <p style={{ margin: 0, lineHeight: 2, overflowWrap: 'anywhere' }}>{expression(names)}</p>
    <MiniTable compact label="いまの表" head={now.relation.attrs.map(a => heads[a] ?? a)} rows={now.relation.rows} />
    <Status tone={error || result === 'lucky' ? 'warn' : result === 'right' ? 'ok' : undefined}>{error ?? `${happened}${judged}`}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={names.length === 0} onClick={() => set(names.slice(0, -1))}>1つ戻る</button>
      <button type="button" className={f.button} disabled={names.length === 0} onClick={() => set([])}>最初から</button>
    </div>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'pairs': Pairs,
  'build': Build,
};
