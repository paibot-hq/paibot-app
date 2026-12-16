import { useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { dec } from '../linear-function/kit/format';
import { C, Card, Choice, Label, Plane, f, frame, range, useLoc, type T3 } from '../linear-function/kit/plane';
import { RECS, alpha, ratio, terms } from './recurrence-math';

// sequence/recurrence, step 2 (steps): the terms of a(n+1) = p·a(n) + q plotted one at a time against the value α that
// the rule leaves unchanged (dashed); the table shows a(n) − α being multiplied by p every step.

const W = {
  title: { ja: '項を1つずつ求めて、α と比べる', en: 'Work out the terms one by one and compare them with α', zh: '逐项求出，与 α 比较' },
  fig: { ja: '漸化式の項 (n, a(n)) と α の高さの破線', en: 'The terms (n, a(n)) and a dashed line at height α', zh: '递推式的项 (n, a(n)) 与高度为 α 的虚线' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  fish: { ja: '魚', en: 'Fish', zh: '鱼' },
  away: { ja: '離れる', en: 'Moving away', zh: '远离' },
  swing: { ja: 'ゆれる', en: 'Swinging', zh: '摆动' },
  next: { ja: '次の項', en: 'Next term', zh: '下一项' },
  reset: { ja: '最初から', en: 'Start again', zh: '从头开始' },
  toAlpha: { ja: 'a1 = α にする', en: 'Set a1 = α', zh: '令 a1 = α' },
  off: { ja: '表示範囲の外', en: 'off the chart', zh: '超出显示范围' },
  ratio: { ja: '(a(n) − α) ÷ (a(n−1) − α)', en: '(a(n) − α) ÷ (a(n−1) − α)', zh: '(a(n) − α) ÷ (a(n−1) − α)' },
} satisfies Record<string, T3>;

function Steps() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [ri, setRi] = useState(0);
  const [n, setN] = useState(1);
  const [atAlpha, setAtAlpha] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 520);
  const r = RECS[ri];
  const al = alpha(r.p, r.q);
  const fr = frame({ x: [-1.2, 11], y: r.y }, w, { equal: false, h: Math.round(Math.min(w * 0.7, 340)) });
  const { X, Y } = fr;
  const as = terms(r.p, r.q, atAlpha ? al : r.a1, n);
  const inView = (v: number) => v >= r.y[0] && v <= r.y[1];
  const choose = (i: number) => { setRi(i); setN(1); };
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: a(n+1) = ${dec(r.p)}a(n) ${r.q < 0 ? '−' : '+'} ${dec(Math.abs(r.q))}, α = ${dec(al)}`}
          grid={{ xTicks: range(0, 11), xLabel: x => (x ? String(x) : null), yStep: r.step, yLabel: r.step * 2, axisNames: ['n', 'a(n)'] }}>
          <line x1={X(0)} y1={Y(al)} x2={X(11)} y2={Y(al)} style={{ stroke: C.red }} strokeWidth={1.6} strokeDasharray="6 5" />
          <Label x={X(11) - 4} y={Y(al) - 6} anchor="end" color={C.red} weight={700}>α = {dec(al)}</Label>
          {as.map((v, i) => inView(v) && <circle key={i} cx={X(i + 1)} cy={Y(v)} r={i === n - 1 ? 7 : 5} style={{ fill: C.blue, stroke: C.bg }} strokeWidth={1.5} />)}
        </Plane>
      </div>
      <Choice label={t('presets')} value={ri} onChange={choose} options={RECS.map((rc, i) => ({ key: i, label: t(rc.key) }))} />
      <div className={f.row}>
        <button type="button" className={f.button} disabled={n >= 10} onClick={() => setN(n + 1)}>{t('next')}</button>
        <button type="button" className={f.button} disabled={n === 1} onClick={() => setN(1)}>{t('reset')}</button>
        <button type="button" className={f.button} aria-pressed={atAlpha} onClick={() => setAtAlpha(!atAlpha)}>{t('toAlpha')}</button>
      </div>
      <p className={f.readout}>a(n+1) = {dec(r.p)}a(n) {r.q < 0 ? '−' : '+'} {dec(Math.abs(r.q))}, a1 = {dec(as[0])}, α = {dec(r.q)}/(1 − {r.p < 0 ? `(${dec(r.p)})` : dec(r.p)}) = {dec(al)}</p>
      <table aria-live="polite" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, fontVariantNumeric: 'tabular-nums', color: 'var(--text)' }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--line)' }}>
            <th style={{ textAlign: 'right', padding: '2px 4px' }}>n</th>
            <th style={{ textAlign: 'right', padding: '2px 4px' }}>a(n)</th>
            <th style={{ textAlign: 'right', padding: '2px 4px' }}>a(n) − α</th>
            <th style={{ textAlign: 'right', padding: '2px 4px', fontWeight: 600 }}>{t('ratio')}</th>
          </tr>
        </thead>
        <tbody>
          {range(1, n).map(i => {
            const v = as[i - 1], q = i >= 2 ? ratio(as[i - 2], v, al) : undefined;
            return (
              <tr key={i} style={{ borderBottom: '1px solid var(--line)' }}>
                <td style={{ textAlign: 'right', padding: '2px 4px' }}>{i}</td>
                <td style={{ textAlign: 'right', padding: '2px 4px' }}>{dec(v)}{!inView(v) && <><br /><span style={{ color: 'var(--muted)' }}>{t('off')}</span></>}</td>
                <td style={{ textAlign: 'right', padding: '2px 4px' }}>{dec(v - al)}</td>
                <td style={{ textAlign: 'right', padding: '2px 4px' }}>{q === undefined ? '' : q === null ? '—' : dec(q)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

export const demos: LessonDemos = {
  'steps': () => <Steps />,
};
