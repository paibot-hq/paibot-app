import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { T_MAX, T_MIN, Z_MAX, Z_MIN, Z_STEP, canShift, clampT, clampZ, fromLog, softmax, toLog, topClasses } from './logistic-regression-math';

// ml/logistic-regression's demo. softmax-temp (step 5): three logits and a temperature T, and the softmax probabilities
// p_i = exp(z_i/T)/Σ exp(z_j/T) as bars. Adding the same number to every logit leaves the bars as they are.

const START = [2, 0.5, -1];
const SUB = ['₁', '₂', '₃'];

function SoftmaxTemp() {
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
    <DemoCard title="ロジットと温度 T を動かして、ソフトマックスの確率を見る">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={width} height={h} viewBox={`0 0 ${width} ${h}`} role="img" aria-label="3つのクラスの確率の棒グラフ">
          {p.map((v, i) => {
            const y = g.t + i * row, on = top.includes(i);
            return <g key={i}>
              <text x={g.l} y={y + 14} className={on ? f.tAccent : f.tText}>
                クラス {i + 1}（z{SUB[i]} = {fmt(z[i], 1)}）　p{SUB[i]} = {v.toFixed(3)}
              </text>
              <rect x={X(0)} y={y + 22} width={X(1) - X(0)} height={16} className={f.sLine} rx={2} />
              <rect x={X(0)} y={y + 22} width={Math.max(0, X(v) - X(0))} height={16} className={on ? f.fAccent : f.fMuted} rx={2} />
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout}>
        <b>合計</b> = {sum.toFixed(3)}
        <span className={f.line} style={{ fontSize: '.8rem' }}>（合計は丸める前の値で計算しています。棒の数字は四捨五入なので、足すと 0.001 ずれることがあります）</span>
      </p>
      <p className={f.status} data-tone={shifted || tie ? 'ok' : undefined} aria-live="polite">
        {shifted && <span className={f.line}>確率は変わりません（全部に同じ数を足しても比は同じ）</span>}
        {tie && <span className={f.line}>同点のクラスには同じ確率</span>}
        {!shifted && !tie && <span className={f.line}>いちばん確率が高いのはクラス {top[0] + 1}（どの T &gt; 0 でも変わりません）</span>}
      </p>
      <DemoStepper label="温度 T" valueText={fmt(T, 2)} min={toLog(T_MIN)} max={toLog(T_MAX)} step={0.01} bump={0.1} value={toLog(T)}
        onChange={u => setTemp(fromLog(u))} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={T === 1} onClick={() => setTemp(1)}>T = 1</button>
        <button type="button" className={f.button} aria-pressed={T === 0.5} onClick={() => setTemp(0.5)}>T = 0.5（とがる）</button>
        <button type="button" className={f.button} aria-pressed={T === 5} onClick={() => setTemp(5)}>T = 5（なだらか）</button>
        <button type="button" className={f.button} disabled={!canShift(z, 2)} onClick={shift}>全ロジットに +2</button>
      </div>
      {!canShift(z, 2) && <p className={f.readout}>どれかのロジットが {fmt(Z_MAX - 2, 0)} を超えているので、+2 するとスライダーの範囲（{fmt(Z_MIN, 0)}〜{fmt(Z_MAX, 0)}）を超えます。</p>}
      <details className={f.more}>
        <summary>ロジット z₁, z₂, z₃ を変える</summary>
        {z.map((v, i) => <DemoStepper key={i} label={`z${SUB[i]}`} valueText={fmt(v, 1)} min={Z_MIN} max={Z_MAX} step={Z_STEP} value={v}
          onChange={x => setLogit(i, x)} />)}
        <div className={f.row}>
          <button type="button" className={f.button} onClick={() => { setShifted(false); setZ(START); }}>ロジットを最初に戻す</button>
        </div>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'softmax-temp': () => <SoftmaxTemp />,
};
