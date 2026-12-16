import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { ALPHAS, CRITICAL, density, formatP, power, pValue, zScore, type Sides } from './testing-math';

// stats/testing's demos. null-tail (step 2): the standard normal density, the observed z and the tail areas beyond it (the
// p value), with z computed from x̄ − μ0, σ and n. alpha-beta (step 4): the statistic's distribution under H0 and under H1
// (one-sided), the boundary c, α (red) and β (hatched), and the power 1 − β.

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// Following a finger on a figure: from its grip at once, elsewhere only once it has moved 6px sideways (and more than up or
// down), so that a tap changes nothing and the page still scrolls. `onX` gets the pointer's x in the SVG's own units.
function useScrub(onX: (x: number) => void) {
  const drag = useRef<{ id: number; x: number; y: number; on: boolean } | null>(null);
  const gripRef = useRef<SVGGElement>(null);
  useEffect(() => {
    const grip = gripRef.current;
    if (!grip) return;
    const stop = (event: TouchEvent) => event.preventDefault();
    grip.addEventListener('touchstart', stop, { passive: false });
    return () => grip.removeEventListener('touchstart', stop);
  }, []);
  const follow = (event: ReactPointerEvent<HTMLDivElement>) => {
    const svg = event.currentTarget.querySelector('svg');
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const units = svg.viewBox.baseVal?.width || rect.width;
    onX((event.clientX - rect.left) * (units / (rect.width || 1)));
  };
  const end = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current || event.pointerId !== drag.current.id) return;
    drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };
  return {
    gripRef,
    handlers: {
      onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
        if (event.button) return;
        const onGrip = !!(event.target as Element).closest?.('[data-grip]');
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, on: onGrip };
        if (onGrip) {
          try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
          event.preventDefault();
        }
      },
      onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
        const d = drag.current;
        if (!d || event.pointerId !== d.id) return;
        if (!d.on) {
          const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
          if (dy > 10 && dy > dx) { drag.current = null; return; }
          if (dx < 6 || dx < dy) return;
          d.on = true;
          try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
        }
        follow(event);
      },
      onPointerUp: end,
      onPointerCancel: end,
    },
  };
}

