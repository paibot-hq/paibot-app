import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, MiniTable, Note, PlayerButtons, Segments, Status, f, useElementWidth, usePlayer } from '../kit';
import { DOMINOES, GAP_AFTER, RECEIPTS, breaking, mustTurn, oddSum, reach } from './proofs-math';

// discrete/proofs's demos. receipts (step 1): which of four receipts have to be turned over to check "if used, then a member".
// dominoes (step 6): induction as a row of dominoes, the first push or one of the steps left out, over the squares of 1 + 3 + 5 + ...

function Receipts() {
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [checked, setChecked] = useState(false);
  const toggle = (id: string) => { setChecked(false); setChosen(chosen.includes(id) ? chosen.filter(x => x !== id) : [...chosen, id]); };
  const names = (ids: readonly string[]) => RECEIPTS.filter(r => ids.includes(r.id)).map(r => `「${r.text}」`).join('と');
  const missed = mustTurn.filter(id => !chosen.includes(id)), extra = chosen.filter(id => !mustTurn.includes(id));
  const status = !checked ? (chosen.length ? `${names(chosen)}をめくるつもりです。よければ答え合わせへ。` : 'めくる必要のある伝票を、すべて選んでください。')
    : missed.length ? `${names(missed)}を見落としています。その裏で、決まりが破られているかもしれません。`
      : extra.length ? `必要な2枚は選べています。ただ、${names(extra)}は、裏が何でも決まりは破れません。`
        : '正解です。決まりを破る可能性があるのは、この2枚だけです。';
  return <DemoCard title="決まり：クーポンを使ったなら、会員である">
    <div role="group" aria-label="伝票の見えている面" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.6rem' }}>
      {RECEIPTS.map(receipt => <button key={receipt.id} type="button" className={f.button} style={{ minHeight: 68 }} aria-pressed={chosen.includes(receipt.id)} onClick={() => toggle(receipt.id)}>{receipt.text}</button>)}
    </div>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={checked || !chosen.length} onClick={() => setChecked(true)}>答え合わせ</button>
      <button type="button" className={f.button} disabled={!chosen.length} onClick={() => { setChosen([]); setChecked(false); }}>選びなおす</button>
    </div>
    <Status tone={!checked ? undefined : missed.length ? 'warn' : extra.length ? undefined : 'ok'}>{status}</Status>
    {checked && <MiniTable label="それぞれの伝票で、決まりが破れる場合" head={['表', '裏がこれなら決まり違反']} rows={RECEIPTS.map(receipt => [receipt.text, breaking(receipt) ?? 'なし（何でもよい）'])}
      tone={(row, column) => column === 1 ? (breaking(RECEIPTS[row]) ? 'bad' : 'dim') : undefined} />}
  </DemoCard>;
}

const TALL = 46, THICK = 9, CELL = 13;

