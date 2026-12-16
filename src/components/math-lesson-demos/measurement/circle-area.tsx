import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { CUTS, HALF_CIRCUMFERENCE, RADIUS, inCircle, note, placed, rowBottom, rowTop, rowWidth, turn } from './circle-area-math';

// measurement/circle-area's demo. sectors (step 1): a circle of radius 5 cm cut into n sectors (4 to 64, two colours in
// turn); "Rearrange" moves them (about a second) into a row, pointing up and down in turn, over the dotted 15.7 × 5 cm
// rectangle. The more pieces, the closer the row is to the rectangle.

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: '細かく切って並べかえると、長方形に近づく',
    cuts: '切る数',
    arrange: '並べかえる',
    back: '円にもどす',
    length: `横 ＝ 円周の半分 ＝ 10 × 3.14 ÷ 2 ＝ ${HALF_CIRCUMFERENCE.toFixed(1)} cm`,
    width: 'たて ＝ 半径 ＝ 5 cm',
    rough: 'まだ長方形からはなれています（でこぼこです）。',
    close: 'ほとんど長方形です。',
    fig: (n: number, on: boolean) => `半径 5 cm の円を ${n} このおうぎ形に切った図。${on ? '上向きと下向きを交互にして、横一列に並べかえています。' : ''}`,
  },
  en: {
    title: 'Cut it small and rearrange: it gets closer to a rectangle',
    cuts: 'Pieces',
    arrange: 'Rearrange',
    back: 'Back to the circle',
    length: `Length = half the circumference = 10 × 3.14 ÷ 2 = ${HALF_CIRCUMFERENCE.toFixed(1)} cm`,
    width: 'Width = radius = 5 cm',
    rough: 'Still far from a rectangle (it is bumpy).',
    close: 'Almost a rectangle.',
    fig: (n: number, on: boolean) => `A circle with radius 5 cm cut into ${n} sectors.${on ? ' They are rearranged in a row, pointing up and down in turn.' : ''}`,
  },
  zh: {
    title: '切成小块重新拼，就接近长方形',
    cuts: '切的份数',
    arrange: '重新拼',
    back: '变回圆',
    length: `长 ＝ 圆周长的一半 ＝ 10 × 3.14 ÷ 2 ＝ ${HALF_CIRCUMFERENCE.toFixed(1)} cm`,
    width: '宽 ＝ 半径 ＝ 5 cm',
    rough: '离长方形还差得远（凹凸不平）。',
    close: '几乎是长方形了。',
    fig: (n: number, on: boolean) => `把半径 5 cm 的圆切成 ${n} 个扇形的图。${on ? '一个朝上、一个朝下交替着排成一行。' : ''}`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const W = 360, PX = 18, R = RADIUS * PX;
const CX = 180, CY = 100; // the circle's centre
const FRAME_MID = 208 + 119 / 2; // the row's frame: 324 × 119px under the circle
const H = 338;
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const colour = (i: number): CSSProperties => ({ fill: i % 2 ? 'var(--success)' : 'var(--accent)', fillOpacity: 0.6, stroke: 'var(--surface-strong)', strokeWidth: 0.6 });
const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k));

function Sectors() {
  const lang = useLang(), t = T[lang];
  const [n, setN] = useState(8);
  const [arranged, setArranged] = useState(false);
  const [k, setK] = useState(0); // 0 = in the circle, 1 = in the row
  const reduced = useReducedMotion();
  const kNow = useRef(k);
  kNow.current = k;

  // About a second from where the pieces are to where they go (at once when motion is reduced).
  useEffect(() => {
    const target = arranged ? 1 : 0;
    if (reduced) { setK(target); return; }
    const from = kNow.current;
    if (from === target) return;
    let raf = 0;
    const start = performance.now();
    const frame = (time: number) => {
      const u = Math.min(1, (time - start) / 1000);
      setK(from + (target - from) * ease(u));
      if (u < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [arranged, reduced]);

  // The row, centred under the circle; the 5 cm band (the dotted rectangle) in the middle of the frame.
  const mid = (rowBottom(n) + rowTop()) / 2;
  const rowX = (x: number) => CX + (x - rowWidth(n) / 2) * PX;
  const rowY = (y: number) => FRAME_MID - (y - mid) * PX;
  const a = Math.PI / n;
  const path = `M0,0 L${(R * Math.cos(a)).toFixed(2)},${(-R * Math.sin(a)).toFixed(2)} A${R},${R} 0 0 1 ${(R * Math.cos(a)).toFixed(2)},${(R * Math.sin(a)).toFixed(2)} Z`;
  const rectL = CX - (HALF_CIRCUMFERENCE * PX) / 2, rectR = CX + (HALF_CIRCUMFERENCE * PX) / 2;
  const rectT = rowY(mid + RADIUS / 2), rectB = rowY(mid - RADIUS / 2);
  const said = arranged ? note(n) : null;

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.fig(n, arranged)}>
          <circle cx={CX} cy={CY} r={R} className={`${f.sMuted} ${k > 0 ? f.dash : ''}`} strokeWidth={1.5} />
          {Array.from({ length: n }, (_, i) => {
            const from = inCircle(n, i), to = placed(n, i);
            const x = CX + (rowX(to.x) - CX) * k, y = CY + (rowY(to.y) - CY) * k;
            const dir = from.dir + turn(from.dir, to.dir) * k;
            return <path key={i} d={path} transform={`translate(${x.toFixed(2)},${y.toFixed(2)}) rotate(${(-dir).toFixed(2)})`} style={colour(i)} />;
          })}
          {k === 0 && <>
            <circle cx={CX} cy={CY} r={3} className={f.fText} />
            <text x={CX + R / 2} y={CY - 8} textAnchor="middle" className={f.tText} style={halo}>5 cm</text>
          </>}
          {k === 1 && <>
            <rect x={rectL} y={rectT} width={rectR - rectL} height={rectB - rectT} className={`${f.sText} ${f.dash}`} strokeWidth={1.8} />
            <text x={CX} y={rectB + 17} textAnchor="middle" className={f.tAccent} style={halo}>{HALF_CIRCUMFERENCE.toFixed(1)} cm</text>
            <text x={rectR + 5} y={(rectT + rectB) / 2 + 4} className={f.tAccent} style={halo}>5 cm</text>
          </>}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>{t.length}</b></span>
        <span className={f.line}><b>{t.width}</b></span>
        {said && <span className={f.big}>{said === 'rough' ? t.rough : t.close}</span>}
      </p>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label={t.cuts}>
        <span className={f.readout} style={{ alignSelf: 'center' }}>{t.cuts}</span>
        {CUTS.map(c => <button key={c} type="button" className={f.button} aria-pressed={n === c} onClick={() => setN(c)}>{c}</button>)}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setArranged(!arranged)}>{arranged ? t.back : t.arrange}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'sectors': () => <Sectors />,
};
