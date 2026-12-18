import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import { clampPoint, pick, score, tripletDisplay, tripletLoss, type Criterion, type Point } from './learning-methods-math';

// apps/learning-methods' demos. active-sampling (steps[3]): unlabeled data with their predicted class probabilities, and the
// datum each uncertainty criterion would send to the oracle. triplet (steps[4]): the anchor a, the positive p and the negative
// n in a 2-D embedding; drag p and n and watch the triplet loss and the circle of radius d(a, p) + α.

// ---------- active-sampling ----------

interface Datum { name: string; p: readonly [number, number, number] }
const SETS: Record<'start' | 'split', { label: Record<Lang, string>; data: Datum[] }> = {
  start: { label: { ja: '最初の4件', en: 'The first 4 items', zh: '最初的 4 条' }, data: [
    { name: 'W', p: [0.48, 0.47, 0.05] }, { name: 'X', p: [0.36, 0.34, 0.30] },
    { name: 'Y', p: [0.85, 0.10, 0.05] }, { name: 'Z', p: [0.60, 0.30, 0.10] },
  ] },
  split: { label: { ja: '3つの基準が分かれる例', en: 'The 3 criteria disagree', zh: '3 个标准结果不同的例子' }, data: [
    { name: 'R', p: [0.46, 0.40, 0.14] }, { name: 'S', p: [0.50, 0.26, 0.24] }, { name: 'T', p: [0.50, 0.50, 0.00] },
  ] },
};
const CRITERIA: { key: Criterion; label: Record<Lang, string>; rule: Record<Lang, string>; digits: number }[] = [
  { key: 'least', label: { ja: 'least confidence', en: 'least confidence', zh: 'least confidence' }, rule: {
    ja: '1 − 最大確率。大きいほど迷っている（最大のものを選ぶ）',
    en: '1 − the largest probability. The larger, the more unsure (choose the largest)',
    zh: '1 − 最大概率。越大越拿不准（选最大的）',
  }, digits: 2 },
  { key: 'margin', label: { ja: 'マージン', en: 'margin', zh: '间隔' }, rule: {
    ja: '上位2クラスの確率の差。小さいほど迷っている（最小のものを選ぶ）',
    en: 'The difference between the probabilities of the top 2 classes. The smaller, the more unsure (choose the smallest)',
    zh: '前 2 个类别的概率之差。越小越拿不准（选最小的）',
  }, digits: 2 },
  { key: 'entropy', label: { ja: 'エントロピー', en: 'entropy', zh: '熵' }, rule: {
    ja: '−Σ p ln p（自然対数）。大きいほど迷っている（最大のものを選ぶ）',
    en: '−Σ p ln p (natural log). The larger, the more unsure (choose the largest)',
    zh: '−Σ p ln p（自然对数）。越大越拿不准（选最大的）',
  }, digits: 3 },
];

const AS_T = {
  ja: {
    group: (names: string[], name: string) => `${names.join('と')}では ${name}`,
    groupSep: '、',
    title: '基準を切り替えて、ラベルを頼むデータを選ぶ',
    critGroup: '不確実性の基準',
    status: (label: string, name: string, v: string) => `${label}では ${name} を選びます（${v}）。`,
    rule: (label: string, rule: string) => `${label}：${rule}`,
    aria: (n: number, label: string) => `${n}件のデータの予測確率の横棒と、${label}の値`,
    choose: '　← 選ぶ',
    cls: (k: number) => `クラス${k}`,
    allSame: (name: string) => `どの基準でも ${name} を選びます。`,
    allDiff: (summary: string) => `3つの基準で選ぶデータがすべて違います：${summary}。`,
    differ: (summary: string) => `基準で選ぶデータが変わります：${summary}。`,
    sure: (name: string, v: string) => `${name} は最大確率 ${v} で確信が強いので、どの基準でも選ばれません。`,
    dataGroup: 'データの組',
  },
  en: {
    group: (names: string[], name: string) => `${names.join(' and ')} → ${name}`,
    groupSep: ', ',
    title: 'Switch the criterion and choose the data to ask labels for',
    critGroup: 'Uncertainty criterion',
    status: (label: string, name: string, v: string) => `With ${label}, ${name} is chosen (${v}).`,
    rule: (label: string, rule: string) => `${label}: ${rule}`,
    aria: (n: number, label: string) => `Horizontal bars of the predicted probabilities of ${n} data items, and their ${label} values`,
    choose: '  ← choose',
    cls: (k: number) => `Class ${k}`,
    allSame: (name: string) => `Every criterion chooses ${name}.`,
    allDiff: (summary: string) => `The 3 criteria all choose different data: ${summary}.`,
    differ: (summary: string) => `The data chosen depends on the criterion: ${summary}.`,
    sure: (name: string, v: string) => `${name} is confident, with a largest probability of ${v}, so no criterion chooses it.`,
    dataGroup: 'Data set',
  },
  zh: {
    group: (names: string[], name: string) => `${names.join('和')}选 ${name}`,
    groupSep: '，',
    title: '切换标准，选出要请人打标签的数据',
    critGroup: '不确定性的标准',
    status: (label: string, name: string, v: string) => `按${label}选 ${name}（${v}）。`,
    rule: (label: string, rule: string) => `${label}：${rule}`,
    aria: (n: number, label: string) => `${n} 条数据的预测概率横条，以及${label}的值`,
    choose: '　← 选择',
    cls: (k: number) => `类别 ${k}`,
    allSame: (name: string) => `无论哪个标准都选 ${name}。`,
    allDiff: (summary: string) => `3 个标准选出的数据全都不同：${summary}。`,
    differ: (summary: string) => `标准不同，选出的数据也会变：${summary}。`,
    sure: (name: string, v: string) => `${name} 的最大概率为 ${v}，很有把握，所以哪个标准都不会选它。`,
    dataGroup: '数据组',
  },
} satisfies Record<Lang, unknown>;
const SHADES = [0.9, 0.5, 0.2];

