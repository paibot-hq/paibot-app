import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import { LONG_RUN, ROI_INITIAL, ROI_PRESETS, lastWeekAverage, lift, periodAverage, roi, settled } from './value-creation-math';

// business/value-creation's demos. roi-calc (step 2): ROI and payback from the yearly cost and effect and the initial cost.
// novelty (step 5): a made-up lift that fades from 30% to 5% after launch; the average over the period used to decide,
// against its last week's and the long-run effect.

// 万円 as English yen: 600 → "¥6 million", 750 → "¥7.5 million".
const yenMillion = (man: number) => (man === 0 ? '¥0' : `¥${(man / 100).toFixed(2).replace(/\.?0+$/, '')} million`);

const T_ROI_JA = {
  title: '費用と効果を動かして、ROI と回収期間を見る',
  loss: '（赤字）',
  ratio: '効果 ÷ 費用の倍率：',
  ratioNote: '（ROI は倍率から 100% を引いた値）',
  onlyYearly: 'ROI は年間の費用と効果だけで計算。初期費用は回収期間にだけ使う',
  paybackNone: '0 年（初期費用なし）',
  paybackOver: '20 年以上',
  years: (y: string) => `${y} 年`,
  payback: (initial: number, effect: number, cost: number, p: string) => `回収期間 = ${initial} ÷ (${effect} − ${cost}) → ${p}`,
  never: '毎年の利益が 0 以下なので回収できない',
  cost: '年間の費用',
  effect: '年間の効果',
  money: (man: number) => `${man}万円`,
  effectNote: '年間の効果は、費用を引く前の利益の増加です。',
  changeInitial: (man: number) => `初期費用を変える（いま ${man}万円）`,
  initial: '初期費用',
};
const T_ROI: Record<Lang, typeof T_ROI_JA> = {
  ja: T_ROI_JA,
  en: {
    title: 'Move the cost and the benefit, and see the ROI and the payback period',
    loss: ' (a loss)',
    ratio: 'Benefit ÷ cost, the multiple: ',
    ratioNote: ' (the ROI is this multiple minus 100%)',
    onlyYearly: 'The ROI uses only the annual cost and benefit. The initial cost is used only for the payback period. Amounts in the formulas are in units of ¥10,000.',
    paybackNone: '0 years (no initial cost)',
    paybackOver: '20 years or more',
    years: (y: string) => `${y} years`,
    payback: (initial: number, effect: number, cost: number, p: string) => `Payback period = ${initial} ÷ (${effect} − ${cost}) → ${p}`,
    never: "The profit each year is 0 or less, so the investment can't be recovered",
    cost: 'Annual cost',
    effect: 'Annual benefit',
    money: yenMillion,
    effectNote: 'The annual benefit is the increase in profit before subtracting the cost.',
    changeInitial: (man: number) => `Change the initial cost (now ${yenMillion(man)})`,
    initial: 'Initial cost',
  },
  zh: {
    title: '调整成本和效果，看 ROI 和回收期',
    loss: '（亏损）',
    ratio: '效果 ÷ 成本的倍率：',
    ratioNote: '（ROI 是倍率减去 100% 的值）',
    onlyYearly: 'ROI 只用年成本和年效果计算。初期成本只用于回收期。式中的金额以万日元为单位',
    paybackNone: '0 年（没有初期成本）',
    paybackOver: '20 年以上',
    years: (y: string) => `${y} 年`,
    payback: (initial: number, effect: number, cost: number, p: string) => `回收期 = ${initial} ÷ (${effect} − ${cost}) → ${p}`,
    never: '每年的利润在 0 以下，所以无法收回',
    cost: '年成本',
    effect: '年效果',
    money: (man: number) => `${man} 万日元`,
    effectNote: '年效果是扣除成本之前的利润增加额。',
    changeInitial: (man: number) => `修改初期成本（当前 ${man} 万日元）`,
    initial: '初期成本',
  },
};