// A value changed with − and ＋ buttons only (no typing), shown between them.
function Counter({ label, valueText, onMinus, onPlus, minusOff, plusOff }: {
  label: string; valueText: string; onMinus: () => void; onPlus: () => void; minusOff: boolean; plusOff: boolean;
}) {
  return (
    <div className={f.stepper} role="group" aria-label={label} style={{ display: 'flex', gap: '.35rem' }}>
      <span style={{ flex: '1 1 auto', fontSize: '.9rem' }}>{label}</span>
      <button type="button" className={f.button} aria-label={`${label}を減らす`} disabled={minusOff} onClick={onMinus}>−</button>
      <output aria-live="polite" style={{ minWidth: '3.6em', textAlign: 'center', fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>{valueText}</output>
      <button type="button" className={f.button} aria-label={`${label}を増やす`} disabled={plusOff} onClick={onPlus}>＋</button>
    </div>
  );
}

// The area under y = f(x) between a and b, as a closed path down to the axis.
function areaPath(fn: (x: number) => number, a: number, b: number, X: (x: number) => number, Y: (y: number) => number) {
  if (b - a <= 1e-9) return '';
  const steps = Math.max(2, Math.ceil((b - a) * 30));
  let d = `M${X(a).toFixed(1)},${Y(0).toFixed(1)}`;
  for (let i = 0; i <= steps; i++) {
    const x = a + (b - a) * i / steps;
    d += `L${X(x).toFixed(1)},${Y(fn(x)).toFixed(1)}`;
  }
  return `${d}L${X(b).toFixed(1)},${Y(0).toFixed(1)}Z`;
}
function curvePath(fn: (x: number) => number, a: number, b: number, X: (x: number) => number, Y: (y: number) => number) {
  const steps = Math.ceil((b - a) * 30);
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const x = a + (b - a) * i / steps;
    d += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(fn(x)).toFixed(1)}`;
  }
  return d;
}

const D_STEP = 0.5, D_MIN = -20, D_MAX = 20, S_MIN = 0.5, S_MAX = 20, N_MIN = 1, N_MAX = 400;
const round6 = (x: number) => Number(x.toFixed(6));

function NullTail() {
  const [diff, setDiff] = useState(4);
  const [sigma, setSigma] = useState(6);
  const [n, setN] = useState(9);
  const [z, setZ] = useState(2); // the observed z (the computed one may lie beyond ±4)
  const [fromSlider, setFromSlider] = useState(false);
  const [sides, setSides] = useState<Sides>('two');
  const [alpha, setAlpha] = useState<'0.05' | '0.01'>('0.05');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(240, width), h = Math.round(clamp(w * 0.6, 200, 270));
  const g = { l: 12, r: 12, t: 30, b: 56 };
  const X = (x: number) => g.l + (x + 4) / 8 * (w - g.l - g.r);
  const Y = (y: number) => h - g.b - y / 0.42 * (h - g.t - g.b);
  const axisY = Y(0), knobY = axisY + 34;

  const setCalc = (d: number, s: number, m: number) => {
    setDiff(d); setSigma(s); setN(m); setFromSlider(false); setZ(zScore(d, s, m));
  };
  const zCalc = zScore(diff, sigma, n);
  const pCalc = pValue(zCalc, sides);
  const setFromFinger = (x: number) => {
    setFromSlider(true);
    setZ(clamp(Math.round(((x - g.l) / (w - g.l - g.r) * 8 - 4) * 100) / 100, -4, 4));
  };
  const scrub = useScrub(setFromFinger);

  const p = pValue(z, sides);
  const a = Number(alpha);
  const reject = p < a;
  const c = CRITICAL[sides][alpha];
  const zc = clamp(z, -4, 4);
  const outside = Math.abs(z) > 4;
  const tails = sides === 'two'
    ? [areaPath(density, -4, -Math.min(4, Math.abs(z)), X, Y), areaPath(density, Math.min(4, Math.abs(z)), 4, X, Y)]
    : [areaPath(density, zc, 4, X, Y)];

  return (
    <DemoCard title="観測された z を動かして、裾の面積（p 値）を見る">
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>p 値 = {formatP(p, a)}</span>
        <span className={f.line}>z = {fmt(z)}{outside && '（図の外）'}、{sides === 'two' ? `両側：|z| 以上の左右の裾の面積` : '片側（H1: μ > μ0）：z 以上の右裾の面積'}</span>
        {sides === 'one' && p > 0.5 && <span className={f.line}>z が負なので、右裾の面積は 0.5 を超えます。</span>}
      </p>
      <p className={f.status} aria-live="polite">
        {reject ? `p < α（${alpha}）なので H0 を棄却` : `p ≥ α（${alpha}）なので H0 を棄却しない（差がないことの証明ではありません）`}
      </p>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`} {...scrub.handlers}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="標準正規分布の密度曲線と、観測された z より極端な裾の面積">
          {tails.map((d, i) => d && <path key={i} d={d} className={f.fAccent} fillOpacity={0.35} />)}
          <path d={curvePath(density, -4, 4, X, Y)} className={f.sText} strokeWidth={2} />
          <line x1={g.l} x2={w - g.r} y1={axisY} y2={axisY} className={f.sMuted} />
          {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map(t => <g key={t}>
            <line x1={X(t)} x2={X(t)} y1={axisY} y2={axisY + 4} className={f.sMuted} />
            <text x={X(t)} y={axisY + 16} textAnchor="middle" className={f.tMuted}>{fmt(t, 0)}</text>
          </g>)}
          {(sides === 'two' ? [-c, c] : [c]).map(b => <g key={b}>
            <line x1={X(b)} x2={X(b)} y1={g.t - 4} y2={axisY} className={`${f.sError} ${f.dash}`} strokeWidth={1.5} />
          </g>)}
          <text x={X(c) + 4} y={g.t + 6} className={f.tError}>{sides === 'two' ? `±${c}` : c}</text>
          <line x1={X(zc)} x2={X(zc)} y1={Y(density(zc))} y2={knobY} className={f.sAccent} strokeWidth={2} />
          <text x={clamp(X(zc), 30, w - 30)} y={g.t - 12} textAnchor="middle" className={f.tAccent}>z = {fmt(z)}</text>
          <g ref={scrub.gripRef} data-grip="" className={f.grip}>
            <circle cx={X(zc)} cy={knobY} r={22} fill="transparent" />
            <circle cx={X(zc)} cy={knobY} r={9} className={f.fAccent} />
          </g>
        </svg>
      </div>
      <p className={f.readout}>塗った部分が p 値、赤い点線が有意水準 α の棄却域の境界です。丸をドラッグするか、図を横になぞって z を動かします。</p>
      <DemoStepper label="観測された z" valueText={fmt(z)} min={-4} max={4} step={0.01} value={zc}
        onChange={x => { setFromSlider(true); setZ(clamp(x, -4, 4)); }} />
      <div className={f.pair}>
        <div className={`${f.row}`} role="group" aria-label="両側か片側か">
          <button type="button" className={f.button} aria-pressed={sides === 'two'} onClick={() => setSides('two')}>両側</button>
          <button type="button" className={f.button} aria-pressed={sides === 'one'} onClick={() => setSides('one')}>片側</button>
        </div>
        <div className={`${f.row}`} role="group" aria-label="有意水準 α">
          <button type="button" className={f.button} aria-pressed={alpha === '0.05'} onClick={() => setAlpha('0.05')}>α = 0.05</button>
          <button type="button" className={f.button} aria-pressed={alpha === '0.01'} onClick={() => setAlpha('0.01')}>α = 0.01</button>
        </div>
      </div>
      <div style={{ display: 'grid', gap: '.4rem' }}>
        <Counter label="差 x̄ − μ0" valueText={fmt(diff, 1)}
          onMinus={() => setCalc(round6(Math.max(D_MIN, diff - D_STEP)), sigma, n)} onPlus={() => setCalc(round6(Math.min(D_MAX, diff + D_STEP)), sigma, n)}
          minusOff={diff <= D_MIN} plusOff={diff >= D_MAX} />
        <Counter label="σ" valueText={fmt(sigma, 1)}
          onMinus={() => setCalc(diff, round6(Math.max(S_MIN, sigma - 0.5)), n)} onPlus={() => setCalc(diff, round6(Math.min(S_MAX, sigma + 0.5)), n)}
          minusOff={sigma <= S_MIN} plusOff={sigma >= S_MAX} />
        <Counter label="n" valueText={String(n)}
          onMinus={() => setCalc(diff, sigma, Math.max(N_MIN, n - 1))} onPlus={() => setCalc(diff, sigma, Math.min(N_MAX, n + 1))}
          minusOff={n <= N_MIN} plusOff={n >= N_MAX} />
        <div className={f.row}>
          <button type="button" className={f.button} disabled={n * 4 > N_MAX} onClick={() => setCalc(diff, sigma, n * 4)}>n を4倍</button>
        </div>
        <p className={f.readout}>
          <span className={f.line}>z = 差 ÷ (σ/√n) = {fmt(diff, 1)} ÷ ({fmt(sigma, 1)}/√{n}) = <b>{fmt(zCalc)}</b> → p 値 = <b>{formatP(pCalc, a)}</b>（{sides === 'two' ? '両側' : '片側'}）、{pCalc < a ? 'H0 を棄却' : 'H0 を棄却しない'}{Math.abs(zCalc) > 4 && '（z が ±4 の外なので、丸は端で止めています）'}</span>
          {fromSlider && <span className={f.line}>いまの z はスライダーか図で動かした値です。欄を変えると、計算した z に戻ります。</span>}
          {n * 4 > N_MAX && <span className={f.line}>n を4倍すると 400 を超えるので、ボタンは押せません。</span>}
        </p>
      </div>
    </DemoCard>
  );
}

