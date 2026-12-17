import { useId, useState, type CSSProperties } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { numText } from './compass-drawing-math';
import { BC, MAX, MIN, START, rule, vertexA } from './congruent-drawing-math';

// shapes/congruent-drawing's demo. compass (step 0): side BC is 7 cm; arcs of radius AB about B and CA about C (1 to 8 cm).
// Where they cross above BC is vertex A, one point only; when AB + CA is 7 cm or less there is no triangle.

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: '3つの辺の長さから、頂点Aを1つに決める',
    ab: '辺AB の長さ（点B を中心にした円の半径）',
    ca: '辺CA の長さ（点C を中心にした円の半径）',
    yes: (ab: string, ca: string) => `AB ${ab} cm、BC 7 cm、CA ${ca} cm の三角形がかけます`,
    one: '点A は、辺BC より上の側に1つだけ決まります。',
    none: '2つの円の一部が交わりません。三角形はかけません',
    onBC: '交わる点が辺BCの上にあります。三角形になりません',
    onExt: '交わる点が辺BCをのばした直線の上にあります。三角形になりません',
    sum: (ab: string, ca: string, s: string) => `AB ＋ CA ＝ ${ab} ＋ ${ca} ＝ ${s} cm（辺BC は 7 cm）`,
    diff: (p: string, q: string, x: string, y: string, d: string) => `${p} − ${q} ＝ ${x} − ${y} ＝ ${d} cm（辺BC と同じ長さ）`,
    fig: (ab: string, ca: string) => `辺BC 7 cm と、点B を中心にした半径 ${ab} cm の円の一部、点C を中心にした半径 ${ca} cm の円の一部。`,
  },
  en: {
    title: 'From 3 side lengths, vertex A is settled as one point',
    ab: 'Side AB (radius of the arc centered at B)',
    ca: 'Side CA (radius of the arc centered at C)',
    yes: (ab: string, ca: string) => `You can draw a triangle with AB ${ab} cm, BC 7 cm, CA ${ca} cm`,
    one: 'Point A is settled as exactly one point above side BC.',
    none: "The two arcs don't cross. You can't draw a triangle",
    onBC: 'The crossing point is on side BC. It is not a triangle',
    onExt: 'The crossing point is on the line that extends side BC. It is not a triangle',
    sum: (ab: string, ca: string, s: string) => `AB + CA = ${ab} + ${ca} = ${s} cm (side BC is 7 cm)`,
    diff: (p: string, q: string, x: string, y: string, d: string) => `${p} − ${q} = ${x} − ${y} = ${d} cm (the same length as side BC)`,
    fig: (ab: string, ca: string) => `Side BC of 7 cm, an arc of radius ${ab} cm centered at B and an arc of radius ${ca} cm centered at C.`,
  },
  zh: {
    title: '根据 3 条边的长度，顶点 A 只能确定一个',
    ab: '边 AB 的长（以点 B 为圆心的弧的半径）',
    ca: '边 CA 的长（以点 C 为圆心的弧的半径）',
    yes: (ab: string, ca: string) => `能画出 AB ${ab} cm、BC 7 cm、CA ${ca} cm 的三角形`,
    one: '点 A 在边 BC 的上方，只能确定一个。',
    none: '两段弧不相交。画不出三角形',
    onBC: '交点在边 BC 上。不成三角形',
    onExt: '交点在边 BC 的延长线上。不成三角形',
    sum: (ab: string, ca: string, s: string) => `AB + CA = ${ab} + ${ca} = ${s} cm（边 BC 是 7 cm）`,
    diff: (p: string, q: string, x: string, y: string, d: string) => `${p} − ${q} = ${x} − ${y} = ${d} cm（和边 BC 一样长）`,
    fig: (ab: string, ca: string) => `边 BC 7 cm，以点 B 为圆心、半径 ${ab} cm 的弧，和以点 C 为圆心、半径 ${ca} cm 的弧。`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const W = 320, H = 240, PX = 20, BX = 90, CX = BX + BC * PX, BY = 200;
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };

function Compass() {
  const lang = useLang(), t = T[lang];
  const clip = useId().replace(/:/g, '');
  const [ab, setAb] = useState(START.ab);
  const [ca, setCa] = useState(START.ca);
  const m = vertexA(ab, ca);
  const A = m.kind === 'none' ? null : [BX + m.x * PX, BY - m.y * PX] as const;
  const onBC = m.kind === 'line' && m.x >= 0 && m.x <= BC;
  const message = m.kind === 'point' ? null : m.kind === 'none' ? t.none : onBC ? t.onBC : t.onExt;
  const r = rule(ab, ca);
  const compare = r.kind === 'sum' ? t.sum(numText(ab), numText(ca), numText(r.value))
    : r.abFirst ? t.diff('AB', 'CA', numText(ab), numText(ca), numText(r.value)) : t.diff('CA', 'AB', numText(ca), numText(ab), numText(r.value));
  // The upper half of each circle, cut to the figure.
  const half = (cx: number, r: number) => `M${cx - r * PX},${BY} A${r * PX},${r * PX} 0 0 1 ${cx + r * PX},${BY}`;

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.fig(numText(ab), numText(ca))}>
          <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={BY} /></clipPath></defs>
          <g clipPath={`url(#${clip})`}>
            <path d={half(BX, ab)} style={{ fill: 'none', stroke: 'var(--accent)', strokeWidth: 1.6, strokeOpacity: 0.8 }} />
            <path d={half(CX, ca)} style={{ fill: 'none', stroke: 'var(--success)', strokeWidth: 1.6, strokeOpacity: 0.8 }} />
          </g>
          {m.kind === 'point' && A && <>
            <polygon points={`${A[0]},${A[1]} ${BX},${BY} ${CX},${BY}`} style={{ fill: 'var(--accent)', fillOpacity: 0.1, stroke: 'none' }} />
            <line x1={A[0]} y1={A[1]} x2={BX} y2={BY} className={f.sText} strokeWidth={2.2} />
            <line x1={A[0]} y1={A[1]} x2={CX} y2={BY} className={f.sText} strokeWidth={2.2} />
          </>}
          {m.kind === 'line' && !onBC && A && <line x1={Math.min(A[0], BX)} x2={Math.max(A[0], CX)} y1={BY} y2={BY} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />}
          <line x1={BX} y1={BY} x2={CX} y2={BY} className={f.sText} strokeWidth={3} strokeLinecap="round" />
          <circle cx={BX} cy={BY} r={4} className={f.fText} /><circle cx={CX} cy={BY} r={4} className={f.fText} />
          <text x={BX - 8} y={BY + 18} textAnchor="middle" className={f.tText} style={{ ...halo, fontWeight: 700 }}>B</text>
          <text x={CX + 8} y={BY + 18} textAnchor="middle" className={f.tText} style={{ ...halo, fontWeight: 700 }}>C</text>
          <text x={(BX + CX) / 2} y={BY + 20} textAnchor="middle" className={f.tAccent} style={halo}>7 cm</text>
          {A && <>
            <circle cx={A[0]} cy={A[1]} r={m.kind === 'point' ? 6 : 5} style={m.kind === 'point' ? { fill: 'var(--accent)' } : { fill: 'none', stroke: 'var(--error)', strokeWidth: 2.5 }} />
            {m.kind === 'point' && <text x={A[0]} y={A[1] - 14} textAnchor="middle" className={f.tText} style={{ ...halo, fontWeight: 700 }}>A</text>}
          </>}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        {message
          ? <span className={f.warnLine} style={{ fontWeight: 700 }}>{message}</span>
          : <><span className={f.big}>{t.yes(numText(ab), numText(ca))}</span><span className={f.line}>{t.one}</span></>}
        <span className={f.line}>{compare}</span>
      </p>
      <div>
        <DemoStepper label={t.ab} valueText={`${numText(ab)} cm`} min={MIN} max={MAX} step={0.5} value={ab} onChange={setAb} />
        <DemoStepper label={t.ca} valueText={`${numText(ca)} cm`} min={MIN} max={MAX} step={0.5} value={ca} onChange={setCa} />
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'compass': () => <Compass />,
};
