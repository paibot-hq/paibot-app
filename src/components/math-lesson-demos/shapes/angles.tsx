import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { PRESETS, START, STEP, between, direction, dragMark, inner, markAt, reading, tipsMerge } from './angles-math';

// shapes/angles's demo. protractor (step 1): a half-circle protractor with two rows of marks (outer from the left, inner
// from the right) and two sides from its centre; drag a side's knob (5° steps) and read both rows. The angle between the
// sides is the difference of their marks in one row.

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: '分度器の2列の目もりで角を読む',
    side: (i: number, o: number) => `${i}本目の辺：外側 ${o}°（内側 ${inner(o)}°）`,
    diff: (big: number, small: number, a: number) => `2本の辺がつくる角：${big}° − ${small}° ＝ ${a}°（同じ列の大きいほうから小さいほうをひく）`,
    zero: (a: number) => `0° の線に重ねたので、2本目の目もりがそのまま角の大きさ（${a}°）`,
    same: '2本の辺が重なっています（角は 0°）',
    straight: '一直線です（180°）',
    toZero: '1本目を 0° の線に重ねる',
    pair: (a: number, b: number) => `${a}° と ${b}°`,
    hint: '丸いつまみをドラッグすると、辺が動きます。',
    knob: (i: number) => `${i}本目の辺`,
    fig: (a: number, b: number) => `分度器と2本の辺。1本目は外側の目もり ${a}°、2本目は ${b}° を指しています。`,
  },
  en: {
    title: 'Read an angle with the 2 rows of a protractor',
    side: (i: number, o: number) => `Side ${i}: outer ${o}° (inner ${inner(o)}°)`,
    diff: (big: number, small: number, a: number) => `Angle between the sides: ${big}° − ${small}° = ${a}° (in the same row, the larger minus the smaller)`,
    zero: (a: number) => `Side 1 is on the 0° line, so side 2's mark is the angle itself (${a}°)`,
    same: 'The 2 sides are on top of each other (the angle is 0°)',
    straight: 'They make a straight line (180°)',
    toZero: 'Put side 1 on the 0° line',
    pair: (a: number, b: number) => `${a}° and ${b}°`,
    hint: 'Drag a round knob to move a side.',
    knob: (i: number) => `Side ${i}`,
    fig: (a: number, b: number) => `A protractor and 2 sides. Side 1 points to ${a}° on the outer row, side 2 to ${b}°.`,
  },
  zh: {
    title: '用量角器的两圈刻度读角',
    side: (i: number, o: number) => `第 ${i} 条边指着外圈 ${o}°（内圈 ${inner(o)}°）`,
    diff: (big: number, small: number, a: number) => `两条边组成的角 = ${big}° − ${small}° = ${a}°（在同一圈里，用大的减小的）`,
    zero: (a: number) => `第 1 条边和 0° 刻度线重合，所以第 2 条边的刻度就是角的大小（${a}°）`,
    same: '两条边重合了（角是 0°）',
    straight: '成了一条直线（180°）',
    toZero: '把第 1 条边对准 0° 刻度线',
    pair: (a: number, b: number) => `${a}° 和 ${b}°`,
    hint: '拖动圆形的把手，边就会移动。',
    knob: (i: number) => `第 ${i} 条边`,
    fig: (a: number, b: number) => `量角器和两条边。第 1 条边指着外圈的 ${a}°，第 2 条边指着 ${b}°。`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const W = 320, H = 186, CX = 160, CY = 156, R = 120;
const COLOURS = ['var(--accent)', 'var(--success)'];
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const rad = (d: number) => (d * Math.PI) / 180;
// A point at `r` px from the centre in the direction of outer mark o.
const at = (o: number, r: number) => [CX + r * Math.cos(rad(direction(o))), CY - r * Math.sin(rad(direction(o)))] as const;
// Where a side's tip label goes (the text's middle and baseline): 138px out, or, for a side within 12° of the straight edge
// (where the text would run into the knob or out of the frame), under the edge below the knob, kept inside the frame.
const tipAt = (o: number, chars: number) => {
  const half = chars * 4.2 + 2;
  if (o > 12 && o < 168) { const [x, y] = at(o, 138); return [Math.min(W - half, Math.max(half, x)), y + 4] as const; }
  return [Math.min(W - half, Math.max(half, at(o, R)[0])), CY + 26] as const;
};

function Protractor() {
  const lang = useLang(), t = T[lang];
  const [sides, setSides] = useState<[number, number]>([START[0], START[1]]);
  const [a, b] = sides;
  const set = (i: number, o: number) => setSides(s => (i === 0 ? [o, s[1]] : [s[0], o]));

  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ i: number; id: number; start: number; grab: number } | null>(null);
  // The outer mark under the pointer.
  const markUnder = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) * W) / (rect.width || W), sy = ((event.clientY - rect.top) * H) / (rect.height || H);
    return markAt(sx - CX, CY - sy);
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    const grip = (event.target as Element).closest?.('[data-k]');
    if (!grip || event.button) return;
    event.preventDefault();
    const i = Number(grip.getAttribute('data-k'));
    drag.current = { i, id: event.pointerId, start: sides[i], grab: markUnder(event) };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    set(d.i, dragMark(d.start, d.grab, markUnder(event)));
  };
  const onPointerEnd = () => { drag.current = null; };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-k]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  // Arrow keys move a side one step along the outer row (right/up: larger marks).
  const onKey = (i: number) => (event: KeyboardEvent) => {
    const d = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? STEP : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -STEP : 0;
    if (!d) return;
    event.preventDefault();
    set(i, Math.min(180, Math.max(0, sides[i] + d)));
  };

  const r = reading(a, b);
  const third = r.kind === 'same' ? t.same : r.kind === 'straight' ? t.straight : r.kind === 'zero' ? t.zero(r.angle) : t.diff(r.big, r.small, r.angle);
  // The arc between the sides (radius 40) and the angle's size on its bisector, 56px out.
  const lo = Math.min(direction(a), direction(b)), hi = Math.max(direction(a), direction(b)), mid = (lo + hi) / 2;
  const arc = `M${CX + 40 * Math.cos(rad(lo))},${CY - 40 * Math.sin(rad(lo))} A40,40 0 0 0 ${CX + 40 * Math.cos(rad(hi))},${CY - 40 * Math.sin(rad(hi))}`;
  const merged = tipsMerge(a, b);

  const ticks = [];
  for (let o = 0; o <= 180; o++) {
    const len = o % 10 === 0 ? 12 : o % 5 === 0 ? 8 : 4.5;
    const [x1, y1] = at(o, R), [x2, y2] = at(o, R - len);
    ticks.push(<line key={o} x1={x1} y1={y1} x2={x2} y2={y2} className={f.sMuted} strokeWidth={o % 10 === 0 ? 1.2 : 0.8} />);
  }

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg ref={svgRef} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.fig(a, b)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd}>
          <g aria-hidden="true">
          <path d={`M${CX - R},${CY} A${R},${R} 0 0 1 ${CX + R},${CY} Z`} style={{ fill: 'var(--accent)', fillOpacity: 0.06, stroke: 'var(--muted)', strokeWidth: 1.5 }} />
          {ticks}
          {Array.from({ length: 19 }, (_, i) => i * 10).map(o => {
            const [x1, y1] = at(o, 100), [x2, y2] = at(o, 82);
            return <g key={o}>
              <text x={x1} y={y1 + (o % 180 ? 3 : -3)} textAnchor="middle" className={f.tText} style={{ fontSize: 9 }}>{o}</text>
              <text x={x2} y={y2 + (o % 180 ? 3 : -3)} textAnchor="middle" className={f.tMuted} style={{ fontSize: 8.5 }}>{inner(o)}</text>
            </g>;
          })}
          <circle cx={CX} cy={CY} r={3} className={f.fText} />
          {r.kind !== 'same' && <>
            <path d={arc} className={f.sText} strokeWidth={2} />
            <text x={CX + 56 * Math.cos(rad(mid))} y={CY - 56 * Math.sin(rad(mid)) + 4} textAnchor="middle" className={f.tText} style={{ ...halo, fontWeight: 700 }}>{between(a, b)}°</text>
          </>}
          {sides.map((o, i) => {
            const [x, y] = at(o, R);
            return <line key={i} x1={CX} y1={CY} x2={x} y2={y} style={{ stroke: COLOURS[i], strokeWidth: 3, strokeLinecap: 'round' }} />;
          })}
          {merged
            ? (() => { const text = a === b ? `${a}°` : t.pair(a, b), [x, y] = tipAt((a + b) / 2, text.length); return <text x={x} y={y} textAnchor="middle" className={f.tText} style={{ ...halo, fontWeight: 700 }}>{text}</text>; })()
            : sides.map((o, i) => { const [x, y] = tipAt(o, `${o}°`.length); return <text key={i} x={x} y={y} textAnchor="middle" style={{ ...halo, fill: COLOURS[i], fontSize: 13, fontWeight: 700 }}>{o}°</text>; })}
          </g>
          {sides.map((o, i) => {
            const [x, y] = at(o, R);
            return <g key={i}>
              <circle cx={x} cy={y} r={8} aria-hidden="true" style={{ fill: 'var(--surface-strong)', stroke: COLOURS[i], strokeWidth: 3 }} />
              <circle cx={x} cy={y} r={22} fill="transparent" data-k={i} className={f.grip} tabIndex={0} role="slider"
                aria-label={t.knob(i + 1)} aria-valuemin={0} aria-valuemax={180} aria-valuenow={o} aria-valuetext={`${o}°`} onKeyDown={onKey(i)} />
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line} style={{ color: COLOURS[0] }}><b style={{ color: 'inherit' }}>{t.side(1, a)}</b></span>
        <span className={f.line} style={{ color: COLOURS[1] }}><b style={{ color: 'inherit' }}>{t.side(2, b)}</b></span>
        <span className={f.big}>{third}</span>
      </p>
      <p className={f.readout}>{t.hint}</p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={a === 0} onClick={() => set(0, 0)}>{t.toZero}</button>
        {PRESETS.map(([p, q]) => <button key={`${p}-${q}`} type="button" className={f.button} aria-pressed={a === p && b === q}
          onClick={() => setSides([p, q])}>{t.pair(p, q)}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'protractor': () => <Protractor />,
};
