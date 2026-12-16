import { useState, type CSSProperties, type ReactNode } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  ALPHA_BAR, EPS_LIMIT, HEART, T_STEPS, boxMuller, clipEps, diffusionCoefs, grey, noisy, normalPdf, normals, reparamGrad, reparamZ,
} from './generative-models-math';

// apps/generative-models' demos. reparam (step 3): z = μ + σε on a number line, ε drawn from the standard normal below
// it, and the two computation graphs (sampling directly: no gradient through the random box; reparameterized: it flows
// to μ and σ). diffusion-noise (step 5): an 8×8 heart x_0 and x_t = √ᾱ_t x_0 + √(1 − ᾱ_t) ε along DDPM's linear schedule.

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const X_RANGE = 8;

// A forward or backward arrow in a computation graph.
function GArrow({ x1, y1, x2, y2, cls, fill, dash }: { x1: number; y1: number; x2: number; y2: number; cls: string; fill: string; dash?: boolean }) {
  const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, hl = 8, hw = 4;
  const bx = x2 - ux * hl, by = y2 - uy * hl;
  return <>
    <line x1={x1} y1={y1} x2={bx} y2={by} className={`${cls} ${dash ? f.dash : ''}`} strokeWidth={1.8} />
    <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} className={fill} />
  </>;
}
function Node({ x, y, label, r = 16 }: { x: number; y: number; label: string; r?: number }) {
  return <g><circle cx={x} cy={y} r={r} className={f.fSoft} style={{ stroke: 'var(--text)' }} strokeWidth={1.5} />
    <text x={x} y={y + 5} textAnchor="middle" className={f.tText} fontWeight={700}>{label}</text></g>;
}
const graphBox: CSSProperties = { flex: '1 1 260px', minWidth: 0 };

function GraphDirect() {
  return <svg width={300} height={170} viewBox="0 0 300 170" role="img" style={{ display: 'block', maxWidth: '100%', height: 'auto' }}
    aria-label="直接サンプリングの計算グラフ。μ と σ から乱数の箱を通って z へ。z からの勾配は乱数の箱で途切れる">
    <text x={4} y={14} className={f.tText} fontWeight={700}>直接サンプリング</text>
    <Node x={30} y={60} label="μ" />
    <Node x={30} y={130} label="σ" />
    <rect x={100} y={70} width={100} height={50} rx={6} className={`${f.fSoft} ${f.dash}`} style={{ stroke: 'var(--text)' }} strokeWidth={1.5} />
    <text x={150} y={91} textAnchor="middle" className={f.tText}>乱数の箱</text>
    <text x={150} y={109} textAnchor="middle" className={f.tMuted}>z ~ N(μ, σ²)</text>
    <Node x={265} y={95} label="z" />
    <GArrow x1={46} y1={64} x2={100} y2={85} cls={f.sText} fill={f.fText} />
    <GArrow x1={46} y1={126} x2={100} y2={105} cls={f.sText} fill={f.fText} />
    <GArrow x1={200} y1={95} x2={249} y2={95} cls={f.sText} fill={f.fText} />
    <GArrow x1={258} y1={118} x2={208} y2={132} cls={f.sError} fill={f.fMuted} dash />
    <text x={198} y={140} textAnchor="middle" className={f.tError}>×</text>
    <text x={150} y={160} textAnchor="middle" className={f.tError}>勾配が箱で途切れ、μ・σ に届かない</text>
  </svg>;
}

function GraphReparam({ eps }: { eps: number }) {
  return <svg width={300} height={170} viewBox="0 0 300 170" role="img" style={{ display: 'block', maxWidth: '100%', height: 'auto' }}
    aria-label="再パラメータ化の計算グラフ。乱数 ε は横から入り、z から μ と σ へ勾配がつながる">
    <text x={4} y={14} className={f.tText} fontWeight={700}>再パラメータ化</text>
    <Node x={30} y={60} label="μ" />
    <Node x={30} y={130} label="σ" />
    <rect x={110} y={75} width={90} height={40} rx={6} className={f.fSoft} style={{ stroke: 'var(--text)' }} strokeWidth={1.5} />
    <text x={155} y={100} textAnchor="middle" className={f.tText}>μ + σε</text>
    <rect x={125} y={22} width={60} height={26} rx={13} className={f.fSoft} style={{ stroke: 'var(--muted)' }} strokeWidth={1.2} />
    <text x={155} y={40} textAnchor="middle" className={f.tMuted}>乱数 ε</text>
    <Node x={265} y={95} label="z" />
    <GArrow x1={155} y1={48} x2={155} y2={75} cls={f.sMuted} fill={f.fMuted} />
    <GArrow x1={46} y1={60} x2={110} y2={84} cls={f.sText} fill={f.fText} />
    <GArrow x1={46} y1={130} x2={110} y2={106} cls={f.sText} fill={f.fText} />
    <GArrow x1={200} y1={95} x2={249} y2={95} cls={f.sText} fill={f.fText} />
    <GArrow x1={249} y1={108} x2={202} y2={108} cls={f.sOk} fill={f.fOk} dash />
    <GArrow x1={110} y1={72} x2={44} y2={46} cls={f.sOk} fill={f.fOk} dash />
    <GArrow x1={110} y1={120} x2={44} y2={146} cls={f.sOk} fill={f.fOk} dash />
    <text x={78} y={44} textAnchor="middle" className={f.tOk}>∂z/∂μ = 1</text>
    <text x={84} y={160} textAnchor="middle" className={f.tOk}>∂z/∂σ = ε = {fmt(eps)}</text>
  </svg>;
}

