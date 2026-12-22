import { useId, type ReactNode } from 'react';
import { figureStyles as f, useElementWidth } from '../../ai-ds/demos/shared';

// What the workshops' labs share: a chart frame, a row of buttons to pick one of a few things, a small table and a bar.

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export interface PlotScale { X: (x: number) => number; Y: (y: number) => number; w: number; h: number }

// A chart frame as wide as the column: ticks, axis labels (x under the right end, y above the axis) and the marks, drawn by
// `children` from the scales. Lines are cut at the frame, `over` is not (points, labels). `ratio` is the height by the width,
// `square` gives both axes the same scale (a picture of directions).
export function Plot({ label, x, y, xTicks = [], yTicks = [], xLabel, yLabel, ratio = 0.62, maxHeight = 340, square = false, children, over, tick = String }: {
  label: string; x: readonly [number, number]; y: readonly [number, number]; xTicks?: readonly number[]; yTicks?: readonly number[];
  xLabel?: string; yLabel?: string; ratio?: number; maxHeight?: number; square?: boolean;
  children?: (scale: PlotScale) => ReactNode; over?: (scale: PlotScale) => ReactNode; tick?: (value: number) => string;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const clip = `plot-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const g = { l: yTicks.length > 0 ? 40 : 12, r: 14, t: yLabel ? 26 : 12, b: xLabel ? 40 : xTicks.length > 0 ? 24 : 12 };
  let w = Math.max(280, width);
  let h = Math.round(Math.min(maxHeight, w * ratio));
  if (square) {
    const unit = Math.min((w - g.l - g.r) / (x[1] - x[0]), (maxHeight - g.t - g.b) / (y[1] - y[0]));
    w = Math.round(unit * (x[1] - x[0]) + g.l + g.r);
    h = Math.round(unit * (y[1] - y[0]) + g.t + g.b);
  }
  const X = (v: number) => g.l + (v - x[0]) / (x[1] - x[0]) * (w - g.l - g.r);
  const Y = (v: number) => h - g.b - (v - y[0]) / (y[1] - y[0]) * (h - g.t - g.b);
  const scale = { X, Y, w, h };
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      <defs><clipPath id={clip}><rect x={g.l} y={g.t} width={w - g.l - g.r} height={h - g.t - g.b} /></clipPath></defs>
      {yTicks.map(v => <g key={v}>
        <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
        <text x={g.l - 6} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{tick(v)}</text>
      </g>)}
      {xTicks.map(v => <text key={v} x={X(v)} y={h - g.b + 16} textAnchor="middle" className={f.tMuted}>{tick(v)}</text>)}
      {xLabel && <text x={w - g.r} y={h - 5} textAnchor="end" className={f.tMuted}>{xLabel}</text>}
      {yLabel && <text x={2} y={13} className={f.tMuted}>{yLabel}</text>}
      <g clipPath={`url(#${clip})`}>{children?.(scale)}</g>
      {over?.(scale)}
    </svg>
  </div>;
}

// A curve y = fn(x) as an SVG path over [from, to].
export function curve(fn: (x: number) => number, from: number, to: number, { X, Y }: PlotScale, points = 120) {
  return Array.from({ length: points + 1 }, (_, i) => {
    const x = from + (to - from) * i / points;
    return `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(fn(x)).toFixed(1)}`;
  }).join('');
}
export const polyline = (points: readonly (readonly [number, number])[], { X, Y }: PlotScale) =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('');

// An arrow from (x1, y1) to (x2, y2) in pixels, its head drawn as a path (no marker ids).
export function Arrow({ x1, y1, x2, y2, tone = 'accent', width = 2.5 }: { x1: number; y1: number; x2: number; y2: number; tone?: 'accent' | 'ok' | 'error' | 'muted' | 'text'; width?: number }) {
  const stroke = { accent: f.sAccent, ok: f.sOk, error: f.sError, muted: f.sMuted, text: f.sText }[tone];
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 1) return null;
  const angle = Math.atan2(y2 - y1, x2 - x1), head = Math.min(10, length * 0.6);
  const side = (turn: number) => `${(x2 - head * Math.cos(angle + turn)).toFixed(1)} ${(y2 - head * Math.sin(angle + turn)).toFixed(1)}`;
  return <g className={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
    <line x1={x1} y1={y1} x2={x2} y2={y2} />
    <path d={`M${side(0.45)}L${x2.toFixed(1)} ${y2.toFixed(1)}L${side(-0.45)}`} />
  </g>;
}

export function Choices<T>({ label, options, isPicked, onPick }: {
  label: string; options: readonly (readonly [string, T])[]; isPicked?: (value: T) => boolean; onPick: (value: T) => void;
}) {
  return <div className={f.row} role="group" aria-label={label}>
    {options.map(([name, value]) => <button key={name} type="button" className={f.button} aria-pressed={isPicked?.(value)} onClick={() => onPick(value)}>{name}</button>)}
  </div>;
}

// The first column reads from the left, the rest are numbers.
export function DataTable({ head, rows, marked }: { head: readonly string[]; rows: readonly (readonly (string | number)[])[]; marked?: number }) {
  const align = (at: number) => ({ textAlign: at === 0 ? 'left' as const : 'right' as const, padding: '.3rem .25rem' });
  return <div style={{ overflowX: 'auto' }}>
    <table style={{ width: '100%', borderCollapse: 'collapse', fontVariantNumeric: 'tabular-nums', fontSize: '.92rem' }}>
      <thead><tr>{head.map((name, at) => <th key={at} scope="col" style={align(at)}>{name}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i} style={{ borderTop: '1px solid var(--line)', background: i === marked ? 'color-mix(in srgb, var(--accent) 12%, transparent)' : undefined }}>
        {row.map((cell, at) => <td key={at} style={align(at)}>{cell}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

// A labelled bar, `share` of the full width (0 to 1), its value at the right. Bars in a column with long labels take the same
// `labelWidth`, so that they start together.
export function Bar({ label, share, value, tone = 'accent', strong = false, labelWidth = 'minmax(4.5em, max-content)' }: { label: ReactNode; share: number; value: string; labelWidth?: string; tone?: 'accent' | 'success' | 'error' | 'muted'; strong?: boolean }) {
  return <div style={{ display: 'grid', gridTemplateColumns: `${labelWidth} 1fr 3.8em`, alignItems: 'center', gap: '.5rem', fontSize: '.92rem', fontWeight: strong ? 700 : 400 }}>
    <span>{label}</span>
    <span aria-hidden="true" style={{ height: 14, borderRadius: 7, background: 'var(--line)', overflow: 'hidden' }}>
      <span style={{ display: 'block', height: '100%', width: `${clamp(100 * share, 0, 100)}%`, background: `var(--${tone})` }} />
    </span>
    <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{value}</span>
  </div>;
}
