import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { degText, exteriorAngle, interiorAngle, interiorSum, randomGaps, regularGaps, sideHeading, vertexAngles } from './polygon-math';

// angles/polygon's demos: a polygon inscribed in a circle (radius 110px), n from 3 to 12, regular or with its vertices
// moved at random along the circle ("distort"). turn (step 1): the diagonals from vertex A and the n − 2 triangles, the
// interior angles and their sum. turn:exterior (step 4): the exterior angles, which "gather" (0.8 s) at the centre into
// one full turn. Scrubbing the figure sideways changes n.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    turn: '頂点の数を変えて、三角形の数と内角の和を見る', exterior: '外角を1か所に集めて、和が 360° になるのを見る',
    n: '頂点の数 n', distort: 'ゆがめる', regular: '正多角形にもどす', gather: '集める', back: 'もどす',
    figure: (n: number) => `円に内接する ${n} 角形の図`,
    split: (n: number, sum: string) => `対角線 ${n - 3} 本、三角形 ${n - 2} 個 → 内角の和 180° × ${n - 2} = ${sum}°`,
    same: 'ゆがめても、内角の和は同じです。',
    extSum: (n: number, sum: number) => `外角の和 = 180° × n − 内角の和 = 180° × ${n} − ${sum}° = 360°`,
    gathered: '外角の和 360°：すき間なく1回転分の円になりました。',
  },
  en: {
    turn: 'Change the number of vertices and watch the triangles and the angle sum', exterior: 'Gather the exterior angles in one place and see that they make 360°',
    n: 'Number of vertices n', distort: 'Distort', regular: 'Back to regular', gather: 'Gather', back: 'Put back',
    figure: (n: number) => `A polygon with ${n} vertices inscribed in a circle`,
    split: (n: number, sum: string) => `${n - 3} diagonal${n - 3 === 1 ? '' : 's'}, ${n - 2} triangle${n - 2 === 1 ? '' : 's'} → sum of interior angles 180° × ${n - 2} = ${sum}°`,
    same: 'Distorting it leaves the sum of the interior angles unchanged.',
    extSum: (n: number, sum: number) => `Sum of exterior angles = 180° × n − interior sum = 180° × ${n} − ${sum}° = 360°`,
    gathered: 'Sum of exterior angles 360°: they fill one full turn with no gaps.',
  },
  zh: {
    turn: '改变顶点数，看三角形的个数和内角和', exterior: '把外角集中到一处，看它们的和是 360°',
    n: '顶点数 n', distort: '变形', regular: '恢复正多边形', gather: '集中', back: '放回',
    figure: (n: number) => `内接于圆的 ${n} 边形`,
    split: (n: number, sum: string) => `对角线 ${n - 3} 条，三角形 ${n - 2} 个 → 内角和 180° × ${n - 2} = ${sum}°`,
    same: '变形之后，内角和也不变。',
    extSum: (n: number, sum: number) => `外角和 = 180° × n − 内角和 = 180° × ${n} − ${sum}° = 360°`,
    gathered: '外角和 360°: 无缝地拼成了转一整圈的圆。',
  },
} as const;

// A sideways move of 6px or more (more sideways than up or down) scrubs; a tap changes nothing, and a vertical move is
// left to the page's scrolling.
function useScrub(W: number, scrub: (dx: number, start: boolean) => void) {
  const ref = useRef<SVGSVGElement>(null);
  const on = useRef(scrub);
  on.current = scrub;
  const drag = useRef<{ on: boolean; id: number; x: number; y: number } | null>(null);
  const end = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };
  return {
    ref,
    onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
      if (!event.button) drag.current = { on: false, id: event.pointerId, x: event.clientX, y: event.clientY };
    },
    onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
      const d = drag.current;
      if (!d || d.id !== event.pointerId) return;
      if (!d.on) {
        const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
        if (dx < 6 || dx <= dy) { if (dy > 10) drag.current = null; return; }
        d.on = true;
        d.x = event.clientX;
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
        on.current(0, true);
        return;
      }
      const rect = ref.current!.getBoundingClientRect();
      on.current((event.clientX - d.x) * W / (rect.width || W), false);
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

const W = 340, H = 330, CX = 170, CY = 165, R = 110;
const rad = (deg: number) => deg * Math.PI / 180;
const at = (x: number, y: number, r: number, deg: number) => [x + r * Math.cos(rad(deg)), y - r * Math.sin(rad(deg))] as const;
const NAMES = 'ABCDEFGHIJKL';
const FILLS = [{ fill: 'var(--accent)', fillOpacity: 0.16 }, { fill: 'var(--success)', fillOpacity: 0.18 }, { fill: 'var(--muted)', fillOpacity: 0.2 }];

// A wedge of radius r at (x, y) from direction a0 to a1 (counterclockwise).
const wedge = (x: number, y: number, r: number, a0: number, a1: number) => {
  const [x0, y0] = at(x, y, r, a0), [x1, y1] = at(x, y, r, a1);
  return `M${x.toFixed(1)} ${y.toFixed(1)}L${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 0 ${x1.toFixed(1)} ${y1.toFixed(1)}Z`;
};

