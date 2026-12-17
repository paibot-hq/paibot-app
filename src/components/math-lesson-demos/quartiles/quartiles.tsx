import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { HI, LO, MAX_COUNT, MIN_COUNT, PRESETS, START, freeSpot, nearest, num, quartiles } from './quartiles-math';

// quartiles/quartiles's demos: data points on a 0–50 line, dragged in whole steps, and their quartiles the junior-high
// way. halves (step 0): the sorted data as chips, split into halves (the median left out when the count is odd), with
// Q1, Q2 and Q3 marked. halves:box (boxplot step 2): the same with a box plot under the line, its four parts shaded.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  title: { ja: '前半・後半の中央値で四分位数を求める', en: 'Quartiles from the medians of the two halves', zh: '用前半、后半的中位数求四分位数' },
  boxTitle: { ja: '箱ひげ図の4つの部分', en: 'The four parts of a box plot', zh: '箱线图的4个部分' },
  iqr: { ja: '四分位範囲', en: 'Interquartile range', zh: '四分位距' },
  range: { ja: '範囲', en: 'Range', zh: '极差' },
  lower: { ja: '前半', en: 'Lower half', zh: '前半' },
  upper: { ja: '後半', en: 'Upper half', zh: '后半' },
  neither: { ja: '中央値はどちらの半分にも入れない', en: 'The median goes in neither half', zh: '中位数不放进任何一半' },
  quarter: { ja: 'どの部分にもおよそ 25%', en: 'About 25% in each part', zh: '每个部分大约 25%' },
  count: { ja: '個数', en: 'Count', zh: '个数' },
  less: { ja: '点を1つ減らす', en: 'Remove a point', zh: '减少一个点' },
  more: { ja: '点を1つ増やす', en: 'Add a point', zh: '增加一个点' },
  point: (lang: Lang, v: number) => ({ ja: `データの点 ${v}`, en: `Data point ${v}`, zh: `数据点 ${v}` })[lang],
  how: { ja: '点を横にドラッグすると値が変わります。', en: 'Drag a point sideways to change its value.', zh: '左右拖动点，可以改变它的值。' },
  presets: {
    start: { ja: 'はじめ（11個）', en: 'Start (11)', zh: '初始（11个）' },
    even: { ja: '偶数個（8個）', en: 'Even (8)', zh: '偶数个（8个）' },
    odd: { ja: '奇数個（9個）', en: 'Odd (9)', zh: '奇数个（9个）' },
    far: { ja: '1つだけ遠く', en: 'One far away', zh: '只有一个很远' },
    middle: { ja: '真ん中に集める', en: 'Bunch in the middle', zh: '集中到中间' },
  },
};

interface Pt { id: number; v: number }
const W = 360, PL = 20, PW = 320;
const X = (v: number) => PL + ((v - LO) / (HI - LO)) * PW;
// Points of equal value stack 13px a level; room for 3 levels is kept, so the axis does not jump when a dragged point lands
// on another's value.
const STACK = 13, STACK_ROWS = 3;

