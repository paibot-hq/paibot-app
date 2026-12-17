import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { entropy, softTargets } from './efficiency-math';

// apps/efficiency's demo. distill-temperature (steps[0]): the teacher's logits divided by the temperature T and put through
// softmax, beside the one-hot label (dog). Raising T hands probability to the other classes, so that "a cat is more like a
// dog than a car is" reaches the student; too high a T flattens everything towards 1/3.

const CLASSES = ['犬', '猫', '車'];
const Z0 = [2, 1, 0], T0 = 1;
const LABEL = [1, 0, 0]; // the right answer, the class largest at the start (dog), whatever the logits become
const LN3 = Math.log(3);
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const half = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1)).replace('-', '−');

function DistillTemperature() {
  const [z, setZ] = useState(Z0);
  const [T, setT] = useState(T0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const q = softTargets(z, T);
  const H = entropy(q);
  const same = z.every(x => x === z[0]);
  const spread = Math.max(...q) - Math.min(...q);

  const w = Math.max(260, width), h = 200, g = { l: 30, r: 8, t: 22, b: 40 };
  const plotH = h - g.t - g.b, groupW = (w - g.l - g.r) / CLASSES.length;
  const barW = Math.min(44, groupW * 0.34);
  const Y = (v: number) => g.t + (1 - v) * plotH;

  const notes: string[] = [];
  if (same) notes.push(`3つのロジットが同じなので、どの温度でも 1/3 ずつです。エントロピーは最大の ln 3 ≈ ${fmt(LN3, 3)} です。`);
  else {
    if (q[0] < Math.max(...q) - 1e-9) notes.push('いまは教師の1位が犬ではありません。正解ラベル（犬）と比べるには、犬のロジットを最大にしてください。');
    else if (q[1] > q[2] + 1e-9) notes.push(`猫 ${q[1].toFixed(3)} ＞ 車 ${q[2].toFixed(3)}：「猫は車より犬に似ている」という、正解ラベル（犬 = 1、ほか 0）にはない情報です。`);
    else if (q[2] > q[1] + 1e-9) notes.push(`いまのロジットでは車 ${q[2].toFixed(3)} の方が猫 ${q[1].toFixed(3)} より高く、教師は「車の方が犬に似ている」と見ています。`);
    if (spread < 0.1) notes.push(`T = ${half(T)} では、どの確率も 1/3 に近づき、クラスの違いの情報が薄れています。`);
    else if (T === 1) notes.push('T を上げると、正解以外のクラスにも確率が配られます。');
  }

  return (
    <DemoCard title="温度 T を動かして、教師の確率の配り方を見る">
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>T = {half(T)}：{CLASSES.map((c, i) => `${c} ${q[i].toFixed(3)}`).join('、')}</span>
        <span className={f.line}><b>エントロピー</b> = {fmt(H, 3)}（自然対数。最大は ln 3 ≈ {fmt(LN3, 3)}）</span>
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`教師の確率（T = ${half(T)}）と正解ラベルの棒グラフ`}>
          {[0, 0.5, 1].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          <line x1={g.l} x2={w - g.r} y1={Y(1 / 3)} y2={Y(1 / 3)} className={`${f.sMuted} ${f.dash}`} />
          <text x={w - g.r} y={Y(1 / 3) - 4} textAnchor="end" className={f.tMuted}>1/3</text>
          {CLASSES.map((c, i) => {
            const cx = g.l + groupW * (i + 0.5), tx = cx - barW - 2, lx = cx + 2;
            return <g key={c}>
              <rect x={tx} y={Y(q[i])} width={barW} height={Math.max(0, Y(0) - Y(q[i]))} className={f.fAccent} />
              <text x={tx + barW / 2} y={Y(q[i]) - 5} textAnchor="middle" className={f.tText}>{q[i].toFixed(3)}</text>
              {LABEL[i] > 0
                ? <rect x={lx} y={Y(LABEL[i])} width={barW} height={Y(0) - Y(LABEL[i])} className={f.fSoft} />
                : null}
              <rect x={lx} y={Y(LABEL[i]) - (LABEL[i] ? 0 : 1)} width={barW} height={Math.max(1, Y(0) - Y(LABEL[i]))}
                className={`${f.sMuted} ${f.dash}`} strokeWidth={1} />
              <text x={lx + barW / 2} y={Y(LABEL[i]) - 5} textAnchor="middle" className={f.tMuted}>{LABEL[i]}</text>
              <text x={cx} y={h - g.b + 17} textAnchor="middle" className={f.tText}>{c}</text>
            </g>;
          })}
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          <rect x={g.l} y={h - 15} width={12} height={10} className={f.fAccent} />
          <text x={g.l + 16} y={h - 6} className={f.tMuted}>教師の確率 q</text>
          <rect x={g.l + 110} y={h - 15} width={12} height={10} className={`${f.fSoft}`} />
          <rect x={g.l + 110} y={h - 15} width={12} height={10} className={`${f.sMuted} ${f.dash}`} strokeWidth={1} />
          <text x={g.l + 126} y={h - 6} className={f.tMuted}>正解ラベル（犬）</text>
        </svg>
      </div>
      {notes.length > 0 && <p className={f.readout}>{notes.map(note => <span key={note} className={f.line}>{note}</span>)}</p>}
      {CLASSES.map((c, i) => <DemoStepper key={c} label={`ロジット z（${c}）`} valueText={half(z[i])} min={-3} max={5} step={0.5} value={z[i]}
        onChange={x => setZ(prev => prev.map((v, k) => k === i ? clamp(Math.round(x * 2) / 2, -3, 5) : v))} />)}
      <DemoStepper label="温度 T" valueText={half(T)} min={1} max={10} step={0.5} value={T}
        onChange={x => setT(clamp(Math.round(x * 2) / 2, 1, 10))} />
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => { setZ(Z0); setT(T0); }}>初期値に戻す</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'distill-temperature': () => <DistillTemperature />,
};
