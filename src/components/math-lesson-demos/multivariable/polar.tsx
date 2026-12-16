import { useId, useRef, useState, type ReactNode, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { RADIUS, angleText, cell, cellRatio, totalRatio, type Cell } from './polar-math';

// multivariable/polar's cells demo (step 2): the disk of radius 3 cut into nr rings × nθ sectors, each cell shaded by its
// true area. Tap a cell (or move with the arrow keys) to read its approximation r₁ΔrΔθ against its true area; below, the
// ratio for all cells, 1 − 1/nr, which only the radial divisions change.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    c: '：',
    title: '外側の区画ほど大きい：面積はおよそ r Δr Δθ',
    aria: (nr: number, nt: number) => `半径 3 の円を半径の向きに ${nr} 等分、角の向きに ${nt} 等分した区画の図。濃いほど面積が大きい。矢印キーで区画を選べます`,
    nr: '半径の向きの区切り', nt: '角の向きの区切り', less: (n: string) => `${n}を 1 減らす`, more: (n: string) => `${n}を 1 増やす`, selected: '選んだ区画', approx: '近似 r₁ΔrΔθ', area: '本当の面積',
    ratio: '近似 ÷ 本当の面積', all: 'すべての区画で、近似の和 ÷ 本当の面積の和',
    zero: '区切りが粗すぎて、内側の半径 0 では近似が 0 になります。', hint: '区画をタップすると、その区画の値が出ます。',
    where: (r1: string, r2: string, p1: string, p2: string, d1: string, d2: string) => `r = ${r1}〜${r2}、θ = ${p1}〜${p2}（${d1}°〜${d2}°）`,
  },
  en: {
    c: ': ',
    title: 'Outer cells are bigger: the area is about r Δr Δθ',
    aria: (nr: number, nt: number) => `The disk of radius 3 divided into ${nr} parts radially and ${nt} parts by angle. Darker cells have larger areas. Arrow keys choose a cell`,
    nr: 'Radial divisions', nt: 'Angular divisions', less: (n: string) => `Decrease ${n.toLowerCase()} by 1`, more: (n: string) => `Increase ${n.toLowerCase()} by 1`, selected: 'Chosen cell', approx: 'Approximation r₁ΔrΔθ', area: 'True area',
    ratio: 'Approximation ÷ true area', all: 'Over all cells, sum of approximations ÷ sum of true areas',
    zero: 'The division is too coarse: with inner radius 0 the approximation is 0.', hint: 'Tap a cell to see its values.',
    where: (r1: string, r2: string, p1: string, p2: string, d1: string, d2: string) => `r = ${r1} to ${r2}, θ = ${p1} to ${p2} (${d1}° to ${d2}°)`,
  },
  zh: {
    c: ': ',
    title: '越靠外的小块越大，面积约为 r Δr Δθ',
    aria: (nr: number, nt: number) => `把半径为 3 的圆沿半径方向分成 ${nr} 份、沿角方向分成 ${nt} 份的小块图。颜色越深面积越大。可用方向键选择小块`,
    nr: '半径方向的分割数', nt: '角方向的分割数', less: (n: string) => `将${n}减少 1`, more: (n: string) => `将${n}增加 1`, selected: '选中的小块', approx: '近似值 r₁ΔrΔθ', area: '真实面积',
    ratio: '近似值 ÷ 真实面积', all: '所有小块的近似值之和 ÷ 真实面积之和',
    zero: '分割太粗，内侧半径为 0 时近似值为 0。', hint: '点按小块即可显示它的数值。',
    where: (r1: string, r2: string, p1: string, p2: string, d1: string, d2: string) => `r = ${r1}～${r2}，θ = ${p1}～${p2}（${d1}°～${d2}°）`,
  },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// The shared stepper, with a symbol that has a real subscript (nᵣ, n with θ below) after its name.
