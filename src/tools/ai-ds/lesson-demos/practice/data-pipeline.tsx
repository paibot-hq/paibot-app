import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  SCENES, STANDARDIZE, START_ORDER, STEP_LABEL, checkOrder, clampTick, classify, move, tickName, zScore, type Step,
} from './data-pipeline-math';

// practice/data-pipeline's demos. pipeline-order (step 4): five steps put in order with the arrow buttons (or dragged), then
// checked for leakage. feature-timeline (step 5): the moment of the prediction, a vertical line on a time axis; the features
// known only after it turn red.

const cardStyle: CSSProperties = {
  display: 'grid', gridTemplateColumns: '1.6em minmax(0, 1fr) 44px 44px', alignItems: 'center', gap: '.35rem', padding: '.2rem .3rem .2rem .55rem',
  border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', fontSize: '.9rem',
};

function PipelineOrder() {
  const [order, setOrder] = useState<Step[]>(START_ORDER);
  const [checked, setChecked] = useState(false);
  const [dragging, setDragging] = useState<number | null>(null);
  const problems = checkOrder(order);
  const set = (next: Step[]) => { setOrder(next); setChecked(false); };
  const dropAt = (to: number) => {
    if (dragging === null || dragging === to) return;
    const next = [...order];
    const [s] = next.splice(dragging, 1);
    next.splice(to, 0, s);
    set(next);
    setDragging(null);
  };
  const { x, mean, sd } = STANDARDIZE;
  return (
    <DemoCard title="カードを並べ替えて、リーケージが起きない順番を探す">
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '.35rem' }} aria-label="処理の順番">
        {order.map((s, i) => <li key={s} style={{ ...cardStyle, opacity: dragging === i ? 0.5 : 1 }} draggable
          onDragStart={e => { e.dataTransfer.setData('text/plain', s); setDragging(i); }} onDragEnd={() => setDragging(null)}
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); dropAt(i); }}>
          <span style={{ color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>{i + 1}.</span>
          <span>{STEP_LABEL[s]}</span>
          <button type="button" className={f.button} style={{ padding: 0 }} aria-label={`${STEP_LABEL[s]}を1つ上へ`} disabled={i === 0} onClick={() => set(move(order, i, -1))}>↑</button>
          <button type="button" className={f.button} style={{ padding: 0 }} aria-label={`${STEP_LABEL[s]}を1つ下へ`} disabled={i === order.length - 1} onClick={() => set(move(order, i, 1))}>↓</button>
        </li>)}
      </ol>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setChecked(true)}>確かめる</button>
        <button type="button" className={f.button} onClick={() => set(START_ORDER)}>最初の並びに戻す</button>
      </div>
      <div aria-live="polite">
        {!checked ? <p className={f.readout}>並べ替えたら「確かめる」を押してください。</p>
          : problems.length === 0 ? <p className={f.status} data-tone="ok">リーケージは起きません。先に分け、訓練データだけで前処理をしてから学習し、最後にテストで評価する順番です。</p>
            : <div style={{ display: 'grid', gap: '.25rem' }}>
              <p className={f.status} data-tone="warn">この順番には問題があります（{problems.length} つ）。</p>
              {problems.map(p => <p key={p} className={f.readout} style={{ color: 'var(--error)' }}>・{p}</p>)}
            </div>}
      </div>
      <p className={f.readout} style={{ fontSize: '.8rem' }}>
        テストデータの値 {x} を、訓練データの平均 {mean}・標準偏差 {sd} で標準化すると ({x} − {mean}) / {sd} = {fmt(zScore(x, mean, sd), 1)}
      </p>
    </DemoCard>
  );
}

