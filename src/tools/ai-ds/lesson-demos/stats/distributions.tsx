import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import {
  MAX_DRAWS, N_VALUES, POPULATIONS, SIZES, addSamples, axisMax, cdf, histRange, histogram, mean, maxDiff, nAt, nIndex,
  noSamples, normalPdf, pmf, poisPmf, summary, variance, type Discrete, type DistKey,
} from './distributions-math';

// stats/distributions's demos. binom-poisson (step 0): the bars of B(n, p) or Po(λ); tap a bar for P(X = k), or P(X ≤ k)
// with the cumulative switch. ":overlay" (step 1) starts with Po(np) drawn over B(n, p), and presets showing that they agree
// better as n grows and p shrinks. clt-sampler (step 3): sample means of n draws from a die, a lottery or an exponential
// wait, piling up into a histogram (as a density) that the normal N(μ, σ²/n) can be laid over.

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
// A tick step giving at most `most` intervals over `span`.
function niceStep(span: number, most: number) {
  for (const s of [0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500]) if (span / s <= most) return s;
  return 1000;
}
const ticks = (lo: number, hi: number, step: number) => {
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
};
const digitsOf = (step: number) => (Number.isInteger(step) ? 0 : (String(step).split('.')[1] ?? '').length);
const small = (x: number) => (x < 0.001 ? Number(x.toPrecision(2)).toString() : x.toFixed(4));

