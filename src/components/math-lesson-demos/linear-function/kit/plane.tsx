import { createContext, useContext, useEffect, useId, useRef, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../../tools/ai-ds/demos/shared';
import colors from './colors.module.css';
import { dec } from './format';
import { placeLabel, strWidth } from './layout';

// The parts the G3 math lesson demos (../../<unit>/<item>.tsx) share, drawn as the approved ai-ds lesson demos are (their
// figure classes and helpers in src/tools/ai-ds/demos/shared.tsx): a card with the badge in the page's language, a
// coordinate plane fitted to the column, grips dragged on it, a horizontal scrub, a −/＋ stepper and a row of buttons.
// It sits in a folder of its own so that the demo loader (../../index.tsx, `./*/*.tsx`) does not take it for a demo.

export type Loc = 'ja' | 'en' | 'zh';
export interface T3 { ja: string; en: string; zh: string }
export function useLoc(): Loc {
  const locale = useLocale();
  return locale === 'en' || locale === 'zh' ? locale : 'ja';
}

// Figure colours by role. The theme has a blue (accent), a red (error) and a green (success); orange and purple are the
// card's own variables (./colors.module.css), which follow the theme. `bg` is the card's colour (an opaque surface), for
// halos and hollow dots.
export const C = {
  blue: 'var(--accent)',
  red: 'var(--error)',
  green: 'var(--success)',
  orange: 'var(--g3-orange)',
  purple: 'var(--g3-purple)',
  text: 'var(--text)',
  muted: 'var(--muted)',
  line: 'var(--line)',
  bg: 'var(--surface-strong)',
} as const;

// The shared card (its badge in the page's language), with the figure colours' variables set on what it holds.
export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <DemoCard title={title}>
      <div className={colors.vars} style={{ display: 'contents' }}>{children}</div>
    </DemoCard>
  );
}

// A plane: the math window `view` drawn `w` px wide (and `h` high, or to the same scale as x when `equal`), with `below` px
// left free under the window (a strip for controls; part of `h`).
export interface Frame {
  w: number; h: number; x0: number; x1: number; y0: number; y1: number; pad: number; below: number;
  X: (x: number) => number; Y: (y: number) => number; // math → svg
  fx: (px: number) => number; fy: (py: number) => number; // svg → math
  sx: number; sy: number; // px per unit
}
export function frame(view: { x: readonly [number, number]; y: readonly [number, number] }, w: number, opts: { h?: number; equal?: boolean; pad?: number; maxH?: number; below?: number } = {}): Frame {
  const pad = opts.pad ?? 6, below = opts.below ?? 0;
  const [x0, x1] = view.x, [y0, y1] = view.y;
  const sx = (w - 2 * pad) / (x1 - x0);
  let h = opts.h ?? (opts.equal === false ? Math.round(w * 0.75) : Math.round(sx * (y1 - y0) + 2 * pad + below));
  if (opts.maxH && h > opts.maxH) h = opts.maxH;
  const sy = (h - 2 * pad - below) / (y1 - y0), bottom = h - pad - below;
  return {
    w, h, x0, x1, y0, y1, pad, below, sx, sy,
    X: x => pad + (x - x0) * sx, Y: y => bottom - (y - y0) * sy,
    fx: px => x0 + (px - pad) / sx, fy: py => y0 + (bottom - py) / sy,
  };
}

const ClipContext = createContext<string | undefined>(undefined);
// The plane's size, so that a Label can keep inside it.
const BoxContext = createContext<{ w: number; h: number } | undefined>(undefined);
// Children drawn inside the plane's window only (a line or curve "cut by the frame").
export function Clipped({ children }: { children: ReactNode }) {
  const clip = useContext(ClipContext);
  return <g clipPath={clip}>{children}</g>;
}

export interface GridOptions {
  step?: number; // a grid line every `step` units (default 1)
  label?: number; // a number every `label` units on the axes (default: every 2 steps when crowded); 0 for none
  xLabel?: (x: number) => string | null; // the text under an x tick (default: the number)
  xTicks?: number[]; // the x of the grid lines and labels, in place of `step`
  yStep?: number; yLabel?: number;
  axisNames?: [string, string];
}

