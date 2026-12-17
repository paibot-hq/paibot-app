import { useEffect, useState, type ReactNode } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth, useReducedMotion } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { bilinear, F, gradCam, integratedGradients, type Grid } from './explainability-math';

// apps/explainability's demos. grad-cam-grid (steps[3]): Grad-CAM worked through on two 3×3 feature maps, in four stages
// (the gradients' spatial means, the weighted sum, ReLU, the map enlarged to the image). ig-saturation (steps[5]): on
// F(x) = 1 − ReLU(1 − x) the gradient at x = 2 is 0 though F went from 0 to 1; Integrated Gradients sums the gradients along
// the path from the baseline x' = 0 and gets the 1 back.

// Up to `digits` decimals without trailing zeros; "−" for minus, never "−0".
const trim = (x: number, digits = 3) => {
  const s = fmt(x, digits);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
};
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// ---------- grad-cam-grid ----------

const A1: Grid = [[0, 1, 2], [0, 2, 3], [0, 1, 1]];
const A2: Grid = [[2, 1, 0], [3, 1, 0], [1, 0, 0]];
const MAPS = [A1, A2];
const GRADS: Record<'cat' | 'dog', { label: string; grads: Grid[] }> = {
  cat: { label: '猫', grads: [[[0.2, 0.3, 0.4], [0.2, 0.3, 0.4], [0.2, 0.3, 0.4]], [[-0.1, -0.1, -0.1], [-0.1, -0.1, -0.1], [-0.1, -0.1, -0.1]]] },
  dog: { label: '犬', grads: [[[-0.2, -0.2, -0.2], [-0.2, -0.2, -0.2], [-0.2, -0.2, -0.2]], [[0.5, 0.4, 0.3], [0.5, 0.4, 0.3], [0.5, 0.4, 0.3]]] },
};
const ROWS = ['上', '中央', '下'], COLS = ['左', '中央', '右'];
const where = ([i, j]: [number, number]) => (i === 1 && j === 1 ? '中央' : `${COLS[j]}${ROWS[i]}`).replace('中央中央', '中央');
const SUB = ['₁', '₂'], SUP = ['¹', '²'];

type Tone = 'neg' | 'zeroed' | 'max' | undefined;
// A map as numbered cells. shade(i, j) in 0…1 tints a cell; tone marks it (red for negative, dashed red for "was negative").
function Cells({ grid, cell, digits = 1, shade, tone, label }: {
  grid: Grid; cell: number; digits?: number; shade?: (x: number) => number; tone?: (i: number, j: number) => Tone; label: string;
}) {
  const n = grid.length, size = cell * n + 2;
  return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} style={{ flex: '0 0 auto' }}>
    {grid.map((row, i) => row.map((x, j) => {
      const t = tone?.(i, j), x0 = 1 + j * cell, y0 = 1 + i * cell;
      return <g key={`${i}${j}`}>
        <rect x={x0} y={y0} width={cell} height={cell} className={f.fAccent} fillOpacity={shade ? clamp(shade(x), 0, 1) * 0.5 : 0} />
        <rect x={x0 + 0.5} y={y0 + 0.5} width={cell - 1} height={cell - 1}
          className={`${t === 'neg' || t === 'zeroed' ? f.sError : t === 'max' ? f.sAccent : f.sLine} ${t === 'zeroed' ? f.dash : ''}`}
          strokeWidth={t ? 2 : 1} />
        <text x={x0 + cell / 2} y={y0 + cell / 2 + 4.5} textAnchor="middle" className={t === 'neg' ? f.tError : t === 'max' ? f.tAccent : f.tText}
          style={cell < 38 ? { fontSize: 11 } : undefined}>{trim(x, digits)}</text>
      </g>;
    }))}
  </svg>;
}

// A gradient map whose nine cells slide together into one, their mean, as t goes 0 → 1.
function MeanCells({ grid, mean, t, cell, label }: { grid: Grid; mean: number; t: number; cell: number; label: string }) {
  const size = cell * 3 + 2, centre = 1 + cell;
  return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} style={{ flex: '0 0 auto' }}>
    {grid.map((row, i) => row.map((x, j) => {
      const x0 = 1 + j * cell + (centre - (1 + j * cell)) * t, y0 = 1 + i * cell + (centre - (1 + i * cell)) * t;
      const fade = i === 1 && j === 1 ? 1 : 1 - t;
      return <g key={`${i}${j}`} opacity={fade}>
        <rect x={x0 + 0.5} y={y0 + 0.5} width={cell - 1} height={cell - 1} className={f.sLine} />
        {t < 0.5 && <text x={x0 + cell / 2} y={y0 + cell / 2 + 4} textAnchor="middle" className={f.tText} style={{ fontSize: 11 }}>{trim(x, 1)}</text>}
      </g>;
    }))}
    {t >= 0.5 && <g opacity={Math.min(1, (t - 0.5) * 2)}>
      <rect x={centre - 4} y={centre - 4} width={cell + 8} height={cell + 8} rx={4} className={f.sAccent} strokeWidth={2} />
      <text x={centre + cell / 2} y={centre + cell / 2 + 4.5} textAnchor="middle" className={f.tAccent}>{trim(mean, 2)}</text>
    </g>}
  </svg>;
}

