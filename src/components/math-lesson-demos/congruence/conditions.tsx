import { useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { includedB, onRay, ssa } from './conditions-math';

// congruence/conditions' demo. ssa (step 5): CA = 8 across, ∠A = 30° (a ray from A), and the circle about C of radius BC:
// where it meets the ray there may be two triangles (blue △ABC, green △AB′C), one, or none. "The angle between them" puts
// the 30° at C instead (between CA and CB), and the triangle is always one. Scrubbing the figure sideways changes BC.

type Lang = 'ja' | 'en' | 'zh';
const lang = (locale: string): Lang => (locale === 'en' || locale === 'zh' ? locale : 'ja');

const TEXT = {
  ja: {
    title: 'BC の長さを変えて、三角形がいくつできるかを見る', bc: 'BC の長さ', toIncluded: '間の角にする', toSsa: '間にない角にもどす',
    figure: (bc: string) => `CA = 8、∠A = 30°、BC = ${bc} の三角形の図`,
    none: '円が半直線にとどかない：三角形はできない', right: '交点は1つ：三角形は1つ（∠B が直角）',
    two: (n: string, m: string) => `交点が2つ：AB ≒ ${n} と ${m}`, twoMore: 'CA、BC、∠A が同じでも、三角形は2通り → 合同とはいえない',
    one: '半直線の上の交点は1つ：三角形は1つ', atA: 'もう1つの交点は A と重なり、三角形になりません。', behind: 'もう1つの交点は A の左下で、半直線の上にありません。',
    included: '2組の辺とその間の角：1通りに決まる',
  },
  en: {
    title: 'Change the length of BC and see how many triangles you get', bc: 'Length of BC', toIncluded: 'Use the angle between them', toSsa: 'Back to the angle not between',
    figure: (bc: string) => `Triangles with CA = 8, ∠A = 30°, BC = ${bc}`,
    none: 'The circle does not reach the ray: no triangle', right: 'One intersection point: one triangle (∠B is a right angle)',
    two: (n: string, m: string) => `Two intersection points: AB ≈ ${n} and ${m}`, twoMore: 'Same CA, BC and ∠A, yet two triangles → not enough for congruence',
    one: 'One intersection point on the ray: one triangle', atA: 'The other intersection point is A itself, which gives no triangle.', behind: 'The other intersection point is below left of A, not on the ray.',
    included: 'Two sides and the angle between them: the triangle is fixed as one',
  },
  zh: {
    title: '改变 BC 的长度，看能得到几个三角形', bc: 'BC 的长度', toIncluded: '改成夹角', toSsa: '恢复为不是夹角的角',
    figure: (bc: string) => `CA = 8、∠A = 30°、BC = ${bc} 的三角形`,
    none: '圆碰不到射线: 不能构成三角形', right: '交点有 1 个: 三角形有 1 个（∠B 是直角）',
    two: (n: string, m: string) => `交点有 2 个: AB ≈ ${n} 和 ${m}`, twoMore: 'CA、BC、∠A 都相同，三角形却有两种 → 不能说全等',
    one: '射线上的交点有 1 个: 三角形有 1 个', atA: '另一个交点与 A 重合，构不成三角形。', behind: '另一个交点在 A 的左下方，不在射线上。',
    included: '两组边和它们的夹角: 确定为一个',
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

const W = 340, H = 215, U = 22, CA = 8, DEG = 30;
const X = (x: number) => 5 + (x + 1) * U, Y = (y: number) => H - 3 - (y + 1) * U;
const pts = (...ps: (readonly [number, number])[]) => ps.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
const num = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));

function Ssa() {
  const L = lang(useLocale()), t = TEXT[L];
  const [bc, setBc] = useState(5);
  const [included, setIncluded] = useState(false);
  const clip = `g6-ssa-${useId().replace(/:/g, '')}`;
  const sep = L === 'ja' ? '、' : L === 'zh' ? '，' : ', ';
  const base = useRef(bc);
  const pointer = useScrub(W, (dx, start) => {
    if (start) base.current = bc;
    else setBc(Math.max(3.5, Math.min(9, Math.round((base.current + dx / 32) * 2) / 2)));
  });

  const A = [0, 0] as const, C = [CA, 0] as const;
  const s = ssa(CA, DEG, bc);
  const rayEnd = onRay(16, DEG);
  let picture, status: string, extra = '', ok = false;
  if (included) {
    const B = includedB(CA, DEG, bc);
    const [cx, cy] = [X(CA), Y(0)];
    picture = <>
      <line x1={X(C[0])} y1={Y(0)} x2={X(CA - 16 * Math.cos(DEG * Math.PI / 180))} y2={Y(16 * Math.sin(DEG * Math.PI / 180))} className={f.sMuted} strokeWidth={1.5} />
      <polygon points={pts(A, B, C)} style={{ fill: 'var(--accent)', fillOpacity: 0.2, stroke: 'var(--accent)', strokeWidth: 2 }} />
      <path d={`M${cx - 26} ${cy}A26 26 0 0 1 ${cx - 26 * Math.cos(DEG * Math.PI / 180)} ${cy - 26 * Math.sin(DEG * Math.PI / 180)}`} className={f.sAccent} strokeWidth={2} />
      <text x={cx - 52} y={cy - 6} className={f.tAccent}>30°</text>
      <circle cx={X(B[0])} cy={Y(B[1])} r={4} className={f.fText} />
      <text x={X(B[0])} y={Y(B[1]) - 10} textAnchor="middle" className={f.tText}>B</text>
    </>;
    status = t.included;
    ok = true;
  } else {
    const marks: { p: [number, number]; name: string }[] = [];
    let tris = null;
    if (s.kind === 'two') {
      const B = onRay(s.far, DEG), B2 = onRay(s.near, DEG);
      tris = <>
        <polygon points={pts(A, B, C)} style={{ fill: 'var(--accent)', fillOpacity: 0.18, stroke: 'var(--accent)', strokeWidth: 2 }} />
        <polygon points={pts(A, B2, C)} style={{ fill: 'var(--success)', fillOpacity: 0.22, stroke: 'var(--success)', strokeWidth: 2 }} />
      </>;
      marks.push({ p: B, name: 'B' }, { p: B2, name: 'B′' });
      status = t.two(s.near.toFixed(1), s.far.toFixed(1));
      extra = t.twoMore;
    } else if (s.kind === 'right' || s.kind === 'one') {
      const B = onRay(s.t, DEG);
      tris = <polygon points={pts(A, B, C)} style={{ fill: 'var(--accent)', fillOpacity: 0.18, stroke: 'var(--accent)', strokeWidth: 2 }} />;
      marks.push({ p: B, name: 'B' });
      status = s.kind === 'right' ? t.right : t.one;
      if (s.kind === 'one') extra = s.degenerate ? t.atA : t.behind;
      ok = true;
    } else status = t.none;
    picture = <>
      <circle cx={X(C[0])} cy={Y(0)} r={bc * U} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} clipPath={`url(#${clip})`} />
      <line x1={X(0)} y1={Y(0)} x2={X(rayEnd[0])} y2={Y(rayEnd[1])} className={f.sText} strokeWidth={1.5} clipPath={`url(#${clip})`} />
      {tris}
      <path d={`M${X(0) + 26} ${Y(0)}A26 26 0 0 0 ${X(0) + 26 * Math.cos(DEG * Math.PI / 180)} ${Y(0) - 26 * Math.sin(DEG * Math.PI / 180)}`} className={f.sAccent} strokeWidth={2} />
      <text x={X(0) + 32} y={Y(0) - 5} className={f.tAccent}>30°</text>
      {/* Labels above the ray, up and to the left of the point: clear of A's label (below left) and of the 30° (below the
          ray), even when B′ is within 30px of A (BC = 7 or 7.5). */}
      {marks.map(({ p, name }) => <g key={name}>
        <circle cx={X(p[0])} cy={Y(p[1])} r={4} className={f.fText} />
        <text x={X(p[0]) - 4} y={Y(p[1]) - 10} textAnchor="end" className={f.tText}>{name}</text>
      </g>)}
    </>;
  }

  return (
    <DemoCard title={t.title}>
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg {...pointer} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.figure(num(bc))}>
          <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
          {picture}
          <line x1={X(0)} y1={Y(0)} x2={X(CA)} y2={Y(0)} className={f.sText} strokeWidth={2.5} />
          <circle cx={X(0)} cy={Y(0)} r={4} className={f.fText} />
          <circle cx={X(CA)} cy={Y(0)} r={4} className={f.fText} />
          <text x={X(0) - 6} y={Y(0) + 16} textAnchor="end" className={f.tText}>A</text>
          <text x={X(CA) + 6} y={Y(0) + 16} className={f.tText}>C</text>
          <text x={X(CA / 2)} y={Y(0) + 16} textAnchor="middle" className={f.tMuted}>CA = 8</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.status} data-tone={ok ? 'ok' : s.kind === 'two' && !included ? 'warn' : undefined} style={{ display: 'block' }}>{status}</span>
        {extra && <span className={f.line}>{extra}</span>}
        <span className={f.line}>{`CA = 8${sep}${included ? '∠C' : '∠A'} = 30°${sep}BC = ${num(bc)}`}</span>
      </p>
      <DemoStepper label={t.bc} valueText={num(bc)} min={3.5} max={9} step={0.5} value={bc} onChange={setBc} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={included} onClick={() => setIncluded(!included)}>{included ? t.toSsa : t.toIncluded}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'ssa': () => <Ssa />,
};
