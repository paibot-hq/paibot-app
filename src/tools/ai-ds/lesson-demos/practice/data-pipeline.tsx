import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import {
  SCENES, STANDARDIZE, START_ORDER, STEP_LABEL, checkOrder, clampTick, classify, move, tickName, zScore, type Step,
} from './data-pipeline-math';

// practice/data-pipeline's demos. pipeline-order (step 4): five steps put in order with the arrow buttons (or dragged), then
// checked for leakage. feature-timeline (step 5): the moment of the prediction, a vertical line on a time axis; the features
// known only after it turn red.

const ORDER_JA = {
  title: 'カードを並べ替えて、リーケージが起きない順番を探す',
  listAria: '処理の順番',
  up: (s: string) => `${s}を1つ上へ`,
  down: (s: string) => `${s}を1つ下へ`,
  check: '確かめる',
  reset: '最初の並びに戻す',
  hint: '並べ替えたら「確かめる」を押してください。',
  ok: 'リーケージは起きません。先に分け、訓練データだけで前処理をしてから学習し、最後にテストで評価する順番です。',
  problems: (n: number) => `この順番には問題があります（${n} つ）。`,
  bullet: '・',
  standardize: (x: number, mean: number, sd: number, z: string) => `テストデータの値 ${x} を、訓練データの平均 ${mean}・標準偏差 ${sd} で標準化すると (${x} − ${mean}) / ${sd} = ${z}`,
};
const ORDER: Record<Lang, typeof ORDER_JA> = {
  ja: ORDER_JA,
  en: {
    title: 'Reorder the cards to find an order without leakage',
    listAria: 'Order of the steps',
    up: (s: string) => `Move "${s}" up one`,
    down: (s: string) => `Move "${s}" down one`,
    check: 'Check',
    reset: 'Back to the first order',
    hint: 'Reorder the cards, then press "Check."',
    ok: 'No leakage. This order splits first, preprocesses with the training data only, then trains, and evaluates on the test data last.',
    problems: (n: number) => `This order has ${n === 1 ? 'a problem' : `problems (${n})`}.`,
    bullet: '• ',
    standardize: (x: number, mean: number, sd: number, z: string) => `Standardizing the test value ${x} with the training data's mean ${mean} and standard deviation ${sd}: (${x} − ${mean}) / ${sd} = ${z}`,
  },
  zh: {
    title: '调换卡片的顺序，找出不会发生泄漏的顺序',
    listAria: '处理的顺序',
    up: (s: string) => `把“${s}”上移一位`,
    down: (s: string) => `把“${s}”下移一位`,
    check: '确认',
    reset: '恢复最初的顺序',
    hint: '调换顺序后，请按“确认”。',
    ok: '不会发生泄漏。这个顺序是先划分，只用训练数据做预处理，然后训练，最后用测试数据评估。',
    problems: (n: number) => `这个顺序有问题（${n} 个）。`,
    bullet: '• ',
    standardize: (x: number, mean: number, sd: number, z: string) => `用训练数据的平均数 ${mean}、标准差 ${sd} 对测试数据的值 ${x} 做标准化：(${x} − ${mean}) / ${sd} = ${z}`,
  },
};

const TIMELINE_JA = {
  title: '予測する時点の線を動かして、使える特徴量を確かめる',
  scenesAria: '場面',
  svgAria: (tick: string) => `時間軸と予測する時点（${tick}）、特徴量が手に入る時刻の図`,
  prevAria: '予測する時点を1目盛り前へ',
  prev: '← 前へ',
  nextAria: '予測する時点を1目盛り後へ',
  next: '後へ →',
  at: (tick: string) => `予測する時点：${tick}`,
  late: (tick: string) => `その時点では予測が間に合いません（本来の予測時点は${tick}）。`,
  none: 'この時点では使える特徴量がありません。',
  red: (n: number) => `赤の ${n} 枚はリーケージ：予測の時点では手に入りません。`,
  allOk: 'すべての特徴量が、予測の時点で手に入ります。',
  known: (label: string, tick: string) => `× ${label}（${tick}に分かる）`,
  green: '緑（○）は線と同じか前に手に入る特徴量で、使えます。',
};
const TIMELINE: Record<Lang, typeof TIMELINE_JA> = {
  ja: TIMELINE_JA,
  en: {
    title: 'Move the line for the moment of prediction and check which features you can use',
    scenesAria: 'Scene',
    svgAria: (tick: string) => `Time axis with the moment of prediction (${tick}) and the times when the features become available`,
    prevAria: 'Move the moment of prediction one tick earlier',
    prev: '← Earlier',
    nextAria: 'Move the moment of prediction one tick later',
    next: 'Later →',
    at: (tick: string) => `Moment of prediction: ${tick}`,
    late: (tick: string) => `At that point the prediction comes too late (it's due at: ${tick}).`,
    none: 'No features can be used at this point.',
    red: (n: number) => n === 1 ? 'The red card is leakage: it isn\'t available at the moment of prediction.'
      : `The ${n} red cards are leakage: they aren't available at the moment of prediction.`,
    allOk: 'Every feature is available at the moment of prediction.',
    known: (label: string, tick: string) => `× ${label} (known only at: ${tick})`,
    green: 'Green (○) features become available at or before the line, so you can use them.',
  },
  zh: {
    title: '移动表示预测时刻的线，确认能用哪些特征',
    scenesAria: '场景',
    svgAria: (tick: string) => `时间轴、预测时刻（${tick}）以及各特征能拿到的时刻的示意图`,
    prevAria: '把预测时刻往前移 1 格',
    prev: '← 往前',
    nextAria: '把预测时刻往后移 1 格',
    next: '往后 →',
    at: (tick: string) => `预测时刻：${tick}`,
    late: (tick: string) => `在那个时刻做预测已经来不及了（原本的预测时刻是${tick}）。`,
    none: '在这个时刻没有能用的特征。',
    red: (n: number) => `红色的 ${n} 张是泄漏：在预测时刻拿不到。`,
    allOk: '所有特征在预测时刻都能拿到。',
    known: (label: string, tick: string) => `× ${label}（${tick}才知道）`,
    green: '绿色（○）是在线所在时刻或之前就能拿到的特征，可以使用。',
  },
};

