import { useId, useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { START, loss, run, type Method } from './optimizers-math';

// nn/optimizers's demos. valley-race (step 3): the long valley L = ½(w₁² + 20 w₂²) as contours and each method's path from
// (−4, 1): SGD zigzags across it, momentum's swings cancel out (and overshoot with α = 0.9); RMSProp and Adam can be added.

const METHODS: { key: Method; label: string; color: string; dash?: string; width: number }[] = [
  { key: 'sgd', label: 'SGD', color: 'var(--error)', dash: '7 4', width: 2 },
  { key: 'momentum', label: 'モメンタム', color: 'var(--accent)', width: 2.5 },
  { key: 'rmsprop', label: 'RMSProp', color: 'var(--success)', dash: '8 3 2 3', width: 2 },
  { key: 'adam', label: 'Adam', color: 'var(--text)', dash: '2 3', width: 2 },
];
const PRESETS = [
  { label: '最初の設定', eta: 0.09, alpha: 0.5 },
  { label: '勢いが強すぎる（α = 0.9）', eta: 0.09, alpha: 0.9 },
  { label: '学習率を大きく（η = 0.11）', eta: 0.11, alpha: 0.5 },
];
const W1 = 5, W2 = 1.6; // the view: −5 ≤ w₁ ≤ 5, −1.6 ≤ w₂ ≤ 1.6
const LEVELS = [0.05, 0.25, 1, 2.5, 5, 8, 12];
const round = (x: number, d: number) => Number(x.toFixed(d));
// A label's width in the figure's 12px text: about 12px for a kana, 7px for a Latin letter.
const textW = (t: string) => [...t].reduce((s, c) => s + (c.charCodeAt(0) > 0xff ? 12 : 7), 0);
type Box = { x0: number; x1: number; y0: number; y1: number };
const hits = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

// Each path's name by its end point (so that the lines are told apart by more than colour), moved up or down until it
// clears the labels already placed and the figure's own words.
function placeLabels(ends: { key: Method; label: string; x: number; y: number }[], w: number, h: number, taken: Box[]) {
  const placed: Box[] = [...taken];
  return ends.map(e => {
    const tw = textW(e.label);
    const x = Math.max(2 + tw / 2, Math.min(w - 2 - tw / 2, e.x));
    const tries = [-9, 19, -24, 34, -39, 49, -54];
    let y = 0;
    for (const dy of tries) {
      y = Math.max(13, Math.min(h - 20, e.y + dy));
      const box = { x0: x - tw / 2 - 2, x1: x + tw / 2 + 2, y0: y - 11, y1: y + 3 };
      if (!placed.some(b => hits(b, box))) break;
    }
    placed.push({ x0: x - tw / 2 - 2, x1: x + tw / 2 + 2, y0: y - 11, y1: y + 3 });
    return { key: e.key, label: e.label, x, y };
  });
}

function ValleyRace() {
  const [eta, setEta] = useState(0.09);
  const [alpha, setAlpha] = useState(0.5);
  const [steps, setSteps] = useState(30);
  const [on, setOn] = useState<Record<Method, boolean>>({ sgd: true, momentum: true, rmsprop: false, adam: false });
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const clipId = `valley${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const w = Math.max(280, Math.min(width, 640)), h = Math.round(w * 0.56);
  const X = (a: number) => (a + W1) / (2 * W1) * w, Y = (b: number) => (W2 - b) / (2 * W2) * h;

  const results = METHODS.map(m => ({ ...m, r: run(m.key, eta, alpha, steps) }));
  const contour = (c: number) => {
    const a = Math.sqrt(2 * c), b = Math.sqrt(2 * c / 20);
    return `M${X(a)} ${Y(0)}A${(a / (2 * W1)) * w} ${(b / (2 * W2)) * h} 0 1 0 ${X(-a)} ${Y(0)}A${(a / (2 * W1)) * w} ${(b / (2 * W2)) * h} 0 1 0 ${X(a)} ${Y(0)}Z`;
  };
  const shown = results.filter(m => on[m.key]);
  const startLabel = '出発 (−4, 1)';
  const labels = placeLabels(shown.map(m => {
    const end = m.r.path[m.r.path.length - 1];
    return { key: m.key, label: m.label, x: X(end[0]), y: Y(end[1]) };
  }), w, h, [
    { x0: X(START[0]) + 6, x1: X(START[0]) + 10 + textW(startLabel), y0: Y(START[1]) - 18, y1: Y(START[1]) - 2 },
    { x0: X(0) + 4, x1: X(0) + 8 + textW('谷底'), y0: Y(0) + 3, y1: Y(0) + 19 },
    { x0: w - 4 - textW('横 w₁（−5〜5）、縦 w₂（−1.6〜1.6）'), x1: w, y0: h - 17, y1: h },
  ]);
  const load = (p: typeof PRESETS[number]) => { setEta(p.eta); setAlpha(p.alpha); setSteps(30); };

  return (
    <DemoCard title="細長い谷を、SGD とモメンタムで下る">
      <div className={f.row}>
        {METHODS.map(m => <button key={m.key} type="button" className={f.button} aria-pressed={on[m.key]}
          onClick={() => setOn({ ...on, [m.key]: !on[m.key] })}>
          <svg aria-hidden="true" width={24} height={6} style={{ marginRight: 6, verticalAlign: 'middle' }}>
            <line x1={0} x2={24} y1={3} y2={3} style={{ stroke: m.color }} strokeWidth={3} strokeDasharray={m.dash} />
          </svg>
          {m.label}
        </button>)}
      </div>
      <div className={f.readout} aria-live="polite">
        {results.filter(m => on[m.key]).map(m => <span key={m.key} className={f.line}>
          <b>{m.label}</b>：{m.r.diverged !== null ? `発散（${m.r.diverged} 歩目で |w| が 100 を超えたので止めました）`
            : `${steps} 歩後の損失 ${loss(m.r.last) < 0.0005 && loss(m.r.last) > 0 ? 'ほぼ 0' : fmt(loss(m.r.last), 3)}（w₁ = ${fmt(m.r.last[0])}、w₂ = ${fmt(m.r.last[1])}）`}
        </span>)}
        {!Object.values(on).some(Boolean) && <span className={f.line}>表示する手法を選んでください。</span>}
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="損失 ½(w₁² + 20w₂²) の等高線と、出発点 (−4, 1) からの各手法の軌跡">
          <defs><clipPath id={clipId}><rect x={0} y={0} width={w} height={h} /></clipPath></defs>
          <rect x={0} y={0} width={w} height={h} className={f.sLine} />
          {LEVELS.map(c => <path key={c} d={contour(c)} className={f.sLine} strokeWidth={1.2} />)}
          <line x1={0} x2={w} y1={Y(0)} y2={Y(0)} className={f.sLine} strokeDasharray="2 4" />
          <g clipPath={`url(#${clipId})`}>
            {shown.map(m => {
              const d = m.r.path.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('');
              const end = m.r.path[m.r.path.length - 1];
              return <g key={m.key}>
                <path d={d} style={{ fill: 'none', stroke: m.color }} strokeWidth={m.width} strokeDasharray={m.dash} strokeLinejoin="round" />
                {m.r.path.length <= 41 && m.r.path.map((p, i) => i > 0 && <circle key={i} cx={X(p[0])} cy={Y(p[1])} r={1.8} style={{ fill: m.color }} />)}
                <circle cx={X(end[0])} cy={Y(end[1])} r={4.5} style={{ fill: m.color }} />
              </g>;
            })}
          </g>
          {labels.map(l => {
            const m = METHODS.find(x => x.key === l.key)!;
            return <text key={l.key} x={l.x} y={l.y} textAnchor="middle" fontSize={12} fontWeight={700}
              style={{ fill: m.color, stroke: 'var(--surface)', strokeWidth: 3, paintOrder: 'stroke' }}>{l.label}</text>;
          })}
          <circle cx={X(0)} cy={Y(0)} r={3} className={f.fText} />
          <circle cx={X(START[0])} cy={Y(START[1])} r={5} className={f.sText} strokeWidth={2} />
          <text x={X(START[0]) + 8} y={Y(START[1]) - 6} className={f.tMuted}>{startLabel}</text>
          <text x={X(0) + 6} y={Y(0) + 15} className={f.tMuted}>谷底</text>
          <text x={w - 4} y={h - 5} textAnchor="end" className={f.tMuted}>横 w₁（−5〜5）、縦 w₂（−1.6〜1.6）</text>
        </svg>
      </div>
      <DemoStepper label="モメンタム係数 α" valueText={fmt(alpha, 2)} min={0} max={0.95} step={0.05} value={alpha} onChange={x => setAlpha(round(x, 2))} />
      <DemoStepper label="ステップ数" valueText={`${steps}`} min={0} max={100} step={1} value={steps} onChange={setSteps} />
      <details className={f.more}>
        <summary>学習率 η を変える（今は {fmt(eta, 3)}）</summary>
        <DemoStepper label="学習率 η" valueText={fmt(eta, 3)} min={0.005} max={0.12} step={0.005} value={eta} onChange={x => setEta(round(x, 3))} />
        <p className={f.readout}>η は全手法で共通です。</p>
      </details>
      <div className={f.row}>
        {PRESETS.map(p => <button key={p.label} type="button" className={f.button} aria-pressed={eta === p.eta && alpha === p.alpha}
          onClick={() => load(p)}>{p.label}</button>)}
      </div>
      <p className={f.readout}>
        RMSProp と Adam は勾配をその大きさで割るので、1歩の幅が η の数倍以内にとどまり、この出発点からは谷底まで歩数が要ります。
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'valley-race': () => <ValleyRace />,
};