// The plane's svg: a grid, the axes with their numbers, a clip for the window, and the children over them.
export function Plane({ fr, label, svgRef, grid = {}, handlers, children }: {
  fr: Frame; label: string; svgRef?: RefObject<SVGSVGElement | null>; grid?: GridOptions | false;
  handlers?: ReturnType<typeof useDrag>; children: ReactNode;
}) {
  const id = `clip${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { w, h, x0, x1, y0, y1, X, Y, pad } = fr;
  const lines: ReactNode[] = [];
  if (grid) {
    const step = grid.step ?? 1, yStep = grid.yStep ?? step;
    const autoLabel = (s: number, px: number) => (px * s < 22 ? Math.ceil(22 / (px * s)) * s : s);
    const lx = grid.label ?? autoLabel(step, fr.sx), ly = grid.yLabel ?? grid.label ?? autoLabel(yStep, fr.sy);
    const ax = Math.min(Math.max(0, y0), y1), ay = Math.min(Math.max(0, x0), x1); // where the axes are drawn
    const xs = grid.xTicks ?? range(Math.ceil(x0 / step - 1e-9), Math.floor(x1 / step + 1e-9)).map(k => k * step);
    for (const x of xs) {
      lines.push(<line key={`gx${x}`} x1={X(x)} x2={X(x)} y1={Y(y1)} y2={Y(y0)} className={f.sLine} />);
      const text = grid.xLabel ? grid.xLabel(x) : lx && Math.abs(x / lx - Math.round(x / lx)) < 1e-9 && Math.abs(x) > 1e-9 ? dec(x, 3) : null;
      if (text) {
        // Centred under the tick, or held inside the frame at either end.
        const ty = Math.min(Y(ax) + 14, h - 3), half = textWidth(text, 11) / 2;
        const tx = Math.min(w - 2 - half, Math.max(2 + half, X(x)));
        lines.push(<text key={`tx${x}`} x={tx} y={ty} textAnchor="middle" className={f.tMuted} style={TICK}>{text}</text>);
      }
    }
    for (let k = Math.ceil(y0 / yStep - 1e-9); k <= Math.floor(y1 / yStep + 1e-9); k++) {
      const y = k * yStep;
      lines.push(<line key={`gy${y}`} x1={X(x0)} x2={X(x1)} y1={Y(y)} y2={Y(y)} className={f.sLine} />);
      if (ly && Math.abs(y / ly - Math.round(y / ly)) < 1e-9 && Math.abs(y) > 1e-9) {
        const left = X(ay) - 4 > 14;
        lines.push(<text key={`ty${y}`} x={left ? X(ay) - 4 : X(ay) + 4} y={Y(y) + 4} textAnchor={left ? 'end' : 'start'} className={f.tMuted} style={TICK}>{dec(y, 3)}</text>);
      }
    }
    lines.push(<line key="ax" x1={X(x0)} x2={X(x1)} y1={Y(ax)} y2={Y(ax)} className={f.sMuted} strokeWidth={1.2} />);
    lines.push(<line key="ay" x1={X(ay)} x2={X(ay)} y1={Y(y0)} y2={Y(y1)} className={f.sMuted} strokeWidth={1.2} />);
    if (grid.axisNames) {
      lines.push(<text key="nx" x={X(x1) - 2} y={Y(ax) - 5} textAnchor="end" className={f.tMuted}>{grid.axisNames[0]}</text>);
      lines.push(<text key="ny" x={X(ay) + 5} y={Y(y1) + 12} className={f.tMuted}>{grid.axisNames[1]}</text>);
    }
  }
  // A plane that holds grips is a group (role="img" would hide them from assistive technology); otherwise an image.
  return (
    <svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role={handlers ? 'group' : 'img'} aria-label={label} {...handlers}>
      <defs><clipPath id={id}><rect x={pad} y={pad} width={w - 2 * pad} height={h - 2 * pad - fr.below} /></clipPath></defs>
      {lines}
      <BoxContext.Provider value={{ w, h }}>
        <ClipContext.Provider value={`url(#${id})`}>{children}</ClipContext.Provider>
      </BoxContext.Provider>
    </svg>
  );
}

// The axes' numbers: small, with a halo in the card's colour so that a curve passing under them does not hide them.
const TICK = { fontSize: 11, paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 3, strokeLinejoin: 'round' } as const;

export const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);

