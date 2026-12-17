import { useState } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import MathText from '../../math-text';
import type { LessonDemos } from '../index';
import { areaOf, fitNum, perOne, reduce } from './mul-div-math';

// fraction/mul-div's demos. area-grid (step 0): a 1 m² square cut into b rows and d columns; the a/b m × c/d m rectangle
// in its top-left corner covers a × c of the b × d squares. double-line (step 1): p/q m² painted with c/d dL on a double
// number line; ① divides by c (the amount for 1/d dL), ② multiplies by d (the amount for 1 dL).

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
// n/d drawn upright, centred on x with its bar at y.
// A whole number (d = 1) is drawn as that number, at the height of the bar.
function SvgFrac({ x, y, n, d, accent, size = 13 }: { x: number; y: number; n: number; d: number; accent?: boolean; size?: number }) {
  if (d === 1) return <text x={x} y={y + size / 2 - 1} textAnchor="middle" className={accent ? f.tAccent : f.tText} style={{ fontSize: size + 1 }}>{n}</text>;
  const w = Math.max(String(n).length, String(d).length) * size * 0.62 + 4;
  return <g>
    <text x={x} y={y - 3} textAnchor="middle" className={accent ? f.tAccent : f.tText} style={{ fontSize: size }}>{n}</text>
    <line x1={x - w / 2} x2={x + w / 2} y1={y} y2={y} className={accent ? f.sAccent : f.sText} strokeWidth={1.2} />
    <text x={x} y={y + size} textAnchor="middle" className={accent ? f.tAccent : f.tText} style={{ fontSize: size }}>{d}</text>
  </g>;
}
const fr = (n: number, d: number) => `\\frac{${n}}{${d}}`;
// A result in lowest terms: a whole number when the denominator is 1 (2, not 2/1).
const frw = ([n, d]: [number, number]) => (d === 1 ? String(n) : fr(n, d));

// One row of controls for a fraction n/d (numerators 1..d, denominators lo..6).
function FracRow({ label, n, d, lo, onChange }: { label: string; n: number; d: number; lo: number; onChange: (n: number, d: number) => void }) {
  const lang = useLang();
  const num = { ja: '分子', en: 'num.', zh: '分子' }[lang], den = { ja: '分母', en: 'den.', zh: '分母' }[lang];
  const part = { ja: { num: '分子', den: '分母' }, en: { num: 'numerator', den: 'denominator' }, zh: { num: '分子', den: '分母' } }[lang];
  const by1 = (which: string, more: boolean) => ({ ja: `${label}の${which}を 1 ${more ? '増やす' : '減らす'}`, en: `${more ? 'Increase' : 'Decrease'} the ${which} of ${label} by 1`, zh: `将${label}的${which}${more ? '增加' : '减少'} 1` }[lang]);
  return <div className={f.row} style={{ alignItems: 'center', flexWrap: 'nowrap', gap: '.3rem' }}>
    <span style={{ minWidth: '3.6em', fontSize: '.88rem' }}>{label} <MathText text={`$${fr(n, d)}$`} /></span>
    <span style={{ fontSize: '.8rem' }}>{num}</span>
    <button type="button" className={f.button} aria-label={by1(part.num, false)} disabled={n <= 1} onClick={() => onChange(n - 1, d)}>−</button>
    <button type="button" className={f.button} aria-label={by1(part.num, true)} disabled={n >= d} onClick={() => onChange(n + 1, d)}>+</button>
    <span style={{ fontSize: '.8rem' }}>{den}</span>
    <button type="button" className={f.button} aria-label={by1(part.den, false)} disabled={d <= lo} onClick={() => onChange(fitNum(n, d - 1), d - 1)}>−</button>
    <button type="button" className={f.button} aria-label={by1(part.den, true)} disabled={d >= 6} onClick={() => onChange(n, d + 1)}>+</button>
  </div>;
}

const TA = {
  title: { ja: 'かけ算は、長方形の面積で見る', en: 'Multiplication as the area of a rectangle', zh: '用长方形的面积看乘法' },
  height: { ja: 'たて', en: 'Height', zh: '长' },
  width: { ja: '横', en: 'Width', zh: '宽' },
};

