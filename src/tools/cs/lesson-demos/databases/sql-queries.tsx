import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, MiniTable, Note, PlayerButtons, ProgramView, Segments, Status, usePlayer, type Cell } from '../kit';
import { EVALUATED, SONGS, clauses, missingSql, neverPlayed, played, stages, type Method, type Stage } from './sql-queries-math';

// databases/sql-queries' demos. order (step 4): a SELECT statement clause by clause in the order it is evaluated, with the table
// after each. missing (step 6): the songs never played by NOT EXISTS and NOT IN, a song at a time, with and without a NULL.

// The statement as written, each clause with the number of its turn; the one being evaluated is lit.
function Statement({ minSec, minCount, turn }: { minSec: number; minCount: number; turn: number }) {
  return <div style={{ display: 'grid', gap: 2, fontSize: '.85rem' }}>
    {clauses(minSec, minCount).map(({ clause, text }) => {
      const at = EVALUATED.indexOf(clause) + 1, now = at === turn;
      return <div key={clause} style={{ display: 'grid', gridTemplateColumns: '1.7em 1fr', gap: '.5em', alignItems: 'center', padding: '.2rem .3rem', borderRadius: 6, background: now ? 'color-mix(in srgb, var(--accent) 18%, transparent)' : undefined }}>
        <b style={{ display: 'inline-flex', justifyContent: 'center', borderRadius: '1em', border: '1.5px solid', borderColor: at <= turn ? 'var(--accent)' : 'var(--line)', color: at <= turn ? 'var(--accent)' : 'var(--muted)' }}>{at}</b>
        <code style={{ whiteSpace: 'pre-wrap', fontWeight: now ? 700 : 400 }}>{text}</code>
      </div>;
    })}
  </div>;
}

function said({ clause, rows, dropped }: Stage, minSec: number, minCount: number): string {
  const out = dropped.filter(Boolean).length, left = rows.length - out;
  switch (clause) {
    case 'from': return `再生 ${rows.length}行に、番号の合う曲が付きました。`;
    case 'where': return out ? `${minSec} 秒未満の ${out}行を落として、${left}行が残りました。まだ1行ずつの話で、回数は分かりません。` : `条件は「0 秒以上」なので、1行も落ちません。`;
    case 'group': return `artist が同じ行を集めて、${rows.length}つのグループになりました。ここで初めて、回数を数えられます。`;
    case 'having': return out ? `${minCount} 回に届かない ${out}グループを落としました。` : `どのグループも ${minCount} 回以上なので、落ちません。`;
    case 'select': return rows.length ? `artist と回数の2列だけを残し、回数の列を n と名付けました。` : '残ったグループが無いので、結果は0行です。';
    case 'order': {
      if (!rows.length) return '並べる行がありません。';
      const top = rows.filter(row => row[1] === rows[0][1]);
      return top.length > 1 ? `n の大きい順です。${top.map(row => row[0]).join('と')}は同じ回数なので、どちらが先に並ぶかは決まっていません。` : `n の大きい順に並びました。1位は${rows[0][0]}です。`;
    }
  }
}

function Order() {
  const [minSec, setMinSec] = useState<0 | 30>(30);
  const [minCount, setMinCount] = useState<1 | 2>(2);
  const run = stages(minSec, minCount), player = usePlayer(run.length + 1, `${minSec} ${minCount}`);
  const stage = player.at === 0 ? null : run[player.at - 1];
  return <DemoCard title="文が実行される順に追う">
    <Segments label="WHERE の秒数" value={minSec} onChange={setMinSec} options={[{ value: 0, label: '0 秒以上' }, { value: 30, label: '30 秒以上' }]} />
    <Segments label="HAVING の回数" value={minCount} onChange={setMinCount} options={[{ value: 1, label: '1回以上' }, { value: 2, label: '2回以上' }]} />
    <Statement minSec={minSec} minCount={minCount} turn={player.at} />
    <PlayerButtons player={player} />
    <Status tone={stage?.clause === 'order' && stage.rows.length ? 'ok' : undefined}>{stage ? said(stage, minSec, minCount) : '左の番号が、実行される順です。1手進めると、FROM から始まります。'}</Status>
    {stage && stage.rows.length > 0 && <MiniTable compact label="いまの表" head={stage.head} rows={stage.rows.map(row => row.map((cell, i) => <span key={i} style={{ whiteSpace: stage.head[i] === 'sec' ? undefined : 'nowrap' }}>{cell}</span>))} tone={row => stage.dropped[row] ? 'dim' : stage.clause === 'order' && row === 0 && stage.rows[1]?.[1] !== stage.rows[0][1] ? 'ok' : undefined} />}
    {stage?.dropped.some(Boolean) && <Note>薄い行は、この句で落ちた行です。</Note>}
  </DemoCard>;
}

const words = { T: '真', F: '偽', U: '不明' } as const;

function Missing() {
  const [method, setMethod] = useState<Method>('exists');
  const [withNull, setWithNull] = useState(false);
  const numbers = played(withNull), rows = neverPlayed(method, withNull);
  const player = usePlayer(rows.length + 1, `${method} ${withNull}`);
  const now = player.at === 0 ? null : rows[player.at - 1];
  const cells: Cell[] = numbers.map(n => ({ text: n ?? 'NULL', tone: !now ? undefined : n === now.song.id ? 'on' : n === null && now.truth === 'U' ? 'bad' : 'dim' }));
  const result = rows.slice(0, player.at).filter(row => row.truth === 'T').map(row => row.song.title);
  let status = '曲を1つずつ取り上げて、再生の記録に聞いていきます。';
  if (now) {
    const { song, found, truth } = now, name = `${song.id}番の${song.title}：`;
    status = truth === 'F' ? `${name}同じ番号が ${found}つある。条件は偽なので、残しません。`
      : truth === 'T' ? `${name}同じ番号は1つも無い。条件は真なので、残します。`
        : `${name}同じ番号は見当たらない。でも NULL が ${song.id} でないとは言い切れず、条件は不明。残しません。`;
  }
  const wrong = player.last && result.length === 0;
  return <DemoCard title="一度も再生されていない曲を探す">
    <Segments label="書き方" value={method} onChange={setMethod} options={[{ value: 'exists', label: 'NOT EXISTS' }, { value: 'in', label: 'NOT IN' }]} />
    <Segments label="NULL の行" value={withNull ? 1 : 0} onChange={value => setWithNull(value === 1)} options={[{ value: 0, label: 'NULL なし' }, { value: 1, label: 'NULL を1つ混ぜる' }]} />
    <ProgramView code={missingSql(method)} />
    <Cells cells={cells} from={null} label="plays の song（再生された番号）" />
    <Status tone={wrong ? 'warn' : now?.truth === 'T' ? 'ok' : undefined}>{status}</Status>
    <PlayerButtons player={player} unit="曲" />
    <MiniTable compact label="曲ごとの条件" head={['id', 'title', '条件']} rows={SONGS.map((song, i) => [song.id, song.title, i < player.at ? words[rows[i].truth] : ''])}
      tone={row => row === player.at - 1 ? 'now' : row >= player.at ? undefined : rows[row].truth === 'T' ? 'ok' : 'dim'} />
    <Note>{player.last ? (wrong ? '結果は0行。朝霧は再生されていないのに、見つけられませんでした。' : `結果は ${result.length}行：${result.join('、')}`) : `ここまでに残った曲：${result.join('、') || 'なし'}`}</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'order': Order,
  'missing': Missing,
};