// Dragging on a plane. A press on an element with `data-grip` (a Grip) drags that grip, or the grip whose centre is nearest
// when several overlap there: `onGrip(key, x, y)` gets the point under the finger, in math units, less where on the grip
// it was pressed. Elsewhere, a move of 6px that is mostly
// sideways starts a scrub (`onScrub(dx px since the press, phase)`); a tap alone does nothing, and a vertical move is left
// to the page. `at` is where the scrub was pressed, in math units.
export function useDrag(svgRef: RefObject<SVGSVGElement | null>, fr: Frame, { onGrip, onScrub, onEnd }: {
  onGrip?: (key: string, x: number, y: number) => void;
  onScrub?: (dx: number, phase: 'start' | 'move', at: [number, number]) => void;
  onEnd?: () => void;
}) {
  const latest = useRef({ fr, onGrip, onScrub, onEnd });
  latest.current = { fr, onGrip, onScrub, onEnd };
  const drag = useRef<{ mode: 'grip' | 'maybe' | 'scrub'; key: string; id: number; x: number; y: number; ox: number; oy: number; at: [number, number] } | null>(null);
  const svgPoint = (event: ReactPointerEvent) => {
    const svg = svgRef.current!, rect = svg.getBoundingClientRect(), { w, h } = latest.current.fr;
    return [(event.clientX - rect.left) * (w / (rect.width || w)), (event.clientY - rect.top) * (h / (rect.height || h))];
  };
  // iOS starts scrolling on touchstart unless it is stopped there (only on a grip).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, [svgRef]);
  return {
    onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
      if (event.button) return;
      const [px, py] = svgPoint(event);
      let grip = (event.target as Element).closest?.('[data-grip]');
      if (grip) {
        let best = Infinity;
        for (const g of Array.from(event.currentTarget.querySelectorAll('[data-grip]'))) {
          const d = Math.hypot(Number(g.getAttribute('cx')) - px, Number(g.getAttribute('cy')) - py);
          if (d <= Number(g.getAttribute('r') ?? 22) && d < best) { best = d; grip = g; }
        }
      }
      if (grip && latest.current.onGrip) {
        event.preventDefault();
        const cx = Number(grip.getAttribute('cx') ?? px), cy = Number(grip.getAttribute('cy') ?? py);
        drag.current = { mode: 'grip', key: grip.getAttribute('data-grip')!, id: event.pointerId, x: event.clientX, y: event.clientY, ox: px - cx, oy: py - cy, at: [0, 0] };
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
      } else if (latest.current.onScrub) {
        const { fr: now } = latest.current;
        drag.current = { mode: 'maybe', key: '', id: event.pointerId, x: event.clientX, y: event.clientY, ox: 0, oy: 0, at: [now.fx(px), now.fy(py)] };
      }
    },
    onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
      const d = drag.current;
      if (!d || event.pointerId !== d.id) return;
      const { fr: now, onGrip: grip, onScrub: scrub } = latest.current;
      if (d.mode === 'grip') {
        const [px, py] = svgPoint(event);
        grip?.(d.key, now.fx(px - d.ox), now.fy(py - d.oy));
        return;
      }
      const dx = event.clientX - d.x, dy = event.clientY - d.y;
      if (d.mode === 'maybe') {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag.current = null; return; }
        if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return;
        d.mode = 'scrub';
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
        scrub?.(0, 'start', d.at);
      }
      scrub?.(dx * (now.w / (svgRef.current?.getBoundingClientRect().width || now.w)), 'move', d.at);
    },
    onPointerUp(event: ReactPointerEvent<SVGSVGElement>) {
      if (drag.current?.id !== event.pointerId) return;
      const was = drag.current.mode;
      drag.current = null;
      if (was !== 'maybe') latest.current.onEnd?.();
    },
    // The drag ends however the pointer goes: up, cancelled, its capture lost, or (before a scrub has begun) out of the
    // figure.
    onPointerCancel() { if (drag.current) { drag.current = null; latest.current.onEnd?.(); } },
    onLostPointerCapture(event: ReactPointerEvent<SVGSVGElement>) {
      if (drag.current?.id !== event.pointerId) return;
      drag.current = null;
      latest.current.onEnd?.();
    },
    onPointerLeave(event: ReactPointerEvent<SVGSVGElement>) {
      if (drag.current?.id === event.pointerId && drag.current.mode === 'maybe') drag.current = null;
    },
  };
}

