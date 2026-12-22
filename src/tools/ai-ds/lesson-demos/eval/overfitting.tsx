import { useId, useState } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import { MODELS, N_MAX, N_MIN, STEPS, argmins, digitsFor, nFromPos, posFromN, rows, type Row } from './overfitting-math';

// eval/overfitting's demos. aic-bic (step 5): three nested models A (k = 2), B (k = 4), C (k = 8) on the same data; the
// fit term −2 ln L plus each criterion's penalty, and the model each picks as the data grow. A table on a wide screen, tabs
// (AIC / BIC) on a phone.

const PRESETS = [20, 50, 200, 1000];
const PENALTY = { fill: 'var(--error)', fillOpacity: 0.75 };
const WIDE = 520;

const JA = {
  title: 'データ数を変えて、AIC と BIC が選ぶモデルを比べる',
  tie: (names: string[]) => `${names.join(' と ')}（同点）`,
  mark: ' ◎',
  markTie: ' ◎同点',
  barAria: (name: string, crit: string, fit: string, pen: string) => `${name} の ${crit}：当てはまり ${fit}、罰則 ${pen}`,
  n: 'データ数 n',
  dec: 'データ数を 1 減らす',
  inc: 'データ数を 1 増やす',
  incButton: '＋',
  gap: '　',
  penalty: (n: number, lnN: string) => `n = ${n}：罰則はパラメータ1個あたり AIC が 2、BIC が ln n = ${lnN}`,
  headers: ['モデル', 'k', '−2 ln L', 'AIC の罰則 2k', 'AIC', 'BIC の罰則 k ln n', 'BIC'],
  tabs: '規準',
  nameK: (name: string, k: number) => `${name}（k = ${k}）`,
  colon: '：',
  plus: ' ＋ ',
  eq: ' ＝ ',
  formula: (crit: string, pen: string) => `${crit} = 当てはまり −2 ln L ＋ 罰則 ${pen}`,
  legend: '棒の灰色が当てはまりの項 −2 ln L、色の付いた部分が罰則です。◎ が値の最も小さい（選ばれる）モデルです。',
  setting: (models: string[]) => `最大対数尤度を ${models.join('、')} とした説明用の設定です（1件あたりの当てはまりが一定）。`,
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Change the number of data points and compare the models AIC and BIC choose',
    tie: (names: string[]) => `${names.join(' and ')} (tie)`,
    mark: ' ◎',
    markTie: ' ◎ tie',
    barAria: (name: string, crit: string, fit: string, pen: string) => `${crit} of ${name}: fit ${fit}, penalty ${pen}`,
    n: 'Number of data points n',
    dec: 'Decrease the number of data points by 1',
    inc: 'Increase the number of data points by 1',
    incButton: '+',
    gap: '\u2003',
    penalty: (n: number, lnN: string) => `n = ${n}: the penalty per parameter is 2 for AIC and ln n = ${lnN} for BIC`,
    headers: ['Model', 'k', '−2 ln L', 'AIC penalty 2k', 'AIC', 'BIC penalty k ln n', 'BIC'],
    tabs: 'Criterion',
    nameK: (name: string, k: number) => `${name} (k = ${k})`,
    colon: ': ',
    plus: ' + ',
    eq: ' = ',
    formula: (crit: string, pen: string) => `${crit} = fit −2 ln L + penalty ${pen}`,
    legend: 'The gray part of each bar is the fit term −2 ln L, and the colored part is the penalty. ◎ marks the model with the smallest value (the one chosen).',
    setting: (models: string[]) => `An illustrative setting where the maximum log-likelihoods are ${models.join(', ')} (the fit per data point is constant).`,
  },
  zh: {
    title: '改变数据数，比较 AIC 和 BIC 选出的模型',
    tie: (names: string[]) => `${names.join(' 和 ')}（并列）`,
    mark: ' ◎',
    markTie: ' ◎并列',
    barAria: (name: string, crit: string, fit: string, pen: string) => `${name} 的 ${crit}：拟合 ${fit}，惩罚 ${pen}`,
    n: '数据数 n',
    dec: '数据数减 1',
    inc: '数据数加 1',
    incButton: '+',
    gap: '　',
    penalty: (n: number, lnN: string) => `n = ${n}：每个参数的惩罚，AIC 是 2，BIC 是 ln n = ${lnN}`,
    headers: ['模型', 'k', '−2 ln L', 'AIC 的惩罚 2k', 'AIC', 'BIC 的惩罚 k ln n', 'BIC'],
    tabs: '准则',
    nameK: (name: string, k: number) => `${name}（k = ${k}）`,
    colon: '：',
    plus: ' + ',
    eq: ' = ',
    formula: (crit: string, pen: string) => `${crit} = 拟合 −2 ln L + 惩罚 ${pen}`,
    legend: '柱子的灰色部分是拟合项 −2 ln L，带颜色的部分是惩罚。◎ 表示值最小（被选中）的模型。',
    setting: (models: string[]) => `这是为了说明而设定的：最大对数似然为 ${models.join('、')}（每条数据的拟合程度一定）。`,
  },
};

