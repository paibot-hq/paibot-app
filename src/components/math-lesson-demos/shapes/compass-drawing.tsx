import { useState, type CSSProperties } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { PRESETS, START, arcs, fitScale, kind, meet, numText } from './compass-drawing-math';

// shapes/compass-drawing's demo. triangle-arcs (step 3): side BC (a cm) and two compass openings, b about B and c about C;
// the arcs' crossing point is A. Change the three lengths and watch A move; when b + c is not more than a (or b and c
// differ by a or more) there is no triangle. The view is rescaled to fit (at most 30px a cm).

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: 'コンパスで、3つの辺の長さから三角形をかく',
    a: 'BC の長さ a', b: 'B を中心にした開き b', c: 'C を中心にした開き c',
    fromB: (x: string) => `B から A まで ${x} cm（B を中心にした開き）`,
    fromC: (x: string) => `C から A まで ${x} cm（C を中心にした開き）`,
    openB: (x: string) => `B を中心にした開き ${x} cm`,
    openC: (x: string) => `C を中心にした開き ${x} cm`,
    sides: (a: string, b: string, c: string) => `3つの辺は ${a} cm、${b} cm、${c} cm`,
    then: '。',
    equilateral: '正三角形です。',
    isosceles: '二等辺三角形です。',
    none: '2つの円の一部が交わらないので、この長さでは三角形がかけません。',
    line: '交わる点が BC と同じ直線の上にくるので、三角形になりません。',
    presets: { start: '本文の三角形（6・4.5・3.5）', equilateral: '正三角形（5・5・5）', isosceles: '二等辺三角形（a＝4、b＝6、c＝6）', none: 'かけない例（a＝6、b＝2、c＝3）' },
    fig: (a: string, b: string, c: string, ok: boolean) => `辺 BC ${a} cm と、B を中心にした半径 ${b} cm、C を中心にした半径 ${c} cm の円の一部。${ok ? '交わる点が A です。' : '三角形はかけません。'}`,
  },
  en: {
    title: 'Draw a triangle from its 3 side lengths with a compass',
    a: 'Length of BC (a)', b: 'Opening at B (b)', c: 'Opening at C (c)',
    fromB: (x: string) => `B to A: ${x} cm (the opening centered at B)`,
    fromC: (x: string) => `C to A: ${x} cm (the opening centered at C)`,
    openB: (x: string) => `Opening centered at B: ${x} cm`,
    openC: (x: string) => `Opening centered at C: ${x} cm`,
    sides: (a: string, b: string, c: string) => `The 3 sides are ${a} cm, ${b} cm and ${c} cm`,
    then: '. ',
    equilateral: 'It is an equilateral triangle.',
    isosceles: 'It is an isosceles triangle.',
    none: "The 2 arcs don't cross, so you can't draw a triangle with these lengths.",
    line: 'The crossing point is on the same straight line as BC, so it is not a triangle.',
    presets: { start: "The lesson's triangle (6, 4.5, 3.5)", equilateral: 'Equilateral (5, 5, 5)', isosceles: 'Isosceles (a = 4, b = 6, c = 6)', none: "Can't be drawn (a = 6, b = 2, c = 3)" },
    fig: (a: string, b: string, c: string, ok: boolean) => `Side BC of ${a} cm, an arc of radius ${b} cm centered at B and one of radius ${c} cm centered at C. ${ok ? 'Where they cross is A.' : 'No triangle can be drawn.'}`,
  },
  zh: {
    title: '用圆规，根据 3 条边的长度画三角形',
    a: 'BC 的长 a', b: '以 B 为圆心张开 b', c: '以 C 为圆心张开 c',
    fromB: (x: string) => `从 B 到 A ${x} cm（以 B 为圆心张开的长度）`,
    fromC: (x: string) => `从 C 到 A ${x} cm（以 C 为圆心张开的长度）`,
    openB: (x: string) => `以 B 为圆心张开 ${x} cm`,
    openC: (x: string) => `以 C 为圆心张开 ${x} cm`,
    sides: (a: string, b: string, c: string) => `3 条边是 ${a} cm、${b} cm、${c} cm`,
    then: '。',
    equilateral: '是等边三角形。',
    isosceles: '是等腰三角形。',
    none: '两段圆弧不相交，用这些长度画不出三角形。',
    line: '交点和 BC 在同一条直线上，所以不成三角形。',
    presets: { start: '课文中的三角形（6、4.5、3.5）', equilateral: '等边三角形（5、5、5）', isosceles: '等腰三角形（a=4、b=6、c=6）', none: '画不出的例子（a=6、b=2、c=3）' },
    fig: (a: string, b: string, c: string, ok: boolean) => `边 BC ${a} cm，以 B 为圆心、半径 ${b} cm 的圆弧和以 C 为圆心、半径 ${c} cm 的圆弧。${ok ? '交点是 A。' : '画不出三角形。'}`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const W = 320, H = 200;
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const rad = (d: number) => (d * Math.PI) / 180;

// A compass needle standing on (x, y), and a pencil tip touching (x, y) from the upper right.
const Needle = ({ x, y }: { x: number; y: number }) => <g>
  <line x1={x - 5} y1={y - 22} x2={x} y2={y - 2} className={f.sMuted} strokeWidth={2.5} strokeLinecap="round" />
  <circle cx={x - 5} cy={y - 23} r={2.5} className={f.fMuted} />
</g>;
const Pencil = ({ x, y }: { x: number; y: number }) => <g transform={`translate(${x},${y}) rotate(35)`}>
  <polygon points="0,-1 -4,-9 4,-9" style={{ fill: 'var(--text)' }} />
  <rect x={-4} y={-28} width={8} height={19} rx={1.5} style={{ fill: 'var(--accent)', fillOpacity: 0.8 }} />
</g>;

function TriangleArcs() {
  const lang = useLang(), t = T[lang];
  const [len, setLen] = useState(START);
  const { a, b, c } = len;
  const m = meet(a, b, c);
  const fit = fitScale(a, b, c, W, H);
  const s = fit.scale;
  const ox = (W - (fit.maxX - fit.minX) * s) / 2 - fit.minX * s;
  const oy = (H + fit.maxY * s) / 2;
  const X = (x: number) => ox + x * s, Y = (y: number) => oy - y * s;
  const ok = m.kind === 'point';
  const A = m.kind === 'none' ? null : [X(m.x), Y(m.y)] as const;
  const B = [X(0), Y(0)] as const, C = [X(a), Y(0)] as const;
  const G = A ? [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3] as const : [(B[0] + C[0]) / 2, B[1] - 20] as const;
  // A label `d` px from point p, away from G.
  const away = (p: readonly [number, number], d: number) => {
    const dx = p[0] - G[0], dy = p[1] - G[1], n = Math.hypot(dx, dy) || 1;
    return [p[0] + (dx / n) * d, p[1] + (dy / n) * d + 4] as const;
  };
  const sideLabel = (p: readonly [number, number], q: readonly [number, number], text: string) => {
    const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as const, [x, y] = away(mid, 14);
    return <text x={x} y={y} textAnchor="middle" className={f.tAccent} style={halo}>{text}</text>;
  };
  const triKind = ok ? kind(a, b, c) : null;
  const set = (key: 'a' | 'b' | 'c') => (x: number) => setLen(l => ({ ...l, [key]: x }));

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.fig(numText(a), numText(b), numText(c), ok)}>
          {arcs(a, b, c).map((arc, i) => {
            const cx = X(arc.cx), cy = Y(0), r = arc.r * s;
            const p1 = [cx + r * Math.cos(rad(arc.from)), cy - r * Math.sin(rad(arc.from))], p2 = [cx + r * Math.cos(rad(arc.to)), cy - r * Math.sin(rad(arc.to))];
            return <path key={i} d={`M${p1[0]},${p1[1]} A${r},${r} 0 0 0 ${p2[0]},${p2[1]}`} className={f.sMuted} strokeWidth={1.5} />;
          })}
          {ok && A && <polygon points={`${A[0]},${A[1]} ${B[0]},${B[1]} ${C[0]},${C[1]}`} style={{ fill: 'var(--accent)', fillOpacity: 0.1, stroke: 'var(--text)', strokeWidth: 2.2, strokeLinejoin: 'round' }} />}
          <line x1={B[0]} y1={B[1]} x2={C[0]} y2={C[1]} className={f.sText} strokeWidth={3} strokeLinecap="round" />
          {ok && A && <>{sideLabel(A, B, `${numText(b)} cm`)}{sideLabel(A, C, `${numText(c)} cm`)}</>}
          {sideLabel(B, C, `${numText(a)} cm`)}
          <Needle x={B[0]} y={B[1]} /><Needle x={C[0]} y={C[1]} />
          <circle cx={B[0]} cy={B[1]} r={4} className={f.fText} /><circle cx={C[0]} cy={C[1]} r={4} className={f.fText} />
          {A && <>
            <circle cx={A[0]} cy={A[1]} r={ok ? 6 : 5} style={ok ? { fill: 'var(--accent)' } : { fill: 'none', stroke: 'var(--error)', strokeWidth: 2.5 }} />
            {ok && <Pencil x={A[0]} y={A[1]} />}
            {ok && (() => { const [x, y] = away(A, 14); return <text x={x - 10} y={y} textAnchor="middle" className={f.tText} style={{ ...halo, fontWeight: 700 }}>A</text>; })()}
          </>}
          {(() => { const [x, y] = away(B, 12); return <text x={x} y={y} textAnchor="middle" className={f.tText} style={{ ...halo, fontWeight: 700 }}>B</text>; })()}
          {(() => { const [x, y] = away(C, 12); return <text x={x} y={y} textAnchor="middle" className={f.tText} style={{ ...halo, fontWeight: 700 }}>C</text>; })()}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{ok ? t.fromB(numText(b)) : t.openB(numText(b))}</span>
        <span className={f.line}>{ok ? t.fromC(numText(c)) : t.openC(numText(c))}</span>
        {ok
          ? <span className={f.big}>{t.sides(numText(a), numText(b), numText(c))}{triKind === 'equilateral' ? t.then + t.equilateral : triKind === 'isosceles' ? t.then + t.isosceles : ''}</span>
          : <span className={f.warnLine} style={{ fontWeight: 700 }}>{m.kind === 'none' ? t.none : t.line}</span>}
      </p>
      <div>
        <DemoStepper label={t.a} valueText={`${numText(a)} cm`} min={3} max={7} step={0.5} value={a} onChange={set('a')} />
        <DemoStepper label={t.b} valueText={`${numText(b)} cm`} min={1} max={7} step={0.5} value={b} onChange={set('b')} />
        <DemoStepper label={t.c} valueText={`${numText(c)} cm`} min={1} max={7} step={0.5} value={c} onChange={set('c')} />
      </div>
      <div className={f.row}>
        {PRESETS.map(p => <button key={p.key} type="button" className={f.button} aria-pressed={a === p.a && b === p.b && c === p.c}
          onClick={() => setLen({ a: p.a, b: p.b, c: p.c })}>{t.presets[p.key]}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'triangle-arcs': () => <TriangleArcs />,
};