// A grip: a transparent circle (44px across by default) at svg (cx, cy) that a finger can take, and that the keyboard can
// move with the arrow keys (`onNudge(dx, dy)` in steps: right and up are +1). It is a slider to assistive technology:
// `value` is its number (for a point, its x), the range of that number and the words for it. A grip that moves along one
// axis only (`axis`) leaves the other arrow keys to the page.
export interface GripValue { now: number; min: number; max: number; text: string }
export function Grip({ id, cx, cy, r = 22, label, onNudge, value, axis }: {
  id: string; cx: number; cy: number; r?: number; label: string; onNudge?: (dx: number, dy: number) => void;
  value: GripValue; axis?: 'x' | 'y';
}) {
  const onKeyDown = (event: KeyboardEvent<SVGCircleElement>) => {
    const step: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const s = step[event.key];
    if (!s || !onNudge) return;
    if ((axis === 'x' && s[1]) || (axis === 'y' && s[0])) return;
    event.preventDefault();
    onNudge(s[0], s[1]);
  };
  return <circle data-grip={id} cx={cx} cy={cy} r={r} fill="transparent" className={f.grip} tabIndex={onNudge ? 0 : undefined}
    role="slider" aria-label={label} aria-valuenow={value.now} aria-valuemin={value.min} aria-valuemax={value.max} aria-valuetext={value.text}
    aria-orientation={axis === 'y' ? 'vertical' : axis === 'x' ? 'horizontal' : undefined}
    onKeyDown={onKeyDown} style={{ outlineOffset: -4 }} />;
}

// An arrow from (x1, y1) to (x2, y2) in svg px; its shaft stops where the head begins. Nothing when shorter than a pixel.
export function Arrow({ x1, y1, x2, y2, color, width = 2.5, dash, head = 11, opacity }: {
  x1: number; y1: number; x2: number; y2: number; color: string; width?: number; dash?: boolean; head?: number; opacity?: number;
}) {
  const dx = x2 - x1, dy = y2 - y1, length = Math.hypot(dx, dy);
  if (length < 1) return null;
  const ux = dx / length, uy = dy / length, hl = Math.min(head, length * 0.45), hw = hl * 0.5;
  const bx = x2 - ux * hl, by = y2 - uy * hl;
  return <g opacity={opacity}>
    <line x1={x1} y1={y1} x2={bx} y2={by} style={{ stroke: color }} strokeWidth={width} strokeLinecap="round" strokeDasharray={dash ? '5 4' : undefined} />
    <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} style={{ fill: color }} />
  </g>;
}

// The path of y = fn(x) over [a, b] in svg px; a break wherever fn is not finite or jumps off the window (a pole). Values
// far outside the window are held just outside it, so that the plane's clip cuts them cleanly.
export function curve(fr: Frame, fn: (x: number) => number, a = fr.x0, b = fr.x1, n = 240): string {
  const span = fr.y1 - fr.y0, lo = fr.y0 - span, hi = fr.y1 + span;
  let d = '', pen = false, prev = NaN;
  for (let i = 0; i <= n; i++) {
    const x = a + (b - a) * i / n, y = fn(x);
    if (!Number.isFinite(y) || (Number.isFinite(prev) && Math.abs(y - prev) > 3 * span && Math.sign(y) !== Math.sign(prev))) { pen = false; prev = y; if (!Number.isFinite(y)) continue; }
    const yy = Math.min(hi, Math.max(lo, y));
    d += `${pen ? 'L' : 'M'}${fr.X(x).toFixed(1)},${fr.Y(yy).toFixed(1)}`;
    pen = true; prev = y;
  }
  return d;
}

// The line y = m x + n across the window, in svg px (clip it with Clipped).
export function lineAcross(fr: Frame, m: number, n: number) {
  const pad = (fr.x1 - fr.x0) * 0.1, a = fr.x0 - pad, b = fr.x1 + pad;
  return { x1: fr.X(a), y1: fr.Y(m * a + n), x2: fr.X(b), y2: fr.Y(m * b + n) };
}

// A −/＋ stepper with a slider between (44px buttons), its value in the label; the aria labels in the page's language.
// `fix(x)` may move a value off a forbidden one (a = 0 skipped, say); it gets the direction of the change.
// (The shared DemoStepper cannot skip a value or stop its buttons at the ends, so the kit keeps its own.)
const LESS = { ja: (l: string) => `${l}を減らす`, en: (l: string) => `Decrease ${l}`, zh: (l: string) => `减小${l}` };
const MORE = { ja: (l: string) => `${l}を増やす`, en: (l: string) => `Increase ${l}`, zh: (l: string) => `增大${l}` };
export function Stepper({ label, valueText, value, min, max, step, onChange, fix, disabled }: {
  label: string; valueText: string; value: number; min: number; max: number; step: number;
  onChange: (x: number) => void; fix?: (x: number, dir: number) => number; disabled?: boolean;
}) {
  const loc = useLoc();
  const id = useId();
  const set = (x: number, dir: number) => {
    let v = Math.min(max, Math.max(min, Number((Math.round(x / step) * step).toFixed(6))));
    if (fix) v = fix(v, dir);
    if (v !== value) onChange(v);
  };
  return (
    <div className={f.stepper}>
      <label htmlFor={id}>{label} <output htmlFor={id}>{valueText}</output></label>
      <button type="button" className={f.button} aria-label={LESS[loc](label)} disabled={disabled || value <= min} onClick={() => set(value - step, -1)}>−</button>
      <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={e => set(Number(e.target.value), Math.sign(Number(e.target.value) - value))} />
      <button type="button" className={f.button} aria-label={MORE[loc](label)} disabled={disabled || value >= max} onClick={() => set(value + step, 1)}>{loc === 'ja' ? '＋' : '+'}</button>
    </div>
  );
}

