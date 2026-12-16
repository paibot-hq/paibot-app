import { useState, type CSSProperties } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { A, B, C, FACTORS, START, factorText, image, numText, parallel, readings, type Factor, type Pt } from './scale-math';

// symmetry/scale's demo. center (step 2): pick a factor (1/2, 2 or 3); lines from O through A, B and C run to the new
// vertices D, E and F, whose distances from O are that many times as long. AB and DE stay parallel and angle B = angle E.

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: '点 O を中心に、O からの長さを同じ倍にする',
    factor: (k: string) => `${k} 倍`,
    factors: '倍率',
    ab: (ab: number, de: string, k: string) => `辺AB ${ab} マス → 辺DE ${de} マス（${k} 倍）`,
    bc: (bc: string, ef: string) => `辺BC 約 ${bc} マス → 辺EF 約 ${ef} マス`,
    angle: (b: number, e: number) => `角B ${b}° ＝ 角E ${e}°`,
    par: '辺ABと辺DEは平行',
    fig: (k: string) => `点 O を中心にした、三角形ABCの ${k} 倍の三角形DEF。`,
  },
  en: {
    title: 'From center O, multiply every distance from O by the same factor',
    factor: (k: string) => `× ${k}`,
    factors: 'Factor',
    ab: (ab: number, de: string, k: string) => `Side AB ${ab} squares → side DE ${de} squares (× ${k})`,
    bc: (bc: string, ef: string) => `Side BC about ${bc} squares → side EF about ${ef} squares`,
    angle: (b: number, e: number) => `Angle B ${b}° = angle E ${e}°`,
    par: 'Side AB and side DE are parallel',
    fig: (k: string) => `Triangle DEF, triangle ABC multiplied by ${k} from center O.`,
  },
  zh: {
    title: '以点 O 为中心，到 O 的距离都乘相同倍数',
    factor: (k: string) => `${k} 倍`,
    factors: '倍数',
    ab: (ab: number, de: string, k: string) => `边AB ${ab} 格 → 边DE ${de} 格（${k} 倍）`,
    bc: (bc: string, ef: string) => `边BC 约 ${bc} 格 → 边EF 约 ${ef} 格`,
    angle: (b: number, e: number) => `角B ${b}° ＝ 角E ${e}°`,
    par: '边AB 和边DE 平行',
    fig: (k: string) => `以点 O 为中心，把三角形ABC 放大或缩小成 ${k} 倍的三角形DEF。`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const W = 320, H = 240, S = 22, OX = 24, OY = 220;
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const page = (p: Pt) => [OX + p[0] * S, OY - p[1] * S] as const;
const pts = (ps: Pt[]) => ps.map(p => page(p).join(',')).join(' ');
// Where each letter goes (px from its point): away from its triangle, and clear of the small triangle at 1/2.
const OFFSET: Record<string, readonly [number, number]> = { A: [-12, -6], B: [10, 14], C: [0, -10], D: [10, 15], E: [10, 14], F: [-12, -4] };
const HALF: Record<string, readonly [number, number]> = { A: [14, -10], D: [14, 14], E: [8, 15], F: [-11, -5] };

function Center() {
  const lang = useLang(), t = T[lang];
  const [k, setK] = useState<Factor>(START);
  const { D, E, F } = image(k), r = readings(k), kText = factorText(k);
  const label = (p: Pt, name: string, cls: string) => {
    const [x, y] = page(p), [dx, dy] = (k === 0.5 && HALF[name]) || OFFSET[name];
    return <text x={x + dx} y={y + dy} textAnchor="middle" className={cls} style={{ ...halo, fontWeight: 700 }}>{name}</text>;
  };
  // The dotted line from O through a vertex of ABC to the farther of it and its new vertex.
  const ray = (p: Pt, q: Pt, key: string) => {
    const far = k > 1 ? q : p, [x, y] = page(far);
    return <line key={key} x1={OX} y1={OY} x2={x} y2={y} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.3} />;
  };

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.fig(kText)}>
          {Array.from({ length: Math.floor((W - OX) / S) + 2 }, (_, i) => <line key={`v${i}`} x1={OX + (i - 1) * S} x2={OX + (i - 1) * S} y1={0} y2={H} className={f.sLine} />)}
          {Array.from({ length: Math.floor(OY / S) + 2 }, (_, j) => <line key={`h${j}`} x1={0} x2={W} y1={OY - (j - 1) * S} y2={OY - (j - 1) * S} className={f.sLine} />)}
          {ray(A, D, 'a')}{ray(B, E, 'b')}{ray(C, F, 'c')}
          <polygon points={pts([A, B, C])} style={{ fill: 'var(--accent)', fillOpacity: 0.12, stroke: 'var(--accent)', strokeWidth: 2.4, strokeLinejoin: 'round' }} />
          <polygon points={pts([D, E, F])} style={{ fill: 'var(--error)', fillOpacity: 0.1, stroke: 'var(--error)', strokeWidth: 2.4, strokeLinejoin: 'round' }} />
          {[A, B, C].map((p, i) => { const [x, y] = page(p); return <circle key={`o${i}`} cx={x} cy={y} r={3.5} style={{ fill: 'var(--accent)' }} />; })}
          {[D, E, F].map((p, i) => { const [x, y] = page(p); return <circle key={`n${i}`} cx={x} cy={y} r={3.5} style={{ fill: 'var(--error)' }} />; })}
          <circle cx={OX} cy={OY} r={4} className={f.fText} />
          <text x={OX - 12} y={OY + 15} textAnchor="middle" className={f.tText} style={{ ...halo, fontWeight: 700 }}>O</text>
          {label(A, 'A', f.tAccent)}{label(B, 'B', f.tAccent)}{label(C, 'C', f.tAccent)}
          {label(D, 'D', f.tError)}{label(E, 'E', f.tError)}{label(F, 'F', f.tError)}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{t.ab(r.ab, numText(r.de), kText)}</span>
        <span className={f.line}>{t.bc(numText(r.bc), numText(r.ef))}</span>
        <span className={f.line}><b>{t.angle(r.angleB, r.angleE)}</b></span>
        {parallel(k) && <span className={f.line}>{t.par}</span>}
      </p>
      <div className={f.row} role="group" aria-label={t.factors}>
        {FACTORS.map(x => <button key={x} type="button" className={f.button} aria-pressed={k === x} onClick={() => setK(x)}>{t.factor(factorText(x))}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'center': () => <Center />,
};
