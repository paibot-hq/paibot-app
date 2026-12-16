import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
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

const OVERLAY_PRESETS = [
  { n: 100, p: 0.04 },
  { n: 10, p: 0.4 },
  { n: 1000, p: 0.004 },
];

function BinomPoisson({ variant }: { variant: 'basic' | 'overlay' }) {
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
    <DemoCard title={variant === 'basic' ? '棒をタップして、その回数になる確率を見る' : '二項分布にポアソン分布を重ねて、形を見比べる'}>
      <div className={f.row} role="group" aria-label="分布">
        <button type="button" className={f.button} aria-pressed={tab === 'binom'} onClick={() => setTab('binom')}>二項</button>
        <button type="button" className={f.button} aria-pressed={tab === 'poisson'} onClick={() => setTab('poisson')}>ポアソン</button>
      </div>
      {variant === 'overlay' && <div className={`${f.row} ${f.strip}`}>
        {OVERLAY_PRESETS.map(preset => <button key={preset.n} type="button" className={f.button}
          aria-pressed={tab === 'binom' && overlay && n === preset.n && Math.abs(p - preset.p) < 1e-9} onClick={() => loadPreset(preset)}>n = {preset.n}, p = {preset.p}</button>)}
      </div>}
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{cumulative ? `P(X ≤ ${kSel}) = ${ck.toFixed(4)}` : `P(X = ${kSel}) = ${pk.toFixed(4)}`}</span>
        <span className={f.line}>{cumulative ? `P(X = ${kSel}) = ${pk.toFixed(4)}、P(X > ${kSel}) = ${Math.max(0, 1 - ck).toFixed(4)}` : '棒をタップするか、図を横になぞると、その k の確率を出します'}</span>
      </p>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
        onPointerUp={onPointerUp} onPointerCancel={() => { down.current = null; }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={tab === 'binom' ? `二項分布 B(${n}, ${p}) の棒グラフ${showPois ? `と、λ = ${fmt(n * p)} のポアソン分布` : ''}` : `ポアソン分布 λ = ${lambda} の棒グラフ`}>
          {ticks(0, yTop, yStep).map(t => <g key={t}>
            <line x1={g.l} x2={w - g.r} y1={Y(t)} y2={Y(t)} className={f.sLine} />
            <text x={g.l - 5} y={Y(t) + 4} textAnchor="end" className={f.tMuted}>{fmt(t, digitsOf(yStep))}</text>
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
          {ticks(0, xmax, xStep).map(t => <text key={t} x={X(t)} y={h - g.b + 16} textAnchor="middle" className={f.tMuted}>{t}</text>)}
          <text x={(g.l + w - g.r) / 2} y={h - 4} textAnchor="middle" className={f.tText}>回数 k</text>
          <polygon points={`${X(kSel)},${Y(0) + 2} ${X(kSel) - 5},${Y(0) + 9} ${X(kSel) + 5},${Y(0) + 9}`} className={f.fAccent} />
        </svg>
      </div>
      <DemoStepper label="k" valueText={String(kSel)} min={0} max={xmax} step={1} value={kSel} onChange={x => setK(clamp(Math.round(x), 0, xmax))} />
      <div className={f.readout}>
        {tab === 'binom'
          ? <div><b>期待値</b> np = {fmt(m)}　<b>分散</b> np(1 − p) = {fmt(v)}</div>
          : <div><b>期待値</b> λ = {fmt(m, 1)}　<b>分散</b> λ = {fmt(v, 1)}</div>}
        {showPois && <>
          <div>点と線：ポアソン分布（λ = np = {fmt(n * p)}）、棒：二項分布 B({n}, {p})</div>
          <div><b>P(X = k) の差の最大値</b>：{small(maxDiff(n, p))}</div>
        </>}
      </div>
      {tab === 'binom' ? <>
        <DemoStepper label="n" valueText={String(n)} min={0} max={N_VALUES.length - 1} step={1} value={nIdx} onChange={x => setNIdx(Math.round(x))} />
        <DemoStepper label="p" valueText={p.toFixed(3)} min={0.001} max={0.99} step={0.001} value={p} onChange={x => setP(clamp(Math.round(x * 1000) / 1000, 0.001, 0.99))} />
      </> : <DemoStepper label="λ" valueText={fmt(lambda, 1)} min={0.5} max={20} step={0.5} value={lambda} onChange={x => setLambda(clamp(Math.round(x * 2) / 2, 0.5, 20))} />}
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={cumulative} onClick={() => setCumulative(!cumulative)}>k 以下の確率</button>
        {tab === 'binom' && <button type="button" className={f.button} aria-pressed={overlay} onClick={() => setOverlay(!overlay)}>ポアソンを重ねる</button>}
      </div>
    </DemoCard>
  );
}

function CltSampler() {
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
      {[0, 1, 2, 3, 4, 5].map(t => <text key={t} x={X1(t)} y={h1 - 6} textAnchor="middle" className={f.tMuted}>{t}</text>)}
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
    <DemoCard title="もとの分布と n を選び、標本平均のヒストグラムを積み上げる">
      <div className={f.row} role="group" aria-label="もとの分布">
        {(Object.keys(POPULATIONS) as DistKey[]).map(k => <button key={k} type="button" className={f.button} aria-pressed={key === k}
          onClick={() => choose(k, n)}>{POPULATIONS[k].label}</button>)}
      </div>
      <p className={f.readout}><b>もとの分布</b>　{pop.label}：μ = {String(pop.mu)}、σ² = {key === 'dice' ? '35/12' : String(pop.var)}{key === 'exp' && '（平均 1 の指数分布）'}</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h1} viewBox={`0 0 ${w} ${h1}`} role="img" aria-label={`もとの分布：${pop.label}`}>
          <line x1={g1.l} x2={w - g1.r} y1={Y1(0)} y2={Y1(0)} className={f.sMuted} />
          {popShape}
        </svg>
      </div>
      <div className={f.row} role="group" aria-label="標本の大きさ n">
        {SIZES.map(size => <button key={size} type="button" className={f.button} aria-pressed={n === size} onClick={() => choose(key, size)}>n = {size}</button>)}
      </div>
      <div className={`${f.row} ${f.strip}`}>
        {[1, 100, 1000].map(t => <button key={t} type="button" className={f.button} disabled={full}
          onClick={() => setSamples(addSamples(samples, t))}>{t}回</button>)}
        <button type="button" className={f.button} aria-pressed={normal} onClick={() => setNormal(!normal)}>正規分布を重ねる</button>
      </div>
      {full && <p className={f.status} data-tone="warn">上限の 10000 回です</p>}
      <div className={f.svgWrap}>
        <svg width={w} height={h2} viewBox={`0 0 ${w} ${h2}`} role="img" aria-label={`n = ${n} の標本平均のヒストグラム（縦軸は密度）${normal ? 'と正規分布の曲線' : ''}`}>
          {ticks(0, ymax, yStep).map(t => <g key={t}>
            <line x1={g2.l} x2={w - g2.r} y1={Y2(t)} y2={Y2(t)} className={f.sLine} />
            <text x={g2.l - 5} y={Y2(t) + 4} textAnchor="end" className={f.tMuted}>{fmt(t, digitsOf(yStep))}</text>
          </g>)}
          {hist.bars.map((b, i) => {
            if (!b.density) return null;
            const x0 = X2(b.x - b.width / 2), x1 = X2(b.x + b.width / 2), gap = pop.discrete && x1 - x0 > 4 ? (x1 - x0) * 0.12 : 0;
            return <rect key={i} x={x0 + gap} y={Y2(b.density)} width={Math.max(1, x1 - x0 - 2 * gap)} height={Y2(0) - Y2(b.density)} className={f.fAccent} fillOpacity={0.7} />;
          })}
          {normal && <path d={curve} className={f.sText} strokeWidth={2} />}
          <line x1={g2.l} x2={w - g2.r} y1={Y2(0)} y2={Y2(0)} className={f.sMuted} />
          {ticks(range.lo, range.hi, xStep).map(t => <text key={t} x={X2(t)} y={h2 - g2.b + 16} textAnchor="middle" className={f.tMuted}>{fmt(t, digitsOf(xStep))}</text>)}
          <text x={(g2.l + w - g2.r) / 2} y={h2 - 4} textAnchor="middle" className={f.tText}>標本平均</text>
          {!stats.count && <text x={(g2.l + w - g2.r) / 2} y={g2.t + 40} textAnchor="middle" className={f.tMuted}>「1回」「100回」「1000回」で積み上げます</text>}
        </svg>
      </div>
      <div className={f.readout} aria-live="polite">
        <div>これまでに {stats.count} 回（n = {n} 個の平均を {stats.count} 個）</div>
        <div><b>標本平均の平均</b> {stats.mean === null ? '—' : fmt(stats.mean, 3)}　<b>理論</b> μ = {String(pop.mu)}</div>
        <div><b>標本平均の標準偏差</b> {stats.sd === null ? '—' : fmt(stats.sd, 3)}　<b>理論</b> σ/√n = {fmt(se, 3)}</div>
        {normal && <div>曲線：N(μ, σ²/n) の密度</div>}
        {hist.outside > 0 && <div>0〜{fmt(range.hi)} の外に出た標本平均 {hist.outside} 個は描いていません。</div>}
      </div>
      {key === 'lottery' && n === 30 && <p className={f.status} data-tone="warn">まだ右に歪んでいます。歪んだ分布ほど大きな n が要ります。</p>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'binom-poisson': () => <BinomPoisson variant="basic" />,
  'binom-poisson:overlay': () => <BinomPoisson variant="overlay" />,
  'clt-sampler': () => <CltSampler />,
};
