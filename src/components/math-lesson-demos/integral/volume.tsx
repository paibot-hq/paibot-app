import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { CURVES, N_MAX, diskSum, disks, equalScale } from './volume-math';

// integral/volume's disks demo (step 2): the solid made by turning y = √(4 − x²) (a sphere) or y = 1/x about the x-axis,
// seen from the side, filled with n disks of equal thickness (radius f at each piece's middle). Change n with the slider or
// by scrubbing sideways; the disks' total volume heads for the exact volume.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    title: '円板の枚数を増やして、回転体の体積に近づける',
    aria: (c: string, n: number, s: string) => `${c} を x 軸のまわりに回した立体を真横から見た図と、${n} 枚の円板。円板の体積の和 ${s}`,
    disks: '円板の枚数 n', sum: '円板の体積の和', exact: '正確な体積', diff: '差', sphere: '球',
    hint: '図を横になぞっても n を変えられます。',
  },
  en: {
    title: 'Add more disks and approach the volume of the solid of revolution',
    aria: (c: string, n: number, s: string) => `Side view of the solid made by rotating ${c} about the x-axis, with ${n} disks. Total volume of the disks ${s}`,
    disks: 'Number of disks n', sum: 'Total volume of the disks', exact: 'Exact volume', diff: 'Difference', sphere: 'Sphere',
    hint: 'You can also slide sideways across the figure to change n.',
  },
  zh: {
    title: '增加圆盘的个数，逼近旋转体的体积',
    aria: (c: string, n: number, s: string) => `把 ${c} 绕 x 轴旋转所得立体的侧视图，以及 ${n} 个圆盘。圆盘体积之和 ${s}`,
    disks: '圆盘的个数 n', sum: '圆盘体积之和', exact: '准确的体积', diff: '差', sphere: '球',
    hint: '在图上横向滑动也能改变 n。',
  },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function Disks() {
  const t = T[useLang()];
  const [which, setWhich] = useState(0);
  const curve = CURVES[which];
  const [n, setN] = useState(4);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width;
  const g = { l: 8, r: 8, t: 8, b: 8 };
  // x and y to one scale (at most 260px high), so that the sphere's side view is a circle.
  const { height: h, X, Y } = equalScale(curve.view, w, 260, g);
  const { x: [x0, x1], y: [y0, y1] } = curve.view;
  // The curve's name, just above the top of its arc (x = 0 on the sphere, x = 1 on 1/x), clear of the end lines.
  const peak = curve.key === 'sphere' ? 0 : curve.a;
  const list = disks(curve, n), sum = diskSum(curve, n);
  let upper = '', lower = '';
  for (let i = 0; i <= 160; i++) {
    const x = curve.a + (curve.b - curve.a) * i / 160, y = curve.f(x);
    upper += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`;
    lower += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(-y).toFixed(1)}`;
  }
  const plain = n > 25;
  const sumText = fmt(sum, 3);

  const drag = useRef<{ x: number; y: number; id: number; on: boolean; n0: number } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    setN(clamp(d.n0 + Math.round((event.clientX - d.x) / 8), 1, N_MAX));
  };
  const stop = () => { drag.current = null; };
  // A press that left the figure and was let go outside never sends pointerup here: drop it once no button is held.
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => { if (!event.buttons) { stop(); return; } onPointerMove(event); };

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, n0: n }; }}
        onPointerMove={onMove} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onPointerLeave={stop}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.aria(curve.label, n, sumText)}>
          <line x1={X(x0)} x2={X(x1)} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          <line x1={X(0)} x2={X(0)} y1={Y(y1)} y2={Y(y0)} className={f.sMuted} />
          <text x={X(x1) - 2} y={Y(0) - 5} textAnchor="end" className={f.tMuted}>x</text>
          <text x={X(0) - 5} y={Y(y1) + 11} textAnchor="end" className={f.tMuted}>y</text>
          {list.map((d, i) => {
            const left = X(d.x), right = X(d.x + d.dx), top = Y(d.r), bottom = Y(-d.r);
            return <g key={i}>
              <rect x={left} y={top} width={Math.max(0.5, right - left)} height={bottom - top}
                style={{ fill: 'var(--accent)', fillOpacity: 0.3, stroke: plain ? 'none' : 'var(--accent)', strokeWidth: 1 }} />
              {!plain && <ellipse cx={right} cy={Y(0)} rx={Math.min(6, 0.3 * (right - left))} ry={(bottom - top) / 2} className={f.sAccent} strokeWidth={1.2} />}
            </g>;
          })}
          <line x1={X(curve.a)} x2={X(curve.a)} y1={Y(y1)} y2={Y(y0)} className={f.sMuted} strokeWidth={0.8} />
          <line x1={X(curve.b)} x2={X(curve.b)} y1={Y(y1)} y2={Y(y0)} className={f.sMuted} strokeWidth={0.8} />
          <path d={upper} className={f.sText} strokeWidth={2} />
          <path d={lower} className={`${f.sText} ${f.dash}`} strokeWidth={1.5} />
          <text x={X(peak) + 6} y={Y(curve.f(peak)) - 8} className={f.tText}>{curve.label}</text>
        </svg>
      </div>
      <DemoStepper label={t.disks} valueText={String(n)} min={1} max={N_MAX} step={1} value={n} onChange={v => setN(clamp(v, 1, N_MAX))} />
      <div className={f.row} role="group" aria-label="f(x)">
        {CURVES.map((c, i) => <button key={c.key} type="button" className={f.button} aria-pressed={which === i} onClick={() => { setWhich(i); setN(4); }}>
          {c.key === 'sphere' ? `${t.sphere} ${c.label}` : c.label}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>n = <b>{n}</b></span>
        <span className={f.big}>{t.sum} πΣ{'{'}f(m){'}'}²Δx = {sumText}</span>
        <span className={f.line}>{t.exact} {curve.exactText} ≈ <b>{fmt(curve.exact, 3)}</b>　{t.diff} {fmt(sum - curve.exact, 3)}</span>
        <span className={f.line}>{t.hint}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'disks': () => <Disks />,
};
