import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles as ds, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { area, tenths } from './mul-div-math';

// decimal/mul-div's demo. area-grid (step 0): a grid 2 m tall and 3 m wide, thick lines every 1 m and thin ones every
// 0.1 m; the a m × b m rectangle in its top-left corner covers (10a) × (10b) squares of 0.01 m².

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={ds.card} aria-label={title}>
    <div className={ds.head}><span className={ds.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>{children}
  </section>;
}

const T = {
  title: { ja: '小数×小数を、面積のマスで見る', en: 'Decimal × decimal as squares in an area', zh: '用面积的小方格来看小数乘小数' },
  h: { ja: 'たて', en: 'Height', zh: '纵向' },
  w: { ja: '横', en: 'Width', zh: '横向' },
  shorter: { ja: '1 m より短い辺をかけたので、面積はもう一方の長さの数より小さい', en: 'A side shorter than 1 m was multiplied, so the area is less than the other length\'s number', zh: '乘的是比 1 m 短的边，所以面积比另一条边的长度数小' },
};

const U = 100, X0 = 4, Y0 = 4; // 1 m = 100 px (0.1 m = 10 px)

// −0.1, a slider in steps of 0.1 and +0.1 for one side (in tenths, lo..hi).
function Side({ label, value, hi, onChange }: { label: string; value: number; hi: number; onChange: (v: number) => void }) {
  return <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto', alignItems: 'center', gap: '.4rem' }}>
    <button type="button" className={f.button} aria-label={`${label} −0.1`} disabled={value <= 1} onClick={() => onChange(value - 1)}>−0.1</button>
    <label className={f.slider} style={{ minWidth: 0 }}>{label} <b>{tenths(value)} m</b>
      <input type="range" min={1} max={hi} step={1} value={value} aria-valuetext={`${tenths(value)} m`} onChange={event => onChange(Number(event.target.value))} />
    </label>
    <button type="button" className={f.button} aria-label={`${label} +0.1`} disabled={value >= hi} onClick={() => onChange(value + 1)}>＋0.1</button>
  </div>;
}

function AreaGrid() {
  const lang = useLang();
  const [A, setA] = useState(16), [B, setB] = useState(23);
  const { N, raw, trimmed, under100, trailing } = area(A, B);
  const a = tenths(A), b = tenths(B);
  const t = (k: keyof typeof T) => T[k][lang];
  const value = trailing ? `${raw} → ${trimmed}` : raw;
  const l1 = { ja: `たて ${a} m は 0.1 m の ${A} こ分、横 ${b} m は 0.1 m の ${B} こ分`, en: `The height ${a} m is ${A} × 0.1 m and the width ${b} m is ${B} × 0.1 m`, zh: `纵向 ${a} m 是 ${A} 个 0.1 m，横向 ${b} m 是 ${B} 个 0.1 m` }[lang];
  const l2 = { ja: `0.01 m² のマスが ${A} × ${B} = ${N} こ`, en: `${A} × ${B} = ${N} squares of 0.01 m²`, zh: `0.01 m² 的小方格有 ${A} × ${B} = ${N} 个` }[lang];
  const l3 = under100
    ? { ja: `0.01 m² が ${N} こなので ${value} m²`, en: `${N} of 0.01 m², so ${value} m²`, zh: `${N} 个 0.01 m²，所以是 ${value} m²` }[lang]
    : { ja: `面積は ${value} m²`, en: `The area is ${value} m²`, zh: `面积是 ${value} m²` }[lang];
  return (
    <Card lang={lang} title={t('title')}>
      <div className={f.svgWrap}>
        <svg viewBox={`0 0 ${3 * U + 2 * X0} ${2 * U + 2 * Y0}`} width="100%" style={{ maxWidth: 460 }} role="img" aria-label={`${a} m × ${b} m = ${trimmed} m²`}>
          <rect x={X0} y={Y0} width={B * 10} height={A * 10} className={f.fSoft} style={{ fillOpacity: 0.4 }} />
          {Array.from({ length: 29 }, (_, i) => (i + 1) % 10 !== 0 && <line key={`v${i}`} x1={X0 + (i + 1) * 10} x2={X0 + (i + 1) * 10} y1={Y0} y2={Y0 + 2 * U} className={f.sLine} strokeWidth={0.6} />)}
          {Array.from({ length: 19 }, (_, i) => (i + 1) % 10 !== 0 && <line key={`h${i}`} x1={X0} x2={X0 + 3 * U} y1={Y0 + (i + 1) * 10} y2={Y0 + (i + 1) * 10} className={f.sLine} strokeWidth={0.6} />)}
          {[1, 2].map(i => <line key={`V${i}`} x1={X0 + i * U} x2={X0 + i * U} y1={Y0} y2={Y0 + 2 * U} className={f.sMuted} strokeWidth={1.8} />)}
          <line x1={X0} x2={X0 + 3 * U} y1={Y0 + U} y2={Y0 + U} className={f.sMuted} strokeWidth={1.8} />
          <rect x={X0} y={Y0} width={3 * U} height={2 * U} className={f.sMuted} strokeWidth={1.8} />
          <rect x={X0} y={Y0} width={B * 10} height={A * 10} className={f.sAccent} strokeWidth={2.5} />
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{l1}</span>
        <span className={f.line}>{l2}</span>
        <span className={f.big}>{l3}</span>
        {(A < 10 || B < 10) && <span className={f.line}>{t('shorter')}</span>}
      </p>
      <Side label={t('h')} value={A} hi={20} onChange={setA} />
      <Side label={t('w')} value={B} hi={30} onChange={setB} />
      <div className={f.row}>
        {[[5, 5], [12, 25]].map(([x, y]) => <button key={x} type="button" className={f.button} aria-pressed={A === x && B === y}
          onClick={() => { setA(x); setB(y); }}>{`${t('h')} ${tenths(x)}・${t('w')} ${tenths(y)}`}</button>)}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'area-grid': AreaGrid,
};
