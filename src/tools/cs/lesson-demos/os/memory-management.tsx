import { useEffect, useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, MiniTable, Note, PlayerButtons, Segments, Status, f, useElementWidth, usePlayer } from '../kit';
import { FRAMES, PAGE, RUNS, TABLE, bringIn, pagingTrace, translate, type FrameState, type Policy, type RunName } from './memory-management-math';

// os/memory-management's demos. translate (step 2): a virtual address, its page and offset, and where the page table puts it; a page
// that is not there is brought in. replace (step 4): twelve references through three or four frames, by FIFO, LRU or the best choice.

const n = (x: number) => x.toLocaleString('ja-JP');

function Translate() {
  const [address, setAddress] = useState(2345);
  const [table, setTable] = useState(TABLE);
  const { page, offset, frame, physical } = translate(address, table);
  return <DemoCard title="見せかけの番地を、本物へ">
    <DemoStepper label="仮想アドレス" valueText={n(address)} min={0} max={TABLE.length * PAGE - 1} step={1} bump={500} value={address} onChange={setAddress} />
    <DemoMetrics items={[
      { label: '仮想アドレス', value: `ページ${page} の ${offset}` },
      { label: '主記憶の番地', value: frame === null ? 'まだ無い' : `枠${frame} の ${offset}`, accent: true },
    ]} />
    <MiniTable compact label="ページテーブル" head={['ページ', ...table.map((_, p) => p)]} rows={[['枠', ...table.map(x => x ?? '無')]]}
      tone={(_, column) => column - 1 === page ? (frame === null ? 'bad' : 'now') : undefined} />
    <MiniTable compact label="主記憶の枠の中身" head={['枠', ...Array.from({ length: FRAMES }, (_, k) => k)]}
      rows={[['中身', ...Array.from({ length: FRAMES }, (_, k) => table.includes(k) ? table.indexOf(k) : '他')]]} tone={(_, column) => column - 1 === frame ? 'now' : table.includes(column - 1) || column === 0 ? undefined : 'dim'} />
    <Status tone={frame === null ? 'warn' : undefined}>{physical === null
      ? `ページ${page}は主記憶にありません。ページフォールトです。`
      : `ページ${page}は枠${frame}にあるので、${n((frame ?? 0) * PAGE)} ＋ ${offset} ＝ ${n(physical)} 番地です。`}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={frame !== null} onClick={() => setTable(bringIn(table, page))}>ページ{page}を運び込む</button>
      <button type="button" className={f.button} disabled={table === TABLE} onClick={() => setTable(TABLE)}>表を元に戻す</button>
    </div>
    <Note>上の表がページテーブル、下が主記憶の枠です。「他」は、ほかのプログラムのページが入っている枠です。</Note>
  </DemoCard>;
}

const POLICIES: Record<Policy, string> = { fifo: 'FIFO', lru: 'LRU', opt: '最適' };
const RUN_NAMES: Record<RunName, string> = { odd: '例1', often: '1をよく使う', round: '1〜4を巡回' };

function sayFrames(s: FrameState, page: number | null, policy: Policy, last: boolean) {
  if (page === null) return '枠は空です。左から順に、ページを1つずつ読みます。';
  const why = policy === 'fifo' ? 'いちばん先に入った' : policy === 'lru' ? '最も長く使っていない' : '次に使うのがいちばん先の';
  const what = !s.fault ? `ページ${page}は、もう枠にあります。`
    : s.out === null ? `ページ${page}が無いので、空いた枠に運び込みます。` : `ページ${page}が無いので、${why}ページ${s.out}と入れ替えます。`;
  return last ? `${what}終わりました。フォールトは ${s.faults} 回です。` : what;
}

