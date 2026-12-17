import { useState, type CSSProperties } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { PRESETS, START, TATE_MAX, YOKO_MAX, area, cellSize, clampSide, perimeter } from './rect-area-math';

// measurement/rect-area's demo. grid (step 2): a rectangle on a grid of 1 cm² squares; change its tate (height, 1 to 10
// cm) and yoko (width, 1 to 12 cm) with − / +, and read the number of squares (the area) and the perimeter. The three
// presets are the lesson's rectangles with a perimeter of 20 cm.

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: 'まわりの長さが同じでも、面積はちがう',
    tate: 'たて', yoko: '横',
    less: (side: string) => `${side}を 1 cm 短くする`,
    more: (side: string) => `${side}を 1 cm 長くする`,
    rows: (yoko: number, tate: number, square: boolean) => `横に ${yoko} こずつ、たてに ${tate} 列${square ? '（正方形）' : ''}`,
    // The lesson's formula in each language (ja たて × 横, en length × width, zh 长 × 宽), and the perimeter in the same order.
    area: (tate: number, yoko: number, a: number) => `${tate} × ${yoko} ＝ ${a} こ → 面積は ${a} cm²`,
    perimeter: (tate: number, yoko: number, p: number) => `まわりの長さは（${tate} ＋ ${yoko}）× 2 ＝ ${p} cm`,
    preset: (tate: number, yoko: number) => `たて ${tate}・横 ${yoko}`,
    presets: 'まわりが 20 cm の長方形',
    fig: (tate: number, yoko: number) => `方眼の上の、たて ${tate} cm、横 ${yoko} cm の長方形。`,
  },
  en: {
    title: 'Same perimeter, different area',
    tate: 'Width', yoko: 'Length',
    less: (side: string) => `Make the ${side.toLowerCase()} 1 cm shorter`,
    more: (side: string) => `Make the ${side.toLowerCase()} 1 cm longer`,
    rows: (yoko: number, tate: number, square: boolean) => `${yoko} in each row, ${tate} ${tate === 1 ? 'row' : 'rows'}${square ? ' (a square)' : ''}`,
    area: (tate: number, yoko: number, a: number) => `${yoko} × ${tate} = ${a} ${a === 1 ? 'square' : 'squares'} → the area is ${a} cm²`,
    perimeter: (tate: number, yoko: number, p: number) => `The perimeter is (${yoko} + ${tate}) × 2 = ${p} cm`,
    preset: (tate: number, yoko: number) => `${tate} wide, ${yoko} long`,
    presets: 'Rectangles with a perimeter of 20 cm',
    fig: (tate: number, yoko: number) => `A rectangle on a grid, ${tate} cm wide and ${yoko} cm long.`,
  },
  zh: {
    title: '周长相同，面积不一定相同',
    tate: '宽', yoko: '长',
    less: (side: string) => `${side}减少 1 cm`,
    more: (side: string) => `${side}增加 1 cm`,
    rows: (yoko: number, tate: number, square: boolean) => `每行 ${yoko} 个，有 ${tate} 行${square ? '（正方形）' : ''}`,
    area: (tate: number, yoko: number, a: number) => `${yoko} × ${tate} = ${a} 个 → 面积是 ${a} cm²`,
    perimeter: (tate: number, yoko: number, p: number) => `周长是（${yoko} + ${tate}）× 2 = ${p} cm`,
    preset: (tate: number, yoko: number) => `宽 ${tate}、长 ${yoko}`,
    presets: '周长是 20 cm 的长方形',
    fig: (tate: number, yoko: number) => `方格上宽 ${tate} cm、长 ${yoko} cm 的长方形。`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const W = 356, H = 268, OX = 8, OY = 22;
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };

function Side({ label, value, max, less, more, onChange }: { label: string; value: number; max: number; less: string; more: string; onChange: (x: number) => void }) {
  return (
    <div className={f.row} style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
      <span style={{ minWidth: '4.6em', fontSize: '.95rem' }}>{label} <b>{value} cm</b></span>
      <button type="button" className={f.button} aria-label={less} disabled={value <= 1} onClick={() => onChange(clampSide(value - 1, max))}>−</button>
      <button type="button" className={f.button} aria-label={more} disabled={value >= max} onClick={() => onChange(clampSide(value + 1, max))}>＋</button>
    </div>
  );
}

function Grid() {
  const lang = useLang(), t = T[lang];
  const [tate, setTate] = useState(START.tate);
  const [yoko, setYoko] = useState(START.yoko);
  const c = cellSize(tate, yoko);
  const cols = Math.floor(300 / c + 1e-9), rows = Math.floor(240 / c + 1e-9);
  const num = Math.min(14, c * 0.42);

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.fig(tate, yoko)}>
          {Array.from({ length: cols + 1 }, (_, i) => <line key={`v${i}`} x1={OX + i * c} x2={OX + i * c} y1={OY} y2={OY + rows * c} className={f.sLine} />)}
          {Array.from({ length: rows + 1 }, (_, i) => <line key={`h${i}`} x1={OX} x2={OX + cols * c} y1={OY + i * c} y2={OY + i * c} className={f.sLine} />)}
          {Array.from({ length: tate * yoko }, (_, k) => {
            const i = k % yoko, j = Math.floor(k / yoko);
            return <rect key={k} x={OX + i * c + 1} y={OY + j * c + 1} width={c - 2} height={c - 2} rx={2}
              style={{ fill: 'var(--accent)', fillOpacity: j === 0 ? 0.42 : 0.24 }} />;
          })}
          <rect x={OX} y={OY} width={yoko * c} height={tate * c} className={f.sText} strokeWidth={2.5} />
          {Array.from({ length: yoko }, (_, i) => <text key={i} x={OX + (i + 0.5) * c} y={OY + c / 2 + num * 0.36} textAnchor="middle"
            className={f.tText} style={{ fontSize: num, fontWeight: 700 }}>{i + 1}</text>)}
          <text x={OX + (yoko * c) / 2} y={OY - 7} textAnchor="middle" className={f.tAccent} style={halo}>{yoko} cm</text>
          <text x={OX + yoko * c + 6} y={OY + (tate * c) / 2 + 4} className={f.tAccent} style={halo}>{tate} cm</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{t.rows(yoko, tate, tate === yoko)}</span>
        <span className={f.big}>{t.area(tate, yoko, area(tate, yoko))}</span>
        <span className={f.line}><b>{t.perimeter(tate, yoko, perimeter(tate, yoko))}</b></span>
      </p>
      <div style={{ display: 'grid', gap: '.5rem' }}>
        <Side label={t.tate} value={tate} max={TATE_MAX} less={t.less(t.tate)} more={t.more(t.tate)} onChange={setTate} />
        <Side label={t.yoko} value={yoko} max={YOKO_MAX} less={t.less(t.yoko)} more={t.more(t.yoko)} onChange={setYoko} />
      </div>
      <div className={f.row} role="group" aria-label={t.presets}>
        {PRESETS.map(p => <button key={`${p.tate}-${p.yoko}`} type="button" className={f.button} aria-pressed={tate === p.tate && yoko === p.yoko}
          onClick={() => { setTate(p.tate); setYoko(p.yoko); }}>{t.preset(p.tate, p.yoko)}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'grid': () => <Grid />,
};
