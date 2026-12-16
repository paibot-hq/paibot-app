import { useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { fixed } from '../linear-function/kit/format';
import { C, Card, Choice, Label, Plane, Stepper, f, frame, range, useLoc, type T3 } from '../linear-function/kit/plane';
import { aK, aKbyMatrix } from './diagonalize-math';

// eigen/diagonalize, step 3 (power): the people in cities A (blue) and B (orange), 100 in all, year by year:
// a_k = 60 + (a₀ − 60)·0.5^k, b_k = 100 − a_k, both settling at 60 and 40 (dotted) whatever a₀ is.

const W = {
  title: { ja: '最初の人数を変えても、行き着く先は 60 人と 40 人', en: 'Whatever the start, it settles at 60 and 40', zh: '不论最初人数如何，最终都是 60 人和 40 人' },
  fig: { ja: 'A 市と B 市の人数の年ごとの変化', en: 'People in cities A and B, year by year', zh: 'A 市与 B 市人数的逐年变化' },
  a0: { ja: '最初の A 市の人数 a₀', en: 'People in A at the start, a₀', zh: '最初 A 市的人数 a₀' },
  k: { ja: '年 k', en: 'Year k', zh: '年 k' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  allA: { ja: '全員 A 市', en: 'Everyone in A', zh: '全员在 A 市' },
  allB: { ja: '全員 B 市', en: 'Everyone in B', zh: '全员在 B 市' },
  just60: { ja: 'ちょうど 60 人', en: 'Exactly 60', zh: '恰好 60 人' },
  after: { ja: '{k} 年後：A 市 {a}、B 市 {b}', en: 'After {k} years: A {a}, B {b}', zh: '{k} 年后，A 市 {a}，B 市 {b}' },
  both50: { ja: '{k} 年後：A 市も B 市も 50.0 人', en: 'After {k} years: 50.0 people in both A and B', zh: '{k} 年后，A 市和 B 市都是 50.0 人' },
  people: { ja: '{v} 人', en: '{v} people', zh: '{v} 人' },
  almost: { ja: 'ほぼ {v} 人', en: 'almost {v} people', zh: '几乎 {v} 人' },
  split: { ja: '固有値 1 の成分 20(3, 2) は変わらず、固有値 0.5 の成分は毎年半分になる', en: 'The eigenvalue-1 part 20(3, 2) stays; the eigenvalue-0.5 part halves every year', zh: '特征值 1 的分量 20(3, 2) 不变，特征值 0.5 的分量每年减半' },
  still: { ja: '固有ベクトル (3, 2) の向きなので変わりません', en: 'It points along the eigenvector (3, 2), so it does not change', zh: '它沿特征向量 (3, 2) 的方向，所以不变' },
  axisK: { ja: '年 k', en: 'year k', zh: '年 k' },
  axisN: { ja: '人', en: 'people', zh: '人' },
} satisfies Record<string, T3>;
const KS = range(0, 20);

function Power() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [a0, setA0] = useState(100);
  const [k, setK] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 520);
  // The window runs on past k = 20 to hold the limits' labels, clear of the points.
  const fr = frame({ x: [-2.6, 26], y: [-8, 108] }, w, { equal: false, h: Math.round(w * 0.7) });
  const { X, Y } = fr;
  // The formula, checked against multiplying by A before it is drawn.
  const as = KS.map(j => { const v = aK(a0, j); return Math.abs(v - aKbyMatrix(a0, j)) < 1e-6 ? v : aKbyMatrix(a0, j); });
  // "80.0 people", or "almost 60 people" when the gap to the limit rounds away at one decimal.
  const people = (v: number, target: number) => {
    const near = v !== target && Math.abs(v - target) < 0.05;
    return (near ? t('almost') : t('people')).replace('{v}', near ? String(target) : fixed(v, 1));
  };
  const meet = (j: number) => Math.abs(as[j] - 50) < 1e-9;
  const path = (vals: number[]) => vals.map((v, j) => `${j ? 'L' : 'M'}${X(j)},${Y(v)}`).join('');
  const bs = as.map(v => 100 - v);
  const c = 60 - a0;
  const preset = a0 === 100 ? 0 : a0 === 0 ? 1 : a0 === 60 ? 2 : -1;
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: a₀ = ${a0}, k = ${k}`} grid={{ xTicks: KS, xLabel: x => (x % 5 === 0 ? String(x) : null), yStep: 10, yLabel: 20, axisNames: [t('axisK'), t('axisN')] }}>
          <line x1={X(0)} y1={Y(60)} x2={X(20)} y2={Y(60)} style={{ stroke: C.blue }} strokeWidth={1.4} strokeDasharray="4 4" />
          <line x1={X(0)} y1={Y(40)} x2={X(20)} y2={Y(40)} style={{ stroke: C.orange }} strokeWidth={1.4} strokeDasharray="4 4" />
          <Label x={X(20.6)} y={Y(60) + 4} color={C.blue} weight={700}>A → 60</Label>
          <Label x={X(20.6)} y={Y(40) + 4} color={C.orange} weight={700}>B → 40</Label>
          <path d={path(bs)} style={{ fill: 'none', stroke: C.orange }} strokeWidth={2} />
          <path d={path(as)} style={{ fill: 'none', stroke: C.blue }} strokeWidth={2} />
          {KS.map(j => meet(j)
            ? <g key={j}><circle cx={X(j)} cy={Y(50)} r={6} style={{ fill: C.blue }} /><circle cx={X(j)} cy={Y(50)} r={3.2} style={{ fill: C.orange }} /></g>
            : <g key={j}><circle cx={X(j)} cy={Y(bs[j])} r={3.5} style={{ fill: C.orange }} /><circle cx={X(j)} cy={Y(as[j])} r={3.5} style={{ fill: C.blue }} /></g>)}
          {meet(k)
            ? <><circle cx={X(k)} cy={Y(50)} r={13} style={{ fill: 'none', stroke: C.blue }} strokeWidth={3} /><circle cx={X(k)} cy={Y(50)} r={9} style={{ fill: 'none', stroke: C.orange }} strokeWidth={3} /></>
            : <>
              <circle cx={X(k)} cy={Y(as[k])} r={12} style={{ fill: 'none', stroke: C.blue }} strokeWidth={3} />
              <circle cx={X(k)} cy={Y(bs[k])} r={12} style={{ fill: 'none', stroke: C.orange }} strokeWidth={3} />
            </>}
        </Plane>
      </div>
      <p className={f.status} aria-live="polite">
        {meet(k) ? t('both50').replace('{k}', String(k)) : t('after').replace('{k}', String(k)).replace('{a}', people(as[k], 60)).replace('{b}', people(bs[k], 40))}
      </p>
      <Stepper label={t('a0')} valueText={String(a0)} value={a0} min={0} max={100} step={10} onChange={setA0} />
      <Stepper label={t('k')} valueText={String(k)} value={k} min={0} max={20} step={1} onChange={setK} />
      <Choice label={t('presets')} value={preset} onChange={i => { setA0([100, 0, 60][i]); }} options={[{ key: 0, label: t('allA') }, { key: 1, label: t('allB') }, { key: 2, label: t('just60') }]} />
      <p className={f.readout}>
        <span className={f.line}>x₀ = 20(3, 2) + c(−1, 1), c = 60 − a₀ = {c < 0 ? `−${-c}` : c}</span>
        <span className={f.line}>x<sub>k</sub> = 20(3, 2) + c·0.5<sup>k</sup>(−1, 1)</span>
        <span className={f.line}>{a0 === 60 ? <b>{t('still')}</b> : t('split')}</span>
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'power': () => <Power />,
};
