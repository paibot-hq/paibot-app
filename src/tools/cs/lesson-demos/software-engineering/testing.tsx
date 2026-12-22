import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, MiniTable, Note, ProgramView, Segments, Status, f, fmt } from '../kit';
import { AGES, CHARGE, EDGES, STATEMENTS, TESTS, TYPICAL, coverage, failures, fee, feeProgram, rightFee, runCharge, wrongLine, type Version } from './testing-math';

// software-engineering/testing's demos. boundary (step 2): four programs seen only from outside; the ages tried show which has a mistake.
// coverage (step 4): tests chosen for a small program, the lines and the ways of each if they went through, and the mistake they may miss.

const VERSIONS: readonly Version[] = ['A', 'B', 'C', 'D'];
const age = (value: number) => value < 0 ? `−${-value}` : `${value}`;
const yen = (value: number) => value < 0 ? '−1' : `${value}`;

function Boundary() {
  const [version, setVersion] = useState<Version>('A');
  const [tried, setTried] = useState<readonly number[]>([]);
  const [open, setOpen] = useState(false);
  const shown = AGES.filter(value => tried.includes(value)), bad = failures(version, shown), missed = failures(version, AGES).length > 0 && bad.length === 0;
  const pick = (next: Version) => { setVersion(next); setOpen(false); };
  const same = (list: readonly number[]) => list.length === shown.length && list.every(value => shown.includes(value));
  return <DemoCard title="入園料を、外から試す">
    <Note>正しい料金は、0〜5歳が 0 円、6〜15歳が 500 円、16歳から 1000 円。ありえない年齢には −1 を返します。</Note>
    <Segments label="調べるプログラム" value={version} onChange={pick} options={VERSIONS.map(value => ({ value, label: value }))} />
    <Note>試す年齢（押すたびに入れたり外したり）</Note>
    <div className={f.row}>
      {AGES.map(value => <button key={value} type="button" className={f.button} aria-pressed={tried.includes(value)} onClick={() => setTried(list => list.includes(value) ? list.filter(x => x !== value) : [...list, value])}>{age(value)}</button>)}
    </div>
    <div className={f.row}>
      <button type="button" className={f.button} aria-pressed={same(TYPICAL)} onClick={() => setTried(TYPICAL)}>各組から1つずつ</button>
      <button type="button" className={f.button} aria-pressed={same(EDGES)} onClick={() => setTried(EDGES)}>境目の両側</button>
      <button type="button" className={f.button} disabled={!shown.length} onClick={() => setTried([])}>全部外す</button>
    </div>
    {shown.length > 0 && <MiniTable label="試した結果" head={['年齢', '正しい料金', '実際']} rows={shown.map(value => [age(value), yen(rightFee(value)), yen(fee(version, value))])}
      tone={(row, column) => column === 2 ? (bad.includes(shown[row]) ? 'bad' : 'ok') : undefined} />}
    <Status tone={bad.length ? 'warn' : undefined}>{!shown.length ? '年齢を選ぶと、プログラムを動かして結果を並べます。'
      : bad.length ? `見つけました！ ${bad.map(age).join('歳、')}歳で、正しい料金と違います。` : `${shown.length}件とも正しい結果です。でも、間違いが無いと言い切れますか。`}</Status>
    <div className={f.row}><button type="button" className={f.button} aria-expanded={open} disabled={!shown.length} onClick={() => setOpen(!open)}>{open ? '中身を隠す' : '中身を見て答え合わせ'}</button></div>
    {open && <>
      <ProgramView code={feeProgram(version)} at={wrongLine(version)} />
      <Note>{wrongLine(version) === null ? 'プログラムDに、間違いはありません。' : missed ? `${wrongLine(version)}行目に間違いがあります。いまの試し方では、見逃していました。` : `間違いは ${wrongLine(version)}行目でした。`}</Note>
    </>}
  </DemoCard>;
}

function Coverage() {
  const [chosen, setChosen] = useState<readonly number[]>([0]);
  const { lines, came, statement, decision, failed } = coverage(chosen);
  const toggle = (k: number) => setChosen(list => list.includes(k) ? list.filter(x => x !== k) : [...list, k].sort());
  const mark = (line: number, way: boolean) => came.has(`${line} ${way}`) ? '○' : '−';
  const program = CHARGE.split('\n').map((line, k) => `${lines.has(k + 1) ? '✓ ' : STATEMENTS.includes(k + 1) ? '・' : '　'}${line}`).join('\n');
  return <DemoCard title="どこを通った？ 残りはどこ？">
    <Note>決まり：5000円以上は送料無料、それ未満は500円。会員（m が 1）は、いつでも無料。</Note>
    <Note>使う試験データ（押すたびに入れたり外したり）</Note>
    <div className={f.row}>
      {TESTS.map((test, k) => <button key={k} type="button" className={f.button} aria-pressed={chosen.includes(k)} onClick={() => toggle(k)}>{test.total}円・{test.member ? '会員' : '一般'}</button>)}
    </div>
    <ProgramView code={program} />
    <MiniTable label="条件の結果" head={['', '真', '偽']} rows={[['3行目の条件', mark(3, true), mark(3, false)], ['6行目の条件', mark(6, true), mark(6, false)]]} tone={(_, column) => column === 0 ? undefined : came.has(`${_ === 0 ? 3 : 6} ${column === 1}`) ? 'ok' : undefined} />
    <DemoMetrics items={[{ label: '命令網羅', value: `${fmt(statement, 0)}%` }, { label: '判定網羅', value: `${fmt(decision, 0)}%`, accent: true }]} />
    {chosen.length > 0 && <MiniTable label="試験の結果" head={['試験データ', '正しい', '実際']} rows={chosen.map(k => { const run = runCharge(TESTS[k]); return [`${TESTS[k].total}円・${TESTS[k].member ? '会員' : '一般'}`, run.right, run.result ?? '未定義']; })}
      tone={(row, column) => column === 2 ? (failed.includes(chosen[row]) ? 'bad' : 'ok') : undefined} />}
    <Status tone={failed.length ? 'warn' : undefined}>{failed.length ? '間違いが見つかりました。5000円以上で一般のとき、fee に何も入れないまま返しています。'
      : !chosen.length ? '試験データを選んでください。'
        : decision === 100 ? '条件は、どちらも真と偽を通りました。それでも、間違いはまだ見つかっていません。'
          : statement === 100 ? '全部の行を通りました。でも、条件が偽のときを試していないところがあります。' : '試験は成功していますが、まだ通っていないところがあります。'}</Status>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'boundary': Boundary,
  'coverage': Coverage,
};