function ActiveSampling() {
  const lang = useLang(), tx = AS_T[lang];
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
    if (group) group.names.push(x.label[lang]); else groups.push({ names: [x.label[lang]], at: x.at });
  }
  const summary = groups.map(gr => tx.group(gr.names, data[gr.at].name)).join(tx.groupSep);
  // Data no criterion picks, sure of their class (largest probability 0.8 or more): Y.
  const sure = data.filter((d, i) => !picks.some(x => x.at === i) && Math.max(...d.p) >= 0.8);

  return (
    <DemoCard title={tx.title}>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label={tx.critGroup}>
        {CRITERIA.map(x => <button key={x.key} type="button" className={f.button} aria-pressed={criterion === x.key}
          onClick={() => setCriterion(x.key)}>{x.label[lang]}</button>)}
      </div>
      <p className={f.status} data-tone="ok" aria-live="polite">{tx.status(c.label[lang], data[chosen].name, fmt(score(criterion, data[chosen].p), c.digits))}</p>
      <p className={f.readout}>{tx.rule(c.label[lang], c.rule[lang])}</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={tx.aria(data.length, c.label[lang])}>
          {data.map((d, i) => {
            const y0 = top + i * rowH;
            let x = barL;
            return <g key={d.name}>
              {i === chosen && <rect x={2} y={y0 + 1} width={w - 4} height={rowH - 4} rx={8} className={f.sAccent} strokeWidth={2.5} />}
              <text x={barL} y={y0 + 17} className={i === chosen ? f.tAccent : f.tText}>{d.name}</text>
              <text x={barL + 18} y={y0 + 17} className={f.tMuted}>({d.p.map(v => v.toFixed(2)).join(', ')}){i === chosen ? tx.choose : ''}</text>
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
            </svg>{tx.cls(k + 1)}
          </span>)}
        </span>
        <span className={f.line}>{groups.length === 1 ? tx.allSame(data[groups[0].at].name) : groups.length === CRITERIA.length
          ? tx.allDiff(summary) : tx.differ(summary)}</span>
        {sure.map(d => <span key={d.name} className={f.line}>{tx.sure(d.name, Math.max(...d.p).toFixed(2))}</span>)}
      </p>
      <div className={f.row} role="group" aria-label={tx.dataGroup}>
        {(['start', 'split'] as const).map(key => <button key={key} type="button" className={f.button} aria-pressed={set === key}
          onClick={() => setSet(key)}>{SETS[key].label[lang]}</button>)}
      </div>
    </DemoCard>
  );
}

// ---------- triplet ----------

const A: Point = [0, 0];
const P0: Point = [0.5, 0], N0: Point = [0, 0.6], ALPHA0 = 0.2;
const VIEW = 1.25; // the figure shows −1.25…1.25 on both axes; p and n stay in −1…1