const cardStyle: CSSProperties = {
  display: 'grid', gridTemplateColumns: '1.6em minmax(0, 1fr) 44px 44px', alignItems: 'center', gap: '.35rem', padding: '.2rem .3rem .2rem .55rem',
  border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', fontSize: '.9rem',
};

function PipelineOrder() {
  const lang = useLang(), t = ORDER[lang], labels = STEP_LABEL[lang];
  const [order, setOrder] = useState<Step[]>(START_ORDER);
  const [checked, setChecked] = useState(false);
  const [dragging, setDragging] = useState<number | null>(null);
  const problems = checkOrder(order, lang);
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
    <DemoCard title={t.title}>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '.35rem' }} aria-label={t.listAria}>
        {order.map((s, i) => <li key={s} style={{ ...cardStyle, opacity: dragging === i ? 0.5 : 1 }} draggable
          onDragStart={e => { e.dataTransfer.setData('text/plain', s); setDragging(i); }} onDragEnd={() => setDragging(null)}
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); dropAt(i); }}>
          <span style={{ color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>{i + 1}.</span>
          <span>{labels[s]}</span>
          <button type="button" className={f.button} style={{ padding: 0 }} aria-label={t.up(labels[s])} disabled={i === 0} onClick={() => set(move(order, i, -1))}>↑</button>
          <button type="button" className={f.button} style={{ padding: 0 }} aria-label={t.down(labels[s])} disabled={i === order.length - 1} onClick={() => set(move(order, i, 1))}>↓</button>
        </li>)}
      </ol>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setChecked(true)}>{t.check}</button>
        <button type="button" className={f.button} onClick={() => set(START_ORDER)}>{t.reset}</button>
      </div>
      <div aria-live="polite">
        {!checked ? <p className={f.readout}>{t.hint}</p>
          : problems.length === 0 ? <p className={f.status} data-tone="ok">{t.ok}</p>
            : <div style={{ display: 'grid', gap: '.25rem' }}>
              <p className={f.status} data-tone="warn">{t.problems(problems.length)}</p>
              {problems.map(p => <p key={p} className={f.readout} style={{ color: 'var(--error)' }}>{t.bullet}{p}</p>)}
            </div>}
      </div>
      <p className={f.readout} style={{ fontSize: '.8rem' }}>
        {t.standardize(x, mean, sd, fmt(zScore(x, mean, sd), 1))}
      </p>
    </DemoCard>
  );
}

function FeatureTimeline() {
  const lang = useLang(), t = TIMELINE[lang];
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
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.scenesAria}>
        {SCENES.map((s, k) => <button key={s.key} type="button" className={f.button} aria-pressed={k === sceneIndex} onClick={() => pick(k)}>{s.title[lang]}</button>)}
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={t.svgAria(tickName(scene, line, lang))}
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
          {scene.ticks.map((tick, k) => <g key={k}>
            <line x1={X(k)} x2={X(k)} y1={axisY - 5} y2={axisY + 5} className={f.sMuted} strokeWidth={1.5} />
            {tick[lang].map((part, m) => <text key={m} x={X(k)} y={axisY - 12 - (tick[lang].length - 1 - m) * 14} textAnchor="middle"
              className={k === clampTick(scene, line) ? f.tAccent : f.tMuted} style={{ fontSize: 11 }}>{part}</text>)}
          </g>)}
          {c.features.map((x, i) => {
            const y = top + i * rowH;
            return <g key={i}>
              <text x={g.l} y={y + 13} className={x.usable ? f.tOk : f.tError} style={{ fontSize: 12.5 }}>{x.usable ? '○ ' : '× '}{x.label[lang]}</text>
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
        <button type="button" className={f.button} aria-label={t.prevAria} disabled={line <= 0} onClick={() => setLine(clampTick(scene, line - 1))}>{t.prev}</button>
        <span style={{ flex: '1 1 auto', textAlign: 'center', fontWeight: 700 }}>{t.at(tickName(scene, line, lang))}</span>
        <button type="button" className={f.button} aria-label={t.nextAria} disabled={line >= scene.ticks.length - 1} onClick={() => setLine(clampTick(scene, line + 1))}>{t.next}</button>
      </div>
      <div aria-live="polite" style={{ display: 'grid', gap: '.25rem' }}>
        {c.late && <p className={f.status} data-tone="warn">{t.late(tickName(scene, scene.predictAt, lang))}</p>}
        {c.usable === 0 && <p className={f.status} data-tone="warn">{t.none}</p>}
        <p className={f.status} data-tone={red.length ? 'warn' : 'ok'}>
          {red.length ? t.red(red.length) : t.allOk}
        </p>
        {red.map(x => <p key={x.label.ja} className={f.readout}>{t.known(x.label[lang], tickName(scene, x.at, lang))}</p>)}
        <p className={f.readout}>{t.green}</p>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'pipeline-order': () => <PipelineOrder />,
  'feature-timeline': () => <FeatureTimeline />,
};