function AlphaBeta() {
  const [alphaIndex, setAlphaIndex] = useState(1);
  const [d, setD] = useState(0.5);
  const [n, setN] = useState(16);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const hatch = `ab-hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const w = Math.max(240, width), h = Math.round(clamp(w * 0.6, 200, 270));
  const g = { l: 12, r: 12, t: 40, b: 30 };
  const X = (x: number) => g.l + (x + 4) / 12 * (w - g.l - g.r);
  const Y = (y: number) => h - g.b - y / 0.42 * (h - g.t - g.b);
  const { label, c } = ALPHAS[alphaIndex];
  const pw = power(d, n, c);
  const shift = pw.shift;
  const h1 = (x: number) => density(x - shift);
  const same = d === 0;
  const tiny = pw.beta < 0.001;
  // H1's label right of its peak, moved clear of the boundary line.
  let h1Label = X(shift + 1.25) + 4;
  if (h1Label > X(c) - 24 && h1Label < X(c) + 6) h1Label = X(c) + 6;
  const betaText = tiny ? '0.001 未満' : fmt(pw.beta, 3);
  const powerText = tiny ? '0.999 より大きい' : fmt(pw.power, 3);

  return (
    <DemoCard title="α・効果の大きさ・n を変えて、2種類の誤りと検出力を見る">
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>α</b>（第1種の誤り・赤）= {label}　<b>β</b>（第2種の誤り・斜線）= {betaText}</span>
        <span className={f.big}>検出力 1 − β = {powerText}</span>
        <span className={f.line}>H1 の山の中心 d√n = {fmt(d)} × √{n} = {fmt(shift)}</span>
      </p>
      {same && <p className={f.status}>H1 の分布が H0 と同じなので、検出力は α と同じです。</p>}
      {shift > 6 && <p className={f.status}>
        {shift > 8 ? `山の中心 = ${fmt(shift, 1)}（図の外）` : `山の中心 = ${fmt(shift, 1)}（山の右側は図の外）`}、{tiny ? 'β は 0.001 未満、検出力は 0.999 より大きい' : `β = ${betaText}、検出力 = ${powerText}`}
      </p>}
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="H0 のもとの分布と H1 のもとの分布、棄却の境界、α と β の面積">
          <defs>
            <pattern id={hatch} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1={0} y1={0} x2={0} y2={6} className={f.sAccent} strokeWidth={2.4} />
            </pattern>
          </defs>
          <path d={areaPath(h1, -4, c, X, Y)} fill={`url(#${hatch})`} />
          <path d={areaPath(density, c, 8, X, Y)} style={{ fill: 'var(--error)', fillOpacity: 0.5 }} />
          <path d={curvePath(density, -4, 8, X, Y)} className={f.sMuted} strokeWidth={2} />
          <path d={curvePath(h1, -4, 8, X, Y)} className={f.sAccent} strokeWidth={2.5} strokeDasharray={same ? '6 5' : undefined} />
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          {[-4, -2, 0, 2, 4, 6, 8].map(t => <g key={t}>
            <line x1={X(t)} x2={X(t)} y1={Y(0)} y2={Y(0) + 4} className={f.sMuted} />
            <text x={X(t)} y={Y(0) + 17} textAnchor="middle" className={f.tMuted}>{fmt(t, 0)}</text>
          </g>)}
          <line x1={X(c)} x2={X(c)} y1={18} y2={Y(0)} className={f.sText} strokeWidth={1.5} />
          <text x={X(c)} y={13} textAnchor={X(c) > w - 70 ? 'end' : 'middle'} className={f.tText}>c = {c.toFixed(3)}</text>
          <text x={X(-1.25) - 4} y={Y(density(1.25))} textAnchor="end" className={f.tMuted}>H0</text>
          {!same && shift + 1.25 <= 7.4 && <text x={h1Label} y={Y(density(1.25))} className={f.tAccent}>H1</text>}
        </svg>
      </div>
      <p className={f.readout}>灰色が H0 のもとの z の分布 N(0, 1)、青が H1 のもとの分布 N(d√n, 1)（片側検定 H1: μ &gt; μ0）。c より右で H0 を棄却します。</p>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label="有意水準 α">
        {ALPHAS.map((x, i) => <button key={x.label} type="button" className={f.button} aria-pressed={i === alphaIndex}
          onClick={() => setAlphaIndex(i)}>α = {x.label}</button>)}
      </div>
      <DemoStepper label="効果の大きさ d" valueText={fmt(d)} min={0} max={1.5} step={0.05} value={d}
        onChange={x => setD(clamp(Number(x.toFixed(2)), 0, 1.5))} />
      <DemoStepper label="n" valueText={String(n)} min={1} max={100} step={1} value={n}
        onChange={x => setN(clamp(Math.round(x), 1, 100))} />
      <p className={f.readout}>α = {label} は、H0 が正しいときに誤って棄却する確率です。</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'null-tail': () => <NullTail />,
  'alpha-beta': () => <AlphaBeta />,
};