function Reparam() {
  const [mu, setMu] = useState(1.0);
  const [sigma, setSigma] = useState(0.5);
  const [raw, setRaw] = useState(-0.8); // as drawn, before the cut to ±2.5
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const eps = clipEps(raw), z = reparamZ(mu, sigma, eps), g = reparamGrad(eps);
  const w = Math.max(260, Math.min(width, 520)), gl = 10, gr = 10, pw = w - gl - gr;
  const topBase = 100, topH = 80, botBase = 186, botH = 44, h = botBase + 24;
  const X = (x: number) => gl + (x + X_RANGE) / (2 * X_RANGE) * pw;
  const curve = (m: number, s: number, base: number, height: number) => {
    const peak = normalPdf(m, m, s);
    let d = '';
    for (let i = 0; i <= 320; i++) {
      const x = -X_RANGE + (2 * X_RANGE * i) / 320;
      d += `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${(base - (normalPdf(x, m, s) / peak) * height).toFixed(1)}`;
    }
    return d;
  };
  const top = curve(mu, sigma, topBase, topH), bottom = curve(0, 1, botBase, botH);
  const draw = () => setRaw(drawNormal());
  const ticks = [-8, -6, -4, -2, 0, 2, 4, 6, 8];

  return (
    <DemoCard title="μ と σ を動かし、乱数を取り直して z = μ + σε を見る">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`平均 ${fmt(mu)}、標準偏差 ${fmt(sigma)} の正規分布と、標準正規分布から引いた ε = ${fmt(eps)} を z = ${fmt(z)} に移す図`}>
          <path d={`${top}L${X(X_RANGE)} ${topBase}L${X(-X_RANGE)} ${topBase}Z`} className={f.fSoft} />
          <path d={top} className={f.sAccent} strokeWidth={2} />
          <line x1={gl} y1={topBase} x2={gl + pw} y2={topBase} className={f.sMuted} />
          {ticks.map(t => <g key={t}>
            <line x1={X(t)} y1={topBase} x2={X(t)} y2={topBase + 4} className={f.sMuted} />
            <text x={X(t)} y={topBase + 16} textAnchor="middle" className={f.tMuted}>{fmt(t, 0)}</text>
          </g>)}
          <text x={gl} y={14} className={f.tText}>N(μ, σ²)</text>
          <path d={`${bottom}L${X(X_RANGE)} ${botBase}L${X(-X_RANGE)} ${botBase}Z`} className={f.fSoft} />
          <path d={bottom} className={f.sMuted} strokeWidth={1.5} />
          <line x1={gl} y1={botBase} x2={gl + pw} y2={botBase} className={f.sMuted} />
          <text x={gl} y={botBase - botH + 2} className={f.tMuted}>標準正規分布 N(0, 1)</text>
          <line x1={X(eps)} y1={botBase} x2={X(z)} y2={topBase} className={`${f.sAccent} ${f.dash}`} strokeWidth={1.5} />
          <circle cx={X(eps)} cy={botBase} r={6} className={f.fText} />
          <text x={X(eps)} y={botBase + 18} textAnchor="middle" className={f.tText}>ε</text>
          <line x1={X(z)} y1={topBase} x2={X(z)} y2={topBase - topH - 4} className={f.sAccent} strokeWidth={1} strokeOpacity={0.5} />
          <circle cx={X(z)} cy={topBase} r={7} className={f.fAccent} />
          <text x={clamp(X(z) + 9, 12, w - 24)} y={topBase - 8} className={f.tAccent}>z</text>
        </svg>
      </div>
      <div className={f.readout} aria-live="polite">
        <span className={f.line}><b>ε</b> = {fmt(eps)}{Math.abs(raw) > EPS_LIMIT && `（引いた値 ${fmt(raw)} を ${fmt(eps)} に切り詰めました）`}</span>
        <span className={f.line}><b>z</b> = μ + σε = {fmt(mu)} + {fmt(sigma)} × ({fmt(eps)}) = <b>{fmt(z)}</b></span>
        <span className={f.line}><b>∂z/∂μ</b> = {g.dMu}　<b>∂z/∂σ</b> = ε = {fmt(g.dSigma)}</span>
        <span className={f.line}>山の高さはそろえて描いています（形の幅が σ です）。</span>
      </div>
      <DemoStepper label="μ" valueText={fmt(mu, 1)} min={-3} max={3} step={0.1} value={mu} onChange={x => setMu(clamp(Math.round(x * 10) / 10, -3, 3))} />
      <DemoStepper label="σ" valueText={fmt(sigma, 1)} min={0.1} max={2} step={0.1} value={sigma} onChange={x => setSigma(clamp(Math.round(x * 10) / 10, 0.1, 2))} />
      <div className={f.row}>
        <button type="button" className={f.button} onClick={draw}>乱数を取り直す</button>
      </div>
      <div className={f.row}>
        <div style={graphBox}><GraphDirect /></div>
        <div style={graphBox}><GraphReparam eps={eps} /></div>
      </div>
      <p className={f.readout}>直接サンプリングでは、z は μ・σ の式で書けないので微分できません。再パラメータ化では乱数 ε が横から入るだけなので、z から μ・σ へ勾配がつながります。</p>
    </DemoCard>
  );
}

