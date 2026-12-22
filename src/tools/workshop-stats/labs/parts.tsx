import { useState } from 'react';
import { figureStyles as f } from '../../ai-ds/demos/shared';
import { Plot, type PlotScale } from '../../workshop/labs/parts';

// What the statistics labs share beyond the AI workshops' parts (../../workshop/labs/parts.tsx).

// Values as dots where they fall, piled up where they would cover each other, drawn in `over` of a Plot with 0 at the bottom.
export function StackedDots({ values, scale: { X, Y }, r = 6, className = f.fAccent, marked, markedClass = f.fText }: {
  values: readonly number[]; scale: PlotScale; r?: number; className?: string; marked?: (value: number, index: number) => boolean; markedClass?: string;
}) {
  const placed: { x: number; up: number }[] = [];
  return <>{values.map((v, i) => {
    let up = 0;
    while (placed.some(dot => dot.up === up && Math.abs(dot.x - X(v)) < 2 * r)) up++;
    placed.push({ x: X(v), up });
    return <circle key={i} cx={X(v)} cy={Y(0) - r - 2 - up * (2 * r + 2)} r={r} className={marked?.(v, i) ? markedClass : className} />;
  })}</>;
}

// A name written over lines stays readable: the card's background around its letters.
export const halo = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 5, strokeLinejoin: 'round' } as const;

// Bars over equal classes: `counts[i]` covers [from + i·width, from + (i + 1)·width).
export interface Mark { at: number; name: string; tone?: 'text' | 'accent' | 'ok' | 'error' }
export function Histogram({ label, from, width, counts, xTicks, yTicks = [], xLabel, yLabel, soft, marks = [], top, tick, ratio = 0.55 }: {
  label: string; from: number; width: number; counts: readonly number[]; xTicks: readonly number[]; yTicks?: readonly number[]; xLabel?: string; yLabel?: string;
  // Classes drawn faintly (outside what the text is about).
  soft?: (left: number, right: number) => boolean; marks?: readonly Mark[]; top?: number; tick?: (value: number) => string; ratio?: number;
}) {
  // Room above the bars for the marks' names, a line each.
  const height = (top ?? Math.max(1, ...counts)) * (marks.length > 0 ? 1.1 + 0.2 * marks.length : 1.06);
  const to = from + counts.length * width;
  const tones = { text: [f.sText, f.tText], accent: [f.sAccent, f.tAccent], ok: [f.sOk, f.tOk], error: [f.sError, f.tError] } as const;
  return <Plot label={label} x={[from, to]} y={[0, height]} xTicks={xTicks} yTicks={yTicks} xLabel={xLabel} yLabel={yLabel} ratio={ratio} tick={tick}
    over={({ X, Y, w }) => <>{marks.map((mark, i) => {
      const x = X(mark.at);
      return <line key={mark.name} x1={x} x2={x} y1={Y(0)} y2={Y(height) + 4 + 17 * i} className={tones[mark.tone ?? 'text'][0]} strokeWidth={2.5} />;
    })}{marks.map((mark, i) => {
      const x = X(mark.at), right = x > w * 0.6;
      return <text key={mark.name} x={x + (right ? -6 : 6)} y={Y(height) + 14 + 17 * i} textAnchor={right ? 'end' : 'start'} className={tones[mark.tone ?? 'text'][1]} style={halo}>{mark.name}</text>;
    })}</>}>
    {({ X, Y }) => <>{counts.map((count, i) => {
      const left = from + i * width;
      return <rect key={i} x={X(left) + 0.75} width={Math.max(1, X(left + width) - X(left) - 1.5)} y={Y(count)} height={Math.max(0, Y(0) - Y(count))}
        className={f.fAccent} opacity={soft?.(left, left + width) ? 0.3 : 0.85} />;
    })}</>}
  </Plot>;
}

// Values counted into `size` classes of `width` from `from`; those outside fall in the first or last.
export function count(values: readonly number[], from: number, width: number, size: number) {
  const counts = Array.from({ length: size }, () => 0);
  for (const v of values) counts[Math.min(size - 1, Math.max(0, Math.floor((v - from) / width + 1e-9)))]++;
  return counts;
}

const field = { boxSizing: 'border-box', padding: '.6rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text)', font: 'inherit', fontSize: 16 } as const;

// Numbers typed or pasted, separated by anything that is not part of a number (so a comma always separates: "1,200" is two
// numbers, which the fields say); full-width digits are read too.
export function readNumbers(text: string): number[] {
  return (text.normalize('NFKC').replace(/[−‐–―]/g, '-').match(/(?<![\d.])-?\d+(\.\d+)?/g) ?? []).map(Number).slice(0, 200);
}
export function NumbersField({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  return <label style={{ display: 'grid', gap: '.3rem', fontSize: '.9rem' }}>{label}
    <textarea value={value} rows={2} onChange={event => onChange(event.target.value)} style={{ ...field, width: '100%', resize: 'vertical' }} />
  </label>;
}

// A whole number from `min` to `max`. What is typed stays as typed; `onChange` gets the last value that can be used.
export function WholeField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? String(value);
  const typed = Number(shown.normalize('NFKC').replace(/[,\s]/g, ''));
  const ok = shown.trim() !== '' && Number.isInteger(typed) && typed >= min && typed <= max;
  return <label style={{ display: 'grid', gap: '.3rem', fontSize: '.9rem' }}>{label}
    <input type="text" inputMode="numeric" value={shown} aria-invalid={!ok || undefined} style={{ ...field, width: '100%' }}
      onChange={event => {
        setText(event.target.value);
        const next = Number(event.target.value.normalize('NFKC').replace(/[,\s]/g, ''));
        if (event.target.value.trim() !== '' && Number.isInteger(next) && next >= min && next <= max) onChange(next);
      }} onBlur={() => setText(null)} />
  </label>;
}
