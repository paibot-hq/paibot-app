import { useId, useState } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { MODELS, N_MAX, N_MIN, STEPS, argmins, digitsFor, nFromPos, posFromN, rows, type Row } from './overfitting-math';

// eval/overfitting's demos. aic-bic (step 5): three nested models A (k = 2), B (k = 4), C (k = 8) on the same data; the
// fit term −2 ln L plus each criterion's penalty, and the model each picks as the data grow. A table on a wide screen, tabs
// (AIC / BIC) on a phone.

const PRESETS = [20, 50, 200, 1000];
const PENALTY = { fill: 'var(--error)', fillOpacity: 0.75 };
const WIDE = 520;

type Crit = 'aic' | 'bic';
const CRIT_NAME: Record<Crit, string> = { aic: 'AIC', bic: 'BIC' };
const penOf = (r: Row, c: Crit) => c === 'aic' ? r.aicPen : r.bicPen;

function AicBic() {
  const [n, setN] = useState(50);
  const [tab, setTab] = useState<Crit>('aic');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const id = useId();
  const table = rows(n);
  const picks = { aic: argmins(table.map(r => r.aic)), bic: argmins(table.map(r => r.bic)) };
  const dig = { aic: digitsFor(table.map(r => r.aic)), bic: digitsFor(table.map(r => r.bic)) };
  const wide = width >= WIDE;
  const maxTotal = Math.max(...table.map(r => Math.max(r.aic, r.bic)));
  const lnN = Math.log(n);

  const verdict = (c: Crit) => {
    const p = picks[c];
    return p.length > 1 ? `${p.map(i => table[i].name).join(' と ')}（同点）` : table[p[0]].name;
  };
  const pickMark = (c: Crit, i: number) => picks[c].includes(i) ? (picks[c].length > 1 ? ' ◎同点' : ' ◎') : '';

  // A stacked bar: the fit term (grey) then the penalty, scaled so that the largest total fills the width.
  const bar = (r: Row, c: Crit, chosen: boolean) => {
    const bw = Math.max(160, Math.min(width, 640)) - 40, h = 18;
    const a = r.fit / maxTotal * bw, b = penOf(r, c) / maxTotal * bw;
    return <svg key={`${c}${r.name}`} width={bw + 40} height={h + 2} viewBox={`0 0 ${bw + 40} ${h + 2}`} role="img"
      aria-label={`${r.name} の ${CRIT_NAME[c]}：当てはまり ${fmt(r.fit, 1)}、罰則 ${fmt(penOf(r, c), 1)}`}>
      <text x={0} y={h - 4} className={chosen ? f.tAccent : f.tText}>{r.name}</text>
      <rect x={18} y={1} width={a} height={h} className={f.fMuted} fillOpacity={0.55} />
      <rect x={18 + a} y={1} width={Math.max(1, b)} height={h} style={PENALTY} />
    </svg>;
  };

  const control = <div className={f.stepper}>
    <label htmlFor={id}>データ数 n <output htmlFor={id}>{n}</output></label>
    <button type="button" className={f.button} aria-label="データ数を 1 減らす" disabled={n <= N_MIN} onClick={() => setN(Math.max(N_MIN, n - 1))}>−</button>
    <input id={id} type="range" min={0} max={STEPS} step={1} value={posFromN(n)} aria-valuetext={`n = ${n}`}
      onChange={e => setN(nFromPos(Number(e.target.value)))} />
    <button type="button" className={f.button} aria-label="データ数を 1 増やす" disabled={n >= N_MAX} onClick={() => setN(Math.min(N_MAX, n + 1))}>＋</button>
  </div>;

  const cell = { padding: '.25rem .4rem', textAlign: 'right' as const, whiteSpace: 'nowrap' as const };
  return (
    <DemoCard title="データ数を変えて、AIC と BIC が選ぶモデルを比べる">
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>AIC → {verdict('aic')}　BIC → {verdict('bic')}</span>
        <span className={f.line}>n = {n}：罰則はパラメータ1個あたり AIC が 2、BIC が ln n = {fmt(lnN, 2)}</span>
      </p>
      {control}
      <div className={f.row}>
        {PRESETS.map(p => <button key={p} type="button" className={f.button} aria-pressed={n === p} onClick={() => setN(p)}>n = {p}</button>)}
      </div>
      <div ref={wrapRef} style={{ width: '100%' }}>
        {wide ? <>
          <table style={{ borderCollapse: 'collapse', fontSize: '.88rem', fontVariantNumeric: 'tabular-nums', margin: '.4rem 0' }}>
            <thead><tr>
              {['モデル', 'k', '−2 ln L', 'AIC の罰則 2k', 'AIC', 'BIC の罰則 k ln n', 'BIC'].map(hd => <th key={hd} style={{ ...cell, borderBottom: '1px solid var(--line)' }}>{hd}</th>)}
            </tr></thead>
            <tbody>
              {table.map((r, i) => <tr key={r.name}>
                <td style={cell}>{r.name}</td>
                <td style={cell}>{r.k}</td>
                <td style={cell}>{fmt(r.fit, 1)}</td>
                <td style={cell}>{fmt(r.aicPen, 1)}</td>
                <td style={{ ...cell, fontWeight: picks.aic.includes(i) ? 700 : 400, color: picks.aic.includes(i) ? 'var(--accent)' : undefined }}>{fmt(r.aic, dig.aic)}{pickMark('aic', i)}</td>
                <td style={cell}>{fmt(r.bicPen, 1)}</td>
                <td style={{ ...cell, fontWeight: picks.bic.includes(i) ? 700 : 400, color: picks.bic.includes(i) ? 'var(--accent)' : undefined }}>{fmt(r.bic, dig.bic)}{pickMark('bic', i)}</td>
              </tr>)}
            </tbody>
          </table>
          {(['aic', 'bic'] as const).map(c => <div key={c}>
            <p className={f.readout}><b>{CRIT_NAME[c]}</b></p>
            {table.map((r, i) => bar(r, c, picks[c].includes(i)))}
          </div>)}
        </> : <>
          <div className={f.row} role="tablist" aria-label="規準">
            {(['aic', 'bic'] as const).map(c => <button key={c} type="button" role="tab" aria-selected={tab === c} aria-pressed={tab === c}
              className={f.button} onClick={() => setTab(c)}>{CRIT_NAME[c]}</button>)}
          </div>
          <div role="tabpanel" aria-label={CRIT_NAME[tab]}>
            {table.map((r, i) => <div key={r.name} style={{ margin: '.4rem 0' }}>
              <p className={f.readout}>
                <b>{r.name}（k = {r.k}）</b>：{fmt(r.fit, 1)} ＋ {fmt(penOf(r, tab), 1)} ＝ <b style={picks[tab].includes(i) ? { color: 'var(--accent)' } : undefined}>
                  {fmt(r[tab], dig[tab])}{pickMark(tab, i)}</b>
              </p>
              {bar(r, tab, picks[tab].includes(i))}
            </div>)}
            <p className={f.readout}>{tab === 'aic' ? 'AIC' : 'BIC'} = 当てはまり −2 ln L ＋ 罰則 {tab === 'aic' ? '2k' : 'k ln n'}</p>
          </div>
        </>}
      </div>
      <p className={f.readout}>
        <span className={f.line}>棒の灰色が当てはまりの項 −2 ln L、色の付いた部分が罰則です。◎ が値の最も小さい（選ばれる）モデルです。</span>
        <span className={f.line}>最大対数尤度を {MODELS.map(m => `${m.name}：ln L = −${m.c.toFixed(2)}n`).join('、')} とした説明用の設定です（1件あたりの当てはまりが一定）。</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'aic-bic': () => <AicBic />,
};