const T = {
  ja: {
    titleBasic: '棒をタップして、その回数になる確率を見る', titleOverlay: '二項分布にポアソン分布を重ねて、形を見比べる',
    dist: '分布', binom: '二項', poisson: 'ポアソン', listSep: '、',
    tapHint: '棒をタップするか、図を横になぞると、その k の確率を出します',
    ariaBinom: (n: number, p: number, lambda: string | null) => `二項分布 B(${n}, ${p}) の棒グラフ${lambda !== null ? `と、λ = ${lambda} のポアソン分布` : ''}`,
    ariaPois: (lambda: number) => `ポアソン分布 λ = ${lambda} の棒グラフ`,
    countK: '回数 k', mean: '期待値', variance: '分散', gap: '　',
    overlayLegend: (lambda: string, n: number, p: number) => `点と線：ポアソン分布（λ = np = ${lambda}）、棒：二項分布 B(${n}, ${p})`,
    maxDiff: 'P(X = k) の差の最大値', colon: '：', atMost: 'k 以下の確率', overlay: 'ポアソンを重ねる',
    cltTitle: 'もとの分布と n を選び、標本平均のヒストグラムを積み上げる', original: 'もとの分布',
    expNote: '（平均 1 の指数分布）', sizeGroup: '標本の大きさ n', times: (t: number) => `${t}回`, normal: '正規分布を重ねる',
    full: '上限の 10000 回です',
    histAria: (n: number, normal: boolean) => `n = ${n} の標本平均のヒストグラム（縦軸は密度）${normal ? 'と正規分布の曲線' : ''}`,
    sampleMean: '標本平均', pileHint: '「1回」「100回」「1000回」で積み上げます',
    soFar: (c: number, n: number) => `これまでに ${c} 回（n = ${n} 個の平均を ${c} 個）`,
    meanOfMeans: '標本平均の平均', theory: '理論', sdOfMeans: '標本平均の標準偏差', curve: '曲線：N(μ, σ²/n) の密度',
    outside: (hi: string, c: number) => `0〜${hi} の外に出た標本平均 ${c} 個は描いていません。`,
    skewed: 'まだ右に歪んでいます。歪んだ分布ほど大きな n が要ります。',
  },
  en: {
    titleBasic: 'Tap a bar to see the probability of that count', titleOverlay: 'Overlay the Poisson distribution on the binomial and compare their shapes',
    dist: 'Distribution', binom: 'Binomial', poisson: 'Poisson', listSep: ', ',
    tapHint: 'Tap a bar, or slide across the figure, to get the probability of that k',
    ariaBinom: (n: number, p: number, lambda: string | null) => `Bar chart of the binomial distribution B(${n}, ${p})${lambda !== null ? ` and the Poisson distribution with λ = ${lambda}` : ''}`,
    ariaPois: (lambda: number) => `Bar chart of the Poisson distribution with λ = ${lambda}`,
    countK: 'Count k', mean: 'Expected value', variance: 'Variance', gap: '   ',
    overlayLegend: (lambda: string, n: number, p: number) => `Dots and line: Poisson distribution (λ = np = ${lambda}); bars: binomial distribution B(${n}, ${p})`,
    maxDiff: 'Largest difference in P(X = k)', colon: ': ', atMost: 'Probability of k or less', overlay: 'Overlay Poisson',
    cltTitle: 'Pick the original distribution and n, and pile up a histogram of sample means', original: 'Original distribution',
    expNote: ' (exponential distribution with mean 1)', sizeGroup: 'Sample size n', times: (t: number) => `${t} ${t === 1 ? 'time' : 'times'}`, normal: 'Overlay the normal distribution',
    full: 'That is the limit of 10000 times',
    histAria: (n: number, normal: boolean) => `Histogram of the sample means for n = ${n} (vertical axis: density)${normal ? ' and the normal curve' : ''}`,
    sampleMean: 'Sample mean', pileHint: 'Pile them up with "1 time", "100 times" or "1000 times"',
    soFar: (c: number, n: number) => `${c} times so far (${c} means of n = ${n} values)`,
    meanOfMeans: 'Mean of the sample means', theory: 'Theory', sdOfMeans: 'Standard deviation of the sample means', curve: 'Curve: density of N(μ, σ²/n)',
    outside: (hi: string, c: number) => `${c} sample means outside 0 to ${hi} are not drawn.`,
    skewed: 'Still skewed to the right. The more skewed the distribution, the larger the n it needs.',
  },
  zh: {
    titleBasic: '点击柱子，看出现该次数的概率', titleOverlay: '把泊松分布叠加在二项分布上，比较形状',
    dist: '分布', binom: '二项', poisson: '泊松', listSep: '，',
    tapHint: '点击柱子，或在图上横向滑动，即可得到该 k 的概率',
    ariaBinom: (n: number, p: number, lambda: string | null) => `二项分布 B(${n}, ${p}) 的柱状图${lambda !== null ? `，以及 λ = ${lambda} 的泊松分布` : ''}`,
    ariaPois: (lambda: number) => `泊松分布 λ = ${lambda} 的柱状图`,
    countK: '次数 k', mean: '期望值', variance: '方差', gap: '　',
    overlayLegend: (lambda: string, n: number, p: number) => `点和线：泊松分布（λ = np = ${lambda}），柱：二项分布 B(${n}, ${p})`,
    maxDiff: 'P(X = k) 之差的最大值', colon: '：', atMost: 'k 以下的概率', overlay: '叠加泊松分布',
    cltTitle: '选择原来的分布和 n，累积样本均值的直方图', original: '原来的分布',
    expNote: '（平均为 1 的指数分布）', sizeGroup: '样本量 n', times: (t: number) => `${t} 次`, normal: '叠加正态分布',
    full: '已达上限 10000 次',
    histAria: (n: number, normal: boolean) => `n = ${n} 的样本均值直方图（纵轴为密度）${normal ? '及正态分布曲线' : ''}`,
    sampleMean: '样本均值', pileHint: '用“1 次”“100 次”“1000 次”来累积',
    soFar: (c: number, n: number) => `目前共 ${c} 次（n = ${n} 个值的平均，共 ${c} 个）`,
    meanOfMeans: '样本均值的平均', theory: '理论', sdOfMeans: '样本均值的标准差', curve: '曲线：N(μ, σ²/n) 的密度',
    outside: (hi: string, c: number) => `落在 0～${hi} 之外的 ${c} 个样本均值没有画出。`,
    skewed: '仍然向右偏。分布越偏，需要的 n 越大。',
  },
} satisfies Record<Lang, Record<string, unknown>>;

const OVERLAY_PRESETS = [
  { n: 100, p: 0.04 },
  { n: 10, p: 0.4 },
  { n: 1000, p: 0.004 },
];

