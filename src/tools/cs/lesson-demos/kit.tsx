import { useEffect, useState, type ReactNode } from 'react';
import { DemoCard, DemoMetrics, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../ai-ds/demos/shared';
import styles from './kit.module.css';

// What the computer science lessons' demos share (./<unit>/<item>.tsx). The card, the stepper and the figure styles are the ai-ds
// demos' own; here are the shapes this subject keeps drawing: a run played one step at a time, a row of cells (an array, a
// queue, memory), bits to flip, a graph or a tree, a time chart, a program with the line being run, a small table.
// A demo keeps its logic (the list of states of a run) in a plain ./<unit>/<item>-math.ts, which the unit's test runs.
export { DemoCard, DemoMetrics, DemoStepper, f, fmt, useElementWidth };

// What a cell, node, edge, bar or row is doing: now (being looked at), on (chosen, in use), ok, bad, dim (done with, not in play).
export type Tone = 'now' | 'on' | 'ok' | 'bad' | 'dim';

// One of a few choices, as buttons in a row.
export function Segments<T extends string | number>({ label, options, value, onChange }: {
  label: string; options: readonly { value: T; label: string }[]; value: T | null; onChange: (value: T) => void;
}) {
  return <div className={f.row} role="group" aria-label={label}>
    {options.map(option => <button key={option.value} type="button" className={f.button} aria-pressed={option.value === value} onClick={() => onChange(option.value)}>{option.label}</button>)}
  </div>;
}

// A run of `length` states, shown one at a time. `resetKey` changes when the run is another one (a new preset): back to the first.
export function usePlayer(length: number, resetKey: unknown = null) {
  const [state, setState] = useState({ at: 0, key: resetKey });
  const at = Object.is(state.key, resetKey) ? Math.min(state.at, length - 1) : 0;
  useEffect(() => { setState(s => Object.is(s.key, resetKey) ? s : { at: 0, key: resetKey }); }, [resetKey]);
  return { at, length, first: at === 0, last: at >= length - 1, go: (to: number) => setState({ at: Math.max(0, Math.min(length - 1, to)), key: resetKey }) };
}
export type Player = ReturnType<typeof usePlayer>;
export function PlayerButtons({ player, unit = '手' }: { player: Player; unit?: string }) {
  return <div className={f.row}>
    <button type="button" className={f.button} disabled={player.first} onClick={() => player.go(player.at - 1)}>1{unit}戻る</button>
    <button type="button" className={f.button} disabled={player.last} onClick={() => player.go(player.at + 1)}>1{unit}進む</button>
    <button type="button" className={f.button} disabled={player.last} onClick={() => player.go(player.length - 1)}>最後まで</button>
    <button type="button" className={f.button} disabled={player.first} onClick={() => player.go(0)}>最初から</button>
  </div>;
}

// The line that says what just happened. Read out when it changes.
export function Status({ children, tone }: { children: ReactNode; tone?: 'ok' | 'warn' }) {
  return <p className={f.status} data-tone={tone} aria-live="polite">{children}</p>;
}
export function Note({ children }: { children: ReactNode }) {
  return <p className={f.readout}>{children}</p>;
}

// A row of cells, wrapping on a phone: an array (with its indices from `from`; null hides them), a queue, frames of memory. `mark`
// is written under a cell (low, high, i, ...).
export interface Cell { text: ReactNode; tone?: Tone; mark?: string }
export function Cells({ cells, from = 1, label, empty = '空', onPick }: { cells: readonly Cell[]; from?: number | null; label?: string; empty?: string; onPick?: (index: number) => void }) {
  return <div className={styles.group}>
    {label && <span className={styles.label}>{label}</span>}
    <div className={styles.cells} role="group" aria-label={label}>
      {cells.length === 0 && <span className={styles.empty}>{empty}</span>}
      {cells.map((cell, at) => <span key={at} className={styles.slot}>
        {from !== null && <small className={styles.index}>{at + from}</small>}
        {onPick
          ? <button type="button" className={styles.cell} data-tone={cell.tone} onClick={() => onPick(at)}>{cell.text}</button>
          : <span className={styles.cell} data-tone={cell.tone}>{cell.text}</span>}
        {cells.some(c => c.mark) && <small className={styles.mark}>{cell.mark ?? ''}</small>}
      </span>)}
    </div>
  </div>;
}

// Bits to flip, the highest first; `weights` writes what each stands for above it.
export function Bits({ bits, onFlip, weights, label }: { bits: readonly number[]; onFlip?: (index: number) => void; weights?: readonly string[]; label: string }) {
  return <div className={styles.cells} role="group" aria-label={label}>
    {bits.map((bit, at) => <span key={at} className={styles.slot}>
      {weights && <small className={styles.index}>{weights[at]}</small>}
      {onFlip
        ? <button type="button" className={styles.cell} data-tone={bit ? 'on' : undefined} aria-pressed={bit === 1} aria-label={`${weights?.[at] ?? `${at + 1}番目`}のビット、いま ${bit}`} onClick={() => onFlip(at)}>{bit}</button>
        : <span className={styles.cell} data-tone={bit ? 'on' : undefined}>{bit}</span>}
    </span>)}
  </div>;
}

// A graph: nodes at (x, y) in 0-1 of the width and `height`; an edge can be directed and carry a label (a weight). A self-loop
// (from === to) is drawn above the node.
export interface GraphNode { id: string; x: number; y: number; label?: string; tone?: Tone; badge?: string; ring?: boolean }
export interface GraphEdge { from: string; to: string; label?: string; tone?: Tone; directed?: boolean; bend?: number }
const stroke = { now: f.sText, on: f.sAccent, ok: f.sOk, bad: f.sError, dim: f.sLine } as const;
export function GraphView({ nodes, edges, height = 220, label, radius = 18, onPick }: {
  nodes: readonly GraphNode[]; edges: readonly GraphEdge[]; height?: number; label: string; radius?: number; onPick?: (id: string) => void;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, Math.min(width, 520)), pad = radius + 10;
  const at = (id: string) => { const n = nodes.find(node => node.id === id)!; return [pad + n.x * (w - 2 * pad), pad + n.y * (height - 2 * pad)] as const; };
  const text = (x: number, y: number, t: string, tone?: Tone) =>
    <text x={x} y={y} textAnchor="middle" className={tone === 'ok' ? f.tOk : tone === 'bad' ? f.tError : tone === 'on' || tone === 'now' ? f.tAccent : f.tText} paintOrder="stroke" stroke="var(--surface)" strokeWidth={5}>{t}</text>;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} role="img" aria-label={label}>
      {edges.map((edge, key) => {
        const [x1, y1] = at(edge.from), [x2, y2] = at(edge.to);
        const line = `${stroke[edge.tone ?? 'dim']}`, strong = edge.tone && edge.tone !== 'dim' ? 3.5 : 2;
        if (edge.from === edge.to) return <g key={key}>
          <path d={`M ${x1 - 9} ${y1 - radius + 2} C ${x1 - 26} ${y1 - radius - 32}, ${x1 + 26} ${y1 - radius - 32}, ${x1 + 9} ${y1 - radius + 2}`} className={line} strokeWidth={strong} />
          {edge.directed && <Head x={x1 + 9} y={y1 - radius} angle={Math.PI * 0.62} tone={edge.tone} />}
          {edge.label && text(x1, y1 - radius - 27, edge.label, edge.tone)}
        </g>;
        const d = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / d, uy = (y2 - y1) / d;
        // `bend` pushes the middle of the edge sideways (two edges between the same nodes).
        const b = edge.bend ?? 0, mx = (x1 + x2) / 2 - uy * b, my = (y1 + y2) / 2 + ux * b;
        const a1 = Math.atan2(my - y1, mx - x1), a2 = Math.atan2(y2 - my, x2 - mx);
        const sx = x1 + Math.cos(a1) * radius, sy = y1 + Math.sin(a1) * radius, ex = x2 - Math.cos(a2) * (radius + (edge.directed ? 5 : 0)), ey = y2 - Math.sin(a2) * (radius + (edge.directed ? 5 : 0));
        const qx = b ? 2 * mx - (x1 + x2) / 2 : mx, qy = b ? 2 * my - (y1 + y2) / 2 : my;
        return <g key={key}>
          <path d={b ? `M ${sx} ${sy} Q ${qx} ${qy} ${ex} ${ey}` : `M ${sx} ${sy} L ${ex} ${ey}`} className={line} strokeWidth={strong} />
          {edge.directed && <Head x={ex} y={ey} angle={b ? Math.atan2(ey - qy, ex - qx) : a2} tone={edge.tone} />}
          {edge.label && text(mx - uy * (b ? 4 : 10), my + ux * (b ? 4 : 10) + 4, edge.label, edge.tone)}
        </g>;
      })}
      {nodes.map(node => {
        const [x, y] = at(node.id), solid = node.tone === 'on' || node.tone === 'ok' || node.tone === 'bad';
        const fill = node.tone === 'on' ? f.fAccent : node.tone === 'ok' ? f.fOk : node.tone === 'bad' ? styles.fError : undefined;
        return <g key={node.id} opacity={node.tone === 'dim' ? 0.45 : 1} onClick={onPick && (() => onPick(node.id))} style={onPick && { cursor: 'pointer' }}>
          <circle cx={x} cy={y} r={radius} className={fill} style={fill ? undefined : { fill: 'var(--surface)' }} />
          <circle cx={x} cy={y} r={radius} className={node.tone === 'now' ? f.sAccent : stroke[node.tone ?? 'dim']} strokeWidth={node.tone === 'now' ? 4 : 1.8} />
          {node.ring && <circle cx={x} cy={y} r={radius - 4} className={solid ? styles.sSurface : f.sText} strokeWidth={1.5} />}
          <text x={x} y={y + 5} textAnchor="middle" className={f.tText} style={{ fontWeight: 700, ...(solid && { fill: 'var(--surface)' }) }}>{node.label ?? node.id}</text>
          {node.badge && <text x={x + radius - 2} y={y - radius + 2} className={f.tAccent} paintOrder="stroke" stroke="var(--surface)" strokeWidth={4}>{node.badge}</text>}
        </g>;
      })}
    </svg>
  </div>;
}
function Head({ x, y, angle, tone }: { x: number; y: number; angle: number; tone?: Tone }) {
  const p = (a: number, r: number) => `${x + Math.cos(angle + a) * r},${y + Math.sin(angle + a) * r}`;
  const fill = tone === 'on' ? f.fAccent : tone === 'ok' ? f.fOk : tone === 'bad' ? styles.fError : tone === 'now' ? f.fText : f.fMuted;
  return <polygon points={`${p(0, 5)} ${p(2.5, 8)} ${p(-2.5, 8)}`} className={fill} />;
}

