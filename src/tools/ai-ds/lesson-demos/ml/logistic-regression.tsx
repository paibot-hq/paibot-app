import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { T_MAX, T_MIN, Z_MAX, Z_MIN, Z_STEP, canShift, clampT, clampZ, fromLog, softmax, toLog, topClasses } from './logistic-regression-math';

// ml/logistic-regression's demo. softmax-temp (step 5): three logits and a temperature T, and the softmax probabilities
// p_i = exp(z_i/T)/Σ exp(z_j/T) as bars. Adding the same number to every logit leaves the bars as they are.

const START = [2, 0.5, -1];
const SUB = ['₁', '₂', '₃'];

const JA = {
  title: 'ロジットと温度 T を動かして、ソフトマックスの確率を見る', aria: '3つのクラスの確率の棒グラフ',
  cls: (k: number, sub: string, z: string, p: string) => `クラス ${k}（z${sub} = ${z}）　p${sub} = ${p}`,
  sum: '合計', sumNote: '（合計は丸める前の値で計算しています。棒の数字は四捨五入なので、足すと 0.001 ずれることがあります）',
  shifted: '確率は変わりません（全部に同じ数を足しても比は同じ）', tie: '同点のクラスには同じ確率',
  top: (k: number) => `いちばん確率が高いのはクラス ${k}（どの T > 0 でも変わりません）`,
  temp: '温度 T', sharp: 'T = 0.5（とがる）', flat: 'T = 5（なだらか）', plus2: '全ロジットに +2',
  outOfRange: (lim: string, lo: string, hi: string) => `どれかのロジットが ${lim} を超えているので、+2 するとスライダーの範囲（${lo}〜${hi}）を超えます。`,
  change: 'ロジット z₁, z₂, z₃ を変える', resetZ: 'ロジットを最初に戻す',
};
const T_: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Move the logits and the temperature T and watch the softmax probabilities', aria: 'Bar chart of the probabilities of the 3 classes',
    cls: (k: number, sub: string, z: string, p: string) => `Class ${k} (z${sub} = ${z})  p${sub} = ${p}`,
    sum: 'Sum', sumNote: '(The sum is computed from the unrounded values. The numbers on the bars are rounded, so adding them up can be off by 0.001.)',
    shifted: 'The probabilities don\'t change (adding the same number to all of them keeps the ratios the same)', tie: 'Tied classes get the same probability',
    top: (k: number) => `The class with the highest probability is class ${k} (the same for any T > 0)`,
    temp: 'Temperature T', sharp: 'T = 0.5 (sharper)', flat: 'T = 5 (flatter)', plus2: '+2 to every logit',
    outOfRange: (lim: string, lo: string, hi: string) => `A logit is above ${lim}, so adding 2 would go past the slider's range (${lo} to ${hi}).`,
    change: 'Change the logits z₁, z₂, z₃', resetZ: 'Reset the logits',
  },
  zh: {
    title: '移动 logit 和温度 T，观察 softmax 的概率', aria: '3 个类别概率的条形图',
    cls: (k: number, sub: string, z: string, p: string) => `类别 ${k}（z${sub} = ${z}）　p${sub} = ${p}`,
    sum: '合计', sumNote: '（合计按四舍五入之前的值计算。条形上的数字是四舍五入后的，相加可能相差 0.001）',
    shifted: '概率不变（给所有 logit 加上同一个数，比值不变）', tie: '并列的类别概率相同',
    top: (k: number) => `概率最高的是类别 ${k}（任何 T > 0 都不变）`,
    temp: '温度 T', sharp: 'T = 0.5（更尖）', flat: 'T = 5（更平缓）', plus2: '所有 logit +2',
    outOfRange: (lim: string, lo: string, hi: string) => `有 logit 超过了 ${lim}，加 2 会超出滑块的范围（${lo}～${hi}）。`,
    change: '改变 logit z₁, z₂, z₃', resetZ: '把 logit 恢复初始值',
  },
};

function SoftmaxTemp() {
  const t = T_[useLang()];
  const [z, setZ] = useState<number[]>(START);
  const [T, setT] = useState(1);
  const [shifted, setShifted] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const p = softmax(z, T), top = topClasses(z), tie = top.length > 1;
  const sum = p.reduce((a, b) => a + b, 0);

  const g = { l: 8, r: 8, t: 4 }, row = 50;
  const h = g.t + row * 3 + 4;
  const X = (v: number) => g.l + v * (width - g.l - g.r);

  const setTemp = (x: number) => { setShifted(false); setT(clampT(x)); };
  const setLogit = (i: number, x: number) => { setShifted(false); setZ(z.map((v, j) => j === i ? clampZ(x) : v)); };
  const shift = () => { if (!canShift(z, 2)) return; setZ(z.map(v => v + 2)); setShifted(true); };

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={width} height={h} viewBox={`0 0 ${width} ${h}`} role="img" aria-label={t.aria}>
          {p.map((v, i) => {
            const y = g.t + i * row, on = top.includes(i);
            return <g key={i}>
              <text x={g.l} y={y + 14} className={on ? f.tAccent : f.tText}>
                {t.cls(i + 1, SUB[i], fmt(z[i], 1), v.toFixed(3))}
              </text>
              <rect x={X(0)} y={y + 22} width={X(1) - X(0)} height={16} className={f.sLine} rx={2} />
              <rect x={X(0)} y={y + 22} width={Math.max(0, X(v) - X(0))} height={16} className={on ? f.fAccent : f.fMuted} rx={2} />
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout}>
        <b>{t.sum}</b> = {sum.toFixed(3)}
        <span className={f.line} style={{ fontSize: '.8rem' }}>{t.sumNote}</span>
      </p>
      <p className={f.status} data-tone={shifted || tie ? 'ok' : undefined} aria-live="polite">
        {shifted && <span className={f.line}>{t.shifted}</span>}
        {tie && <span className={f.line}>{t.tie}</span>}
        {!shifted && !tie && <span className={f.line}>{t.top(top[0] + 1)}</span>}
      </p>
      <DemoStepper label={t.temp} valueText={fmt(T, 2)} min={toLog(T_MIN)} max={toLog(T_MAX)} step={0.01} bump={0.1} value={toLog(T)}
        onChange={u => setTemp(fromLog(u))} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={T === 1} onClick={() => setTemp(1)}>T = 1</button>
        <button type="button" className={f.button} aria-pressed={T === 0.5} onClick={() => setTemp(0.5)}>{t.sharp}</button>
        <button type="button" className={f.button} aria-pressed={T === 5} onClick={() => setTemp(5)}>{t.flat}</button>
        <button type="button" className={f.button} disabled={!canShift(z, 2)} onClick={shift}>{t.plus2}</button>
      </div>
      {!canShift(z, 2) && <p className={f.readout}>{t.outOfRange(fmt(Z_MAX - 2, 0), fmt(Z_MIN, 0), fmt(Z_MAX, 0))}</p>}
      <details className={f.more}>
        <summary>{t.change}</summary>
        {z.map((v, i) => <DemoStepper key={i} label={`z${SUB[i]}`} valueText={fmt(v, 1)} min={Z_MIN} max={Z_MAX} step={Z_STEP} value={v}
          onChange={x => setLogit(i, x)} />)}
        <div className={f.row}>
          <button type="button" className={f.button} onClick={() => { setShifted(false); setZ(START); }}>{t.resetZ}</button>
        </div>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'softmax-temp': () => <SoftmaxTemp />,
};