function AreaGrid() {
  const lang = useLang();
  const [[a, b], setH] = useState<[number, number]>([2, 3]);
  const [[c, d], setW] = useState<[number, number]>([3, 5]);
  const { squares, shaded, simple } = areaOf(a, b, c, d);
  const S = 240, X0 = 44, Y0 = 40, W = X0 + S + 12, H = Y0 + S + 10;
  const side = (n: number, dd: number, word: string) => (n === dd ? (lang === 'en' ? `${word} 1 m ($${fr(n, dd)}$ m)` : `${word} 1 m（$${fr(n, dd)}$ m）`) : `${word} $${fr(n, dd)}$ m`);
  const t = (k: keyof typeof TA) => TA[k][lang];
  const line1 = b === 1 && d === 1
    ? { ja: '1 m² のまま（分けていません）', en: 'Still 1 m² (not cut)', zh: '还是 1 m²（没有分）' }[lang]
    : { ja: `1 m² を ${b}×${d} = ${squares} マスに分けた（1マスは $${fr(1, squares)}$ m²）`, en: `1 m² is cut into ${b}×${d} = ${squares} squares (each square is $${fr(1, squares)}$ m²)`,
      zh: `把 1 m² 分成了 ${b}×${d} = ${squares} 个小格（每格 $${fr(1, squares)}$ m²）` }[lang];
  const line2 = { ja: `色のついたマスは ${a}×${c} = ${shaded} マス`, en: `Shaded squares: ${a}×${c} = ${shaded}`, zh: `涂色的小格: ${a}×${c} = ${shaded} 个` }[lang];
  const areaTex = shaded === squares ? '1' : `${fr(shaded, squares)}${simple[1] !== squares ? ` = ${fr(simple[0], simple[1])}` : ''}`;
  const line3 = { ja: `面積は $${areaTex}$ m²`, en: `The area is $${areaTex}$ m²`, zh: `面积是 $${areaTex}$ m²` }[lang];
  const simplified = shaded !== squares && simple[1] !== squares;
  return (
    <DemoCard title={t('title')}>
      <div className={f.svgWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 400 }} role="img"
          aria-label={`${a}/${b} m × ${c}/${d} m: ${shaded} / ${squares}`}>
          <rect x={X0} y={Y0} width={c / d * S} height={a / b * S} className={f.fSoft} style={{ fillOpacity: 0.4 }} />
          {Array.from({ length: b - 1 }, (_, i) => <line key={`r${i}`} x1={X0} x2={X0 + S} y1={Y0 + (i + 1) * S / b} y2={Y0 + (i + 1) * S / b} className={f.sMuted} />)}
          {Array.from({ length: d - 1 }, (_, i) => <line key={`c${i}`} x1={X0 + (i + 1) * S / d} x2={X0 + (i + 1) * S / d} y1={Y0} y2={Y0 + S} className={f.sMuted} />)}
          <rect x={X0} y={Y0} width={S} height={S} className={f.sText} strokeWidth={1.5} />
          <rect x={X0} y={Y0} width={c / d * S} height={a / b * S} className={f.sAccent} strokeWidth={3} />
          <text x={X0 + S} y={Y0 + S + 0} dy={-4} dx={-4} textAnchor="end" className={f.tMuted}>1 m²</text>
          <SvgFrac x={X0 + c / d * S / 2} y={Y0 - 18} n={c} d={d} accent />
          <SvgFrac x={X0 - 20} y={Y0 + a / b * S / 2} n={a} d={b} accent />
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><MathText text={[side(a, b, t('height')), side(c, d, t('width'))].join(lang === 'en' ? ', ' : '、')} /></span>
        <span className={f.line}><MathText text={line1} /></span>
        <span className={f.line}>{line2}</span>
        <span className={f.big}><MathText text={line3} />{simplified && { ja: '（約分）', en: ' (simplified)', zh: '（约分）' }[lang]}</span>
      </p>
      <FracRow label={t('height')} n={a} d={b} lo={1} onChange={(n, dd) => setH([n, dd])} />
      <FracRow label={t('width')} n={c} d={d} lo={1} onChange={(n, dd) => setW([n, dd])} />
      <div className={f.row}>
        {[[1, 2, 1, 4], [3, 4, 5, 6]].map(([pa, pb, pc, pd]) => <button key={pb * 10 + pd} type="button" className={f.button}
          aria-pressed={a === pa && b === pb && c === pc && d === pd} onClick={() => { setH([pa, pb]); setW([pc, pd]); }}>
          <MathText text={`${t('height')} $${fr(pa, pb)}$${{ ja: '・', en: ', ', zh: '，' }[lang]}${t('width')} $${fr(pc, pd)}$`} /></button>)}
      </div>
    </DemoCard>
  );
}