function Stage({ title, children, text }: { title: ReactNode; children: ReactNode; text?: ReactNode }) {
  return <div style={{ borderTop: '1px solid var(--line)', paddingTop: 8, display: 'grid', gap: 6 }}>
    <b style={{ fontSize: '.95rem' }}>{title}</b>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>{children}</div>
    {text && <p className={f.readout}>{text}</p>}
  </div>;
}

function GradCamGrid() {
  const [cls, setCls] = useState<'cat' | 'dog'>('cat');
  const [t, setT] = useState(0); // the averaging animation, 0 (nine cells) → 1 (their mean)
  const [playing, setPlaying] = useState(false);
  const reducedMotion = useReducedMotion();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const grads = GRADS[cls].grads;
  const cam = gradCam(MAPS, grads);
  const heat = Math.max(150, Math.min(width, 240));
  const sub = 30, px = heat / sub;

  useEffect(() => {
    if (!playing || reducedMotion) return;
    let raf = 0;
    const start = performance.now();
    const frame = (time: number) => {
      const p = Math.min(1, (time - start) / 1100);
      setT(p < 0.15 ? 0 : (p - 0.15) / 0.85);
      if (p < 1) raf = requestAnimationFrame(frame); else setPlaying(false);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [playing, reducedMotion]);
  const choose = (key: 'cat' | 'dog') => { setCls(key); setPlaying(false); setT(0); };

  const featureShade = (x: number) => x / 3;
  const top = Math.max(1e-9, ...cam.sum.flat().map(Math.abs));
  const negatives = cam.sum.flat().filter(x => x < 0).length;
  const heatCells: { i: number; j: number; v: number }[] = [];
  for (let i = 0; i < sub; i++) for (let j = 0; j < sub; j++) {
    heatCells.push({ i, j, v: bilinear(cam.cam, (j + 0.5) / sub * 3 - 0.5, (i + 0.5) / sub * 3 - 0.5) });
  }

  return (
    <DemoCard title="クラスを切り替えて、Grad-CAM の4つの段を追う">
      <div className={f.row} role="group" aria-label="クラス">
        {(['cat', 'dog'] as const).map(key => <button key={key} type="button" className={f.button} aria-pressed={cls === key}
          onClick={() => choose(key)}>{GRADS[key].label}</button>)}
      </div>
      <p className={f.status} data-tone={cam.nothing ? 'warn' : 'ok'} aria-live="polite">
        {cam.nothing ? 'このクラスを押し上げる領域はありません。'
          : `${GRADS[cls].label}：${cam.at ? where(cam.at) : ''}が最も強く（${trim(cam.max, 2)}）、${cam.at && cam.at[1] === 2 ? '右側' : cam.at && cam.at[1] === 0 ? '左側' : '中央'}が強調されます。`}
      </p>
      <div ref={wrapRef} style={{ display: 'grid', gap: 10 }}>
        <Stage title="最後の畳み込み層の特徴マップ"
          text={<>A¹ は右側の部品、A² は左側の部品に反応するチャネルです（色が濃いほど大きい）。</>}>
          {MAPS.map((map, k) => <div key={k} style={{ display: 'grid', gap: 2, justifyItems: 'start' }}>
            <span className={f.readout}>A{SUP[k]}</span>
            <Cells grid={map} cell={40} digits={0} shade={featureShade} label={`特徴マップ A${SUP[k]}`} />
          </div>)}
        </Stage>
        <Stage title={<>① 勾配の空間平均 α<sub>k</sub></>}
          text={<>{GRADS[cls].label}のスコアをチャネル k の特徴マップで微分した勾配（9マス）を平均して、1つの数 α<sub>k</sub> にします。</>}>
          {grads.map((g, k) => <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <MeanCells grid={g} mean={cam.alphas[k]} t={reducedMotion ? 0 : t} cell={34} label={`チャネル${k + 1}の勾配のマップ`} />
            <span className={f.readout} style={{ whiteSpace: 'nowrap' }}>→ <b>α{SUB[k]} = {trim(cam.alphas[k], 2)}</b></span>
          </div>)}
          {!reducedMotion && <button type="button" className={f.button} disabled={playing}
            onClick={() => { if (t >= 1) setT(0); else setPlaying(true); }}>{t >= 1 ? '9マスに戻す' : '9マスを平均する'}</button>}
        </Stage>
        <Stage title={`② 重み付き和 α₁A¹ + α₂A²`}
          text={<>α₁ = {trim(cam.alphas[0], 2)}、α₂ = {trim(cam.alphas[1], 2)} を掛けて足します。{negatives > 0
            ? `赤いマス（${negatives}個）は負：このクラスのスコアを下げる向きの場所です。` : ''}</>}>
          <Cells grid={cam.sum} cell={44} digits={2} shade={x => Math.max(0, x) / top}
            tone={(i, j) => (cam.sum[i][j] < 0 ? 'neg' : undefined)} label="重み付き和のマップ" />
        </Stage>
        <Stage title="③ ReLU（負のマスを 0 に）"
          text={<>負だったマス（赤の点線）は 0 になり、{GRADS[cls].label}を押し上げる場所だけが残ります。</>}>
          <Cells grid={cam.cam} cell={44} digits={2} shade={x => x / Math.max(1e-9, cam.max)}
            tone={(i, j) => (cam.sum[i][j] < 0 ? 'zeroed' : cam.at && cam.at[0] === i && cam.at[1] === j ? 'max' : undefined)} label="ReLU 後のマップ" />
        </Stage>
        <Stage title="④ 入力画像の大きさに拡大したヒートマップ"
          text={cam.nothing ? 'このクラスを押し上げる領域はありません。'
            : <>3×3 をなめらかに拡大して重ねます（色が濃いほど注目）。最大は{cam.at ? where(cam.at) : ''}の {trim(cam.max, 2)} です。</>}>
          <div className={f.svgWrap} style={{ width: 'auto' }}>
            <svg width={heat} height={heat} viewBox={`0 0 ${heat} ${heat}`} role="img"
              aria-label={`${GRADS[cls].label}のヒートマップ。${cam.at ? `${where(cam.at)}が最も強い` : '強調される場所なし'}`} style={{ margin: 0 }}>
              <rect x={0.5} y={0.5} width={heat - 1} height={heat - 1} className={f.sLine} />
              {heatCells.map(({ i, j, v }) => v > 1e-9 && <rect key={`${i}-${j}`} x={j * px} y={i * px} width={px + 0.4} height={px + 0.4}
                className={f.fAccent} fillOpacity={0.85 * v / Math.max(1e-9, cam.max)} />)}
              {[1, 2].map(k => <g key={k}>
                <line x1={k * heat / 3} x2={k * heat / 3} y1={0} y2={heat} className={`${f.sMuted} ${f.dash}`} strokeOpacity={0.5} />
                <line y1={k * heat / 3} y2={k * heat / 3} x1={0} x2={heat} className={`${f.sMuted} ${f.dash}`} strokeOpacity={0.5} />
              </g>)}
            </svg>
          </div>
        </Stage>
      </div>
    </DemoCard>
  );
}

// ---------- ig-saturation ----------

const X_MAX = 3;

function IgSaturation() {
  const [x10, setX10] = useState(20);
  const [m, setM] = useState(10);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const x = x10 / 10;
  const ig = integratedGradients(x10, m);

  const w = Math.max(260, width), g = { l: 34, r: 14, t: 14 };
  const graphH = 150, stripTop = graphH + 34, stripH = 46, h = stripTop + stripH + 30;
  const X = (v: number) => g.l + v / X_MAX * (w - g.l - g.r);
  const Y = (v: number) => g.t + (1.2 - v) / 1.2 * (graphH - g.t);
  const S = (v: number) => stripTop + stripH - v * stripH;
  const spacing = (X(x) - X(0)) / Math.max(1, m);
  const barW = clamp(spacing * 0.6, 2, 10);

  const notes: string[] = [];
  if (x10 === 0) notes.push('x = 0：入力がベースラインと同じなので帰属は 0 です。');
  else if (x10 < 10) notes.push(`x < 1 では入力での勾配も 1 で、IG と勾配×入力がどちらも ${trim(x)} で一致します。`);
  else notes.push(`入力での勾配は 0（出力が頭打ち）ですが、F は 0 から ${trim(F(x))} に変わっています。IG はこの変化を拾います。`);

  return (
    <DemoCard title="入力 x と分割数 m を動かして、勾配と IG を比べる">
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>入力での勾配 ∂F/∂x = {ig.gradient}</span>
        <span className={f.line}>（勾配×入力 = {ig.gradient} × {x.toFixed(1)} = {trim(ig.gradTimesInput)}）</span>
        <span className={f.big}>IG = F(x) − F(0) = {trim(ig.exact)}</span>
        <span className={f.line}>（入力が x′ = 0 から x に変わって、出力 F が変わった分）</span>
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`F(x) = 1 − ReLU(1 − x) のグラフと、0 から x までの直線上の ${m} 個の点の勾配の棒`}>
          {[0, 0.5, 1].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 6} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {[0, 1, 2, 3].map(v => <text key={v} x={X(v)} y={graphH + 16} textAnchor="middle" className={f.tMuted}>{v}</text>)}
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          <text x={w - g.r} y={g.t + 2} textAnchor="end" className={f.tText}>F(x)</text>
          <polyline points={`${X(0)},${Y(0)} ${X(1)},${Y(1)} ${X(3)},${Y(1)}`} className={f.sAccent} strokeWidth={2.5} fill="none" />
          <text x={X(0) + 4} y={Y(0) - 6} className={f.tMuted}>x′ = 0</text>
          {x10 > 0 && <rect x={X(0)} y={Y(0) - 3} width={X(x) - X(0)} height={6} className={f.fSoft} />}
          {ig.points.map(q => <circle key={q.k} cx={X(q.x)} cy={Y(F(q.x))} r={m > 25 ? 2.5 : 3.5} className={f.fText} fillOpacity={0.75} />)}
          <line x1={X(x)} x2={X(x)} y1={Y(1.15)} y2={S(0)} className={`${f.sError} ${f.dash}`} strokeWidth={1.2} />
          <circle cx={X(x)} cy={Y(F(x))} r={7} className={f.fAccent} />
          <text x={clamp(X(x) + (x > 2.4 ? -8 : 8), 0, w)} y={Y(1.15) + 4} textAnchor={x > 2.4 ? 'end' : 'start'} className={f.tAccent}>x = {x.toFixed(1)}</text>
          <text x={g.l} y={stripTop - 8} className={f.tText}>直線上の各点の勾配（1 か 0）</text>
          <line x1={g.l} x2={w - g.r} y1={S(0)} y2={S(0)} className={f.sMuted} />
          <line x1={g.l} x2={w - g.r} y1={S(1)} y2={S(1)} className={`${f.sLine} ${f.dash}`} />
          <text x={g.l - 6} y={S(1) + 4} textAnchor="end" className={f.tMuted}>1</text>
          <text x={g.l - 6} y={S(0) + 4} textAnchor="end" className={f.tMuted}>0</text>
          {ig.points.map(q => q.grad
            ? <rect key={q.k} x={X(q.x) - barW / 2} y={S(1)} width={barW} height={stripH} className={f.fAccent} fillOpacity={0.7} />
            : <rect key={q.k} x={X(q.x) - barW / 2} y={S(0) - 3} width={barW} height={3} className={f.fMuted} />)}
          {[0, 1, 2, 3].map(v => <text key={v} x={X(v)} y={S(0) + 16} textAnchor="middle" className={f.tMuted}>{v}</text>)}
        </svg>
      </div>
      <p className={f.readout}>{notes.map(note => <span key={note} className={f.line}>{note}</span>)}</p>
      <DemoStepper label="入力 x" valueText={x.toFixed(1)} min={0} max={X_MAX} step={0.1} value={x}
        onChange={v => setX10(clamp(Math.round(v * 10), 0, 30))} />
      <details className={f.more}>
        <summary>m 個の点で近似する</summary>
        <p className={f.readout}>
          <span className={f.line}>IG は、x′ = 0 から x までの直線上の勾配を平均して (x − x′) を掛けたものです。直線上の m 個の点で近似すると：</span>
          <span className={f.line}><b>IG の近似</b> (x − x′) × (1/m) Σ 勾配 = {x.toFixed(1)} × {ig.points.reduce((s, q) => s + q.grad, 0)}/{m} = <b>{trim(ig.approx)}</b></span>
          <span className={f.line}><b>正確な値</b> F(x) − F(0) = min(x, 1) = {trim(ig.exact)}　<b>差</b> = {trim(ig.diff)}</span>
          {m === 1 && <span className={f.line}>m = 1：直線上の点が x だけなので、勾配×入力と同じです。</span>}
          <span className={f.line} style={{ fontSize: '.8rem' }}>|差| ≤ (x − x′)/m = {trim(ig.bound)}　（m を増やすと、上下しながら正確な値に近づきます）</span>
        </p>
        <DemoStepper label="分割数 m" valueText={String(m)} min={1} max={50} step={1} value={m}
          onChange={v => setM(clamp(Math.round(v), 1, 50))} />
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'grad-cam-grid': () => <GradCamGrid />,
  'ig-saturation': () => <IgSaturation />,
};
