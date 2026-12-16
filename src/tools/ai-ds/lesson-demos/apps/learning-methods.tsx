import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { clampPoint, pick, score, tripletDisplay, tripletLoss, type Criterion, type Point } from './learning-methods-math';

// apps/learning-methods' demos. active-sampling (steps[3]): unlabeled data with their predicted class probabilities, and the
// datum each uncertainty criterion would send to the oracle. triplet (steps[4]): the anchor a, the positive p and the negative
// n in a 2-D embedding; drag p and n and watch the triplet loss and the circle of radius d(a, p) + α.

// ---------- active-sampling ----------

interface Datum { name: string; p: readonly [number, number, number] }
const SETS: Record<'start' | 'split', { label: string; data: Datum[] }> = {
  start: { label: '最初の4件', data: [
    { name: 'W', p: [0.48, 0.47, 0.05] }, { name: 'X', p: [0.36, 0.34, 0.30] },
    { name: 'Y', p: [0.85, 0.10, 0.05] }, { name: 'Z', p: [0.60, 0.30, 0.10] },
  ] },
  split: { label: '3つの基準が分かれる例', data: [
    { name: 'R', p: [0.46, 0.40, 0.14] }, { name: 'S', p: [0.50, 0.26, 0.24] }, { name: 'T', p: [0.50, 0.50, 0.00] },
  ] },
};
const CRITERIA: { key: Criterion; label: string; rule: string; digits: number }[] = [
  { key: 'least', label: 'least confidence', rule: '1 − 最大確率。大きいほど迷っている（最大のものを選ぶ）', digits: 2 },
  { key: 'margin', label: 'マージン', rule: '上位2クラスの確率の差。小さいほど迷っている（最小のものを選ぶ）', digits: 2 },
  { key: 'entropy', label: 'エントロピー', rule: '−Σ p ln p（自然対数）。大きいほど迷っている（最大のものを選ぶ）', digits: 3 },
];
const SHADES = [0.9, 0.5, 0.2];