function CountStepper({ name, symbol, min, max, value, onChange, less, more }: {
  name: string; symbol: ReactNode; min: number; max: number; value: number; onChange: (v: number) => void; less: string; more: string;
}) {
  const id = useId();
  return (
    <div className={f.stepper}>
      <label htmlFor={id}>{name} {symbol} <output htmlFor={id}>{value}</output></label>
      <button type="button" className={f.button} aria-label={less} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <input id={id} type="range" min={min} max={max} step={1} value={value} onChange={e => onChange(Number(e.target.value))} />
      <button type="button" className={f.button} aria-label={more} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}
const VIEW = 3.3;

function Cells() {
  const t = T[useLang()];
  const [nr, setNr] = useState(3);
  const [nt, setNt] = useState(8);
  const [sel, setSel] = useState<[number, number]>([2, 0]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const size = Math.min(width, 420), c0 = size / 2, s = size / (2 * VIEW);
  const P = (r: number, th: number): [number, number] => [c0 + r * Math.cos(th) * s, c0 - r * Math.sin(th) * s];
  const all: Cell[] = [];
  for (let i = 0; i < nr; i++) for (let j = 0; j < nt; j++) all.push(cell(nr, nt, i, j));
  const amin = Math.min(...all.map(c => c.area)), amax = Math.max(...all.map(c => c.area));
  const shade = (a: number) => (amax - amin < 1e-12 ? 0.45 : 0.1 + 0.7 * (a - amin) / (amax - amin));
  const sector = (c: Cell) => {
    const [ax, ay] = P(c.r2, c.t1), [bx, by] = P(c.r2, c.t2), R2 = c.r2 * s, R1 = c.r1 * s;
    if (c.r1 === 0) return `M${c0},${c0}L${ax},${ay}A${R2},${R2} 0 0 0 ${bx},${by}Z`;
    const [cx, cy] = P(c.r1, c.t2), [dx, dy] = P(c.r1, c.t1);
    return `M${ax},${ay}A${R2},${R2} 0 0 0 ${bx},${by}L${cx},${cy}A${R1},${R1} 0 0 1 ${dx},${dy}Z`;
  };
  const [si, sj] = [Math.min(sel[0], nr - 1), Math.min(sel[1], nt - 1)];
  const chosen = cell(nr, nt, si, sj);
  const a1 = angleText(sj, nt), a2 = angleText(sj + 1, nt);
  const changeNr = (v: number) => { const next = clamp(v, 1, 12); setNr(next); setSel([next - 1, 0]); };
  const changeNt = (v: number) => { const next = clamp(v, 4, 36); setNt(next); setSel([nr - 1, 0]); };

  // A tap (moved less than 6px) chooses the cell whose centre is nearest; any other move is left to the page.
  const svgRef = useRef<SVGSVGElement>(null);
  const press = useRef<{ x: number; y: number; id: number } | null>(null);
  const onPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const p = press.current;
    press.current = null;
    if (!p || p.id !== event.pointerId || Math.hypot(event.clientX - p.x, event.clientY - p.y) >= 6) return;
    const rect = svgRef.current!.getBoundingClientRect(), k = size / (rect.width || size);
    const x = (event.clientX - rect.left) * k, y = (event.clientY - rect.top) * k;
    if (Math.hypot(x - c0, y - c0) > (RADIUS + 0.15) * s) return;
    let best = all[0], bestD = Infinity;
    for (const c of all) {
      const [mx, my] = P((c.r1 + c.r2) / 2, (c.t1 + c.t2) / 2), d = Math.hypot(mx - x, my - y);
      if (d < bestD) { best = c; bestD = d; }
    }
    setSel([best.i, best.j]);
  };
  const onKey = (event: ReactKeyboardEvent) => {
    const d: Record<string, [number, number]> = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, 1], ArrowRight: [0, -1] };
    const step = d[event.key];
    if (!step) return;
    event.preventDefault();
    setSel([clamp(si + step[0], 0, nr - 1), (sj + step[1] + nt) % nt]);
  };
  const total = totalRatio(nr, nt);

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="group" tabIndex={0} aria-label={t.aria(nr, nt)} onKeyDown={onKey}
          onPointerDown={event => { if (!event.button) press.current = { x: event.clientX, y: event.clientY, id: event.pointerId }; }}
          onPointerUp={onPointerUp} onPointerCancel={() => { press.current = null; }} style={{ cursor: 'pointer' }}>
          <line x1={0} x2={size} y1={c0} y2={c0} className={f.sLine} />
          <line x1={c0} x2={c0} y1={0} y2={size} className={f.sLine} />
          {all.map(c => <path key={`${c.i},${c.j}`} d={sector(c)} style={{ fill: 'var(--accent)', fillOpacity: shade(c.area), stroke: 'var(--bg)', strokeWidth: nt > 24 ? 0.6 : 1 }} />)}
          <circle cx={c0} cy={c0} r={RADIUS * s} className={f.sText} strokeWidth={1.2} />
          <path d={sector(chosen)} style={{ fill: 'none', stroke: 'var(--error)', strokeWidth: 3, strokeLinejoin: 'round' }} />
          <text x={size - 4} y={c0 - 4} textAnchor="end" className={f.tMuted}>x</text>
          <text x={c0 + 4} y={12} className={f.tMuted}>y</text>
        </svg>
      </div>
      <CountStepper name={t.nr} symbol={<>n<sub>r</sub></>} min={1} max={12} value={nr} onChange={changeNr} less={t.less(t.nr)} more={t.more(t.nr)} />
      <CountStepper name={t.nt} symbol={<>n<sub>θ</sub></>} min={4} max={36} value={nt} onChange={changeNt} less={t.less(t.nt)} more={t.more(t.nt)} />
      <div className={f.readout} aria-live="polite">
        <span className={f.line}><b>{t.selected}</b>{t.c}{t.where(fmt(chosen.r1), fmt(chosen.r2), a1.pi, a2.pi, a1.deg, a2.deg)}</span>
        <span className={f.line}>{t.approx} = <b>{fmt(chosen.approx, 4)}</b>　{t.area} = <b>{fmt(chosen.area, 4)}</b></span>
        <span className={f.line}>{t.ratio} = 2r₁/(r₁ + r₂) = <b>{fmt(cellRatio(chosen), 3)}</b></span>
        <span className={f.big}>{t.all} = {fmt(total, 3)}</span>
        {nr === 1 && <span className={f.warnLine}>{t.zero}</span>}
        <span className={f.line}>{t.hint}</span>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'cells': () => <Cells />,
};
