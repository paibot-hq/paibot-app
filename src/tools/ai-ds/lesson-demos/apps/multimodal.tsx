import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { argmax, fitView, guide, guide1, softmaxT, type Vec } from './multimodal-math';

// apps/multimodal's demos. clip-zero-shot (steps[2]): an image's cosine similarities to three prompts, divided by the
// temperature τ and put through softmax. cfg-guidance (steps[5]): classifier-free guidance, ε̂ = ε(∅) + w (ε(c) − ε(∅)), on a
// plane where both predictions can be dragged.

// Up to `digits` decimals without trailing zeros: 1.1, 0.25; "−" for minus, never "−0".
const trim = (x: number, digits = 3) => {
  const s = fmt(x, digits);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
};
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
// A negative number in brackets, so that a formula never shows two minuses in a row: "0.5 − (−0.2)".
const paren = (s: string) => s.startsWith('−') ? `(${s})` : s;

// ---------- clip-zero-shot ----------

const PROMPTS = [
  { text: 'a photo of a dog.', name: '犬' },
  { text: 'a photo of a cat.', name: '猫' },
  { text: 'a photo of a bird.', name: '鳥' },
];
const SIM0 = [0.28, 0.24, 0.2], TAU0 = 0.02;
const TAU_PRESETS = [{ label: 'τ = 0.02', tau: 0.02 }, { label: 'τ = 0.1', tau: 0.1 }, { label: 'τ = 1（ほぼ平ら）', tau: 1 }];

// The picture: a dog's face, drawn plainly (the "photo" the prompts are compared with).
function DogPicture() {
  return <svg width={76} height={76} viewBox="0 0 76 76" role="img" aria-label="犬の写真（模式図）" style={{ flex: '0 0 auto' }}>
    <rect x={1} y={1} width={74} height={74} rx={8} className={f.sLine} strokeWidth={2} />
    <ellipse cx={20} cy={30} rx={8} ry={16} transform="rotate(20 20 30)" className={f.fMuted} />
    <ellipse cx={56} cy={30} rx={8} ry={16} transform="rotate(-20 56 30)" className={f.fMuted} />
    <circle cx={38} cy={40} r={22} className={f.sText} strokeWidth={2.5} />
    <circle cx={30} cy={36} r={3} className={f.fText} />
    <circle cx={46} cy={36} r={3} className={f.fText} />
    <ellipse cx={38} cy={47} rx={5} ry={3.5} className={f.fText} />
    <path d="M32 53 Q38 58 44 53" className={f.sText} strokeWidth={2} />
  </svg>;
}