// A row of buttons, one pressed (the current choice or preset); `strip` keeps them on one line, scrolling sideways.
export function Choice<K extends string | number>({ options, value, onChange, label, strip }: {
  options: readonly { key: K; label: string }[]; value?: K | null; onChange: (key: K) => void; label: string; strip?: boolean;
}) {
  return (
    <div className={strip ? `${f.row} ${f.strip}` : f.row} role="group" aria-label={label}>
      {options.map(o => <button key={String(o.key)} type="button" className={f.button} aria-pressed={value === undefined ? undefined : value === o.key} onClick={() => onChange(o.key)}>{o.label}</button>)}
    </div>
  );
}

// The width of a label's text in px, estimated from its characters (./layout.ts).
export function textWidth(children: ReactNode, size: number): number {
  let text = '';
  const walk = (c: ReactNode): void => {
    if (c === null || c === undefined || typeof c === 'boolean') return;
    if (typeof c === 'string' || typeof c === 'number') text += String(c);
    else if (Array.isArray(c)) c.forEach(walk);
    else if (typeof c === 'object' && 'props' in c) walk((c.props as { children?: ReactNode }).children);
  };
  walk(children);
  return strWidth(text, size);
}

// A label on the figure with a halo in the card's colour, so that it reads over lines. It keeps inside the plane: `px`,
// `py` are the point it hangs off, if any, to flip it across when it would leave the frame (see placeLabel).
export function Label({ x, y, children, color = C.text, anchor = 'start', size = 13, weight, px, py }: {
  x: number; y: number; children: ReactNode; color?: string; anchor?: 'start' | 'middle' | 'end'; size?: number; weight?: number;
  px?: number; py?: number;
}) {
  const box = useContext(BoxContext);
  const at = box ? placeLabel({ x, y, anchor, size, tw: textWidth(children, size) * (weight && weight >= 600 ? 1.06 : 1), px, py }, box) : { x, y, anchor };
  return <text x={at.x} y={at.y} textAnchor={at.anchor} style={{ fill: color, fontSize: size, fontFamily: 'inherit', fontWeight: weight, paintOrder: 'stroke', stroke: C.bg, strokeWidth: 3, strokeLinejoin: 'round' }}>{children}</text>;
}

export { f };

// A matrix written out in the readout: rows of entries between brackets (a vertical bar before column `bar`, for an
// augmented matrix).
export function Mat({ rows, bar }: { rows: readonly (readonly string[])[]; bar?: number }) {
  const cols = rows[0]?.length ?? 0;
  return (
    <span role="img" aria-label={`(${rows.map(r => r.join(' ')).join('; ')})`} style={{ display: 'inline-flex', alignItems: 'stretch', verticalAlign: 'middle', margin: '2px 4px' }}>
      <span aria-hidden style={{ width: 5, borderLeft: '1.5px solid var(--text)', borderTop: '1.5px solid var(--text)', borderBottom: '1.5px solid var(--text)', borderRadius: '3px 0 0 3px' }} />
      <span aria-hidden style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, auto)`, columnGap: '.7em', padding: '1px 4px', color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>
        {rows.flatMap((r, i) => r.map((x, j) => <span key={`${i}-${j}`} style={{ textAlign: 'right', ...(bar === j ? { borderLeft: '1px solid var(--muted)', paddingLeft: '.6em' } : {}) }}>{x}</span>))}
      </span>
      <span aria-hidden style={{ width: 5, borderRight: '1.5px solid var(--text)', borderTop: '1.5px solid var(--text)', borderBottom: '1.5px solid var(--text)', borderRadius: '0 3px 3px 0' }} />
    </span>
  );
}