function Replace() {
  const [run, setRun] = useState<RunName>('odd');
  const [policy, setPolicy] = useState<Policy>('fifo');
  const [count, setCount] = useState(3);
  const refs = RUNS[run], states = pagingTrace(refs, count, policy);
  const player = usePlayer(states.length, `${run} ${policy} ${count}`);
  const s = states[player.at];
  // The totals of the runs played to their end, for the table at the bottom.
  const [totals, setTotals] = useState<Record<string, number>>({});
  const key = `${run} ${policy} ${count}`, final = player.last ? s.faults : null;
  useEffect(() => { if (final !== null) setTotals(t => t[key] === final ? t : { ...t, [key]: final }); }, [key, final]);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(250, Math.min(width, 460)), left = 34, size = (w - left - 2) / refs.length, tall = 28, top = 34, h = top + count * tall + 30;
  const x = (at: number) => left + at * size;
  return <DemoCard title="満員の枠から、どれを出す？">
    <Segments label="追い出し方" value={policy} onChange={setPolicy} options={(['fifo', 'lru', 'opt'] as const).map(value => ({ value, label: POLICIES[value] }))} />
    <Segments label="枠の数" value={count} onChange={setCount} options={[{ value: 3, label: '枠3つ' }, { value: 4, label: '枠4つ' }]} />
    <Segments label="読む順番" value={run} onChange={setRun} options={(['odd', 'often', 'round'] as const).map(value => ({ value, label: RUN_NAMES[value] }))} />
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${player.at}回読んで、フォールトは ${s.faults} 回`}>
        {s.at !== null && <rect x={x(s.at)} y={2} width={size} height={h - 4} rx={5} className={f.fSoft} />}
        <text x={0} y={20} className={f.tMuted}>読む</text>
        {refs.map((page, at) => <text key={at} x={x(at) + size / 2} y={20} textAnchor="middle" className={at === s.at ? f.tAccent : at < player.at ? f.tMuted : f.tText}>{page}</text>)}
        {Array.from({ length: count }, (_, slot) => <g key={slot}>
          <text x={0} y={top + slot * tall + 19} className={f.tMuted}>枠{slot + 1}</text>
          {refs.map((_, at) => {
            const state = at < player.at ? states[at + 1] : null, page = state?.frames[slot] ?? null, fresh = state?.fault && state.slot === slot;
            return <g key={at}>
              <rect x={x(at) + 1} y={top + slot * tall + 1} width={size - 2} height={tall - 2} rx={3} className={fresh ? f.fAccent : undefined} style={fresh ? undefined : { fill: 'var(--bg)' }} />
              <rect x={x(at) + 1} y={top + slot * tall + 1} width={size - 2} height={tall - 2} rx={3} className={fresh ? f.sAccent : f.sLine} strokeWidth={1} />
              {page !== null && <text x={x(at) + size / 2} y={top + slot * tall + 19} textAnchor="middle" className={f.tText} style={fresh ? { fill: 'var(--surface)', fontWeight: 700 } : undefined}>{page}</text>}
            </g>;
          })}
        </g>)}
        <text x={0} y={h - 9} className={f.tMuted}>無い</text>
        {refs.map((_, at) => at < player.at && states[at + 1].fault && <text key={at} x={x(at) + size / 2} y={h - 9} textAnchor="middle" className={f.tError}>×</text>)}
      </svg>
    </div>
    <Status>{sayFrames(s, s.at === null ? null : refs[s.at], policy, player.last)}</Status>
    <PlayerButtons player={player} />
    <MiniTable label="最後まで進めた結果" head={[RUN_NAMES[run], '枠3つ', '枠4つ']} rows={(['fifo', 'lru', 'opt'] as const).map(p => [POLICIES[p], ...[3, 4].map(c => { const total = totals[`${run} ${p} ${c}`]; return total === undefined ? '—' : `${total}回`; })])}
      tone={(row, column) => column > 0 && (['fifo', 'lru', 'opt'] as const)[row] === policy && column + 2 === count ? 'now' : undefined} />
    <Note>色のついた数字が、いま運び込んだページです。表には、最後まで進めたときのフォールトの回数が残ります。「最適」は、この先に読む順番を知っている場合です。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'translate': Translate,
  'replace': Replace,
};