function ClipZeroShot() {
  const [sims, setSims] = useState(SIM0);
  const [tau, setTau] = useState(TAU0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const probs = softmaxT(sims, tau);
  const best = argmax(probs);
  const same = sims.every(s => Math.abs(s - sims[0]) < 1e-9);
  const topTie = sims.filter(s => Math.abs(s - sims[best]) < 1e-9).length > 1;
  const flat = Math.max(...probs) - Math.min(...probs) < 0.05;

  const w = Math.max(260, width), rowH = 46, h = rowH * PROMPTS.length + 4;
  const valueW = 50, barW = w - valueW - 8;

  let status: string;
  if (same) status = 'すべての類似度が同じなので、確率は 1/3 ずつです（類似度に差がなければ温度は効きません）。';
  else if (topTie) status = '類似度が最大の文が2つあるので、その2クラスの確率は同じです。';
  else status = `答え：「${PROMPTS[best].text}」（${PROMPTS[best].name}）、確率 ${probs[best].toFixed(3)}`;
  const note = same ? '' : flat
    ? `τ = ${tau.toFixed(2)} では類似度の差がほとんど効かず、3クラスがほぼ 1/3 ずつです。`
    : tau <= 0.05 ? `τ = ${tau.toFixed(2)} で割ると類似度の差が大きく広がり、分布が鋭くなります。` : '';
  const swap = () => setSims(prev => [prev[1], prev[0], prev[2]]);

  return (
    <DemoCard title="類似度と温度 τ を動かして、クラスの確率を見る">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <DogPicture />
        <p className={f.readout} style={{ margin: 0 }}>画像の埋め込みと、3つの文の埋め込みのコサイン類似度 s を τ で割り、ソフトマックスで確率 p にします。</p>
      </div>
      <p className={f.status} data-tone={same || topTie ? undefined : 'ok'} aria-live="polite">{status}</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="3つの文のクラスの確率の棒グラフ">
          {PROMPTS.map((prompt, i) => {
            const y0 = i * rowH;
            return <g key={prompt.text}>
              <text x={0} y={y0 + 15} className={i === best && !same && !topTie ? f.tAccent : f.tText}>{prompt.text}</text>
              <text x={w} y={y0 + 15} textAnchor="end" className={f.tMuted}>s/τ = {trim(sims[i] / tau, 1)}</text>
              <rect x={0} y={y0 + 22} width={barW} height={16} rx={3} className={f.sLine} />
              <rect x={0} y={y0 + 22} width={Math.max(0, probs[i] * barW)} height={16} rx={3} className={f.fAccent}
                fillOpacity={i === best && !same ? 0.9 : 0.45} />
              <text x={w} y={y0 + 35} textAnchor="end" className={f.tText}>{probs[i].toFixed(3)}</text>
            </g>;
          })}
        </svg>
      </div>
      {note && <p className={f.readout}>{note}</p>}
      <div className={`${f.row} ${f.strip}`} role="group" aria-label="温度のプリセット">
        {TAU_PRESETS.map(x => <button key={x.label} type="button" className={f.button} aria-pressed={Math.abs(tau - x.tau) < 1e-9}
          onClick={() => setTau(x.tau)}>{x.label}</button>)}
      </div>
      {PROMPTS.map((prompt, i) => <DemoStepper key={prompt.text} label={`s（${prompt.name}）`} valueText={sims[i].toFixed(2).replace('-', '−')}
        min={-0.2} max={0.5} step={0.01} value={sims[i]}
        onChange={x => setSims(prev => prev.map((v, k) => k === i ? clamp(Math.round(x * 100) / 100, -0.2, 0.5) : v))} />)}
      <DemoStepper label="温度 τ" valueText={tau.toFixed(2)} min={0.01} max={1} step={0.01} value={tau}
        onChange={x => setTau(clamp(Math.round(x * 100) / 100, 0.01, 1))} />
      <div className={f.row}>
        <button type="button" className={f.button} onClick={swap}>犬と猫の類似度を入れ替える</button>
        <button type="button" className={f.button} onClick={() => { setSims(SIM0); setTau(TAU0); }}>初期値に戻す</button>
      </div>
    </DemoCard>
  );
}

// ---------- cfg-guidance ----------

const U0: Vec = [0.2, 0.1], C0: Vec = [0.5, 0.4], W0 = 1;
const onGrid = ([x, y]: Vec): [number, number] => [Math.round(clamp(x, -1, 1) * 100) / 100, Math.round(clamp(y, -1, 1) * 100) / 100];
const niceStep = (span: number) => [0.1, 0.2, 0.5, 1, 2].find(s => span / s <= 6) ?? 5;

function Arrow({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  const dx = x2 - x1, dy = y2 - y1, length = Math.hypot(dx, dy);
  if (length < 1) return null;
  const ux = dx / length, uy = dy / length, hl = Math.min(12, length * 0.45), hw = hl * 0.5;
  const bx = x2 - ux * hl, by = y2 - uy * hl;
  return <>
    <line x1={x1} y1={y1} x2={bx} y2={by} className={f.sAccent} strokeWidth={3} strokeLinecap="round" />
    <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} className={f.fAccent} />
  </>;
}

function CfgGuidance() {
  const [u, setU] = useState<Vec>(U0);
  const [c, setC] = useState<Vec>(C0);
  const [w, setW] = useState(W0);
  const [frozen, setFrozen] = useState<ReturnType<typeof fitView> | null>(null); // the view kept still while a point is dragged
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const size = Math.max(240, Math.min(width, 420));
  const e = guide(u, c, w);
  const same = Math.hypot(c[0] - u[0], c[1] - u[1]) < 1e-9;
  const view = frozen ?? fitView([u, c, e]);
  const pad = 10, sc = (size - 2 * pad) / view.span;
  const X = (x: number) => pad + (x - view.x0) * sc, Y = (y: number) => size - pad - (y - view.y0) * sc;

  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ which: 'u' | 'c'; id: number; view: ReturnType<typeof fitView> } | null>(null);
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button) return;
    const grip = (event.target as Element).closest?.('[data-grip]')?.getAttribute('data-grip');
    if (grip !== 'u' && grip !== 'c') return;
    drag.current = { which: grip, id: event.pointerId, view };
    setFrozen(view);
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    event.preventDefault();
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    event.preventDefault();
    const rect = svgRef.current!.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (size / rect.width), py = (event.clientY - rect.top) * (size / rect.height);
    const s = (size - 2 * pad) / d.view.span;
    const q = onGrid([d.view.x0 + (px - pad) / s, d.view.y0 + (size - pad - py) / s]);
    (d.which === 'u' ? setU : setC)(q);
  };
  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setFrozen(null);
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };
  const gripsRef = useRef<SVGGElement>(null);
  useEffect(() => {
    const grips = gripsRef.current;
    if (!grips) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    grips.addEventListener('touchstart', stop, { passive: false });
    return () => grips.removeEventListener('touchstart', stop);
  }, []);

  // The grid: a round step, lines across the view.
  const step = niceStep(view.span);
  const lines = (lo: number, hi: number) => {
    const out: number[] = [];
    for (let k = Math.ceil(lo / step); k * step <= hi + 1e-9; k++) out.push(Math.round(k * step * 1e6) / 1e6);
    return out;
  };
  // The line from ε(∅) through ε(c), drawn across the whole view (dotted).
  const dir = [c[0] - u[0], c[1] - u[1]], dl = Math.hypot(dir[0], dir[1]);
  const far = 3 * view.span;
  const through = dl > 1e-9
    ? [[u[0] - dir[0] / dl * far, u[1] - dir[1] / dl * far], [u[0] + dir[0] / dl * far, u[1] + dir[1] / dl * far]] : null;

  const eLabel = same ? 'ε̂（= ε(∅) = ε(c)）' : w === 0 ? 'ε̂ = ε(∅)（文を無視）' : w === 1 ? 'ε̂ = ε(c)' : `ε̂（w = ${trim(w, 1)}）`;
  const place = (q: Vec, text: string, cls: string, below: boolean) => {
    const right = X(q[0]) < size * 0.6;
    return <text x={X(q[0]) + (right ? 12 : -12)} y={Y(q[1]) + (below ? 22 : -12)} textAnchor={right ? 'start' : 'end'} className={cls}>{text}</text>;
  };
  const grip = (q: Vec, which: 'u' | 'c') => <g data-grip={which} className={f.grip}>
    <circle cx={X(q[0])} cy={Y(q[1])} r={24} fill="transparent" />
    <circle cx={X(q[0])} cy={Y(q[1])} r={8} className={which === 'u' ? f.fMuted : f.fText} />
  </g>;
  const setCoord = (which: 'u' | 'c', k: 0 | 1, x: number) => {
    const set = which === 'u' ? setU : setC;
    set(prev => onGrid(k === 0 ? [x, prev[1]] : [prev[0], x]));
  };

  return (
    <DemoCard title="w を動かして、合成した予測 ε̂ がどこへ押し出されるかを見る">
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>ε̂ = ε(∅) + w (ε(c) − ε(∅)) = ({fmt(e[0])}, {fmt(e[1])})</span>
        <span className={f.line}>x 座標だけで見ると：{paren(trim(u[0]))} + {trim(w, 1)} × ({trim(c[0])} − {paren(trim(u[0]))}) = <b>{trim(guide1(u[0], c[0], w))}</b></span>
      </p>
      <p className={f.status} data-tone={same ? 'warn' : undefined}>
        {same ? 'ε(∅) と ε(c) が重なっているので、ε̂ も同じ点です（条件の方向がないので w は効きません）。'
          : w === 0 ? 'w = 0：ε̂ = ε(∅)。文の条件を無視した予測です。'
            : w === 1 ? 'w = 1：ε̂ = ε(c)。条件ありの予測そのものです。'
              : w > 1 ? `w = ${trim(w, 1)}：ε(c) を越えて、条件の方向へ ${trim(w, 1)} 倍に延ばした位置です。`
                : `w = ${trim(w, 1)}：ε(∅) と ε(c) の間の点です。`}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
          aria-label="条件なしの予測 ε(∅)、条件ありの予測 ε(c)、合成した予測 ε̂ の平面図"
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          {lines(view.x0, view.x1).map(v => <g key={`x${v}`}>
            <line x1={X(v)} y1={0} x2={X(v)} y2={size} className={Math.abs(v) < 1e-9 ? f.sMuted : f.sLine} strokeWidth={Math.abs(v) < 1e-9 ? 1 : 0.8} />
            <text x={X(v) + 3} y={size - 4} className={f.tMuted}>{trim(v, 1)}</text>
          </g>)}
          {lines(view.y0, view.y1).map(v => <g key={`y${v}`}>
            <line x1={0} y1={Y(v)} x2={size} y2={Y(v)} className={Math.abs(v) < 1e-9 ? f.sMuted : f.sLine} strokeWidth={Math.abs(v) < 1e-9 ? 1 : 0.8} />
            {Math.abs(v) > 1e-9 && <text x={4} y={Y(v) - 3} className={f.tMuted}>{trim(v, 1)}</text>}
          </g>)}
          {through && <line x1={X(through[0][0])} y1={Y(through[0][1])} x2={X(through[1][0])} y2={Y(through[1][1])}
            className={`${f.sMuted} ${f.dash}`} strokeWidth={1.2} />}
          <Arrow x1={X(u[0])} y1={Y(u[1])} x2={X(e[0])} y2={Y(e[1])} />
          {place(e, eLabel, f.tAccent, true)}
          {!same && place(u, 'ε(∅) 条件なし', f.tMuted, false)}
          {!same && place(c, 'ε(c) 条件あり', f.tText, false)}
          <g ref={gripsRef}>
            {grip(u, 'u')}
            {grip(c, 'c')}
          </g>
          {/* ε̂ as a ring drawn over the grips, so that it shows even where it sits on ε(c) (w = 1) or ε(∅) (w = 0). */}
          <circle cx={X(e[0])} cy={Y(e[1])} r={12} className={f.sAccent} fill="none" strokeWidth={3} pointerEvents="none" />
        </svg>
      </div>
      <p className={f.readout}>w を上げると文に忠実になりやすいが、多様性は下がる傾向があります（ここでは画像は作らず、予測の位置だけを見ます）。表示の範囲は3点が収まるように自動で変わります。</p>
      <DemoStepper label="ガイダンスの強さ w" valueText={trim(w, 1)} min={0} max={10} step={0.5} value={w} onChange={x => setW(clamp(x, 0, 10))} />
      <details className={f.more}>
        <summary>座標を数字で動かす・初期位置に戻す</summary>
        {/* Two columns only where each stepper keeps a usable slider (the stepper puts its label on a row of its own). */}
        <div className={width >= 480 ? f.pair : undefined}>
          {(['u', 'c'] as const).flatMap(which => ([0, 1] as const).map(k => {
            const q = which === 'u' ? u : c;
            return <DemoStepper key={`${which}${k}`} label={`${which === 'u' ? 'ε(∅)' : 'ε(c)'} の ${k ? 'y' : 'x'}`} valueText={fmt(q[k])}
              min={-1} max={1} step={0.01} bump={0.05} value={q[k]} onChange={x => setCoord(which, k, x)} />;
          }))}
        </div>
        <div className={f.row}>
          <button type="button" className={f.button} onClick={() => { setU(U0); setC(C0); setW(W0); }}>初期位置に戻す</button>
        </div>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'clip-zero-shot': () => <ClipZeroShot />,
  'cfg-guidance': () => <CfgGuidance />,
};
