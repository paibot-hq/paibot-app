import { useMemo, useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, MiniTable, Note, PlayerButtons, ProgramView, Segments, Status, usePlayer } from '../kit';
import { LEFTS, RIGHTS, checkBefore, checkByRunning, combine, programOf, type Checker, type LanguageName, type Op, type Value } from './types-math';

// programming/types' demos. mix (step 2): a text and a number (or a truth value) put together in three languages. when (step 4): the
// same program looked at by a run (only the lines it comes to) and by a check before the run (every line).

const LANGUAGES: readonly LanguageName[] = ['JavaScript', 'Python', 'Java'];
const OPS: readonly { value: Op; label: string }[] = [{ value: '+', label: '＋' }, { value: '-', label: '－' }, { value: '*', label: '×' }];
const shown = (value: Value) => typeof value === 'string' ? `"${value}"` : `${value}`;
const kind = (value: Value) => typeof value === 'string' ? '文字列' : typeof value === 'number' ? '整数' : '論理値';
const pick = (values: readonly Value[]) => values.map((value, at) => ({ value: at, label: `${kind(value)} ${shown(value)}` }));

function Mix() {
  const [left, setLeft] = useState(0);
  const [op, setOp] = useState<Op>('+');
  const [right, setRight] = useState(0);
  const a = LEFTS[left], b = RIGHTS[right];
  const results = LANGUAGES.map(language => ({ language, out: combine(language, a, op, b) }));
  const answers = [...new Set(results.map(({ out }) => out.kind === 'value' ? shown(out.value) : ''))].filter(Boolean);
  const refuse = results.filter(({ out }) => out.kind !== 'value').map(({ language }) => language);
  const status = answers.length > 1 ? `同じ式なのに、${answers.join(' と ')} に分かれました。${refuse.length ? `${refuse.join('と')}は計算を断っています。` : ''}`
    : refuse.length === 0 ? `3つとも ${answers[0]} になりました。`
      : `${refuse.join('と')}は計算を断り、${results.filter(({ out }) => out.kind === 'value').map(({ language }) => language).join('と')}は ${answers[0]} を返しました。`;
  return <DemoCard title="違う種類の値を混ぜてみる">
    <Segments label="左の値" value={left} onChange={setLeft} options={pick(LEFTS)} />
    <Segments label="演算" value={op} onChange={setOp} options={OPS} />
    <Segments label="右の値" value={right} onChange={setRight} options={pick(RIGHTS)} />
    <Note><b>{shown(a)} {OPS.find(({ value }) => value === op)?.label} {shown(b)}</b> を計算すると</Note>
    <MiniTable label="3つの言語での結果" head={['言語', <span key="result" style={{ whiteSpace: 'nowrap' }}>結果</span>, '何が起きた']}
      rows={results.map(({ language, out }) => [<span key="language" style={{ whiteSpace: 'nowrap' }}>{language}</span>, <span key="result" style={{ whiteSpace: 'nowrap' }}>{out.kind === 'value' ? shown(out.value) : '誤り'}</span>, out.kind === 'value' ? out.how : out.kind === 'run' ? '動かしている途中で止まった' : '動かす前に断られた'])}
      tone={(row, column) => column !== 1 ? undefined : results[row].out.kind === 'value' ? 'on' : 'bad'} />
    <Status tone={answers.length > 1 ? 'warn' : undefined}>{status}</Status>
    <Note>「"」で囲まれた結果は文字列、囲まれていない結果は数です。Python では true を True と書きます。</Note>
  </DemoCard>;
}

function When() {
  const [checker, setChecker] = useState<Checker>('run');
  const [coupon, setCoupon] = useState<'no' | 'yes'>('no');
  const [broken, setBroken] = useState<'yes' | 'no'>('yes');
  const states = useMemo(() => checker === 'before' ? checkBefore(broken === 'yes') : checkByRunning(broken === 'yes', coupon === 'yes'), [checker, coupon, broken]);
  const player = usePlayer(states.length, `${checker} ${coupon} ${broken}`);
  const s = states[player.at];
  const missed = [2, 3, 4, 6].filter(line => !s.seen.includes(line));
  const unseen = s.result === 'done' && missed.length > 0;
  return <DemoCard title="4行目の誤りに、いつ気づく？">
    <Segments label="調べ方" value={checker} onChange={setChecker} options={[{ value: 'run', label: '動かしながら調べる' }, { value: 'before', label: '動かす前に調べる' }]} />
    {checker === 'run' && <Segments label="来た注文" value={coupon} onChange={setCoupon} options={[{ value: 'no', label: 'クーポンなし' }, { value: 'yes', label: 'クーポンあり' }]} />}
    <ProgramView code={programOf(checker, broken === 'yes')} at={s.line} />
    <MiniTable label={checker === 'run' ? '変数の値' : '変数の型'} head={['変数', checker === 'run' ? 'いまの値' : '型']} rows={s.table.map(row => [row.name, row.is])} />
    <Status tone={s.result === 'error' ? 'warn' : s.result === 'done' && !(broken === 'yes') ? 'ok' : undefined}>{s.say}</Status>
    <PlayerButtons player={player} />
    <DemoMetrics items={[
      { label: '調べた行', value: s.seen.filter(line => line > 1).join('、') || 'まだない', accent: true },
      { label: unseen ? '見ないまま終わった行' : 'まだ見ていない行', value: missed.join('、') || 'なし' },
    ]} />
    <Segments label="4行目" value={broken} onChange={setBroken} options={[{ value: 'yes', label: '4行目に誤りあり' }, { value: 'no', label: '誤りを直す' }]} />
  </DemoCard>;
}

export const demos: LessonDemos = {
  'mix': Mix,
  'when': When,
};