function BinomPoisson({ variant }: { variant: 'basic' | 'overlay' }) {
  const t = T[useLang()];
  const [tab, setTab] = useState<'binom' | 'poisson'>('binom');
  const [nIdx, setNIdx] = useState(nIndex(100));
  const [p, setP] = useState(0.04);
  const [lambda, setLambda] = useState(4);
  const [k, setK] = useState(4);
  const [cumulative, setCumulative] = useState(false);
  const [overlay, setOverlay] = useState(variant === 'overlay');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, width), h = 220, g = { l: 44, r: 10, t: 12, b: 36 };
  const pw = w - g.l - g.r;

  const n = nAt(nIdx);
  const d: Discrete = tab === 'binom' ? { kind: 'binom', n, p } : { kind: 'poisson', lambda };
  const xmax = axisMax(d), kSel = clamp(k, 0, xmax);
  const probs = Array.from({ length: xmax + 1 }, (_, i) => pmf(d, i));
  const showPois = tab === 'binom' && overlay;
  const pois = showPois ? Array.from({ length: xmax + 1 }, (_, i) => poisPmf(n * p, i)) : [];
  const yTop = Math.max(...probs, ...pois, 1e-6) * 1.12;
  const slot = pw / (xmax + 1), bw = Math.max(1, slot * 0.78);
  const X = (i: number) => g.l + (i + 0.5) * slot, Y = (v: number) => g.t + (1 - v / yTop) * (h - g.t - g.b);
  const xStep = Math.max(1, niceStep(xmax, Math.max(3, Math.floor(pw / 42))));
  const yStep = niceStep(yTop, 4);

  // A tap on the figure (moving less than 8px) picks the bar under it; a sideways stroke (6px or more, more across than up
  // or down) scrubs k along with the finger, so that thin bars need not be hit; a vertical swipe is left to the page.
  const down = useRef<{ x: number; y: number; id: number; on: boolean } | null>(null);
  const kAt = (event: ReactPointerEvent<HTMLDivElement>) => {
    const svg = event.currentTarget.querySelector('svg');
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (w / (rect.width || 1));
    return { px, k: clamp(Math.floor((px - g.l) / slot), 0, xmax) };
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button) return;
    down.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = down.current;
    if (!d || d.id !== event.pointerId) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dy > 10 && dy > dx) { down.current = null; return; }
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    const at = kAt(event);
    if (at) setK(at.k);
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = down.current;
    down.current = null;
    if (!start || start.id !== event.pointerId) return;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
    if (start.on || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) return;
    const at = kAt(event);
    if (!at || at.px < g.l - 4 || at.px > w - g.r + 4) return;
    setK(at.k);
  };

  const loadPreset = (preset: { n: number; p: number }) => { setTab('binom'); setNIdx(nIndex(preset.n)); setP(preset.p); setOverlay(true); };
  const m = mean(d), v = variance(d);
  const pk = pmf(d, kSel), ck = cdf(d, kSel);

  let poisPath = '';
  pois.forEach((q, i) => { poisPath += `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(q).toFixed(1)}`; });

  return (
    <DemoCard title={variant === 'basic' ? t.titleBasic : t.titleOverlay}>
      <div className={f.row} role="group" aria-label={t.dist}>
        <button type="button" className={f.button} aria-pressed={tab === 'binom'} onClick={() => setTab('binom')}>{t.binom}</button>
        <button type="button" className={f.button} aria-pressed={tab === 'poisson'} onClick={() => setTab('poisson')}>{t.poisson}</button>
      </div>
      {variant === 'overlay' && <div className={`${f.row} ${f.strip}`}>
        {OVERLAY_PRESETS.map(preset => <button key={preset.n} type="button" className={f.button}
          aria-pressed={tab === 'binom' && overlay && n === preset.n && Math.abs(p - preset.p) < 1e-9} onClick={() => loadPreset(preset)}>n = {preset.n}, p = {preset.p}</button>)}
      </div>}
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{cumulative ? `P(X ≤ ${kSel}) = ${ck.toFixed(4)}` : `P(X = ${kSel}) = ${pk.toFixed(4)}`}</span>
        <span className={f.line}>{cumulative ? `P(X = ${kSel}) = ${pk.toFixed(4)}${t.listSep}P(X > ${kSel}) = ${Math.max(0, 1 - ck).toFixed(4)}` : t.tapHint}</span>
      </p>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
        onPointerUp={onPointerUp} onPointerCancel={() => { down.current = null; }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={tab === 'binom' ? t.ariaBinom(n, p, showPois ? fmt(n * p) : null) : t.ariaPois(lambda)}>
          {ticks(0, yTop, yStep).map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, digitsOf(yStep))}</text>
          </g>)}
          {probs.map((q, i) => {
            const on = cumulative ? i <= kSel : i === kSel;
            return <rect key={i} x={X(i) - bw / 2} y={Y(q)} width={bw} height={Math.max(0, Y(0) - Y(q))}
              className={on ? f.fAccent : f.fMuted} fillOpacity={on ? 1 : 0.45} />;
          })}
          {showPois && <>
            <path d={poisPath} className={f.sText} strokeWidth={1.3} />
            {slot >= 4 && pois.map((q, i) => <circle key={i} cx={X(i)} cy={Y(q)} r={Math.min(3, slot / 3)} className={f.fText} />)}
          </>}
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          {ticks(0, xmax, xStep).map(v => <text key={v} x={X(v)} y={h - g.b + 16} textAnchor="middle" className={f.tMuted}>{v}</text>)}
          <text x={(g.l + w - g.r) / 2} y={h - 4} textAnchor="middle" className={f.tText}>{t.countK}</text>
          <polygon points={`${X(kSel)},${Y(0) + 2} ${X(kSel) - 5},${Y(0) + 9} ${X(kSel) + 5},${Y(0) + 9}`} className={f.fAccent} />
        </svg>
      </div>
      <DemoStepper label="k" valueText={String(kSel)} min={0} max={xmax} step={1} value={kSel} onChange={x => setK(clamp(Math.round(x), 0, xmax))} />
      <div className={f.readout}>
        {tab === 'binom'
          ? <div><b>{t.mean}</b> np = {fmt(m)}{t.gap}<b>{t.variance}</b> np(1 − p) = {fmt(v)}</div>
          : <div><b>{t.mean}</b> λ = {fmt(m, 1)}{t.gap}<b>{t.variance}</b> λ = {fmt(v, 1)}</div>}
        {showPois && <>
          <div>{t.overlayLegend(fmt(n * p), n, p)}</div>
          <div><b>{t.maxDiff}</b>{t.colon}{small(maxDiff(n, p))}</div>
        </>}
      </div>
      {tab === 'binom' ? <>
        <DemoStepper label="n" valueText={String(n)} min={0} max={N_VALUES.length - 1} step={1} value={nIdx} onChange={x => setNIdx(Math.round(x))} />
        <DemoStepper label="p" valueText={p.toFixed(3)} min={0.001} max={0.99} step={0.001} value={p} onChange={x => setP(clamp(Math.round(x * 1000) / 1000, 0.001, 0.99))} />
      </> : <DemoStepper label="λ" valueText={fmt(lambda, 1)} min={0.5} max={20} step={0.5} value={lambda} onChange={x => setLambda(clamp(Math.round(x * 2) / 2, 0.5, 20))} />}
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={cumulative} onClick={() => setCumulative(!cumulative)}>{t.atMost}</button>
        {tab === 'binom' && <button type="button" className={f.button} aria-pressed={overlay} onClick={() => setOverlay(!overlay)}>{t.overlay}</button>}
      </div>
    </DemoCard>
  );
}

