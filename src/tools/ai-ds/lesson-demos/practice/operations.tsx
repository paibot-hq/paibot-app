import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import {
  ACC_ALARM, C_RANGE, MU_RANGE, PRESETS, UPPER, accuracyAlarm, accuracyPct, density, inputShift, noDropNote,
} from './operations-math';

// practice/operations' drift-monitor demo (step 3): the input's distribution at training (grey, dashed) and now (blue), the
// range where the answer is 1 (c < x < 3) and the model's boundary x = 0. Shifting mu sets off the input alarm (framed and marked ⚠)
// at once; moving c changes only the answers, so it shows only once the answers arrive and the accuracy is measured.

const JA = {
  title: '2本のスライダーを別々に動かして、警告の出方を見比べる',
  svgAria: (c: string) => `学習時と現在の入力 x の分布、正解が1になる範囲 ${c} < x < 3、モデルの境目 x = 0 の図`,
  answer1: '正解 1',
  boundary: '境目 x = 0',
  legendCurves: (mu: string) => `点線（灰）：学習時の入力 N(0, 1)、実線（青）：現在の入力 N(${mu}, 1)`,
  legendBand: (c: string) => `帯：正解が1になる範囲 ${c} < x < 3。モデルは「x > 0 なら1」と予測します。`,
  legendRare: 'x ≥ 3：学習時にほとんどなかった範囲（モデルは1と予測するが、正解は0）',
  alarm: (mu: string) => `⚠ 入力の警告：入力の分布が学習時からずれています（平均 ${mu}）`,
  small: (mu: string) => `入力の分布：学習時とのずれは小さいです（平均 ${mu}、警告なし）`,
  same: '入力の分布：学習時と同じです（警告なし）',
  noLabels: '精度：正解はまだ届いていません',
  acc: (a: string) => `精度 ${a}%`,
  accAlarm: (limit: number) => `（精度の警告：${limit}% 未満）`,
  noDrop: '入力が変わっても、いつも精度が落ちるとは限りません。ただし学習時に少なかった範囲では保証がありません。',
  labels: '正解が届いた（精度を測れる）',
  mu: '入力の平均 μ',
  c: '正解の境目 c',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Move the 2 sliders separately and compare how the warnings appear',
    svgAria: (c: string) => `Distribution of the input x at training and now, the range where the answer is 1 (${c} < x < 3), and the model's boundary x = 0`,
    answer1: 'Answer 1',
    boundary: 'Boundary x = 0',
    legendCurves: (mu: string) => `Dashed (gray): input at training, N(0, 1); solid (blue): input now, N(${mu}, 1)`,
    legendBand: (c: string) => `Band: the range where the answer is 1, ${c} < x < 3. The model predicts "1 if x > 0."`,
    legendRare: 'x ≥ 3: a range that hardly appeared at training (the model predicts 1, but the answer is 0)',
    alarm: (mu: string) => `⚠ Input warning: the input distribution has shifted from training (mean ${mu})`,
    small: (mu: string) => `Input distribution: only a small shift from training (mean ${mu}, no warning)`,
    same: 'Input distribution: same as at training (no warning)',
    noLabels: "Accuracy: the answers haven't arrived yet",
    acc: (a: string) => `Accuracy ${a}%`,
    accAlarm: (limit: number) => ` (accuracy warning: under ${limit}%)`,
    noDrop: "A change in the input doesn't always lower the accuracy. But there's no guarantee in ranges that were rare at training.",
    labels: 'The answers have arrived (accuracy can be measured)',
    mu: 'Input mean μ',
    c: 'Answer boundary c',
  },
  zh: {
    title: '分别拖动 2 个滑块，比较警告出现的方式',
    svgAria: (c: string) => `训练时与当前的输入 x 的分布、正确答案为 1 的范围 ${c} < x < 3、模型的分界 x = 0 的示意图`,
    answer1: '正确答案 1',
    boundary: '分界 x = 0',
    legendCurves: (mu: string) => `虚线（灰）：训练时的输入 N(0, 1)；实线（蓝）：当前的输入 N(${mu}, 1)`,
    legendBand: (c: string) => `色带：正确答案为 1 的范围 ${c} < x < 3。模型预测“x > 0 则为 1”。`,
    legendRare: 'x ≥ 3：训练时几乎没有出现的范围（模型预测为 1，但正确答案是 0）',
    alarm: (mu: string) => `⚠ 输入警告：输入的分布相比训练时发生了偏移（平均数 ${mu}）`,
    small: (mu: string) => `输入的分布：与训练时的偏移很小（平均数 ${mu}，无警告）`,
    same: '输入的分布：与训练时相同（无警告）',
    noLabels: '精度：正确答案还没有到来',
    acc: (a: string) => `精度 ${a}%`,
    accAlarm: (limit: number) => `（精度警告：低于 ${limit}%）`,
    noDrop: '输入变了，精度也不一定总会下降。但在训练时很少出现的范围内没有保证。',
    labels: '正确答案已到来（可以测量精度）',
    mu: '输入的平均数 μ',
    c: '正确答案的分界 c',
  },
};

