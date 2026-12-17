import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f, fmt } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import {
  MIN_AREA, PRESETS, area, bigTriangle, bisectorFoot, centroid, circumcenter, dist, foot, incenter, inside, kind, orthocenter,
  type Pt,
} from './centers-math';

// triangle-properties/centers's demo. drag (step 5, the orthocenter): the triangle ABC with its vertices dragged on a
// 0.5 grid (−5 to 5), and the centers O, I, G, H switched on and off with their lines. The step is about H, so H (with
// its three altitudes) and O are shown at first; "the big triangle of parallels" draws the step's reason, the triangle
// through A, B, C parallel to the opposite sides, whose circumcenter is H.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');
type Center = 'O' | 'I' | 'G' | 'H';

const TEXT = {
  ja: {
    title: '頂点を動かして、垂心 H と三角形の中心を見る', sep: '、', grip: (n: string) => `頂点 ${n}`,
    names: { O: '外心 O', I: '内心 I', G: '重心 G', H: '垂心 H' }, euler: 'O・G・H を結ぶ', big: '平行線の大きな三角形',
    presets: { acute: '鋭角', right: '直角', obtuse: '鈍角', equilateral: '正三角形に近い' },
    kinds: { acute: '鋭角三角形', right: '直角三角形', obtuse: '鈍角三角形' }, kindLine: (k: string, n: string, a: string) => `${k}（最大の角 ∠${n} = ${a}°）`, twice: '（GH = 2OG）',
    outside: { O: '外心は三角形の外', H: '垂心は三角形の外' },
    outView: '範囲の外',
    thin: '三角形が細すぎる位置です', overlap: '3点が重なる',
    figure: (s: string) => `三角形 ${s} と、表示中の中心`,
  },
  en: {
    title: 'Move the vertices and watch the orthocenter H and the other centers', sep: ', ', grip: (n: string) => `Vertex ${n}`,
    names: { O: 'Circumcenter O', I: 'Incenter I', G: 'Centroid G', H: 'Orthocenter H' }, euler: 'Join O, G, H', big: 'Big triangle of parallels',
    presets: { acute: 'Acute', right: 'Right', obtuse: 'Obtuse', equilateral: 'Nearly equilateral' },
    kinds: { acute: 'Acute triangle', right: 'Right triangle', obtuse: 'Obtuse triangle' }, kindLine: (k: string, n: string, a: string) => `${k} (largest angle ∠${n} = ${a}°)`, twice: ' (GH = 2OG)',
    outside: { O: 'The circumcenter is outside the triangle', H: 'The orthocenter is outside the triangle' },
    outView: 'outside the view',
    thin: 'That position makes the triangle too thin', overlap: 'The three points coincide',
    figure: (s: string) => `Triangle ${s} and the centers shown`,
  },
  zh: {
    title: '移动顶点，观察垂心 H 和三角形的各个心', sep: '，', grip: (n: string) => `顶点 ${n}`,
    names: { O: '外心 O', I: '内心 I', G: '重心 G', H: '垂心 H' }, euler: '连接 O、G、H', big: '平行线围成的大三角形',
    presets: { acute: '锐角', right: '直角', obtuse: '钝角', equilateral: '接近正三角形' },
    kinds: { acute: '锐角三角形', right: '直角三角形', obtuse: '钝角三角形' }, kindLine: (k: string, n: string, a: string) => `${k}（最大的角 ∠${n} = ${a}°）`, twice: '（GH = 2OG）',
    outside: { O: '外心在三角形外', H: '垂心在三角形外' },
    outView: '在显示范围之外',
    thin: '这个位置的三角形太扁了', overlap: '三点重合',
    figure: (s: string) => `三角形 ${s} 和显示中的心`,
  },
} as const;