function FeatureTimeline() {
  const [sceneIndex, setSceneIndex] = useState(0);
  const scene = SCENES[sceneIndex];
  const [line, setLine] = useState(scene.predictAt);
  const c = classify(scene, line);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 620), n = scene.ticks.length;
  const g = { l: 8, r: 8 }, axisY = 44, rowH = 44, top = 58;
  const h = top + scene.features.length * rowH + 4;
  const step = (w - g.l - g.r) / n;
  const X = (k: number) => g.l + (k + 0.5) * step;
  const lx = X(clampTick(scene, line));

  const pick = (k: number) => { setSceneIndex(k); setLine(SCENES[k].predictAt); };
  const now = useRef({ scene, line });
  now.current = { scene, line };

  // Dragging the line's grip: it stops only on the ticks.
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const tickAt = (event: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (w / rect.width);
    return clampTick(now.current.scene, (x - g.l) / step - 0.5);
  };
  const gripRef = useRef<SVGGElement>(null);
  useEffect(() => {
    const grip = gripRef.current;
    if (!grip) return;
    const stop = (event: TouchEvent) => event.preventDefault();
    grip.addEventListener('touchstart', stop, { passive: false });
    return () => grip.removeEventListener('touchstart', stop);
  }, []);

  const red = c.features.filter(x => !x.usable);
  return (
    <DemoCard title="予測する時点の線を動かして、使える特徴量を確かめる">
      <div className={f.row} role="group" aria-label="場面">
        {SCENES.map((s, k) => <button key={s.key} type="button" className={f.button} aria-pressed={k === sceneIndex} onClick={() => pick(k)}>{s.title}</button>)}
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`時間軸と予測する時点（${tickName(scene, line)}）、特徴量が手に入る時刻の図`}
          onPointerDown={event => {
            if (!(event.target as Element).closest?.('[data-grip]')) return;
            drag.current = event.pointerId;
            try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
            event.preventDefault();
          }}
          onPointerMove={event => { if (drag.current === event.pointerId) { event.preventDefault(); setLine(tickAt(event)); } }}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
          <rect x={lx} y={axisY} width={Math.max(0, w - g.r - lx)} height={h - axisY} className={f.fMuted} fillOpacity={0.08} />
          <line x1={g.l} x2={w - g.r} y1={axisY} y2={axisY} className={f.sMuted} strokeWidth={1.5} />
          {scene.ticks.map((t, k) => <g key={k}>
            <line x1={X(k)} x2={X(k)} y1={axisY - 5} y2={axisY + 5} className={f.sMuted} strokeWidth={1.5} />
            {t.map((part, m) => <text key={m} x={X(k)} y={axisY - 12 - (t.length - 1 - m) * 14} textAnchor="middle"
              className={k === clampTick(scene, line) ? f.tAccent : f.tMuted} style={{ fontSize: 11 }}>{part}</text>)}
          </g>)}
          {c.features.map((x, i) => {
            const y = top + i * rowH;
            return <g key={x.label}>
              <text x={g.l} y={y + 13} className={x.usable ? f.tOk : f.tError} style={{ fontSize: 12.5 }}>{x.usable ? '○ ' : '× '}{x.label}</text>
              <line x1={g.l} x2={w - g.r} y1={y + 28} y2={y + 28} className={f.sLine} />
              <circle cx={X(x.at)} cy={y + 28} r={6} className={x.usable ? f.fOk : ''} style={x.usable ? undefined : { fill: 'var(--error)' }} />
            </g>;
          })}
          <line x1={lx} x2={lx} y1={axisY} y2={h} className={f.sAccent} strokeWidth={3} />
          <g ref={gripRef} data-grip="" className={f.grip}>
            <circle cx={lx} cy={axisY} r={22} fill="transparent" />
            <circle cx={lx} cy={axisY} r={8} className={f.fAccent} />
          </g>
        </svg>
      </div>
      <div className={f.row} style={{ alignItems: 'center' }}>
        <button type="button" className={f.button} aria-label="予測する時点を1目盛り前へ" disabled={line <= 0} onClick={() => setLine(clampTick(scene, line - 1))}>← 前へ</button>
        <span style={{ flex: '1 1 auto', textAlign: 'center', fontWeight: 700 }}>予測する時点：{tickName(scene, line)}</span>
        <button type="button" className={f.button} aria-label="予測する時点を1目盛り後へ" disabled={line >= scene.ticks.length - 1} onClick={() => setLine(clampTick(scene, line + 1))}>後へ →</button>
      </div>
      <div aria-live="polite" style={{ display: 'grid', gap: '.25rem' }}>
        {c.late && <p className={f.status} data-tone="warn">その時点では予測が間に合いません（本来の予測時点は{tickName(scene, scene.predictAt)}）。</p>}
        {c.usable === 0 && <p className={f.status} data-tone="warn">この時点では使える特徴量がありません。</p>}
        <p className={f.status} data-tone={red.length ? 'warn' : 'ok'}>
          {red.length ? `赤の ${red.length} 枚はリーケージ：予測の時点では手に入りません。` : 'すべての特徴量が、予測の時点で手に入ります。'}
        </p>
        {red.map(x => <p key={x.label} className={f.readout}>× {x.label}（{tickName(scene, x.at)}に分かる）</p>)}
        <p className={f.readout}>緑（○）は線と同じか前に手に入る特徴量で、使えます。</p>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'pipeline-order': () => <PipelineOrder />,
  'feature-timeline': () => <FeatureTimeline />,
};
