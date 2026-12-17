import { useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { exact, fixed } from '../linear-function/kit/format';
import { C, Card, Choice, Stepper, f, range, useLoc, type T3 } from '../linear-function/kit/plane';
import { choose, tail } from './hypothesis-math';

// statistics/hypothesis, step 2 (coin-tail): the chance of k heads in n tosses of a fair coin, C(n, k)/2ⁿ, as bars; the
// bars for x heads and more (orange) add up to the p-value. The comparison with a significance level is folded away.

const W = {
  title: { ja: '今回以上に偏った結果の確率が p 値', en: 'The p-value: the chance of a result at least this lopsided', zh: 'p 值是出现至少这样偏的结果的概率' },
  fig: { ja: '表の回数ごとの確率の棒グラフ', en: 'Bar chart of the chance of each number of heads', zh: '正面次数各自概率的条形图' },
  n: { ja: '投げる回数 n', en: 'Tosses n', zh: '投掷次数 n' },
  x: { ja: '観測した表の回数 x', en: 'Heads seen, x', zh: '观测到的正面次数 x' },
  orders: { ja: '表が {x} 回以上の並び：{N} 通り（全部で {P} = {T} 通り）', en: 'Sequences with {x} or more heads: {N} (of {P} = {T} in all)', zh: '正面 {x} 次以上的排列有 {N} 种（共 {P} = {T} 种）' },
  one: { ja: '{k}回：{c}通り', en: '{k} heads: {c}', zh: '{k}次有{c}种' },
  sep: { ja: '、', en: ', ', zh: '，' },
  tap: { ja: '棒をタップすると、その回数の並びの数を出します', en: 'Tap a bar to see its number of sequences', zh: '点按一根条形，显示该次数的排列数' },
  pval: { ja: 'p 値', en: 'p-value', zh: 'p 值' },
  compare: { ja: '有意水準と比べる', en: 'Compare with a significance level', zh: '与显著性水平比较' },
  level: { ja: '有意水準', en: 'Significance level', zh: '显著性水平' },
  reject: { ja: '帰無仮説を棄却します（偏りがあると判断）', en: 'Reject the null hypothesis (judge the coin to be biased)', zh: '拒绝原假设（判断有偏）' },
  keep: { ja: '帰無仮説を棄却できません（偏りがないと証明されたわけではありません）', en: 'Cannot reject the null hypothesis (this does not prove that there is no bias)', zh: '不能拒绝原假设（这并不证明没有偏）' },
  heads: { ja: '表の回数', en: 'heads', zh: '正面次数' },
  bar: { ja: '{k}回の棒', en: 'Bar for {k} heads', zh: '{k}次的条形' },
} satisfies Record<string, T3>;
// 2ⁿ with the exponent raised: pow2(12) = "2¹²".
const pow2 = (n: number) => `2${String(n).replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])}`;

function CoinTail() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [n, setN] = useState(9);
  const [x, setX] = useState(8);
  const [sel, setSel] = useState<number | null>(null);
  const [level, setLevel] = useState<0.05 | 0.01>(0.05);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 480), h = Math.round(w * 0.6);
  const padL = 40, padR = 8, padT = 22, padB = 38;
  const ks = range(0, n);
  const probs = ks.map(k => choose(n, k) / 2 ** n);
  const top = Math.max(...probs) / 0.9;
  const slot = (w - padL - padR) / (n + 1), bw = slot * 0.78;
  const BX = (k: number) => padL + slot * k + (slot - bw) / 2;
  const BY = (p: number) => padT + (h - padT - padB) * (1 - p / top);
  const { N, total, p } = tail(n, x);
  const shaded = n - x + 1;
  const counts = n <= 8;
  const one = (k: number) => t('one').replace('{k}', String(k)).replace('{c}', String(choose(n, k)));
  const pick = (k: number) => setSel(sel === k ? null : k);
  const setNn = (v: number) => { setN(v); if (x > v) setX(v); setSel(null); };
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        {/* With n ≥ 9 the bars are buttons, so the figure is a group (an image would hide them). */}
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role={counts ? 'img' : 'group'} aria-label={`${t('fig')}: n = ${n}, x = ${x}`}>
          <line x1={padL} y1={BY(0)} x2={w - padR} y2={BY(0)} className={f.sMuted} strokeWidth={1.2} />
          <line x1={padL} y1={BY(Math.max(...probs))} x2={w - padR} y2={BY(Math.max(...probs))} className={f.sLine} strokeDasharray="3 4" />
          <text x={padL - 4} y={BY(0) + 4} textAnchor="end" className={f.tMuted} style={{ fontSize: 11 }}>0</text>
          <text x={padL - 4} y={BY(Math.max(...probs)) + 4} textAnchor="end" className={f.tMuted} style={{ fontSize: 11 }}>{fixed(Math.max(...probs), 2)}</text>
          {ks.map(k => {
            const on = k >= x;
            return (
              <g key={k}>
                <rect x={BX(k)} y={BY(probs[k])} width={bw} height={BY(0) - BY(probs[k])} strokeWidth={2} opacity={on ? 1 : 0.55}
                  style={{ fill: on ? C.orange : C.muted, stroke: sel === k ? C.text : 'none', cursor: counts ? undefined : 'pointer' }}
                  role={counts ? undefined : 'button'} tabIndex={counts ? undefined : 0} aria-label={counts ? undefined : t('bar').replace('{k}', String(k))}
                  onClick={counts ? undefined : () => pick(k)}
                  onKeyDown={counts ? undefined : e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(k); } }} />
                <text x={BX(k) + bw / 2} y={BY(0) + 15} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }}>{k}</text>
                {counts && <text x={BX(k) + bw / 2} y={BY(probs[k]) - 5} textAnchor="middle" style={{ fontSize: 11, fill: C.text }}>{choose(n, k)}</text>}
              </g>
            );
          })}
          <text x={w - padR} y={h - 2} textAnchor="end" className={f.tMuted} style={{ fontSize: 11 }}>{t('heads')}</text>
        </svg>
      </div>
      <Stepper label={t('n')} valueText={String(n)} value={n} min={1} max={12} step={1} onChange={setNn} />
      <Stepper label={t('x')} valueText={String(x)} value={x} min={0} max={n} step={1} onChange={v => { setX(v); }} />
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{t('orders').replace('{x}', String(x)).replace('{N}', String(N)).replace('{P}', pow2(n)).replace('{T}', String(total))}</span>
        {!counts && shaded < 5 && <span className={f.line}>{range(x, n).map(one).join(t('sep'))}</span>}
        {!counts && sel !== null && <span className={f.line}><b>{one(sel)}</b></span>}
        {!counts && shaded >= 5 && sel === null && <span className={f.line}>{t('tap')}</span>}
        <span className={f.big}>{t('pval')} = {N}/{total} {exact(p, 4) ? '=' : '≈'} {p === 1 ? '1' : fixed(p, 4)}</span>
      </p>
      <details className={f.more}>
        <summary>{t('compare')}</summary>
        <Choice label={t('level')} value={level} onChange={setLevel} options={[{ key: 0.05, label: '5%' }, { key: 0.01, label: '1%' }]} />
        <p className={f.status}>{p < level ? t('reject') : t('keep')}</p>
      </details>
    </Card>
  );
}

export const demos: LessonDemos = {
  'coin-tail': () => <CoinTail />,
};