function CltSampler() {
  const lang = useLang(), t = T[lang];
  const [key, setKey] = useState<DistKey>('dice');
  const [n, setN] = useState<number>(1);
  const [samples, setSamples] = useState(() => noSamples('dice', 1));
  const [normal, setNormal] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, width);
  const pop = POPULATIONS[key], sigma = Math.sqrt(pop.var), se = sigma / Math.sqrt(n);
  const choose = (nextKey: DistKey, nextN: number) => {
    if (nextKey === key && nextN === n) return;
    setKey(nextKey); setN(nextN); setSamples(noSamples(nextKey, nextN));
  };
  const full = samples.sums.length >= MAX_DRAWS;

  // The population, small, on top.
  const h1 = 96, g1 = { l: 34, r: 10, t: 10, b: 22 };
  const pw = w - g1.l - g1.r;
  const top = key === 'dice' ? { lo: 0.5, hi: 6.5, ymax: 0.25 } : key === 'lottery' ? { lo: -0.5, hi: 1.5, ymax: 1 } : { lo: 0, hi: 5, ymax: 1.05 };
  const X1 = (x: number) => g1.l + (x - top.lo) / (top.hi - top.lo) * pw, Y1 = (y: number) => g1.t + (1 - y / top.ymax) * (h1 - g1.t - g1.b);
  let popShape: ReactNode;
  if (key === 'exp') {
    let path = '';
    for (let i = 0; i <= 100; i++) { const x = (i / 100) * 5; path += `${i ? 'L' : 'M'}${X1(x).toFixed(1)},${Y1(Math.exp(-x)).toFixed(1)}`; }
    popShape = <>
      <path d={`${path}L${X1(5)},${Y1(0)}L${X1(0)},${Y1(0)}Z`} className={f.fSoft} />
      <path d={path} className={f.sAccent} strokeWidth={2} />
      {[0, 1, 2, 3, 4, 5].map(v => <text key={v} x={X1(v)} y={h1 - 6} textAnchor="middle" className={f.tMuted}>{v}</text>)}
    </>;
  } else {
    const bars = key === 'dice' ? [1, 2, 3, 4, 5, 6].map(x => [x, 1 / 6]) : [[0, 0.9], [1, 0.1]];
    const bw1 = Math.min(30, (X1(1) - X1(0)) * 0.6);
    popShape = <>{bars.map(([x, q]) => <g key={x}>
      <rect x={X1(x) - bw1 / 2} y={Y1(q)} width={bw1} height={Y1(0) - Y1(q)} className={f.fSoft} />
      <rect x={X1(x) - bw1 / 2} y={Y1(q)} width={bw1} height={Y1(0) - Y1(q)} className={f.sAccent} />
      <text x={X1(x)} y={h1 - 6} textAnchor="middle" className={f.tMuted}>{x}</text>
    </g>)}</>;
  }

  // The sample means, as a density, below.
  const h2 = 210, g2 = { l: 34, r: 10, t: 12, b: 34 };
  const range = histRange(key, n);
  const lo = pop.discrete ? range.lo - 0.5 / n : range.lo, hi = pop.discrete ? range.hi + 0.5 / n : range.hi;
  const hist = histogram(samples);
  const peak = normalPdf(pop.mu, pop.mu, se);
  const ymax = Math.max(peak * 1.15, ...hist.bars.map(b => b.density * 1.05), 1e-6);
  const X2 = (x: number) => g2.l + (x - lo) / (hi - lo) * pw, Y2 = (y: number) => g2.t + (1 - y / ymax) * (h2 - g2.t - g2.b);
  let curve = '';
  if (normal) for (let i = 0; i <= 200; i++) { const x = lo + (hi - lo) * i / 200; curve += `${i ? 'L' : 'M'}${X2(x).toFixed(1)},${Y2(normalPdf(x, pop.mu, se)).toFixed(1)}`; }
  const xStep = key === 'dice' ? 1 : key === 'lottery' ? 0.2 : niceStep(hi - lo, 6);
  const yStep = niceStep(ymax, 4);
  const stats = summary(samples);

  return (
    <DemoCard title={t.cltTitle}>
      <div className={f.row} role="group" aria-label={t.original}>
        {(Object.keys(POPULATIONS) as DistKey[]).map(k => <button key={k} type="button" className={f.button} aria-pressed={key === k}
          onClick={() => choose(k, n)}>{POPULATIONS[k].label[lang]}</button>)}
      </div>
      <p className={f.readout}><b>{t.original}</b>{t.gap}{pop.label[lang]}{t.colon}μ = {String(pop.mu)}{t.listSep}σ² = {key === 'dice' ? '35/12' : String(pop.var)}{key === 'exp' && t.expNote}</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h1} viewBox={`0 0 ${w} ${h1}`} role="img" aria-label={`${t.original}${t.colon}${pop.label[lang]}`}>
          <line x1={g1.l} x2={w - g1.r} y1={Y1(0)} y2={Y1(0)} className={f.sMuted} />
          {popShape}
        </svg>
      </div>
      <div className={f.row} role="group" aria-label={t.sizeGroup}>
        {SIZES.map(size => <button key={size} type="button" className={f.button} aria-pressed={n === size} onClick={() => choose(key, size)}>n = {size}</button>)}
      </div>
      <div className={`${f.row} ${f.strip}`}>
        {[1, 100, 1000].map(c => <button key={c} type="button" className={f.button} disabled={full}
          onClick={() => setSamples(addSamples(samples, c))}>{t.times(c)}</button>)}
        <button type="button" className={f.button} aria-pressed={normal} onClick={() => setNormal(!normal)}>{t.normal}</button>
      </div>
      {full && <p className={f.status} data-tone="warn">{t.full}</p>}
      <div className={f.svgWrap}>
        <svg width={w} height={h2} viewBox={`0 0 ${w} ${h2}`} role="img" aria-label={t.histAria(n, normal)}>
          {ticks(0, ymax, yStep).map(v => <g key={v}>
            <line x1={g2.l} x2={w - g2.r} y1={Y2(v)} y2={Y2(v)} className={f.sLine} />
            <text x={g2.l - 5} y={Y2(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, digitsOf(yStep))}</text>
          </g>)}
          {hist.bars.map((b, i) => {
            if (!b.density) return null;
            const x0 = X2(b.x - b.width / 2), x1 = X2(b.x + b.width / 2), gap = pop.discrete && x1 - x0 > 4 ? (x1 - x0) * 0.12 : 0;
            return <rect key={i} x={x0 + gap} y={Y2(b.density)} width={Math.max(1, x1 - x0 - 2 * gap)} height={Y2(0) - Y2(b.density)} className={f.fAccent} fillOpacity={0.7} />;
          })}
          {normal && <path d={curve} className={f.sText} strokeWidth={2} />}
          <line x1={g2.l} x2={w - g2.r} y1={Y2(0)} y2={Y2(0)} className={f.sMuted} />
          {ticks(range.lo, range.hi, xStep).map(v => <text key={v} x={X2(v)} y={h2 - g2.b + 16} textAnchor="middle" className={f.tMuted}>{fmt(v, digitsOf(xStep))}</text>)}
          <text x={(g2.l + w - g2.r) / 2} y={h2 - 4} textAnchor="middle" className={f.tText}>{t.sampleMean}</text>
          {!stats.count && <text x={(g2.l + w - g2.r) / 2} y={g2.t + 40} textAnchor="middle" className={f.tMuted}>{t.pileHint}</text>}
        </svg>
      </div>
      <div className={f.readout} aria-live="polite">
        <div>{t.soFar(stats.count, n)}</div>
        <div><b>{t.meanOfMeans}</b> {stats.mean === null ? '—' : fmt(stats.mean, 3)}{t.gap}<b>{t.theory}</b> μ = {String(pop.mu)}</div>
        <div><b>{t.sdOfMeans}</b> {stats.sd === null ? '—' : fmt(stats.sd, 3)}{t.gap}<b>{t.theory}</b> σ/√n = {fmt(se, 3)}</div>
        {normal && <div>{t.curve}</div>}
        {hist.outside > 0 && <div>{t.outside(fmt(range.hi), hist.outside)}</div>}
      </div>
      {key === 'lottery' && n === 30 && <p className={f.status} data-tone="warn">{t.skewed}</p>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'binom-poisson': () => <BinomPoisson variant="basic" />,
  'binom-poisson:overlay': () => <BinomPoisson variant="overlay" />,
  'clt-sampler': () => <CltSampler />,
};
