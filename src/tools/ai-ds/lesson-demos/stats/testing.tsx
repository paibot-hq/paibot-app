import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { ALPHAS, CRITICAL, density, formatP, power, pValue, zScore, type Sides } from './testing-math';

// stats/testing's demos. null-tail (step 2): the standard normal density, the observed z and the tail areas beyond it (the
// p value), with z computed from x̄ − μ0, σ and n. alpha-beta (step 4): the statistic's distribution under H0 and under H1
// (one-sided), the boundary c, α (red) and β (hatched), and the power 1 − β.

const T = {
  ja: {
    plusSign: '＋', minus: (label: string) => `${label}を減らす`, plus: (label: string) => `${label}を増やす`,
    nullTitle: '観測された z を動かして、裾の面積（p 値）を見る', pValue: 'p 値', outside: '（図の外）', listSep: '、',
    twoTail: '両側：|z| 以上の左右の裾の面積', oneTail: '片側（H1: μ > μ0）：z 以上の右裾の面積',
    negZ: 'z が負なので、右裾の面積は 0.5 を超えます。',
    reject: (a: string) => `p < α（${a}）なので H0 を棄却`, keep: (a: string) => `p ≥ α（${a}）なので H0 を棄却しない（差がないことの証明ではありません）`,
    nullAria: '標準正規分布の密度曲線と、観測された z より極端な裾の面積',
    nullNote: '塗った部分が p 値、赤い点線が有意水準 α の棄却域の境界です。丸をドラッグするか、図を横になぞって z を動かします。',
    observedZ: '観測された z', sidesGroup: '両側か片側か', two: '両側', one: '片側', alphaGroup: '有意水準 α', diff: '差 x̄ − μ0',
    times4: 'n を4倍', zIs: 'z = 差 ÷ (σ/√n) = ',
    calcTail: (two: boolean, reject: boolean) => `（${two ? '両側' : '片側'}）、${reject ? 'H0 を棄却' : 'H0 を棄却しない'}`,
    clamped: '（z が ±4 の外なので、丸は端で止めています）',
    fromSlider: 'いまの z はスライダーか図で動かした値です。欄を変えると、計算した z に戻ります。',
    tooBig: 'n を4倍すると 400 を超えるので、ボタンは押せません。',
    betaTiny: '0.001 未満', powerTiny: '0.999 より大きい',
    abTitle: 'α・効果の大きさ・n を変えて、2種類の誤りと検出力を見る',
    alphaLine: '（第1種の誤り・赤）= ', betaLine: '（第2種の誤り・斜線）= ', gap: '　', power: '検出力 1 − β = ', center: 'H1 の山の中心 d√n = ',
    same: 'H1 の分布が H0 と同じなので、検出力は α と同じです。',
    far: (center: string, off: boolean) => off ? `山の中心 = ${center}（図の外）` : `山の中心 = ${center}（山の右側は図の外）`,
    farTiny: 'β は 0.001 未満、検出力は 0.999 より大きい', farRest: (b: string, p: string) => `β = ${b}、検出力 = ${p}`,
    abAria: 'H0 のもとの分布と H1 のもとの分布、棄却の境界、α と β の面積',
    abNote: '灰色が H0 のもとの z の分布 N(0, 1)、青が H1 のもとの分布 N(d√n, 1)（片側検定 H1: μ > μ0）。c より右で H0 を棄却します。',
    effect: '効果の大きさ d', alphaMeans: (a: string) => `α = ${a} は、H0 が正しいときに誤って棄却する確率です。`,
  },
  en: {
    plusSign: '+', minus: (label: string) => `Decrease ${label}`, plus: (label: string) => `Increase ${label}`,
    nullTitle: 'Move the observed z and see the tail area (the p-value)', pValue: 'p-value', outside: ' (outside the figure)', listSep: ', ',
    twoTail: 'two-sided: the areas of both tails at |z| or beyond', oneTail: 'one-sided (H1: μ > μ0): the area of the right tail at z or beyond',
    negZ: 'z is negative, so the right tail area is more than 0.5.',
    reject: (a: string) => `p < α (${a}), so reject H0`, keep: (a: string) => `p ≥ α (${a}), so don't reject H0 (this is not proof of no difference)`,
    nullAria: 'Density curve of the standard normal distribution, with the tail areas more extreme than the observed z',
    nullNote: 'The shaded part is the p-value; the red dotted lines are the boundaries of the rejection region at significance level α. Drag the circle, or slide across the figure, to move z.',
    observedZ: 'Observed z', sidesGroup: 'Two-sided or one-sided', two: 'Two-sided', one: 'One-sided', alphaGroup: 'Significance level α', diff: 'Difference x̄ − μ0',
    times4: 'n ×4', zIs: 'z = difference ÷ (σ/√n) = ',
    calcTail: (two: boolean, reject: boolean) => ` (${two ? 'two-sided' : 'one-sided'}), ${reject ? 'reject H0' : "don't reject H0"}`,
    clamped: ' (z is outside ±4, so the circle stops at the edge)',
    fromSlider: 'The current z was moved with the slider or the figure. Change a field to go back to the computed z.',
    tooBig: 'Multiplying n by 4 would go over 400, so the button is off.',
    betaTiny: 'below 0.001', powerTiny: 'above 0.999',
    abTitle: 'Change α, the effect size and n, and see the 2 kinds of errors and the power',
    alphaLine: ' (Type I error, red) = ', betaLine: ' (Type II error, hatched) = ', gap: '   ', power: 'Power 1 − β = ', center: 'Center of the H1 hump d√n = ',
    same: "H1's distribution is the same as H0's, so the power equals α.",
    far: (center: string, off: boolean) => off ? `Center of the hump = ${center} (outside the figure)` : `Center of the hump = ${center} (its right side is outside the figure)`,
    farTiny: 'β is below 0.001, the power above 0.999', farRest: (b: string, p: string) => `β = ${b}, power = ${p}`,
    abAria: 'The distributions under H0 and under H1, the rejection boundary, and the areas α and β',
    abNote: 'Gray is the distribution of z under H0, N(0, 1); blue is the distribution under H1, N(d√n, 1) (one-sided test, H1: μ > μ0). H0 is rejected to the right of c.',
    effect: 'Effect size d', alphaMeans: (a: string) => `α = ${a} is the probability of wrongly rejecting H0 when it's true.`,
  },
  zh: {
    plusSign: '＋', minus: (label: string) => `减小${label}`, plus: (label: string) => `增大${label}`,
    nullTitle: '移动观测到的 z，看尾部面积（p 值）', pValue: 'p 值', outside: '（在图外）', listSep: '，',
    twoTail: '双侧：|z| 以上左右两侧尾部的面积', oneTail: '单侧（H1: μ > μ0）：z 以上右侧尾部的面积',
    negZ: 'z 为负，所以右侧尾部的面积超过 0.5。',
    reject: (a: string) => `p < α（${a}），所以拒绝 H0`, keep: (a: string) => `p ≥ α（${a}），所以不拒绝 H0（这并不是没有差异的证明）`,
    nullAria: '标准正态分布的密度曲线，以及比观测到的 z 更极端的尾部面积',
    nullNote: '涂色部分是 p 值，红色虚线是显著性水平 α 的拒绝域边界。拖动圆点，或在图上横向滑动来移动 z。',
    observedZ: '观测到的 z', sidesGroup: '双侧还是单侧', two: '双侧', one: '单侧', alphaGroup: '显著性水平 α', diff: '差 x̄ − μ0',
    times4: 'n 扩大 4 倍', zIs: 'z = 差 ÷ (σ/√n) = ',
    calcTail: (two: boolean, reject: boolean) => `（${two ? '双侧' : '单侧'}），${reject ? '拒绝 H0' : '不拒绝 H0'}`,
    clamped: '（z 在 ±4 之外，所以圆点停在边上）',
    fromSlider: '当前的 z 是用滑块或在图上移动得到的值。改变输入项，就会回到计算出的 z。',
    tooBig: 'n 扩大 4 倍会超过 400，所以不能点击按钮。',
    betaTiny: '小于 0.001', powerTiny: '大于 0.999',
    abTitle: '改变 α、效应大小和 n，看 2 类错误和检验功效',
    alphaLine: '（第一类错误，红）= ', betaLine: '（第二类错误，斜线）= ', gap: '　', power: '检验功效 1 − β = ', center: 'H1 的峰的中心 d√n = ',
    same: 'H1 的分布与 H0 相同，所以检验功效等于 α。',
    far: (center: string, off: boolean) => off ? `峰的中心 = ${center}（在图外）` : `峰的中心 = ${center}（峰的右侧在图外）`,
    farTiny: 'β 小于 0.001，检验功效大于 0.999', farRest: (b: string, p: string) => `β = ${b}，检验功效 = ${p}`,
    abAria: 'H0 下的分布和 H1 下的分布、拒绝的边界，以及 α 和 β 的面积',
    abNote: '灰色是 H0 下 z 的分布 N(0, 1)，蓝色是 H1 下的分布 N(d√n, 1)（单侧检验 H1: μ > μ0）。在 c 右侧拒绝 H0。',
    effect: '效应大小 d', alphaMeans: (a: string) => `α = ${a} 是 H0 正确时错误地拒绝它的概率。`,
  },
} satisfies Record<Lang, Record<string, unknown>>;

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
  const t = T[useLang()];
  return (
    <div className={f.stepper} role="group" aria-label={label} style={{ display: 'flex', gap: '.35rem' }}>
      <span style={{ flex: '1 1 auto', fontSize: '.9rem' }}>{label}</span>
      <button type="button" className={f.button} aria-label={t.minus(label)} disabled={minusOff} onClick={onMinus}>−</button>
      <output aria-live="polite" style={{ minWidth: '3.6em', textAlign: 'center', fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>{valueText}</output>
      <button type="button" className={f.button} aria-label={t.plus(label)} disabled={plusOff} onClick={onPlus}>{t.plusSign}</button>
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
  const lang = useLang(), t = T[lang];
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
    <DemoCard title={t.nullTitle}>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{t.pValue} = {formatP(p, a, lang)}</span>
        <span className={f.line}>z = {fmt(z)}{outside && t.outside}{t.listSep}{sides === 'two' ? t.twoTail : t.oneTail}</span>
        {sides === 'one' && p > 0.5 && <span className={f.line}>{t.negZ}</span>}
      </p>
      <p className={f.status} aria-live="polite">
        {reject ? t.reject(alpha) : t.keep(alpha)}
      </p>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`} {...scrub.handlers}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.nullAria}>
          {tails.map((d, i) => d && <path key={i} d={d} className={f.fAccent} fillOpacity={0.35} />)}
          <path d={curvePath(density, -4, 4, X, Y)} className={f.sText} strokeWidth={2} />
          <line x1={g.l} x2={w - g.r} y1={axisY} y2={axisY} className={f.sMuted} />
          {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map(v => <g key={v}>
            <line x1={X(v)} x2={X(v)} y1={axisY} y2={axisY + 4} className={f.sMuted} />
            <text x={X(v)} y={axisY + 16} textAnchor="middle" className={f.tMuted}>{fmt(v, 0)}</text>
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
      <p className={f.readout}>{t.nullNote}</p>
      <DemoStepper label={t.observedZ} valueText={fmt(z)} min={-4} max={4} step={0.01} value={zc}
        onChange={x => { setFromSlider(true); setZ(clamp(x, -4, 4)); }} />
      <div className={f.pair}>
        <div className={`${f.row}`} role="group" aria-label={t.sidesGroup}>
          <button type="button" className={f.button} aria-pressed={sides === 'two'} onClick={() => setSides('two')}>{t.two}</button>
          <button type="button" className={f.button} aria-pressed={sides === 'one'} onClick={() => setSides('one')}>{t.one}</button>
        </div>
        <div className={`${f.row}`} role="group" aria-label={t.alphaGroup}>
          <button type="button" className={f.button} aria-pressed={alpha === '0.05'} onClick={() => setAlpha('0.05')}>α = 0.05</button>
          <button type="button" className={f.button} aria-pressed={alpha === '0.01'} onClick={() => setAlpha('0.01')}>α = 0.01</button>
        </div>
      </div>
      <div style={{ display: 'grid', gap: '.4rem' }}>
        <Counter label={t.diff} valueText={fmt(diff, 1)}
          onMinus={() => setCalc(round6(Math.max(D_MIN, diff - D_STEP)), sigma, n)} onPlus={() => setCalc(round6(Math.min(D_MAX, diff + D_STEP)), sigma, n)}
          minusOff={diff <= D_MIN} plusOff={diff >= D_MAX} />
        <Counter label="σ" valueText={fmt(sigma, 1)}
          onMinus={() => setCalc(diff, round6(Math.max(S_MIN, sigma - 0.5)), n)} onPlus={() => setCalc(diff, round6(Math.min(S_MAX, sigma + 0.5)), n)}
          minusOff={sigma <= S_MIN} plusOff={sigma >= S_MAX} />
        <Counter label="n" valueText={String(n)}
          onMinus={() => setCalc(diff, sigma, Math.max(N_MIN, n - 1))} onPlus={() => setCalc(diff, sigma, Math.min(N_MAX, n + 1))}
          minusOff={n <= N_MIN} plusOff={n >= N_MAX} />
        <div className={f.row}>
          <button type="button" className={f.button} disabled={n * 4 > N_MAX} onClick={() => setCalc(diff, sigma, n * 4)}>{t.times4}</button>
        </div>
        <p className={f.readout}>
          <span className={f.line}>{t.zIs}{fmt(diff, 1)} ÷ ({fmt(sigma, 1)}/√{n}) = <b>{fmt(zCalc)}</b> → {t.pValue} = <b>{formatP(pCalc, a, lang)}</b>{t.calcTail(sides === 'two', pCalc < a)}{Math.abs(zCalc) > 4 && t.clamped}</span>
          {fromSlider && <span className={f.line}>{t.fromSlider}</span>}
          {n * 4 > N_MAX && <span className={f.line}>{t.tooBig}</span>}
        </p>
      </div>
    </DemoCard>
  );
}

function AlphaBeta() {
  const t = T[useLang()];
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
  const betaText = tiny ? t.betaTiny : fmt(pw.beta, 3);
  const powerText = tiny ? t.powerTiny : fmt(pw.power, 3);

  return (
    <DemoCard title={t.abTitle}>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>α</b>{t.alphaLine}{label}{t.gap}<b>β</b>{t.betaLine}{betaText}</span>
        <span className={f.big}>{t.power}{powerText}</span>
        <span className={f.line}>{t.center}{fmt(d)} × √{n} = {fmt(shift)}</span>
      </p>
      {same && <p className={f.status}>{t.same}</p>}
      {shift > 6 && <p className={f.status}>
        {t.far(fmt(shift, 1), shift > 8)}{t.listSep}{tiny ? t.farTiny : t.farRest(betaText, powerText)}
      </p>}
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.abAria}>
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
          {[-4, -2, 0, 2, 4, 6, 8].map(v => <g key={v}>
            <line x1={X(v)} x2={X(v)} y1={Y(0)} y2={Y(0) + 4} className={f.sMuted} />
            <text x={X(v)} y={Y(0) + 17} textAnchor="middle" className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          <line x1={X(c)} x2={X(c)} y1={18} y2={Y(0)} className={f.sText} strokeWidth={1.5} />
          <text x={X(c)} y={13} textAnchor={X(c) > w - 70 ? 'end' : 'middle'} className={f.tText}>c = {c.toFixed(3)}</text>
          <text x={X(-1.25) - 4} y={Y(density(1.25))} textAnchor="end" className={f.tMuted}>H0</text>
          {!same && shift + 1.25 <= 7.4 && <text x={h1Label} y={Y(density(1.25))} className={f.tAccent}>H1</text>}
        </svg>
      </div>
      <p className={f.readout}>{t.abNote}</p>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label={t.alphaGroup}>
        {ALPHAS.map((x, i) => <button key={x.label} type="button" className={f.button} aria-pressed={i === alphaIndex}
          onClick={() => setAlphaIndex(i)}>α = {x.label}</button>)}
      </div>
      <DemoStepper label={t.effect} valueText={fmt(d)} min={0} max={1.5} step={0.05} value={d}
        onChange={x => setD(clamp(Number(x.toFixed(2)), 0, 1.5))} />
      <DemoStepper label="n" valueText={String(n)} min={1} max={100} step={1} value={n}
        onChange={x => setN(clamp(Math.round(x), 1, 100))} />
      <p className={f.readout}>{t.alphaMeans(label)}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'null-tail': () => <NullTail />,
  'alpha-beta': () => <AlphaBeta />,
};
