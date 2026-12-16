import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { A_MAX, A_MIN, clampB, cutText, unit } from './sum-difference-math';

// expansion/sum-difference's demos: a square of side a with a square of side b cut from its top right corner; the L-shape
// is a left rectangle P ((a − b) × a) and a lower right one Q (b × (a − b)); "rearrange" turns Q 90° onto P (0.6 s) to
// make an (a − b) × (a + b) rectangle. cut-square (expansion/sum-difference step 1) names the sides a and b;
// cut-square:factor (factorization/difference-of-squares step 1) names them x and a.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}
function Counter({ lang, label, value, min, max, onChange }: { lang: Lang; label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const down = { ja: `${label}を1減らす`, en: `Decrease ${label} by 1`, zh: `${label}减 1` }[lang];
  const up = { ja: `${label}を1増やす`, en: `Increase ${label} by 1`, zh: `${label}加 1` }[lang];
  return <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
    <span style={{ minWidth: '3.4em', fontVariantNumeric: 'tabular-nums' }}>{label} = <b>{value}</b></span>
    <button type="button" className={f.button} aria-label={down} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
    <button type="button" className={f.button} aria-label={up} disabled={value >= max} onClick={() => onChange(value + 1)}>＋</button>
  </div>;
}

const T = {
  title: { ja: '正方形から正方形を切り取って、並べかえる', en: 'Cut a square out of a square and rearrange it', zh: '从正方形中剪去正方形，再重新拼' },
  arrange: { ja: '並べかえる', en: 'Rearrange', zh: '重新拼' },
  back: { ja: 'もとにもどす', en: 'Put it back', zh: '还原' },
  same: { ja: '並べかえても面積は変わりません。', en: 'Rearranging does not change the area.', zh: '重新拼后面积不变。' },
  note: { ja: 'a、b が負の数や文字の式でも、式の上では同じ公式が成り立ちます。', en: 'Even when a and b are negative numbers or expressions, the same formula holds in the algebra.', zh: 'a、b 是负数或含字母的式子时，在式子上同样的公式也成立。' },
};

const PRESETS = [[6, 2], [9, 6], [7, 1]] as const;
const FRAME = 300, M = 24; // the shapes' box, and the margin for the side labels

function CutSquare({ letters }: { letters: readonly [string, string] }) {
  const lang = useLang();
  const reduced = useReducedMotion();
  const [p, q] = letters;
  const [a, setA] = useState(6);
  const [b, setB] = useState(2);
  const [target, setTarget] = useState(0);
  const [t, setT] = useState(0);
  const tRef = useRef(t);
  tRef.current = t;
  useEffect(() => {
    if (reduced) { setT(target); return; }
    let raf = 0, last = performance.now();
    const frame = (now: number) => {
      const step = (now - last) / 600;
      last = now;
      const cur = tRef.current, next = target > cur ? Math.min(target, cur + step) : Math.max(target, cur - step);
      setT(next);
      if (next !== target) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);

  const u = unit(a, b);
  const text = cutText(a, b, letters);
  const done = t === 1;
  // Units: the big square is x 0..a, y 0..a (y down); the cut square x a − b..a, y 0..b. P's bottom left is fixed.
  const W = FRAME + 2 * M, H = FRAME + 2 * M;
  const ox = M + (FRAME - a * u) / 2, oy = M + FRAME - a * u; // where (0, 0) is drawn
  const X = (x: number) => ox + x * u, Y = (y: number) => oy + y * u;
  // Q from its place (centre (a − b/2, (a + b)/2)) to the top of P (centre ((a − b)/2, −b/2)), turning 90°.
  const e = t * t * (3 - 2 * t);
  const cx = (a - b / 2) + ((a - b) / 2 - (a - b / 2)) * e, cy = (a + b) / 2 + (-b / 2 - (a + b) / 2) * e;
  const qw = b * u, qh = (a - b) * u;
  const label = (expr: string, v: number) => `${expr} = ${v}`;

  const set = (na: number, nb: number) => { setA(na); setB(clampB(na, nb)); setTarget(0); setT(0); };
  return (
    <Card lang={lang} title={T.title[lang]}>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{done ? text.after : text.before}</span>
        <span className={f.line}>{done ? text.before : T.same[lang]}</span>
      </p>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={done ? text.after : text.before}>
          {/* the cut square: its outline only */}
          {t < 1 && <rect x={X(a - b)} y={Y(0)} width={b * u} height={b * u} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} style={{ opacity: 1 - t }} />}
          {/* P */}
          <rect x={X(0)} y={Y(0)} width={(a - b) * u} height={a * u} className={f.fSoft} />
          <rect x={X(0)} y={Y(0)} width={(a - b) * u} height={a * u} className={f.sAccent} strokeWidth={2} />
          {/* Q, turning */}
          <g transform={`translate(${X(cx)} ${Y(cy)}) rotate(${-90 * e})`}>
            <rect x={-qw / 2} y={-qh / 2} width={qw} height={qh} style={{ fill: 'var(--success)', fillOpacity: 0.25, stroke: 'var(--success)', strokeWidth: 2 }} />
          </g>
          {done ? <>
            <text x={X((a - b) / 2)} y={Y(a) + 17} textAnchor="middle" className={f.tText}>{label(`${p} − ${q}`, a - b)}</text>
            <text transform={`translate(${X(0) - 8} ${Y((a - b) / 2)}) rotate(-90)`} textAnchor="middle" className={f.tText}>{label(`${p} + ${q}`, a + b)}</text>
          </> : t === 0 && <>
            <text x={X(a / 2)} y={Y(a) + 17} textAnchor="middle" className={f.tText}>{label(p, a)}</text>
            <text transform={`translate(${X(0) - 8} ${Y(a / 2)}) rotate(-90)`} textAnchor="middle" className={f.tText}>{label(p, a)}</text>
            <text x={X(a - b / 2)} y={Y(0) - 7} textAnchor="middle" className={f.tMuted}>{label(q, b)}</text>
            <text transform={`translate(${X(a) + 8} ${Y((a + b) / 2)}) rotate(90)`} textAnchor="middle" className={f.tMuted}>{label(`${p} − ${q}`, a - b)}</text>
          </>}
        </svg>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={target === 1} onClick={() => setTarget(target === 1 ? 0 : 1)}>{target === 1 ? T.back[lang] : T.arrange[lang]}</button>
      </div>
      <div className={f.row} style={{ columnGap: '1rem' }}>
        <Counter lang={lang} label={p} value={a} min={A_MIN} max={A_MAX} onChange={v => set(v, b)} />
        <Counter lang={lang} label={q} value={b} min={1} max={a - 1} onChange={v => set(a, v)} />
      </div>
      <div className={f.row}>
        {PRESETS.map(([pa, pb]) => <button key={pa} type="button" className={f.button} aria-pressed={a === pa && b === pb} onClick={() => set(pa, pb)}>{`${p} = ${pa}, ${q} = ${pb}`}</button>)}
      </div>
      {letters[0] === 'a' && <p className={f.readout}>{T.note[lang]}</p>}
    </Card>
  );
}

export const demos: LessonDemos = {
  'cut-square': () => <CutSquare letters={['a', 'b']} />,
  'cut-square:factor': () => <CutSquare letters={['x', 'a']} />,
};