function Polygon({ variant }: { variant: 'turn' | 'exterior' }) {
  const t = TEXT[lang(useLocale())];
  const [n, setN] = useState(7);
  const [gaps, setGaps] = useState(() => regularGaps(7));
  const [target, setTarget] = useState(0); // 1: the exterior angles gathered at the centre
  const [p, setP] = useState(0);
  const reduced = useReducedMotion();
  const regular = gaps.every(g => Math.abs(g - 360 / n) < 1e-9);

  const changeN = (next: number) => { setN(next); setGaps(regularGaps(next)); setTarget(0); setP(0); };
  const base = useRef(n);
  const pointer = useScrub(W, (dx, start) => {
    if (start) base.current = n;
    else { const next = Math.max(3, Math.min(12, base.current + Math.round(dx / 24))); if (next !== n) changeN(next); }
  });

  // The gathering, 0.8 s each way (at once when less motion is asked for).
  const now = useRef(p);
  now.current = p;
  useEffect(() => {
    if (reduced) { setP(target); return; }
    let raf = 0;
    const from = now.current, startTime = performance.now();
    const frame = (time: number) => {
      const k = Math.min(1, (time - startTime) / 800), eased = k * k * (3 - 2 * k);
      setP(from + (target - from) * eased);
      if (k < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);

  const angles = vertexAngles(gaps);
  const pts = angles.map(a => at(CX, CY, R, a));
  const sum = interiorSum(n);
  const poly = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  let picture;
  if (variant === 'turn') {
    picture = <>
      {Array.from({ length: n - 2 }, (_, i) => <polygon key={`t${i}`} points={[pts[0], pts[i + 1], pts[i + 2]].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}
        style={{ ...FILLS[i % 2], stroke: 'none' }} />)}
      {Array.from({ length: Math.max(0, n - 3) }, (_, i) => <line key={`d${i}`} x1={pts[0][0]} y1={pts[0][1]} x2={pts[i + 2][0]} y2={pts[i + 2][1]} className={f.sAccent} strokeWidth={1.5} />)}
      <polygon points={poly} className={f.sText} strokeWidth={2} />
      {pts.map(([x, y], i) => {
        const [lx, ly] = at(CX, CY, R + 9, angles[i]), c = Math.cos(rad(angles[i])), s = Math.sin(rad(angles[i]));
        return <g key={`v${i}`}>
          <circle cx={x} cy={y} r={3} className={f.fText} />
          <text x={lx} y={ly + 4 - 9 * s} textAnchor={c > 0.35 ? 'start' : c < -0.35 ? 'end' : 'middle'} className={f.tMuted}>{degText(interiorAngle(gaps, i))}°</text>
        </g>;
      })}
      <text x={pts[0][0] - 12} y={pts[0][1] + 2} textAnchor="end" className={f.tText} fontWeight={700}>{NAMES[0]}</text>
    </>;
  } else {
    picture = <>
      <polygon points={poly} className={f.sText} strokeWidth={2} />
      {pts.map(([x, y], i) => {
        const h0 = sideHeading(gaps, (i - 1 + n) % n), h1raw = sideHeading(gaps, i);
        const h1 = h1raw < h0 ? h1raw + 360 : h1raw;
        const [ex, ey] = at(x, y, 24, h0);
        const [lx, ly] = at(x, y, 31, (h0 + h1) / 2);
        const gx = x + (CX - x) * p, gy = y + (CY - y) * p;
        return <g key={`e${i}`}>
          <path d={wedge(gx, gy, p > 0 ? 16 + 24 * p : 16, h0, h1)} style={{ ...FILLS[n % 2 && i === n - 1 ? 2 : i % 2], stroke: 'var(--accent)', strokeWidth: 1 }} />
          {p < 0.05 && <line x1={x} y1={y} x2={ex} y2={ey} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5}  />}
          {p < 0.05 && <text x={lx} y={ly + 4} textAnchor="middle" className={f.tAccent} style={{ fontSize: 11 }}>{degText(exteriorAngle(gaps, i))}°</text>}
          <circle cx={x} cy={y} r={3} className={f.fText} />
        </g>;
      })}
      {p > 0.98 && <circle cx={CX} cy={CY} r={40} className={f.sOk} strokeWidth={2} />}
    </>;
  }

  return (
    <DemoCard title={variant === 'turn' ? t.turn : t.exterior}>
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.figure(n)}>
          <circle cx={CX} cy={CY} r={R} className={`${f.sLine} ${f.dash}`} />
          {picture}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        {variant === 'turn' ? <>
          <span className={f.big}>{t.split(n, String(sum))}</span>
          {!regular && <span className={f.line}>{t.same}</span>}
        </> : <>
          <span className={f.big}>{t.extSum(n, sum)}</span>
          {p > 0.98 && <span className={f.line} style={{ color: 'var(--success)', fontWeight: 700 }}>{t.gathered}</span>}
        </>}
      </p>
      <DemoStepper label={t.n} valueText={String(n)} min={3} max={12} step={1} value={n} onChange={changeN} />
      <div className={`${f.row} ${f.strip}`}>
        {variant === 'exterior' && <button type="button" className={f.button} onClick={() => setTarget(target ? 0 : 1)}>{target ? t.back : t.gather}</button>}
        <button type="button" className={f.button} onClick={() => setGaps(randomGaps(n))}>{t.distort}</button>
        <button type="button" className={f.button} disabled={regular} onClick={() => setGaps(regularGaps(n))}>{t.regular}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'turn': () => <Polygon variant="turn" />,
  'turn:exterior': () => <Polygon variant="exterior" />,
};