const TD = {
  title: { ja: '二重数直線で「1 dL あたり」を求める', en: 'Finding "the amount for 1 dL" on a double number line', zh: '用双数轴求“每 1 dL”' },
  area: { ja: 'ぬれる面積（m²）', en: 'Area painted (m²)', zh: '刷的面积（m²）' },
  paint: { ja: 'ペンキの量（dL）', en: 'Paint used (dL)', zh: '油漆的量（dL）' },
  painted: { ja: 'ぬれた面積', en: 'Area', zh: '面积' },
  used: { ja: '使った量', en: 'Paint', zh: '用量' },
  restart: { ja: '最初から', en: 'Start over', zh: '从头开始' },
  divisorOne: { ja: '1 でわるので答えは', en: 'Dividing by 1, so the answer stays', zh: '除以 1，所以答案还是' },
  bigger: { ja: 'わる数が 1 より小さいので、答えはわられる数より大きい', en: 'The divisor is less than 1, so the answer is greater than the dividend', zh: '除数比 1 小，所以商比被除数大' },
};

function DoubleLine() {
  const lang = useLang();
  const [[p, q], setPQ] = useState<[number, number]>([2, 5]);
  const [[c, d], setCD] = useState<[number, number]>([3, 4]);
  const [stage, setStage] = useState(0);
  const one = c === d;
  const st = one ? 0 : Math.max(stage, c === 1 ? 1 : 0);
  const { perPart, answer } = perOne(p, q, c, d);
  // Bands from the top: the top line's title, its fractions (above it), the top line, the bottom line, its fractions (below
  // it), the bottom line's title; the green ② segments on the other side of each line from its labels.
  const W = 330, x0 = 18, x1 = 318, top = 62, bottom = 142, H = 206;
  const X = (v: number) => x0 + v * 0.85 * (x1 - x0);
  const t = (k: keyof typeof TD) => TD[k][lang];
  const reset = () => setStage(0);
  const unit = { ja: `$${fr(1, d)}$ dL あたりにする`, en: `Make it per $${fr(1, d)}$ dL`, zh: `求每 $${fr(1, d)}$ dL` }[lang];
  const already = { ja: `すでに $${fr(1, d)}$ dL あたりです`, en: `Already per $${fr(1, d)}$ dL`, zh: `已经是每 $${fr(1, d)}$ dL` }[lang];
  const toOne = { ja: '1 dL にする', en: 'Make it 1 dL', zh: '求 1 dL' }[lang];
  const [pr, qr] = reduce(p, q);
  const eq = c === 1
    ? `${fr(p, q)} \\div ${fr(1, d)} = ${fr(p, q)} \\times ${d} = ${frw(answer)}`
    : `${fr(p, q)} \\div ${fr(c, d)} = ${fr(p, q)} \\div ${c} \\times ${d} = ${fr(p, q)} \\times ${fr(d, c)} = ${frw(answer)}`;
  const step1 = c === 1 ? '' : `${fr(p, q)} \\div ${c} = ${fr(p, q * c)}${perPart[1] !== q * c ? ` = ${frw(perPart)}` : ''}`;
  const step2 = `${frw(perPart)} \\times ${d} = ${frw(answer)}`;
  return (
    <DemoCard title={t('title')}>
      <div className={f.svgWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 520 }} role="img"
          aria-label={`${p}/${q} m² ÷ ${c}/${d} dL`}>
          <text x={x0} y={14} className={f.tMuted}>{t('area')}</text>
          <text x={x0} y={H - 6} className={f.tMuted}>{t('paint')}</text>
          <line x1={x0} x2={x1} y1={top} y2={top} className={f.sText} strokeWidth={1.5} />
          <line x1={x0} x2={x1} y1={bottom} y2={bottom} className={f.sText} strokeWidth={1.5} />
          {Array.from({ length: Math.floor(d / 0.85) + 1 }, (_, i) => X(i / d) <= x1 &&
            <line key={i} x1={X(i / d)} x2={X(i / d)} y1={bottom - 5} y2={bottom + 5} className={i % d ? f.sMuted : f.sText} strokeWidth={i % d ? 1 : 2} />)}
          {/* What is known: c/d dL paints p/q m². */}
          <line x1={X(0)} x2={X(c / d)} y1={bottom} y2={bottom} className={f.sMuted} strokeWidth={5} strokeLinecap="round" />
          <line x1={X(0)} x2={X(c / d)} y1={top} y2={top} className={f.sMuted} strokeWidth={5} strokeLinecap="round" />
          {st >= 1 && !one && <>
            <line x1={X(0)} x2={X(1 / d)} y1={bottom} y2={bottom} className={f.sAccent} strokeWidth={6} strokeLinecap="round" />
            <line x1={X(0)} x2={X(1 / d)} y1={top} y2={top} className={f.sAccent} strokeWidth={6} strokeLinecap="round" />
          </>}
          {st >= 2 && Array.from({ length: d }, (_, i) => <g key={i}>
            <line x1={X(i / d) + 1.5} x2={X((i + 1) / d) - 1.5} y1={bottom - 10} y2={bottom - 10} className={f.sOk} strokeWidth={3} />
            <line x1={X(i / d) + 1.5} x2={X((i + 1) / d) - 1.5} y1={top + 10} y2={top + 10} className={f.sOk} strokeWidth={3} />
          </g>)}
          <line x1={X(c / d)} x2={X(c / d)} y1={top} y2={bottom} className={`${f.sMuted} ${f.dash}`} />
          {st >= 1 && !one && c !== 1 && <line x1={X(1 / d)} x2={X(1 / d)} y1={top} y2={bottom} className={`${f.sAccent} ${f.dash}`} />}
          {st >= 2 && !one && <line x1={X(1)} x2={X(1)} y1={top} y2={bottom} className={`${f.sOk} ${f.dash}`} />}
          <text x={X(0)} y={bottom + 24} textAnchor="middle" className={f.tMuted}>0</text>
          <text x={X(0)} y={top - 12} textAnchor="middle" className={f.tMuted}>0</text>
          {one
            ? <><text x={X(1)} y={bottom + 28} textAnchor="middle" className={f.tText}>{lang === 'en' ? `1 (${c}/${d})` : `1（${c}/${d}）`}</text><SvgFrac x={X(1)} y={top - 22} n={p} d={q} /></>
            : <>
              <SvgFrac x={X(c / d)} y={bottom + 24} n={c} d={d} />
              <SvgFrac x={X(c / d)} y={top - 22} n={p} d={q} />
              {st >= 1 && c !== 1 && <><SvgFrac x={X(1 / d)} y={bottom + 24} n={1} d={d} accent /><SvgFrac x={X(1 / d)} y={top - 22} n={perPart[0]} d={perPart[1]} accent /></>}
              <text x={X(1)} y={bottom + 28} textAnchor="middle" className={st >= 2 ? f.tOk : f.tText}>1</text>
              {st >= 2 && <SvgFrac x={X(1)} y={top - 22} n={answer[0]} d={answer[1]} accent />}
            </>}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        {one && <span className={f.line}><MathText text={`${t('divisorOne')} $${fr(p, q)}$`} /></span>}
        {!one && st >= 1 && c !== 1 && <span className={f.line}><MathText text={lang === 'en' ? `① $${step1}$ m² ($${fr(1, d)}$ dL)` : `① $${step1}$ m²（$${fr(1, d)}$ dL）`} /></span>}
        {!one && st >= 2 && <span className={f.line}><MathText text={lang === 'en' ? `② $${step2}$ m² (1 dL)` : `② $${step2}$ m²（1 dL）`} /></span>}
        {!one && st >= 2 && <span className={f.big}><MathText text={`$${eq}$`} /></span>}
        {!one && st >= 2 && <span className={f.line}>{t('bigger')}</span>}
        {!one && st < 2 && pr !== p && <span className={f.line}><MathText text={`$${fr(p, q)} = ${frw([pr, qr])}$`} /></span>}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={one || st >= 1} aria-pressed={st >= 1 && !one}
          onClick={() => setStage(1)}><MathText text={`① ${c === 1 && !one ? already : unit}`} /></button>
        <button type="button" className={f.button} disabled={one || st !== 1} aria-pressed={st >= 2} onClick={() => setStage(2)}>② {toOne}</button>
        <button type="button" className={f.button} onClick={reset}>{t('restart')}</button>
      </div>
      <FracRow label={t('painted')} n={p} d={q} lo={2} onChange={(n, dd) => { setPQ([n, dd]); reset(); }} />
      <FracRow label={t('used')} n={c} d={d} lo={2} onChange={(n, dd) => { setCD([n, dd]); reset(); }} />
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'area-grid': AreaGrid,
  'double-line': DoubleLine,
};