type Crit = 'aic' | 'bic';
const CRIT_NAME: Record<Crit, string> = { aic: 'AIC', bic: 'BIC' };
const penOf = (r: Row, c: Crit) => c === 'aic' ? r.aicPen : r.bicPen;

function AicBic() {
  const lang = useLang(), t = T[lang];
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
    return p.length > 1 ? t.tie(p.map(i => table[i].name)) : table[p[0]].name;
  };
  const pickMark = (c: Crit, i: number) => picks[c].includes(i) ? (picks[c].length > 1 ? t.markTie : t.mark) : '';

  // A stacked bar: the fit term (grey) then the penalty, scaled so that the largest total fills the width.
  const bar = (r: Row, c: Crit, chosen: boolean) => {
    const bw = Math.max(160, Math.min(width, 640)) - 40, h = 18;
    const a = r.fit / maxTotal * bw, b = penOf(r, c) / maxTotal * bw;
    return <svg key={`${c}${r.name}`} width={bw + 40} height={h + 2} viewBox={`0 0 ${bw + 40} ${h + 2}`} role="img"
      aria-label={t.barAria(r.name, CRIT_NAME[c], fmt(r.fit, 1), fmt(penOf(r, c), 1))}>
      <text x={0} y={h - 4} className={chosen ? f.tAccent : f.tText}>{r.name}</text>
      <rect x={18} y={1} width={a} height={h} className={f.fMuted} fillOpacity={0.55} />
      <rect x={18 + a} y={1} width={Math.max(1, b)} height={h} style={PENALTY} />
    </svg>;
  };

  const control = <div className={f.stepper}>
    <label htmlFor={id}>{t.n} <output htmlFor={id}>{n}</output></label>
    <button type="button" className={f.button} aria-label={t.dec} disabled={n <= N_MIN} onClick={() => setN(Math.max(N_MIN, n - 1))}>−</button>
    <input id={id} type="range" min={0} max={STEPS} step={1} value={posFromN(n)} aria-valuetext={`n = ${n}`}
      onChange={e => setN(nFromPos(Number(e.target.value)))} />
    <button type="button" className={f.button} aria-label={t.inc} disabled={n >= N_MAX} onClick={() => setN(Math.min(N_MAX, n + 1))}>{t.incButton}</button>
  </div>;

  const cell = { padding: '.25rem .4rem', textAlign: 'right' as const, whiteSpace: 'nowrap' as const };
  return (
    <DemoCard title={t.title}>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>AIC → {verdict('aic')}{t.gap}BIC → {verdict('bic')}</span>
        <span className={f.line}>{t.penalty(n, fmt(lnN, 2))}</span>
      </p>
      {control}
      <div className={f.row}>
        {PRESETS.map(p => <button key={p} type="button" className={f.button} aria-pressed={n === p} onClick={() => setN(p)}>n = {p}</button>)}
      </div>
      <div ref={wrapRef} style={{ width: '100%' }}>
        {wide ? <>
          <table style={{ borderCollapse: 'collapse', fontSize: '.88rem', fontVariantNumeric: 'tabular-nums', margin: '.4rem 0' }}>
            <thead><tr>
              {t.headers.map(hd => <th key={hd} style={{ ...cell, borderBottom: '1px solid var(--line)' }}>{hd}</th>)}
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
          <div className={f.row} role="tablist" aria-label={t.tabs}>
            {(['aic', 'bic'] as const).map(c => <button key={c} type="button" role="tab" aria-selected={tab === c} aria-pressed={tab === c}
              className={f.button} onClick={() => setTab(c)}>{CRIT_NAME[c]}</button>)}
          </div>
          <div role="tabpanel" aria-label={CRIT_NAME[tab]}>
            {table.map((r, i) => <div key={r.name} style={{ margin: '.4rem 0' }}>
              <p className={f.readout}>
                <b>{t.nameK(r.name, r.k)}</b>{t.colon}{fmt(r.fit, 1)}{t.plus}{fmt(penOf(r, tab), 1)}{t.eq}<b style={picks[tab].includes(i) ? { color: 'var(--accent)' } : undefined}>
                  {fmt(r[tab], dig[tab])}{pickMark(tab, i)}</b>
              </p>
              {bar(r, tab, picks[tab].includes(i))}
            </div>)}
            <p className={f.readout}>{t.formula(tab === 'aic' ? 'AIC' : 'BIC', tab === 'aic' ? '2k' : 'k ln n')}</p>
          </div>
        </>}
      </div>
      <p className={f.readout}>
        <span className={f.line}>{t.legend}</span>
        <span className={f.line}>{t.setting(MODELS.map(m => `${m.name}${t.colon}ln L = −${m.c.toFixed(2)}n`))}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'aic-bic': () => <AicBic />,
};