const X_MIN = -5, X_MAX = 5.5, Y_MAX = 0.44;

function DriftMonitor() {
  const lang = useLang(), t = T[lang];
  const [mu, setMu] = useState(MU_RANGE.start);
  const [c, setC] = useState(C_RANGE.start);
  const [labels, setLabels] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 620), h = Math.round(Math.max(190, Math.min(260, w * 0.55)));
  const g = { l: 10, r: 10, t: 26, b: 24 };
  const X = (x: number) => g.l + (x - X_MIN) / (X_MAX - X_MIN) * (w - g.l - g.r);
  const Y = (y: number) => h - g.b - y / Y_MAX * (h - g.t - g.b);
  const curve = (m: number) => {
    let d = '';
    for (let i = 0; i <= 160; i++) { const x = X_MIN + (X_MAX - X_MIN) * i / 160; d += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(density(x, m)).toFixed(1)}`; }
    return d;
  };
  const acc = accuracyPct(mu, c);
  const shift = inputShift(mu), accAlarm = labels && accuracyAlarm(mu, c);
  const preset = PRESETS.find(p => p.mu === mu && p.c === c);

  return (
    <DemoCard title={t.title}>
      <div className={f.row}>
        {PRESETS.map(p => <button key={p.label.ja} type="button" className={f.button} aria-pressed={p === preset}
          onClick={() => { setMu(p.mu); setC(p.c); }}>{p.label[lang]}</button>)}
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={t.svgAria(fmt(c, 1))}>
          <rect x={X(c)} y={g.t} width={Math.max(0, X(UPPER) - X(c))} height={h - g.t - g.b} className={f.fOk} fillOpacity={0.14} />
          <rect x={X(UPPER)} y={g.t} width={X(X_MAX) - X(UPPER)} height={h - g.t - g.b} className={f.fMuted} fillOpacity={0.12} />
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          {[-4, -2, 0, 2, 4].map(x => <text key={x} x={X(x)} y={h - 6} textAnchor="middle" className={f.tMuted}>{fmt(x, 0)}</text>)}
          <text x={X(UPPER) + 4} y={g.t - 8} className={f.tMuted}>x ≥ 3</text>
          <text x={(X(c) + X(UPPER)) / 2} y={g.t + 14} textAnchor="middle" className={f.tOk}>{t.answer1}</text>
          <path d={curve(0)} className={`${f.sMuted} ${f.dash}`} strokeWidth={2} />
          <path d={curve(mu)} className={f.sAccent} strokeWidth={2.5} />
          <line x1={X(0)} x2={X(0)} y1={g.t - 4} y2={Y(0)} className={f.sText} strokeWidth={2} />
          <text x={X(0) - 4} y={g.t - 8} textAnchor="end" className={f.tText}>{t.boundary}</text>
        </svg>
      </div>
      <p className={f.readout}>
        <span className={f.line}>{t.legendCurves(fmt(mu, 1))}</span>
        <span className={f.line}>{t.legendBand(fmt(c, 1))}</span>
        <span className={f.line}>{t.legendRare}</span>
      </p>

      <div aria-live="polite" style={{ display: 'grid', gap: '.2rem' }}>
        {shift === 'alarm'
          ? <p className={f.status} data-tone="warn" style={{ border: '2px solid var(--error)', borderRadius: 8, padding: '.3rem .5rem' }}>
            {t.alarm(fmt(mu, 1))}
          </p>
          : <p className={f.status}>{shift === 'small' ? t.small(fmt(mu, 1)) : t.same}</p>}
        <p className={f.status} data-tone={accAlarm ? 'warn' : undefined}>
          {!labels ? t.noLabels : `${t.acc(acc.toFixed(1))}${accAlarm ? t.accAlarm(ACC_ALARM) : ''}`}
        </p>
        {noDropNote(mu, c) && <p className={f.readout}>{t.noDrop}</p>}
      </div>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem', minHeight: 44, fontSize: '.92rem' }}>
        <input type="checkbox" checked={labels} onChange={e => setLabels(e.target.checked)} style={{ width: 22, height: 22 }} />
        {t.labels}
      </label>
      <DemoStepper label={t.mu} valueText={fmt(mu, 1)} min={MU_RANGE.min} max={MU_RANGE.max} step={MU_RANGE.step} value={mu} onChange={setMu} />
      <DemoStepper label={t.c} valueText={fmt(c, 1)} min={C_RANGE.min} max={C_RANGE.max} step={C_RANGE.step} value={c} onChange={setC} />
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'drift-monitor': () => <DriftMonitor />,
};
