import { useId, useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { START, loss, run, type Method } from './optimizers-math';

// nn/optimizers's demos. valley-race (step 3): the long valley L = ½(w₁² + 20 w₂²) as contours and each method's path from
// (−4, 1): SGD zigzags across it, momentum's swings cancel out (and overshoot with α = 0.9); RMSProp and Adam can be added.

const METHODS: { key: Method; label: Record<Lang, string>; color: string; dash?: string; width: number }[] = [
  { key: 'sgd', label: { ja: 'SGD', en: 'SGD', zh: 'SGD' }, color: 'var(--error)', dash: '7 4', width: 2 },
  { key: 'momentum', label: { ja: 'モメンタム', en: 'Momentum', zh: '动量' }, color: 'var(--accent)', width: 2.5 },
  { key: 'rmsprop', label: { ja: 'RMSProp', en: 'RMSProp', zh: 'RMSProp' }, color: 'var(--success)', dash: '8 3 2 3', width: 2 },
  { key: 'adam', label: { ja: 'Adam', en: 'Adam', zh: 'Adam' }, color: 'var(--text)', dash: '2 3', width: 2 },
];
const PRESETS: { label: Record<Lang, string>; eta: number; alpha: number }[] = [
  { label: { ja: '最初の設定', en: 'Starting settings', zh: '初始设置' }, eta: 0.09, alpha: 0.5 },
  { label: { ja: '勢いが強すぎる（α = 0.9）', en: 'Too much momentum (α = 0.9)', zh: '势头过强（α = 0.9）' }, eta: 0.09, alpha: 0.9 },
  { label: { ja: '学習率を大きく（η = 0.11）', en: 'Larger learning rate (η = 0.11)', zh: '加大学习率（η = 0.11）' }, eta: 0.11, alpha: 0.5 },
];

interface Words {
  title: string; start: string; floor: string; axes: string; colon: string; diverged: (n: number) => string;
  after: (steps: number, loss: string, w1: string, w2: string) => string; almost0: string; none: string; aria: string;
  alpha: string; steps: string; etaMore: (eta: string) => string; eta: string; etaNote: string; note: string;
}
const T = {
  ja: {
    title: '細長い谷を、SGD とモメンタムで下る', start: '出発 (−4, 1)', floor: '谷底', axes: '横 w₁（−5〜5）、縦 w₂（−1.6〜1.6）', colon: '：',
    diverged: n => `発散（${n} 歩目で |w| が 100 を超えたので止めました）`,
    after: (steps, l, w1, w2) => `${steps} 歩後の損失 ${l}（w₁ = ${w1}、w₂ = ${w2}）`, almost0: 'ほぼ 0',
    none: '表示する手法を選んでください。',
    aria: '損失 ½(w₁² + 20w₂²) の等高線と、出発点 (−4, 1) からの各手法の軌跡',
    alpha: 'モメンタム係数 α', steps: 'ステップ数', etaMore: e => `学習率 η を変える（今は ${e}）`, eta: '学習率 η', etaNote: 'η は全手法で共通です。',
    note: 'RMSProp と Adam は勾配をその大きさで割るので、1歩の幅が η の数倍以内にとどまり、この出発点からは谷底まで歩数が要ります。',
  },
  en: {
    title: 'Go down a long, narrow valley with SGD and momentum', start: 'Start (−4, 1)', floor: 'Valley floor', axes: 'x: w₁ (−5 to 5), y: w₂ (−1.6 to 1.6)', colon: ': ',
    diverged: n => `Diverged (stopped at step ${n}, where |w| went over 100)`,
    after: (steps, l, w1, w2) => `Loss after ${steps} steps ${l} (w₁ = ${w1}, w₂ = ${w2})`, almost0: 'almost 0',
    none: 'Choose a method to show.',
    aria: 'Contours of the loss ½(w₁² + 20w₂²) and the path of each method from the start (−4, 1)',
    alpha: 'Momentum coefficient α', steps: 'Steps', etaMore: e => `Change the learning rate η (now ${e})`, eta: 'Learning rate η', etaNote: 'All methods use the same η.',
    note: 'RMSProp and Adam divide the gradient by its size, so each step stays within a few times η, and from this start they need many steps to reach the valley floor.',
  },
  zh: {
    title: '用 SGD 和动量走下细长的山谷', start: '起点 (−4, 1)', floor: '谷底', axes: '横轴 w₁（−5～5），纵轴 w₂（−1.6～1.6）', colon: '：',
    diverged: n => `发散（第 ${n} 步时 |w| 超过了 100，已停止）`,
    after: (steps, l, w1, w2) => `${steps} 步后的损失 ${l}（w₁ = ${w1}，w₂ = ${w2}）`, almost0: '几乎为 0',
    none: '请选择要显示的方法。',
    aria: '损失 ½(w₁² + 20w₂²) 的等高线，以及各方法从起点 (−4, 1) 出发的轨迹',
    alpha: '动量系数 α', steps: '步数', etaMore: e => `改变学习率 η（当前为 ${e}）`, eta: '学习率 η', etaNote: '所有方法共用同一个 η。',
    note: 'RMSProp 和 Adam 会用梯度的大小去除梯度，所以 1 步的幅度保持在 η 的几倍以内，从这个起点到谷底需要较多步数。',
  },
} satisfies Record<Lang, Words>;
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
  const lang = useLang(), t: Words = T[lang];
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
  const startLabel = t.start;
  const labels = placeLabels(shown.map(m => {
    const end = m.r.path[m.r.path.length - 1];
    return { key: m.key, label: m.label[lang], x: X(end[0]), y: Y(end[1]) };
  }), w, h, [
    { x0: X(START[0]) + 6, x1: X(START[0]) + 10 + textW(startLabel), y0: Y(START[1]) - 18, y1: Y(START[1]) - 2 },
    { x0: X(0) + 4, x1: X(0) + 8 + textW(t.floor), y0: Y(0) + 3, y1: Y(0) + 19 },
    { x0: w - 4 - textW(t.axes), x1: w, y0: h - 17, y1: h },
  ]);
  const load = (p: typeof PRESETS[number]) => { setEta(p.eta); setAlpha(p.alpha); setSteps(30); };

  return (
    <DemoCard title={t.title}>
      <div className={f.row}>
        {METHODS.map(m => <button key={m.key} type="button" className={f.button} aria-pressed={on[m.key]}
          onClick={() => setOn({ ...on, [m.key]: !on[m.key] })}>
          <svg aria-hidden="true" width={24} height={6} style={{ marginRight: 6, verticalAlign: 'middle' }}>
            <line x1={0} x2={24} y1={3} y2={3} style={{ stroke: m.color }} strokeWidth={3} strokeDasharray={m.dash} />
          </svg>
          {m.label[lang]}
        </button>)}
      </div>
      <div className={f.readout} aria-live="polite">
        {results.filter(m => on[m.key]).map(m => <span key={m.key} className={f.line}>
          <b>{m.label[lang]}</b>{t.colon}{m.r.diverged !== null ? t.diverged(m.r.diverged)
            : t.after(steps, loss(m.r.last) < 0.0005 && loss(m.r.last) > 0 ? t.almost0 : fmt(loss(m.r.last), 3), fmt(m.r.last[0]), fmt(m.r.last[1]))}
        </span>)}
        {!Object.values(on).some(Boolean) && <span className={f.line}>{t.none}</span>}
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.aria}>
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
          <text x={X(0) + 6} y={Y(0) + 15} className={f.tMuted}>{t.floor}</text>
          <text x={w - 4} y={h - 5} textAnchor="end" className={f.tMuted}>{t.axes}</text>
        </svg>
      </div>
      <DemoStepper label={t.alpha} valueText={fmt(alpha, 2)} min={0} max={0.95} step={0.05} value={alpha} onChange={x => setAlpha(round(x, 2))} />
      <DemoStepper label={t.steps} valueText={`${steps}`} min={0} max={100} step={1} value={steps} onChange={setSteps} />
      <details className={f.more}>
        <summary>{t.etaMore(fmt(eta, 3))}</summary>
        <DemoStepper label={t.eta} valueText={fmt(eta, 3)} min={0.005} max={0.12} step={0.005} value={eta} onChange={x => setEta(round(x, 3))} />
        <p className={f.readout}>{t.etaNote}</p>
      </details>
      <div className={f.row}>
        {PRESETS.map(p => <button key={p.label.ja} type="button" className={f.button} aria-pressed={eta === p.eta && alpha === p.alpha}
          onClick={() => load(p)}>{p.label[lang]}</button>)}
      </div>
      <p className={f.readout}>
        {t.note}
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'valley-race': () => <ValleyRace />,
};