// A binary tree laid out for GraphView: each node at its place in the in-order walk, a level a row.
export interface BinaryNode { key: string; left?: BinaryNode | null; right?: BinaryNode | null; label?: string }
export function treeGraph(root: BinaryNode | null | undefined): { nodes: GraphNode[]; edges: GraphEdge[]; levels: number } {
  const nodes: GraphNode[] = [], edges: GraphEdge[] = [];
  let order = 0, levels = 0;
  const walk = (node: BinaryNode, level: number) => {
    levels = Math.max(levels, level + 1);
    if (node.left) { edges.push({ from: node.key, to: node.left.key }); walk(node.left, level + 1); }
    nodes.push({ id: node.key, label: node.label, x: order++, y: level });
    if (node.right) { edges.push({ from: node.key, to: node.right.key }); walk(node.right, level + 1); }
  };
  if (root) walk(root, 0);
  const wide = Math.max(1, order - 1), deep = Math.max(1, levels - 1);
  return { nodes: nodes.map(n => ({ ...n, x: order === 1 ? 0.5 : n.x / wide, y: n.y / deep })), edges, levels };
}

// A time chart (Gantt): a row for each process, stage or user, bars from `from` to `to`.
export interface Span { from: number; to: number; text?: string; tone?: Tone }
export function TimeChart({ rows, end, now, label, unit = '' }: { rows: readonly { name: string; spans: readonly Span[] }[]; end: number; now?: number; label: string; unit?: string }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(280, Math.min(width, 640)), left = 58, right = 12, rowH = 34, top = 6, h = top + rows.length * rowH + 24;
  const x = (t: number) => left + t / end * (w - left - right);
  const tick = [1, 2, 5, 10, 20, 50, 100, 200, 500].find(step => end / step * 26 <= w - left - right) ?? end;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      {Array.from({ length: Math.floor(end / tick) + 1 }, (_, k) => k * tick).map(t => <g key={t}>
        <line x1={x(t)} y1={top} x2={x(t)} y2={h - 20} className={f.sLine} strokeWidth={1} />
        <text x={x(t)} y={h - 5} textAnchor="middle" className={f.tMuted}>{t}{t === 0 ? unit && ` ${unit}` : ''}</text>
      </g>)}
      {rows.map((row, r) => <g key={row.name}>
        <text x={left - 8} y={top + r * rowH + 21} textAnchor="end" className={f.tText}>{row.name}</text>
        {row.spans.map((span, k) => {
          const cls = span.tone === 'ok' ? f.fOk : span.tone === 'bad' ? styles.fError : span.tone === 'dim' ? f.fSoft : f.fAccent;
          return <g key={k}>
            <rect x={x(span.from) + 0.5} y={top + r * rowH + 4} width={Math.max(1, x(span.to) - x(span.from) - 1)} height={rowH - 10} rx={4} className={cls} />
            {span.text && x(span.to) - x(span.from) >= 13 * span.text.length * 0.62 + 4 && <text x={(x(span.from) + x(span.to)) / 2} y={top + r * rowH + 21} textAnchor="middle" className={f.tText} style={span.tone === 'dim' ? undefined : { fill: 'var(--surface)', fontWeight: 700 }}>{span.text}</text>}
          </g>;
        })}
      </g>)}
      {now !== undefined && <line x1={x(now)} y1={top - 4} x2={x(now)} y2={h - 18} className={f.sError} strokeWidth={2} />}
    </svg>
  </div>;
}

// A program with the line being run lit (`at`: 1 for the first line, null for none).
export function ProgramView({ code, at }: { code: string; at?: number | null }) {
  return <pre className={styles.program} tabIndex={0}><code>
    {code.split('\n').map((line, index) => <span key={index} className={styles.line} data-now={index + 1 === at || undefined}>
      <span className={styles.number} aria-hidden="true">{index + 1}</span><span>{line}{'\n'}</span>
    </span>)}
  </code></pre>;
}

// A small table; `tone(row, column)` colours a cell.
export function MiniTable({ head, rows, tone, label }: { head: readonly ReactNode[]; rows: readonly (readonly ReactNode[])[]; tone?: (row: number, column: number) => Tone | undefined; label: string }) {
  return <div className={styles.scroll}><table className={styles.table} aria-label={label}>
    <thead><tr>{head.map((cell, at) => <th key={at} scope="col">{cell}</th>)}</tr></thead>
    <tbody>{rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c} data-tone={tone?.(r, c)}>{cell}</td>)}</tr>)}</tbody>
  </table></div>;
}