function DominoFigure({ fallen, gap }: { fallen: number; gap: boolean }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(264, Math.min(width, 460)), floor = 62, hole = gap ? 42 : 0;
  const pitch = Math.min(40, (w - 74 - hole) / (DOMINOES - 1));
  const x = (n: number) => 14 + (n - 1) * pitch + (n > GAP_AFTER ? hole : 0);
  // A fallen domino leans on the next one's side; the last, or the one before the hole, lies flat.
  const lean = 90 - Math.acos(Math.min(1, (pitch - THICK) / TALL)) * 180 / Math.PI;
  const square = floor + 34, left = 14;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={square + DOMINOES * CELL + 6} viewBox={`0 0 ${w} ${square + DOMINOES * CELL + 6}`} role="img" aria-label={`${DOMINOES}枚のドミノのうち${fallen}枚が倒れ、1辺${fallen}の正方形ができている`}>
      {[...Array(DOMINOES).keys()].map(k => k + 1).map(n => {
        const down = n <= fallen, flat = n === fallen && (n === DOMINOES || (gap && n === GAP_AFTER)), resting = down && n === fallen && !flat;
        const angle = !down ? 0 : flat ? 88 : resting ? lean * 0.98 : lean;
        return <g key={n}>
          <rect x={x(n)} y={floor - TALL} width={THICK} height={TALL} rx={1.5} className={down ? f.fAccent : f.fMuted} transform={`rotate(${angle} ${x(n) + THICK} ${floor})`} />
          <text x={x(n) + THICK / 2} y={floor + 17} textAnchor="middle" className={down ? f.tAccent : f.tMuted}>{n}</text>
        </g>;
      })}
      <line x1={6} y1={floor + 1} x2={gap ? x(GAP_AFTER) + THICK + TALL : w - 6} y2={floor + 1} className={f.sText} strokeWidth={1.5} />
      {gap && <line x1={x(GAP_AFTER + 1) - 4} y1={floor + 1} x2={w - 6} y2={floor + 1} className={f.sText} strokeWidth={1.5} />}
      {[...Array(fallen).keys()].flatMap(row => [...Array(fallen).keys()].map(column => {
        const last = Math.max(row, column) === fallen - 1;
        return <rect key={`${row}-${column}`} x={left + column * CELL + 0.75} y={square + row * CELL + 0.75} width={CELL - 1.5} height={CELL - 1.5} rx={2} className={last ? f.fAccent : f.fMuted} style={{ fillOpacity: last ? 1 : 0.55 }} />;
      }))}
      {fallen > 0 && <>
        <text x={left + DOMINOES * CELL + 16} y={square + 18} className={f.tText}>{`1辺が ${fallen} の正方形`}</text>
        <text x={left + DOMINOES * CELL + 16} y={square + 40} className={f.tText}>{`${fallen} × ${fallen} = ${fallen * fallen} 個`}</text>
        <text x={left + DOMINOES * CELL + 16} y={square + 62} className={f.tAccent}>{`青は足した ${2 * fallen - 1} 個`}</text>
      </>}
    </svg>
  </div>;
}

function Dominoes() {
  const [pushed, setPushed] = useState(true);
  const [gap, setGap] = useState(false);
  const player = usePlayer(reach(pushed, gap) + 1, `${pushed} ${gap}`);
  const n = player.at, sum = oddSum(n).join('＋');
  const stopped = pushed && gap && n === GAP_AFTER;
  const status = !pushed ? '最初の1枚が倒れないので、次へ進む理由があっても、1つも正しいと言えません。'
    : n === 0 ? '「1枚進む」で、1枚目を倒します。どこまで倒れるでしょう。'
      : stopped ? `${GAP_AFTER}枚目で止まりました。${GAP_AFTER} から ${GAP_AFTER + 1} へ進む理由が欠けているので、その先は正しいと言えません。`
        : n === 1 ? 'n = 1 は、1 = 1 × 1 と直接確かめました。'
          : n === DOMINOES ? `n = ${n} も正しい。9枚目からも、同じ理由でどこまでも倒れていきます。`
            : `n = ${n} も正しい。${(n - 1) ** 2} に次の奇数 ${2 * n - 1} を足すと、${n * n} になるからです。`;
  return <DemoCard title="n 枚目が倒れる ＝ 「n 個の奇数の和は n × n」が正しい">
    <Segments label="最初の1枚" value={pushed ? 'push' : 'leave'} onChange={v => setPushed(v === 'push')} options={[{ value: 'push', label: '1枚目を倒す' }, { value: 'leave', label: '1枚目を倒さない' }]} />
    <Segments label="次へ進む理由" value={gap ? 'gap' : 'all'} onChange={v => setGap(v === 'gap')} options={[{ value: 'all', label: 'どの1枚も次を倒す' }, { value: 'gap', label: '4枚目の次にすき間' }]} />
    <DominoFigure fallen={n} gap={gap} />
    <Status tone={!pushed || stopped ? 'warn' : n === DOMINOES ? 'ok' : undefined}>{status}</Status>
    <PlayerButtons player={player} unit="枚" />
    <Note>{n > 0 ? `いまの和：${sum}${n > 1 ? `＝${n * n}` : ''}` : 'まだ1枚も倒れていません。'}</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'receipts': Receipts,
  'dominoes': Dominoes,
};