const TR_T = {
  ja: {
    outside: 'n が円の外にあるので、損失は 0 です。',
    on: 'n がちょうど円周上にあるので、損失は 0 です。',
    near: 'n がほぼ円周上にあります（損失はほぼ 0）。少しだけ円の内側です。',
    inside: 'n が円の内側にあるので損失が正です。p を近づけるか n を遠ざける向きに勾配が働きます（赤い矢印）。',
    onA: (a: string) => `p が a に重なっているので d(a, p) = 0 で、円の半径は α = ${a} です。`,
    alpha0: 'α = 0：d(a, n) ≥ d(a, p) なら損失 0 です（マージンなしでは同じ距離でも損失 0）。',
    title: 'p と n をドラッグして、損失が 0 になる位置を探す',
    gap: '　',
    loss: '損失',
    aria: '埋め込み空間のアンカー a、ポジティブ p、ネガティブ n と、半径 d(a, p) + α の円',
    circle: '点線の円は半径 d(a, p) + α。n がこの円の外に出ると損失が 0 になります（p と n は −1〜1 の四角の中で動かせます）。',
    margin: 'マージン α',
    more: '座標を数字で動かす・初期位置に戻す',
    coord: (which: string, axis: string) => `${which} の ${axis}`,
    reset: '初期位置に戻す',
  },
  en: {
    outside: 'n is outside the circle, so the loss is 0.',
    on: 'n is exactly on the circle, so the loss is 0.',
    near: 'n is almost on the circle (the loss is almost 0). It is just slightly inside.',
    inside: 'n is inside the circle, so the loss is positive. The gradient pushes p closer or n farther away (red arrows).',
    onA: (a: string) => `p is on top of a, so d(a, p) = 0 and the circle's radius is α = ${a}.`,
    alpha0: 'α = 0: if d(a, n) ≥ d(a, p), the loss is 0 (with no margin, even equal distances give a loss of 0).',
    title: 'Drag p and n to find positions where the loss becomes 0',
    gap: '  ',
    loss: 'Loss',
    aria: 'Anchor a, positive p and negative n in the embedding space, and the circle of radius d(a, p) + α',
    circle: 'The dotted circle has radius d(a, p) + α. Once n is outside this circle, the loss becomes 0 (p and n move within the square from −1 to 1).',
    margin: 'Margin α',
    more: 'Move the coordinates by number or reset',
    coord: (which: string, axis: string) => `${axis} of ${which}`,
    reset: 'Reset',
  },
  zh: {
    outside: 'n 在圆外，所以损失为 0。',
    on: 'n 恰好在圆周上，所以损失为 0。',
    near: 'n 几乎在圆周上（损失几乎为 0）。只是稍稍在圆内。',
    inside: 'n 在圆内，所以损失为正。梯度朝着让 p 靠近或让 n 远离的方向起作用（红色箭头）。',
    onA: (a: string) => `p 与 a 重合，所以 d(a, p) = 0，圆的半径为 α = ${a}。`,
    alpha0: 'α = 0：只要 d(a, n) ≥ d(a, p)，损失就为 0（没有间隔时，距离相同损失也为 0）。',
    title: '拖动 p 和 n，找到损失为 0 的位置',
    gap: '　',
    loss: '损失',
    aria: '嵌入空间中的锚点 a、正样本 p、负样本 n，以及半径为 d(a, p) + α 的圆',
    circle: '点线圆的半径为 d(a, p) + α。n 移到这个圆外，损失就变为 0（p 和 n 可在 −1～1 的方框内移动）。',
    margin: '间隔 α',
    more: '用数字移动坐标或恢复初始位置',
    coord: (which: string, axis: string) => `${which} 的 ${axis}`,
    reset: '恢复初始位置',
  },
} satisfies Record<Lang, unknown>;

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
  const tx = TR_T[useLang()];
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

  const status = shown.state === 'outside' ? tx.outside
    : shown.state === 'on' ? tx.on
      : shown.state === 'near' ? tx.near
        : tx.inside;
  const notes: string[] = [];
  if (t.dp < 1e-9) notes.push(tx.onA(fmt(alpha)));
  if (alpha === 0) notes.push(tx.alpha0);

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
    <DemoCard title={tx.title}>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>d(a, p)</b> = {fmt(t.dp, dg)}{tx.gap}<b>d(a, n)</b> = {fmt(t.dn, dg)}{tx.gap}<b>α</b> = {fmt(alpha, dg)}</span>
        <span className={f.big}>{tx.loss} = max(0, {fmt(t.dp, dg)} − {fmt(t.dn, dg)} + {fmt(alpha, dg)}) = {fmt(t.loss, dg)}</span>
      </p>
      <p className={f.status} data-tone={zero ? 'ok' : shown.state === 'near' ? undefined : 'warn'}>{status}</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
          aria-label={tx.aria}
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
      <p className={f.readout}>{tx.circle}</p>
      <DemoStepper label={tx.margin} valueText={fmt(alpha)} min={0} max={1} step={0.05} value={alpha}
        onChange={x => setAlpha(Math.min(1, Math.max(0, Math.round(x * 20) / 20)))} />
      <details className={f.more}>
        <summary>{tx.more}</summary>
        {/* Two columns only where each stepper keeps a usable slider (the stepper puts its label on a row of its own). */}
        <div className={width >= 480 ? f.pair : undefined}>
          {(['p', 'n'] as const).flatMap(which => ([0, 1] as const).map(k => {
            const q = which === 'p' ? p : n;
            return <DemoStepper key={`${which}${k}`} label={tx.coord(which, k ? 'y' : 'x')} valueText={fmt(q[k])} min={-1} max={1} step={0.01} bump={0.05}
              value={q[k]} onChange={x => setCoord(which, k, x)} />;
          }))}
        </div>
        <div className={f.row}>
          <button type="button" className={f.button} onClick={() => { setP(P0); setN(N0); setAlpha(ALPHA0); }}>{tx.reset}</button>
        </div>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'active-sampling': () => <ActiveSampling />,
  'triplet': () => <Triplet />,
};