// The figure's pointer: a grip (data-grip) follows the finger. A tap changes nothing, and elsewhere the page scrolls.
function useGrip(W: number, grip: (name: string, x: number, y: number) => void) {
  const ref = useRef<SVGSVGElement>(null);
  const on = useRef(grip);
  on.current = grip;
  const drag = useRef<{ name: string; id: number } | null>(null);
  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const end = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };
  return {
    ref,
    onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
      const handle = (event.target as Element).closest?.('[data-grip]');
      if (event.button || !handle) return;
      drag.current = { name: handle.getAttribute('data-grip') ?? '', id: event.pointerId };
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
      event.preventDefault();
    },
    onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
      const d = drag.current;
      if (!d || d.id !== event.pointerId) return;
      const rect = ref.current!.getBoundingClientRect(), k = W / (rect.width || W);
      on.current(d.name, (event.clientX - rect.left) * k, (event.clientY - rect.top) * k);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
    // A pointer that is not captured (a move that has not yet become a scrub, or a refused capture) ends at the edge.
    onPointerLeave(event: ReactPointerEvent<SVGSVGElement>) {
      if (drag.current?.id === event.pointerId && !event.currentTarget.hasPointerCapture?.(event.pointerId)) end(event);
    },
  };
}

const W = 340, H = 340, LO = -6, HI = 6, U = W / (HI - LO);
const X = (x: number) => (x - LO) * U, Y = (y: number) => H - (y - LO) * U;
const snap = (v: number) => Math.max(-5, Math.min(5, Math.round(v * 2) / 2));
const inView = (p: Pt) => p[0] >= LO && p[0] <= HI && p[1] >= LO && p[1] <= HI;
const ARROWS: Record<string, Pt> = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, 0.5], ArrowDown: [0, -0.5] };
const NAMES = ['A', 'B', 'C'] as const;
const CLASS: Record<Center, { s: string; f: string; t: string }> = {
  O: { s: f.sOk, f: f.fOk, t: f.tOk },
  I: { s: f.sText, f: f.fText, t: f.tText },
  G: { s: f.sMuted, f: f.fMuted, t: f.tMuted },
  H: { s: f.sAccent, f: f.fAccent, t: f.tAccent },
};

function Seg({ p, q, className, dashed, width = 1.3 }: { p: Pt; q: Pt; className: string; dashed?: boolean; width?: number }) {
  return <line x1={X(p[0])} y1={Y(p[1])} x2={X(q[0])} y2={Y(q[1])} className={`${className}${dashed ? ` ${f.dash}` : ''}`} strokeWidth={width} />;
}

// The whole line through p in the direction d (clipped by the figure).
function Through({ p, d, className, dashed }: { p: Pt; d: Pt; className: string; dashed?: boolean }) {
  const len = Math.hypot(d[0], d[1]) || 1, k = 40 / len;
  return <Seg p={[p[0] - d[0] * k, p[1] - d[1] * k]} q={[p[0] + d[0] * k, p[1] + d[1] * k]} className={className} dashed={dashed} width={1} />;
}