function ActiveSampling() {
  const [set, setSet] = useState<'start' | 'split'>('start');
  const [criterion, setCriterion] = useState<Criterion>('least');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const data = SETS[set].data;
  const c = CRITERIA.find(x => x.key === criterion)!;
  const probs = data.map(d => d.p);
  const chosen = pick(criterion, probs);
  const picks = CRITERIA.map(x => ({ ...x, at: pick(x.key, probs) }));

  const w = Math.max(260, width), rowH = 54, top = 4, h = top + rowH * data.length + 4;
  const valueW = 62, barL = 8, barR = w - valueW - 10, barW = barR - barL;

  // Which criteria pick which datum, in the criteria's order: "least confidence とエントロピーでは X、マージンでは W".
  const groups: { names: string[]; at: number }[] = [];
  for (const x of picks) {
    const group = groups.find(gr => gr.at === x.at);
    if (group) group.names.push(x.label); else groups.push({ names: [x.label], at: x.at });
  }
  const summary = groups.map(gr => `${gr.names.join('と')}では ${data[gr.at].name}`).join('、');
  // Data no criterion picks, sure of their class (largest probability 0.8 or more): Y.
  const sure = data.filter((d, i) => !picks.some(x => x.at === i) && Math.max(...d.p) >= 0.8);

  return (
    <DemoCard title="基準を切り替えて、ラベルを頼むデータを選ぶ">
      <div className={`${f.row} ${f.strip}`} role="group" aria-label="不確実性の基準">
        {CRITERIA.map(x => <button key={x.key} type="button" className={f.button} aria-pressed={criterion === x.key}
          onClick={() => setCriterion(x.key)}>{x.label}</button>)}
      </div>
      <p className={f.status} data-tone="ok" aria-live="polite">{c.label}では {data[chosen].name} を選びます（{fmt(score(criterion, data[chosen].p), c.digits)}）。</p>
      <p className={f.readout}>{c.label}：{c.rule}</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`${data.length}件のデータの予測確率の横棒と、${c.label}の値`}>
          {data.map((d, i) => {
            const y0 = top + i * rowH;
            let x = barL;
            return <g key={d.name}>
              {i === chosen && <rect x={2} y={y0 + 1} width={w - 4} height={rowH - 4} rx={8} className={f.sAccent} strokeWidth={2.5} />}
              <text x={barL} y={y0 + 17} className={i === chosen ? f.tAccent : f.tText}>{d.name}</text>
              <text x={barL + 18} y={y0 + 17} className={f.tMuted}>({d.p.map(v => v.toFixed(2)).join(', ')}){i === chosen ? '　← 選ぶ' : ''}</text>
              {d.p.map((v, k) => {
                const segment = <rect key={k} x={x} y={y0 + 24} width={Math.max(0, v * barW)} height={18} className={f.fAccent}
                  fillOpacity={SHADES[k]} stroke="var(--surface)" strokeWidth={v > 0 ? 1.5 : 0} />;
                x += v * barW;
                return segment;
              })}
              <text x={w - 10} y={y0 + 39} textAnchor="end" className={i === chosen ? f.tAccent : f.tText}>{fmt(score(criterion, d.p), c.digits)}</text>
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout}>
        <span className={f.line}>
          {SHADES.map((s, k) => <span key={k} style={{ marginRight: '1em', whiteSpace: 'nowrap' }}>
            <svg width={14} height={12} aria-hidden="true" style={{ verticalAlign: 'middle', marginRight: 4 }}>
              <rect width={14} height={12} className={f.fAccent} fillOpacity={s} />
            </svg>クラス{k + 1}
          </span>)}
        </span>
        <span className={f.line}>{groups.length === 1 ? `どの基準でも ${data[groups[0].at].name} を選びます。` : groups.length === CRITERIA.length
          ? `3つの基準で選ぶデータがすべて違います：${summary}。` : `基準で選ぶデータが変わります：${summary}。`}</span>
        {sure.map(d => <span key={d.name} className={f.line}>{d.name} は最大確率 {Math.max(...d.p).toFixed(2)} で確信が強いので、どの基準でも選ばれません。</span>)}
      </p>
      <div className={f.row} role="group" aria-label="データの組">
        {(['start', 'split'] as const).map(key => <button key={key} type="button" className={f.button} aria-pressed={set === key}
          onClick={() => setSet(key)}>{SETS[key].label}</button>)}
      </div>
    </DemoCard>
  );
}

// ---------- triplet ----------

const A: Point = [0, 0];
const P0: Point = [0.5, 0], N0: Point = [0, 0.6], ALPHA0 = 0.2;
const VIEW = 1.25; // the figure shows −1.25…1.25 on both axes; p and n stay in −1…1

function Arrow({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  const dx = x2 - x1, dy = y2 - y1, length = Math.hypot(dx, dy);
  if (length < 1) return null;
  const ux = dx / length, uy = dy / length, hl = Math.min(10, length * 0.45), hw = hl * 0.55;
  const bx = x2 - ux * hl, by = y2 - uy * hl;
  return <>
    <line x1={x1} y1={y1} x2={bx} y2={by} className={f.sError} strokeWidth={2.5} strokeLinecap="round" />
    <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} style={{ fill: 'var(--error)' }} />
  </>;
}

function Triplet() {
  const [p, setP] = useState<Point>(P0);
  const [n, setN] = useState<Point>(N0);
  const [alpha, setAlpha] = useState(ALPHA0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const size = Math.max(240, Math.min(width, 420));
  const sc = (size / 2 - 8) / VIEW, c0 = size / 2;
  const X = (x: number) => c0 + x * sc, Y = (y: number) => c0 - y * sc;
  const t = tripletLoss(A, p, n, alpha);
  const zero = t.loss === 0;
  const shown = tripletDisplay(t.dp, t.dn, alpha, t.loss), dg = shown.digits;

  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ which: 'p' | 'n'; id: number } | null>(null);
  const toData = (event: ReactPointerEvent): Point => {
    const rect = svgRef.current!.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (size / rect.width), py = (event.clientY - rect.top) * (size / rect.height);
    return clampPoint([(px - c0) / sc, (c0 - py) / sc]);
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button) return;
    const grip = (event.target as Element).closest?.('[data-grip]')?.getAttribute('data-grip');
    if (grip !== 'p' && grip !== 'n') return;
    drag.current = { which: grip, id: event.pointerId };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    event.preventDefault();
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    event.preventDefault();
    (d.which === 'p' ? setP : setN)(toData(event));
  };
  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };
  // iOS starts scrolling on touchstart unless it is stopped there (React's listener is passive).
  const gripsRef = useRef<SVGGElement>(null);
  useEffect(() => {
    const grips = gripsRef.current;
    if (!grips) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    grips.addEventListener('touchstart', stop, { passive: false });
    return () => grips.removeEventListener('touchstart', stop);
  }, []);

  // The gradient's directions while the loss is positive: p towards a, n away from a (none when the point is on a).
  const arrowLength = 0.28 * sc;
  const pull = (q: Point, sign: number) => {
    const d = Math.hypot(q[0], q[1]);
    if (d < 1e-9) return null;
    const ux = q[0] / d, uy = q[1] / d;
    return { x1: X(q[0]), y1: Y(q[1]), x2: X(q[0]) + sign * ux * arrowLength, y2: Y(q[1]) - sign * uy * arrowLength };
  };
  const pArrow = zero ? null : pull(p, -1), nArrow = zero ? null : pull(n, 1);
  const ticks = [-1, -0.5, 0.5, 1];
  const circleStyle = zero ? { fill: 'var(--success)', fillOpacity: 0.08 } : { fill: 'var(--error)', fillOpacity: 0.1 };

  const status = shown.state === 'outside' ? 'n が円の外にあるので、損失は 0 です。'
    : shown.state === 'on' ? 'n がちょうど円周上にあるので、損失は 0 です。'
      : shown.state === 'near' ? 'n がほぼ円周上にあります（損失はほぼ 0）。少しだけ円の内側です。'
        : 'n が円の内側にあるので損失が正です。p を近づけるか n を遠ざける向きに勾配が働きます（赤い矢印）。';
  const notes: string[] = [];
  if (t.dp < 1e-9) notes.push(`p が a に重なっているので d(a, p) = 0 で、円の半径は α = ${fmt(alpha)} です。`);
  if (alpha === 0) notes.push('α = 0：d(a, n) ≥ d(a, p) なら損失 0 です（マージンなしでは同じ距離でも損失 0）。');

  const label = (q: Point, text: string, cls: string) => {
    const right = q[0] < VIEW - 0.3;
    return <text x={X(q[0]) + (right ? 14 : -14)} y={Y(q[1]) - 10} textAnchor={right ? 'start' : 'end'} className={cls}>{text}</text>;
  };
  const grip = (q: Point, which: 'p' | 'n') => <g data-grip={which} className={f.grip}>
    <circle cx={X(q[0])} cy={Y(q[1])} r={24} fill="transparent" />
    <circle cx={X(q[0])} cy={Y(q[1])} r={8} className={which === 'p' ? f.fAccent : f.fText} />
  </g>;
  const setCoord = (which: 'p' | 'n', k: 0 | 1, x: number) => {
    const set = which === 'p' ? setP : setN;
    set(prev => clampPoint(k === 0 ? [x, prev[1]] : [prev[0], x]));
  };

  return (
    <DemoCard title="p と n をドラッグして、損失が 0 になる位置を探す">
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>d(a, p)</b> = {fmt(t.dp, dg)}　<b>d(a, n)</b> = {fmt(t.dn, dg)}　<b>α</b> = {fmt(alpha, dg)}</span>
        <span className={f.big}>損失 = max(0, {fmt(t.dp, dg)} − {fmt(t.dn, dg)} + {fmt(alpha, dg)}) = {fmt(t.loss, dg)}</span>
      </p>
      <p className={f.status} data-tone={zero ? 'ok' : shown.state === 'near' ? undefined : 'warn'}>{status}</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
          aria-label="埋め込み空間のアンカー a、ポジティブ p、ネガティブ n と、半径 d(a, p) + α の円"
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          {ticks.map(v => <g key={v}>
            <line x1={X(v)} y1={0} x2={X(v)} y2={size} className={f.sLine} />
            <line x1={0} y1={Y(v)} x2={size} y2={Y(v)} className={f.sLine} />
            <text x={X(v)} y={c0 + 14} textAnchor="middle" className={f.tMuted}>{fmt(v, 1)}</text>
          </g>)}
          <line x1={0} y1={c0} x2={size} y2={c0} className={f.sMuted} strokeWidth={0.8} />
          <line x1={c0} y1={0} x2={c0} y2={size} className={f.sMuted} strokeWidth={0.8} />
          <rect x={X(-1)} y={Y(1)} width={2 * sc} height={2 * sc} className={`${f.sMuted} ${f.dash}`} strokeWidth={0.8} strokeOpacity={0.6} />
          {t.radius > 1e-9 && <circle cx={c0} cy={c0} r={t.radius * sc} style={circleStyle} />}
          {t.radius > 1e-9 && <circle cx={c0} cy={c0} r={t.radius * sc} className={`${zero ? f.sOk : f.sError} ${f.dash}`} strokeWidth={2} />}
          <line x1={c0} y1={c0} x2={X(p[0])} y2={Y(p[1])} className={f.sAccent} strokeWidth={1.5} />
          <line x1={c0} y1={c0} x2={X(n[0])} y2={Y(n[1])} className={f.sText} strokeWidth={1.5} strokeOpacity={0.6} />
          {pArrow && <Arrow {...pArrow} />}
          {nArrow && <Arrow {...nArrow} />}
          <rect x={c0 - 6} y={c0 - 6} width={12} height={12} className={f.fMuted} />
          <text x={c0 - 10} y={c0 + 18} textAnchor="end" className={f.tText}>a</text>
          {label(p, 'p', f.tAccent)}
          {label(n, 'n', f.tText)}
          <g ref={gripsRef}>
            {grip(n, 'n')}
            {grip(p, 'p')}
          </g>
        </svg>
      </div>
      {notes.length > 0 && <p className={f.readout}>{notes.map(note => <span key={note} className={f.line}>{note}</span>)}</p>}
      <p className={f.readout}>点線の円は半径 d(a, p) + α。n がこの円の外に出ると損失が 0 になります（p と n は −1〜1 の四角の中で動かせます）。</p>
      <DemoStepper label="マージン α" valueText={fmt(alpha)} min={0} max={1} step={0.05} value={alpha}
        onChange={x => setAlpha(Math.min(1, Math.max(0, Math.round(x * 20) / 20)))} />
      <details className={f.more}>
        <summary>座標を数字で動かす・初期位置に戻す</summary>
        {/* Two columns only where each stepper keeps a usable slider (the stepper puts its label on a row of its own). */}
        <div className={width >= 480 ? f.pair : undefined}>
          {(['p', 'n'] as const).flatMap(which => ([0, 1] as const).map(k => {
            const q = which === 'p' ? p : n;
            return <DemoStepper key={`${which}${k}`} label={`${which} の ${k ? 'y' : 'x'}`} valueText={fmt(q[k])} min={-1} max={1} step={0.01} bump={0.05}
              value={q[k]} onChange={x => setCoord(which, k, x)} />;
          }))}
        </div>
        <div className={f.row}>
          <button type="button" className={f.button} onClick={() => { setP(P0); setN(N0); setAlpha(ALPHA0); }}>初期位置に戻す</button>
        </div>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'active-sampling': () => <ActiveSampling />,
  'triplet': () => <Triplet />,
};