function RoiCalc() {
  const lang = useLang();
  const t = T_ROI[lang];
  const [cost, setCost] = useState<number>(ROI_INITIAL.cost);
  const [effect, setEffect] = useState<number>(ROI_INITIAL.effect);
  const [initial, setInitial] = useState<number>(ROI_INITIAL.initial);
  const r = roi(cost, effect, initial);
  const tone = r.roiPct > 1e-9 ? 'var(--success)' : r.roiPct < -1e-9 ? 'var(--error)' : 'var(--text)';
  const payback = r.payback.kind === 'never' ? null
    : r.payback.kind === 'none' ? t.paybackNone
      : r.payback.kind === 'over20' ? t.paybackOver : t.years(fmt(r.payback.years, 1));

  return (
    <DemoCard title={t.title}>
      <div className={f.readout} aria-live="polite">
        <span className={f.big} style={{ color: tone }}>ROI = ({effect} − {cost}) ÷ {cost} × 100 = {fmt(r.roiPct, 1)}%{r.roiPct < -1e-9 ? t.loss : ''}</span>
        <span className={f.line}>{t.ratio}<b>{fmt(r.ratioPct, 1).replace(/\.0$/, '')}%</b>{t.ratioNote}</span>
        <span className={f.line}>{t.onlyYearly}</span>
      </div>
      <p className={f.status} data-tone={payback ? 'ok' : 'warn'}>
        {payback ? t.payback(initial, effect, cost, payback) : t.never}
      </p>
      <div className={f.row}>
        {ROI_PRESETS.map(p => <button key={p.label.ja} type="button" className={f.button} aria-pressed={p.cost === cost && p.effect === effect && p.initial === initial}
          onClick={() => { setCost(p.cost); setEffect(p.effect); setInitial(p.initial); }}>{p.label[lang]}</button>)}
      </div>
      <DemoStepper label={t.cost} valueText={t.money(cost)} min={100} max={2000} step={50} value={cost} onChange={setCost} />
      <DemoStepper label={t.effect} valueText={t.money(effect)} min={0} max={3000} step={50} value={effect} onChange={setEffect} />
      <p className={f.readout}>{t.effectNote}</p>
      <details className={f.more}>
        <summary>{t.changeInitial(initial)}</summary>
        <DemoStepper label={t.initial} valueText={t.money(initial)} min={0} max={3000} step={100} value={initial} onChange={setInitial} />
      </details>
    </DemoCard>
  );
}

const DAYS = 56; // days 0-55

const T_NOV_JA = {
  title: '判断に使う期間を動かして、伸びの見積もりを比べる',
  aria: '公開後の日数と利用時間の伸び（比較群に対する%）の折れ線',
  xLabel: '公開後の日数 t',
  legend: (end: number) => `網かけ：判断に使う期間（0〜${end} 日目）　横の破線：その平均　点線：長期の効果 5%`,
  bars: ['公開から選んだ期間の平均', '選んだ期間の最後の1週間の平均', '長期の効果'],
  colon: '：',
  calm: '落ち着いた：最後の1週間の平均が、長期の効果から 0.5 ポイント以内です',
  notCalm: (d: string) => `まだ落ち着いていない：最後の1週間の平均が長期の効果より ${d} ポイント高い`,
  period: '判断に使う期間',
  weeks: (w: number) => `${w}週`,
  note: '数値は説明用の架空のモデル（伸び(t) = 5 ＋ 25 × exp(−t/7)）です。',
};
const T_NOV: Record<Lang, typeof T_NOV_JA> = {
  ja: T_NOV_JA,
  en: {
    title: 'Move the period used for the decision, and compare the estimates of the jump',
    aria: 'Line chart of the days after launch and the jump in usage time (% over the comparison group)',
    xLabel: 'Days after launch t',
    legend: (end: number) => `Shaded: the period used for the decision (days 0 to ${end})   Horizontal dashes: its average   Dotted line: the long-run effect, 5%`,
    bars: ['Average from launch over the chosen period', 'Average of the last week of the chosen period', 'Long-run effect'],
    colon: ': ',
    calm: 'Settled: the average of the last week is within 0.5 points of the long-run effect',
    notCalm: (d: string) => `Not settled yet: the average of the last week is ${d} points above the long-run effect`,
    period: 'Period used for the decision',
    weeks: (w: number) => `${w} ${w === 1 ? 'week' : 'weeks'}`,
    note: 'The numbers come from a made-up model for illustration (jump(t) = 5 + 25 × exp(−t/7)).',
  },
  zh: {
    title: '调整用于判断的期间，比较对增长的估计',
    aria: '上线后的天数与使用时长的增长（相对对照组的 %）折线图',
    xLabel: '上线后的天数 t',
    legend: (end: number) => `阴影：用于判断的期间（第 0〜${end} 天）　横向虚线：其平均值　点线：长期效果 5%`,
    bars: ['从上线到所选期间的平均', '所选期间最后 1 周的平均', '长期效果'],
    colon: '：',
    calm: '已稳定：最后 1 周的平均与长期效果相差在 0.5 个百分点以内',
    notCalm: (d: string) => `尚未稳定：最后 1 周的平均比长期效果高 ${d} 个百分点`,
    period: '用于判断的期间',
    weeks: (w: number) => `${w} 周`,
    note: '数值来自用于说明的虚构模型（增长(t) = 5 ＋ 25 × exp(−t/7)）。',
  },
};