function Drag() {
  const t = TEXT[lang(useLocale())];
  const clip = `g6-centers-${useId().replace(/:/g, '')}`;
  const [v, setV] = useState<Pt[]>(PRESETS.acute);
  const [show, setShow] = useState<Record<Center, boolean>>({ O: true, I: false, G: false, H: true });
  const [euler, setEuler] = useState(false);
  const [big, setBig] = useState(false);
  const [thin, setThin] = useState(false);
  const moveVertex = (i: number, p: Pt) => {
    const next = v.map((q, j) => (j === i ? p : q));
    if (area(next[0], next[1], next[2]) < MIN_AREA) { setThin(true); return; }
    setThin(false);
    setV(next);
  };
  const pointer = useGrip(W, (name, x, y) => moveVertex(Number(name), [snap(x / U + LO), snap((H - y) / U + LO)]));
  const onKey = (i: number) => (event: KeyboardEvent) => {
    const d = ARROWS[event.key];
    if (!d) return;
    event.preventDefault();
    moveVertex(i, [snap(v[i][0] + d[0]), snap(v[i][1] + d[1])]);
  };

  const [A, B, C] = v;
  const O = circumcenter(A, B, C), G = centroid(A, B, C), Hc = orthocenter(A, B, C), { I, r } = incenter(A, B, C);
  const R = dist(O, A), shape = kind(A, B, C);
  const points: Record<Center, Pt> = { O, I, G, H: Hc };
  const drawn = (['O', 'I', 'G', 'H'] as Center[]).filter(c => show[c] || (euler && c !== 'I'));
  const sides: [Pt, Pt, Pt][] = [[A, B, C], [B, C, A], [C, A, B]]; // vertex, then the two ends of the opposite side
  const together = dist(O, G) < 0.05 && dist(G, Hc) < 0.05 && dist(O, Hc) < 0.05;
  const g = centroid(A, B, C);

  // Labels at the upper right of each point, moved down 14px while they would sit on an earlier one.
  const labels: { c: Center; x: number; y: number }[] = [];
  for (const c of drawn) {
    const p = points[c];
    if (!inView(p)) continue;
    let x = Math.min(W - 12, X(p[0]) + 10), y = Math.max(14, Y(p[1]) - 10);
    while (labels.some(l => Math.hypot(l.x - x, l.y - y) < 16)) y += 14;
    labels.push({ c, x, y });
  }
  // A point outside the view: an arrow at the edge, pointing to it.
  const edge = (p: Pt) => {
    const cx = Math.max(LO + 0.4, Math.min(HI - 0.4, p[0])), cy = Math.max(LO + 0.4, Math.min(HI - 0.4, p[1]));
    const dx = p[0] - cx, dy = p[1] - cy, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = -dy / len;
    const x = X(cx), y = Y(cy);
    return { x, y, head: `${x + ux * 8},${y + uy * 8} ${x - ux * 4 - uy * 6},${y - uy * 4 + ux * 6} ${x - ux * 4 + uy * 6},${y - uy * 4 - ux * 6}` };
  };
  const preset = (Object.keys(PRESETS) as (keyof typeof PRESETS)[]).find(k => PRESETS[k].every((p, i) => p[0] === v[i][0] && p[1] === v[i][1]));
  const coords = (p: Pt) => `(${fmt(p[0])}, ${fmt(p[1])})`;

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group"
          aria-label={t.figure(v.map((p, i) => `${NAMES[i]}(${fmt(p[0], 1)}, ${fmt(p[1], 1)})`).join(t.sep))}>
          <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
          {Array.from({ length: HI - LO + 1 }, (_, i) => LO + i).map(k => <g key={k}>
            <line x1={X(k)} y1={0} x2={X(k)} y2={H} className={f.sLine} strokeWidth={0.5} />
            <line x1={0} y1={Y(k)} x2={W} y2={Y(k)} className={f.sLine} strokeWidth={0.5} />
          </g>)}
          <line x1={0} y1={Y(0)} x2={W} y2={Y(0)} className={f.sMuted} strokeWidth={0.8} />
          <line x1={X(0)} y1={0} x2={X(0)} y2={H} className={f.sMuted} strokeWidth={0.8} />
          <polygon points={v.map(p => `${X(p[0])},${Y(p[1])}`).join(' ')} className={f.fSoft} />
          <g clipPath={`url(#${clip})`}>
            {big && <polygon points={bigTriangle(A, B, C).map(p => `${X(p[0])},${Y(p[1])}`).join(' ')} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />}
            {show.O && <>
              {sides.map(([, q, s], i) => <Through key={i} p={[(q[0] + s[0]) / 2, (q[1] + s[1]) / 2]} d={[q[1] - s[1], s[0] - q[0]]} className={CLASS.O.s} />)}
              <circle cx={X(O[0])} cy={Y(O[1])} r={R * U} className={CLASS.O.s} strokeWidth={1.5} />
            </>}
            {show.I && <>
              {sides.map(([p, q, s], i) => <Seg key={i} p={p} q={bisectorFoot(p, q, s)} className={CLASS.I.s} />)}
              <circle cx={X(I[0])} cy={Y(I[1])} r={r * U} className={CLASS.I.s} strokeWidth={1.5} />
            </>}
            {show.G && sides.map(([p, q, s], i) => <Seg key={i} p={p} q={[(q[0] + s[0]) / 2, (q[1] + s[1]) / 2]} className={CLASS.G.s} width={1.5} />)}
            {show.H && sides.map(([p, q, s], i) => {
              const { F, t: along } = foot(p, q, s);
              // Where H lies on the altitude (0 at the vertex, 1 at the foot).
              const dx = F[0] - p[0], dy = F[1] - p[1], at = ((Hc[0] - p[0]) * dx + (Hc[1] - p[1]) * dy) / (dx * dx + dy * dy || 1);
              return <g key={i}>
                <Seg p={p} q={F} className={CLASS.H.s} width={1.5} />
                {(along < 0 || along > 1) && <Seg p={along < 0 ? q : s} q={F} className={f.sMuted} dashed />}
                {at > 1 && <Seg p={F} q={Hc} className={CLASS.H.s} dashed />}
                {at < 0 && <Seg p={p} q={Hc} className={CLASS.H.s} dashed />}
              </g>;
            })}
            {euler && !together && <Through p={O} d={dist(O, Hc) > 1e-9 ? [Hc[0] - O[0], Hc[1] - O[1]] : [1, 0]} className={f.sText} dashed />}
          </g>
          <polygon points={v.map(p => `${X(p[0])},${Y(p[1])}`).join(' ')} className={f.sText} strokeWidth={2} strokeLinejoin="round" />
          {drawn.map(c => {
            const p = points[c];
            // A centre on a vertex (H at the right angle of a right triangle) would hide under the grip's dot, so it
            // is drawn as a ring around the grip instead.
            if (inView(p)) return v.some(q => dist(p, q) * U < 6)
              ? <circle key={c} cx={X(p[0])} cy={Y(p[1])} r={10} className={CLASS[c].s} strokeWidth={2.5} pointerEvents="none" />
              : <circle key={c} cx={X(p[0])} cy={Y(p[1])} r={4.5} className={CLASS[c].f} />;
            const e = edge(p);
            return <g key={c}>
              <polygon points={e.head} className={CLASS[c].f} />
              <text x={e.x + (e.x > W / 2 ? -14 : 14)} y={e.y + (e.y > H / 2 ? -8 : 16)} textAnchor="middle" className={CLASS[c].t}>{c}</text>
            </g>;
          })}
          {labels.map(l => <text key={l.c} x={l.x} y={l.y} className={CLASS[l.c].t} fontWeight={700}>{l.c}</text>)}
          {v.map((p, i) => {
            const dx = X(p[0]) - X(g[0]), dy = Y(p[1]) - Y(g[1]), len = Math.hypot(dx, dy) || 1;
            return <g key={i}>
              <g data-grip={i} className={f.grip} tabIndex={0} role="slider" aria-label={t.grip(NAMES[i])} aria-valuemin={-5} aria-valuemax={5} aria-valuenow={p[0]}
                aria-valuetext={`${NAMES[i]}(${fmt(p[0], 1)}, ${fmt(p[1], 1)})`} onKeyDown={onKey(i)}>
                <circle cx={X(p[0])} cy={Y(p[1])} r={22} fill="transparent" />
                <circle cx={X(p[0])} cy={Y(p[1])} r={6} className={f.fText} />
              </g>
              <text x={X(p[0]) + dx / len * 16} y={Y(p[1]) + dy / len * 16 + 4} textAnchor="middle" className={f.tText} fontWeight={700}>{NAMES[i]}</text>
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{t.kindLine(t.kinds[shape.kind], NAMES[shape.at], fmt(shape.max, 1))}</span>
        {drawn.map(c => {
          const p = points[c];
          const note = !inView(p) ? t.outView : (c === 'O' || c === 'H') && !inside(p, A, B, C) ? t.outside[c] : '';
          return <span key={c} className={f.line}><b>{c}{coords(p)}</b>{note && `${t.sep}${note}`}</span>;
        })}
        {euler && <span className={f.line}>{together ? <b>{t.overlap}</b> : <>OG = <b>{fmt(dist(O, G))}</b>{t.sep}GH = <b>{fmt(dist(G, Hc))}</b>{t.twice}</>}</span>}
        {thin && <span className={f.warnLine}>{t.thin}</span>}
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 .75rem' }}>
        {(['H', 'O', 'G', 'I'] as Center[]).map(c => <label key={c} style={{ display: 'flex', alignItems: 'center', gap: '.4rem', minHeight: 44 }}>
          <input type="checkbox" checked={show[c]} onChange={e => setShow({ ...show, [c]: e.target.checked })} />{t.names[c]}
        </label>)}
        <label style={{ display: 'flex', alignItems: 'center', gap: '.4rem', minHeight: 44 }}>
          <input type="checkbox" checked={big} onChange={e => setBig(e.target.checked)} />{t.big}
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '.4rem', minHeight: 44 }}>
          <input type="checkbox" checked={euler} onChange={e => setEuler(e.target.checked)} />{t.euler}
        </label>
      </div>
      <div className={`${f.row} ${f.strip}`}>
        {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).filter(k => k !== 'right').map(k => <button key={k} type="button" className={f.button} aria-pressed={preset === k}
          onClick={() => { setV(PRESETS[k]); setThin(false); }}>{t.presets[k]}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'drag': () => <Drag />,
};