// A fresh standard normal number for the button (only ever called in an event handler).
function drawNormal() { return boxMuller(Math.random(), Math.random()); }

// 4.04 × 10⁻⁵ for numbers too small for four decimals.
const SUP: Record<string, string> = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
function small(x: number): string {
  if (x >= 0.001 || x <= 0) return x.toFixed(4);
  const e = Math.floor(Math.log10(x)), m = x / 10 ** e;
  return `${m.toFixed(2)} × 10${String(e).split('').map(ch => SUP[ch]).join('')}`;
}

// "x" with a subscript "t" in SVG text.
const Sub = ({ base, sub }: { base: string; sub: string }) => <>{base}<tspan dy={4} fontSize={10}>{sub}</tspan><tspan dy={-4}>{'\u200b'}</tspan></>;

// An 8×8 picture of values (grey from −1 black to +1 white).
function Pixels({ x, y, size, values, label }: { x: number; y: number; size: number; values: readonly number[]; label: ReactNode }) {
  const c = size / 8;
  return <g>
    <text x={x + size / 2} y={y - 6} textAnchor="middle" className={f.tText}>{label}</text>
    {values.map((v, i) => { const g = grey(v); return <rect key={i} x={x + (i % 8) * c} y={y + Math.floor(i / 8) * c} width={c + 0.3} height={c + 0.3}
      fill={`rgb(${g},${g},${g})`} shapeRendering="crispEdges" />; })}
    <rect x={x} y={y} width={size} height={size} className={f.sLine} />
  </g>;
}