function Novelty() {
  const t0 = T_NOV[useLang()];
  const [weeks, setWeeks] = useState(1);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const avg = periodAverage(weeks), last = lastWeekAverage(weeks), calm = settled(weeks);
  const w = Math.max(260, Math.min(width, 560)), h = 200, l = 36, r = 10, t = 10, b = 34;
  const X = (d: number) => l + (d / (DAYS - 1)) * (w - l - r);
  const Y = (v: number) => t + (h - t - b) * (1 - v / 30);
  const path = Array.from({ length: DAYS }, (_, d) => `${d ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(lift(d)).toFixed(1)}`).join('');
  const end = 7 * weeks - 1;
  const bars = [
    [t0.bars[0], avg],
    [t0.bars[1], last],
    [t0.bars[2], LONG_RUN],
  ] as const;

  return (
    <DemoCard title={t0.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t0.aria}>
          <rect x={X(0)} y={t} width={X(end) - X(0)} height={h - t - b} className={f.fSoft} />
          {[0, 10, 20, 30].map(v => <g key={v}>
            <line x1={l} x2={w - r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}%</text>
          </g>)}
          {[0, 7, 14, 21, 28, 35, 42, 49].map(d => <text key={d} x={X(d)} y={h - b + 16} textAnchor="middle" className={f.tMuted}>{d}</text>)}
          <text x={(l + w - r) / 2} y={h - 3} textAnchor="middle" className={f.tText}>{t0.xLabel}</text>
          <line x1={l} x2={w - r} y1={Y(LONG_RUN)} y2={Y(LONG_RUN)} className={`${f.sText} ${f.dash}`} strokeWidth={1.5} />
          <line x1={X(0)} x2={X(end)} y1={Y(avg)} y2={Y(avg)} className={f.sAccent} strokeWidth={2} strokeDasharray="6 3" />
          <path d={path} className={f.sAccent} strokeWidth={2.5} />
        </svg>
      </div>
      <p className={f.readout}>{t0.legend(end)}</p>
      <div style={{ display: 'grid', gap: '.4rem' }} aria-live="polite">
        {bars.map(([label, v], i) => <div key={i} style={{ display: 'grid', gap: '.15rem' }}>
          <span className={f.readout}>{label}{t0.colon}<b>{fmt(v, 1)}%</b></span>
          <div style={{ height: 16, borderRadius: 4, background: 'var(--line)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${(v / 30) * 100}%`, background: i === 2 ? 'var(--muted)' : 'var(--accent)' }} />
          </div>
        </div>)}
      </div>
      <p className={f.status} data-tone={calm ? 'ok' : undefined}>
        {calm ? t0.calm : t0.notCalm(fmt(last - LONG_RUN, 1))}
      </p>
      <DemoStepper label={t0.period} valueText={t0.weeks(weeks)} min={1} max={8} step={1} value={weeks} onChange={setWeeks} />
      <p className={f.readout} style={{ fontSize: '.8rem' }}>{t0.note}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'roi-calc': () => <RoiCalc />,
  'novelty': () => <Novelty />,
};