function Halves({ box }: { box: boolean }) {
  const lang = useLang();
  const make = (vs: readonly number[]) => vs.map((v, id) => ({ id, v }));
  const [pts, setPts] = useState<Pt[]>(() => make(START));
  const [added, setAdded] = useState<number[]>([]);
  const nextId = useRef(START.length);
  const values = pts.map(p => p.v);
  const q = quartiles(values);
  const sep = lang === 'ja' ? '：' : ': ';
  const comma = lang === 'en' ? ', ' : '、';

  const load = (vs: readonly number[]) => { setPts(make(vs)); setAdded([]); nextId.current = vs.length; };
  const add = () => {
    const id = nextId.current++;
    setPts(p => [...p, { id, v: freeSpot(p.map(x => x.v)) }]);
    setAdded(a => [...a, id]);
  };
  const remove = () => {
    const last = added.filter(id => pts.some(p => p.id === id)).at(-1);
    const target = last ?? pts.reduce((m, p) => (p.v > m.v || (p.v === m.v && p.id > m.id) ? p : m), pts[0]).id;
    setPts(p => p.filter(x => x.id !== target));
    setAdded(a => a.filter(id => id !== target));
  };
  const setValue = (id: number, v: number) => setPts(p => p.map(x => (x.id === id ? { ...x, v: Math.min(HI, Math.max(LO, Math.round(v))) } : x)));

  // Stack equal values: each point's level within its value, in id order.
  const level = new Map<number, number>();
  const seen = new Map<number, number>();
  for (const p of [...pts].sort((a, b) => a.id - b.id)) { const k = seen.get(p.v) ?? 0; level.set(p.id, k); seen.set(p.v, k + 1); }
  const tallest = Math.max(...seen.values());

  const labelTop = 14, top = 50;
  const axisY = top + Math.max(STACK_ROWS, tallest) * STACK + 10;
  const bracketY = axisY + 34;
  const boxY = bracketY + (box ? 34 : 0), boxH = 36;
  const H = box ? boxY + boxH + 30 : bracketY + 28;

  // Q labels: one label when all three meet, else each on its own line, stepped down when closer than 30px.
  const qs = [['Q1', q.q1], ['Q2', q.q2], ['Q3', q.q3]] as const;
  const allSame = q.q1 === q.q3;
  const rows: number[] = [];
  const lastOnRow: number[] = [];
  for (const [, v] of qs) {
    let r = 0;
    while (r < 2 && lastOnRow[r] !== undefined && X(v) - lastOnRow[r] < 50) r++;
    rows.push(r);
    lastOnRow[r] = X(v);
  }

  const pointY = (p: Pt) => axisY - 10 - (level.get(p.id) ?? 0) * STACK;
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: number; pointer: number } | null>(null);
  const toValue = (clientX: number) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return ((clientX - rect.left) * (W / rect.width) - PL) / PW * (HI - LO) + LO;
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    const grip = (event.target as Element).closest?.('[data-grip]');
    if (event.button || !grip) return;
    event.preventDefault();
    // The grips overlap: take the point nearest to the pointer, not the grip on top.
    const rect = svgRef.current!.getBoundingClientRect(), k = W / rect.width;
    const id = nearest(pts.map(p => ({ id: p.id, x: X(p.v), y: pointY(p) })), (event.clientX - rect.left) * k, (event.clientY - rect.top) * k, 30);
    drag.current = { id: id ?? Number(grip.getAttribute('data-grip')), pointer: event.pointerId };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (d && d.pointer === event.pointerId) setValue(d.id, toValue(event.clientX));
  };
  const end = () => { drag.current = null; };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const onKey = (p: Pt) => (event: KeyboardEvent) => {
    const d = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (!d) return;
    event.preventDefault();
    setValue(p.id, p.v + d);
  };

  // The box plot: four shaded parts, whiskers (left out where a quartile meets its end), the box and the median line.
  const boxPlot = () => {
    const mid = boxY + boxH / 2;
    if (q.min === q.max) return <line x1={X(q.min)} x2={X(q.min)} y1={boxY} y2={boxY + boxH} className={f.sText} strokeWidth={2} />;
    const parts = [[q.min, q.q1], [q.q1, q.q2], [q.q2, q.q3], [q.q3, q.max]] as const;
    const shades = ['var(--accent)', 'var(--success)', 'var(--accent)', 'var(--success)'];
    return <g>
      {parts.map(([a, b], i) => b > a && <rect key={i} x={X(a)} y={boxY - 4} width={X(b) - X(a)} height={boxH + 8} style={{ fill: shades[i], fillOpacity: 0.12 }} />)}
      {q.q1 > q.min && <line x1={X(q.min)} x2={X(q.q1)} y1={mid} y2={mid} className={f.sText} strokeWidth={1.8} />}
      {q.max > q.q3 && <line x1={X(q.q3)} x2={X(q.max)} y1={mid} y2={mid} className={f.sText} strokeWidth={1.8} />}
      <line x1={X(q.min)} x2={X(q.min)} y1={mid - 9} y2={mid + 9} className={f.sText} strokeWidth={1.8} />
      <line x1={X(q.max)} x2={X(q.max)} y1={mid - 9} y2={mid + 9} className={f.sText} strokeWidth={1.8} />
      {q.q3 > q.q1
        ? <rect x={X(q.q1)} y={boxY} width={X(q.q3) - X(q.q1)} height={boxH} style={{ fill: 'var(--bg)', fillOpacity: 0.5, stroke: 'var(--text)', strokeWidth: 1.8 }} />
        : <line x1={X(q.q1)} x2={X(q.q1)} y1={boxY} y2={boxY + boxH} className={f.sText} strokeWidth={2} />}
      <line x1={X(q.q2)} x2={X(q.q2)} y1={boxY} y2={boxY + boxH} className={f.sAccent} strokeWidth={2.5} />
      <text x={(X(q.min) + X(q.max)) / 2} y={boxY + boxH + 22} textAnchor="middle" className={f.tMuted}>{T.range[lang]} {num(q.max - q.min)}</text>
    </g>;
  };

  const chip = (v: number, i: number, gray = false) => <span key={i} style={{
    minWidth: 26, padding: '3px 0', textAlign: 'center', fontVariantNumeric: 'tabular-nums', borderRadius: 4,
    ...(gray ? { background: 'color-mix(in srgb, var(--muted) 30%, transparent)', color: 'var(--muted)' } : {}),
  }}>{v}</span>;
  const group = (vs: number[], color: string, name: string) => <span role="group" aria-label={name} style={{ display: 'inline-flex', flexWrap: 'wrap', border: `2px solid ${color}`, borderRadius: 6, padding: '1px 2px' }}>
    {vs.map((v, i) => chip(v, i))}
  </span>;
  const mi = q.sorted.length >> 1;

  const presetKeys = box ? (['start', 'far', 'even', 'middle'] as const) : (['start', 'even', 'odd', 'far'] as const);

  return (
    <DemoCard title={box ? T.boxTitle[lang] : T.title[lang]}>
      <div className={f.svgWrap}>
        <svg ref={svgRef} width="100%" viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: W }} role="group"
          aria-label={`Q1 = ${num(q.q1)}, Q2 = ${num(q.q2)}, Q3 = ${num(q.q3)}`}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
          {allSame
            ? <>
                <line x1={X(q.q2)} x2={X(q.q2)} y1={labelTop + 6} y2={axisY} className={`${f.sAccent} ${f.dash}`} />
                <text x={Math.min(Math.max(X(q.q2), 70), W - 70)} y={labelTop} textAnchor="middle" className={f.tAccent}>Q1 = Q2 = Q3 = {num(q.q2)}</text>
              </>
            : qs.map(([name, v], i) => <g key={name}>
                <line x1={X(v)} x2={X(v)} y1={labelTop + 6 + rows[i] * 16} y2={axisY} className={`${i === 1 ? f.sAccent : f.sOk} ${f.dash}`} />
                <text x={X(v)} y={labelTop + rows[i] * 16} textAnchor="middle" className={i === 1 ? f.tAccent : f.tOk} style={{ fontSize: 12 }}>{name} {num(v)}</text>
              </g>)}
          <line x1={X(LO) - 6} x2={X(HI) + 6} y1={axisY} y2={axisY} className={f.sText} strokeWidth={1.5} />
          {Array.from({ length: 11 }, (_, i) => i * 5).map(t => <g key={t}>
            <line x1={X(t)} x2={X(t)} y1={axisY - 4} y2={axisY + 4} className={f.sMuted} />
            <text x={X(t)} y={axisY + 18} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }}>{t}</text>
          </g>)}
          {q.q3 > q.q1
            ? <g>
                <path d={`M ${X(q.q1)} ${bracketY - 6} V ${bracketY} H ${X(q.q3)} V ${bracketY - 6}`} fill="none" className={f.sOk} strokeWidth={1.6} />
                <text x={Math.min(Math.max((X(q.q1) + X(q.q3)) / 2, 80), W - 80)} y={bracketY + 16} textAnchor="middle" className={f.tOk} style={{ fontSize: 12 }}>{T.iqr[lang]} {num(q.q3 - q.q1)}</text>
              </g>
            : <text x={Math.min(Math.max(X(q.q1), 80), W - 80)} y={bracketY + 10} textAnchor="middle" className={f.tOk} style={{ fontSize: 12 }}>{T.iqr[lang]} 0</text>}
          {box && boxPlot()}
          {pts.map(p => {
            const cy = pointY(p);
            return <g key={p.id}>
              <circle cx={X(p.v)} cy={cy} r={6} className={f.fAccent} style={{ stroke: 'var(--bg)', strokeWidth: 1 }} />
              <circle cx={X(p.v)} cy={cy} r={22} fill="transparent" data-grip={p.id} className={f.grip} style={{ cursor: 'ew-resize' }}
                tabIndex={0} role="slider" aria-label={T.point(lang, p.v)} aria-valuemin={LO} aria-valuemax={HI} aria-valuenow={p.v} aria-valuetext={String(p.v)} onKeyDown={onKey(p)} />
            </g>;
          })}
        </svg>
      </div>
      {box && <p className={f.readout}>{T.quarter[lang]}</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, justifyContent: 'center', alignItems: 'center' }} aria-label={`${T.lower[lang]}${comma}${T.upper[lang]}`}>
        {group(q.lower, 'var(--accent)', T.lower[lang])}
        {q.odd && chip(q.sorted[mi], -1, true)}
        {group(q.upper, 'var(--success)', T.upper[lang])}
      </div>
      <p className={f.readout} aria-live="polite">
        {q.odd && <span className={f.line}>{T.neither[lang]}</span>}
        <span className={f.big}>Q1 = {num(q.q1)}{comma}Q2 = {num(q.q2)}{comma}Q3 = {num(q.q3)}</span>
        <span className={f.line}>{T.iqr[lang]}{sep}{num(q.q3)} − {num(q.q1)} = {num(q.q3 - q.q1)}{box ? `${comma}${T.range[lang]}${sep}${num(q.max)} − ${num(q.min)} = ${num(q.max - q.min)}` : ''}</span>
      </p>
      <div className={f.row}>
        <span>{T.count[lang]} <b>{pts.length}</b></span>
        <button type="button" className={f.button} aria-label={T.less[lang]} disabled={pts.length <= MIN_COUNT} onClick={remove}>−</button>
        <button type="button" className={f.button} aria-label={T.more[lang]} disabled={pts.length >= MAX_COUNT} onClick={add}>{lang === 'ja' ? '＋' : '+'}</button>
      </div>
      <div className={f.row} role="group">
        {presetKeys.map(k => <button key={k} type="button" className={f.button} onClick={() => load(k === 'start' ? START : PRESETS[k])}>{T.presets[k][lang]}</button>)}
      </div>
      <p className={f.readout}>{T.how[lang]}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'halves': () => <Halves box={false} />,
  'halves:box': () => <Halves box />,
};