function DiffusionNoise() {
  const [t, setT] = useState(0);
  const [seed, setSeed] = useState(7);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const eps = normals(seed, 64), xt = noisy(HEART, eps, t), c = diffusionCoefs(t);
  const w = Math.max(270, Math.min(width, 520)), sign = 22, size = Math.min(110, Math.floor((w - 2 * sign - 8) / 3));
  const row = 3 * size + 2 * sign, ox = (w - row) / 2, iy = 22, ih = iy + size + 22;
  const gx = 34, gw = w - gx - 10, ly = ih + 14, gy = ih + 52, gh = 120, gh2 = gy + gh + 30; // ly: the legend's first line
  const GX = (s: number) => gx + (s / T_STEPS) * gw, GY = (v: number) => gy + gh - v * gh;
  let sigPath = '', noisePath = '';
  for (let s = 0; s <= T_STEPS; s += 10) {
    sigPath += `${s ? 'L' : 'M'}${GX(s).toFixed(1)} ${GY(Math.sqrt(ALPHA_BAR[s])).toFixed(1)}`;
    noisePath += `${s ? 'L' : 'M'}${GX(s).toFixed(1)} ${GY(Math.sqrt(1 - ALPHA_BAR[s])).toFixed(1)}`;
  }
  const status = t === 0 ? 't = 0：ノイズはまだ入っていません。元のドット絵そのものです。'
    : t >= 1000 ? `t = 1000：元の画像の係数は約 ${c.signal.toFixed(3)}。ほぼ純粋なノイズです。`
      : `t = ${t}：元の画像が ${c.signal.toFixed(3)} 倍に弱まり、ノイズが ${c.noise.toFixed(3)} 倍で入っています。`;

  return (
    <DemoCard title="ステップ t を進めて、画像がノイズに埋もれていく様子を見る">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={gh2} viewBox={`0 0 ${w} ${gh2}`} role="img"
          aria-label={`ハートのドット絵、ノイズ ε、ステップ ${t} でノイズを加えた画像と、2つの係数のグラフ`}>
          <Pixels x={ox} y={iy} size={size} values={HEART} label={<Sub base="x" sub="0" />} />
          <text x={ox + size + sign / 2} y={iy + size / 2 + 5} textAnchor="middle" className={f.tText}>+</text>
          <Pixels x={ox + size + sign} y={iy} size={size} values={eps} label="ε" />
          <text x={ox + 2 * size + 1.5 * sign} y={iy + size / 2 + 5} textAnchor="middle" className={f.tText}>=</text>
          <Pixels x={ox + 2 * size + 2 * sign} y={iy} size={size} values={xt} label={<><Sub base="x" sub="t" />（t = {t}）</>} />
          <text x={ox + size / 2} y={iy + size + 16} textAnchor="middle" className={f.tAccent}>× {c.signal.toFixed(3)}</text>
          <text x={ox + 1.5 * size + sign} y={iy + size + 16} textAnchor="middle" className={f.tText}>× {c.noise.toFixed(3)}</text>

          {/* The legend, above the plot so that it never sits on a curve. */}
          <line x1={gx} y1={ly - 4} x2={gx + 26} y2={ly - 4} className={f.sAccent} strokeWidth={2.5} />
          <text x={gx + 32} y={ly} className={f.tAccent}>実線：元の画像の係数 √<Sub base="ᾱ" sub="t" /></text>
          <line x1={gx} y1={ly + 16} x2={gx + 26} y2={ly + 16} className={`${f.sText} ${f.dash}`} strokeWidth={2} />
          <text x={gx + 32} y={ly + 20} className={f.tText}>破線：ノイズの係数 √(1 − <Sub base="ᾱ" sub="t" />)</text>
          {[0, 0.5, 1].map(v => <g key={v}>
            <line x1={gx} y1={GY(v)} x2={gx + gw} y2={GY(v)} className={f.sLine} />
            <text x={gx - 6} y={GY(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {[0, 500, 1000].map(s => <text key={s} x={GX(s)} y={gy + gh + 16} textAnchor={s === 0 ? 'start' : s === 1000 ? 'end' : 'middle'} className={f.tMuted}>{s}</text>)}
          <path d={sigPath} className={f.sAccent} strokeWidth={2.5} />
          <path d={noisePath} className={`${f.sText} ${f.dash}`} strokeWidth={2} />
          <line x1={GX(t)} y1={gy - 4} x2={GX(t)} y2={gy + gh} className={f.sError} strokeWidth={1.5} />
          <circle cx={GX(t)} cy={GY(c.signal)} r={4.5} className={f.fAccent} />
          <circle cx={GX(t)} cy={GY(c.noise)} r={4.5} className={f.fText} />
          <text x={gx + gw / 2} y={gh2 - 2} textAnchor="middle" className={f.tMuted}>ステップ t</text>
        </svg>
      </div>
      <p className={f.status} aria-live="polite">{status}</p>
      <div className={f.readout}>
        <span className={f.line}><b>ᾱ<sub>t</sub></b> = {small(c.alphaBar)}</span>
        <span className={f.line}>ᾱ<sub>t</sub> は、t ステップ目までに元の画像がどれだけ残るかを表す数です（1 から始まり 0 に近づく）。その平方根が元の画像の係数です。</span>
        <span className={f.line}><b>元の画像の係数</b> √ᾱ<sub>t</sub> = {c.signal.toFixed(3)}</span>
        <span className={f.line}><b>ノイズの係数</b> √(1 − ᾱ<sub>t</sub>) = {c.noise.toFixed(3)}</span>
        <span className={f.line}><b>2つの係数の2乗の和</b> = {(c.signal ** 2 + c.noise ** 2).toFixed(3)}（いつも 1）</span>
        <span className={f.line}>画素は −1 以下を黒、+1 以上を白、その間を灰色で描いています（ハートが +1、背景が −1）。</span>
      </div>
      <DemoStepper label="ステップ t" valueText={String(t)} min={0} max={T_STEPS} step={10} value={t}
        onChange={x => setT(clamp(Math.round(x / 10) * 10, 0, T_STEPS))} />
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setSeed(seed + 1)}>ノイズを取り直す</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'reparam': () => <Reparam />,
  'diffusion-noise': () => <DiffusionNoise />,
};
