import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles as ds, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import MathText from '../../math-text';
import type { LessonDemos } from '../index';
import { common, fitNumerator, less, tail, type Op } from './add-sub-math';

// fraction/add-sub's demo. common-cut (step 0): a/b and c/d as strips on one scale (1 = 150px), with an answer strip
// from 0 to 2 below. At first the parts are different sizes and the answer stays empty; "cut alike" recuts both into
// L = lcm(b, d) parts, writes a/b and c/d over L and fills the answer strip.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={ds.card} aria-label={title}>
    <div className={ds.head}><span className={ds.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>{children}
  </section>;
}

const T = {
  title: { ja: '2つの分数の切り方をそろえる', en: 'Cutting the two fractions into parts of the same size', zh: '把两个分数的分法统一' },
  add: { ja: 'たす', en: 'Add', zh: '加' },
  sub: { ja: 'ひく', en: 'Subtract', zh: '减' },
  cut: { ja: '切りそろえる', en: 'Cut alike', zh: '分法统一' },
  num: { ja: '分子', en: 'num.', zh: '分子' },
  den: { ja: '分母', en: 'den.', zh: '分母' },
  swapped: { ja: '大きいほうからひくように入れかえました', en: 'Swapped them so that the larger one comes first', zh: '交换了位置，用大的减小的' },
};
const differ = {
  add: { ja: '1つ分の大きさがちがうので、このままでは分子をたせません', en: 'The parts are different sizes, so the numerators cannot be added as they are', zh: '每一份的大小不同，所以不能直接把分子相加' },
  sub: { ja: '1つ分の大きさがちがうので、このままでは分子をひけません', en: 'The parts are different sizes, so the numerators cannot be subtracted as they are', zh: '每一份的大小不同，所以不能直接把分子相减' },
};
const same = {
  add: { ja: '分母が同じなので、このまま分子をたせます', en: 'The denominators are the same, so the numerators can be added as they are', zh: '分母相同，可以直接把分子相加' },
  sub: { ja: '分母が同じなので、このまま分子をひけます', en: 'The denominators are the same, so the numerators can be subtracted as they are', zh: '分母相同，可以直接把分子相减' },
};

interface State { a: number; b: number; c: number; d: number }
const PRESETS: { s: State; op: Op }[] = [{ s: { a: 2, b: 5, c: 1, d: 3 }, op: 'add' }, { s: { a: 3, b: 5, c: 1, d: 6 }, op: 'sub' }];
const U = 150, X0 = 8, BAR = 30;
const fr = (n: number, d: number) => `\\frac{${n}}{${d}}`;

function Strip({ y, parts, filled, cls }: { y: number; parts: number; filled: number; cls: string }) {
  const w = U / parts;
  return <g>
    <rect x={X0} y={y} width={filled * w} height={BAR} className={cls} style={{ fillOpacity: 0.5 }} />
    {Array.from({ length: parts - 1 }, (_, i) => <line key={i} x1={X0 + (i + 1) * w} x2={X0 + (i + 1) * w} y1={y} y2={y + BAR} className={f.sMuted} strokeWidth={parts > 12 ? 0.6 : 1} />)}
    <rect x={X0} y={y} width={U} height={BAR} className={f.sText} strokeWidth={1.5} />
  </g>;
}

// n/d drawn upright, centred on x with its bar at y; and "n/d = N/D" beside a strip.
function SvgFrac({ x, y, n, d }: { x: number; y: number; n: number; d: number }) {
  const w = Math.max(String(n).length, String(d).length) * 9 + 4;
  return <g>
    <text x={x} y={y - 3} textAnchor="middle" className={f.tText} style={{ fontSize: 14 }}>{n}</text>
    <line x1={x - w / 2} x2={x + w / 2} y1={y} y2={y} className={f.sText} strokeWidth={1.2} />
    <text x={x} y={y + 14} textAnchor="middle" className={f.tText} style={{ fontSize: 14 }}>{d}</text>
  </g>;
}
function FracPair({ x, y, n, d, N, D, both }: { x: number; y: number; n: number; d: number; N: number; D: number; both: boolean }) {
  return <g>
    <SvgFrac x={x} y={y} n={n} d={d} />
    {both && <><text x={x + 22} y={y + 5} textAnchor="middle" className={f.tText} style={{ fontSize: 14 }}>=</text><SvgFrac x={x + 46} y={y} n={N} d={D} /></>}
  </g>;
}

function CommonCut() {
  const lang = useLang();
  const [s, setS] = useState<State>({ a: 1, b: 2, c: 1, d: 4 });
  const [op, setOp] = useState<Op>('add');
  const [cut, setCut] = useState(false);
  const [note, setNote] = useState('');
  const { a, b, c, d } = s;
  const t = (k: keyof typeof T) => T[k][lang];
  const ok = (n: State, o: Op = op) => o === 'add' || !less(n.a, n.b, n.c, n.d);
  const change = (n: State) => { if (ok(n)) { setS(n); setCut(false); setNote(''); } };
  const toOp = (o: Op) => {
    setOp(o); setCut(false);
    if (o === 'sub' && less(a, b, c, d)) { setS({ a: c, b: d, c: a, d: b }); setNote(t('swapped')); } else setNote('');
  };
  const sameDen = b === d;
  const shown = cut || sameDen;
  const { L, A, C, S } = common(a, b, c, d, op);
  const W = 320, top1 = 10, top2 = 58, top3 = 120, H = top3 + BAR + 24;
  const ansW = U / L;
  const sign = op === 'add' ? '+' : '-';
  const answerTex = S === 0 ? `${fr(A, L)} - ${fr(C, L)} = 0` : [`${fr(A, L)} ${sign} ${fr(C, L)} = ${fr(S, L)}`, ...tail(S, L)].join(' = ');
  const simplified = S > 0 && S < L && tail(S, L).length > 0;

  // One row of controls: the numerator and denominator of one fraction.
  const row = (which: 'ab' | 'cd') => {
    const n = which === 'ab' ? a : c, den = which === 'ab' ? b : d;
    const with_ = (nn: number, dd: number): State => (which === 'ab' ? { ...s, a: nn, b: dd } : { ...s, c: nn, d: dd });
    const btn = (label: string, next: State | null) => <button type="button" className={f.button} aria-label={label}
      disabled={!next || !ok(next)} onClick={() => next && change(next)}>{label.endsWith('−') ? '−' : '＋'}</button>;
    return <div className={f.row} style={{ alignItems: 'center', flexWrap: 'nowrap', gap: '.3rem' }}>
      <span style={{ minWidth: '2.4em' }}><MathText text={`$${fr(n, den)}$`} /></span>
      <span style={{ fontSize: '.85rem' }}>{t('num')}</span>
      {btn(`${t('num')} −`, n > 1 ? with_(n - 1, den) : null)}
      {btn(`${t('num')} ＋`, n < den - 1 ? with_(n + 1, den) : null)}
      <span style={{ fontSize: '.85rem' }}>{t('den')}</span>
      {btn(`${t('den')} −`, den > 2 ? with_(fitNumerator(n, den - 1), den - 1) : null)}
      {btn(`${t('den')} ＋`, den < 6 ? with_(n, den + 1) : null)}
    </div>;
  };

  return (
    <Card lang={lang} title={t('title')}>
      <div className={f.svgWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 480 }} role="img"
          aria-label={`${a}/${b} ${op === 'add' ? '+' : '−'} ${c}/${d}`}>
          <Strip y={top1} parts={shown ? L : b} filled={shown ? A : a} cls={f.fAccent} />
          <Strip y={top2} parts={shown ? L : d} filled={shown ? C : c} cls={f.fOk} />
          <FracPair x={X0 + U + 22} y={top1 + BAR / 2} n={a} d={b} N={A} D={L} both={shown && !sameDen} />
          <FracPair x={X0 + U + 22} y={top2 + BAR / 2} n={c} d={d} N={C} D={L} both={shown && !sameDen} />
          <text x={X0} y={top3 - 6} className={f.tMuted}>{op === 'add' ? '+' : '−'}</text>
          {shown && (op === 'add'
            ? <>
              <rect x={X0} y={top3} width={A * ansW} height={BAR} className={f.fAccent} style={{ fillOpacity: 0.5 }} />
              <rect x={X0 + A * ansW} y={top3} width={C * ansW} height={BAR} className={f.fOk} style={{ fillOpacity: 0.5 }} />
            </>
            : <>
              <rect x={X0} y={top3} width={S * ansW} height={BAR} className={f.fAccent} style={{ fillOpacity: 0.5 }} />
              <rect x={X0 + S * ansW} y={top3} width={C * ansW} height={BAR} className={`${f.sMuted} ${f.dash}`} />
            </>)}
          {shown && Array.from({ length: 2 * L - 1 }, (_, i) => <line key={i} x1={X0 + (i + 1) * ansW} x2={X0 + (i + 1) * ansW} y1={top3} y2={top3 + BAR}
            className={f.sLine} strokeWidth={L > 12 ? 0.6 : 1} />)}
          <rect x={X0} y={top3} width={2 * U} height={BAR} className={f.sText} strokeWidth={1.5} />
          <line x1={X0 + U} x2={X0 + U} y1={top3 - 6} y2={top3 + BAR + 6} className={f.sText} strokeWidth={2.5} />
          {[0, 1, 2].map(v => <text key={v} x={X0 + v * U} y={top3 + BAR + 18} textAnchor="middle" className={f.tMuted}>{v}</text>)}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        {!shown && <span className={f.line}>{differ[op][lang]}</span>}
        {sameDen && <span className={f.line}>{same[op][lang]}</span>}
        {shown && <span className={f.big}><MathText text={`$${answerTex}$`} /></span>}
        {shown && simplified && <span className={f.line}>{{ ja: '（約分）', en: '(simplified)', zh: '（约分）' }[lang]}</span>}
        {note && <span className={f.line}>{note}</span>}
      </p>
      {row('ab')}
      {row('cd')}
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={op === 'add'} onClick={() => toOp('add')}>{t('add')}</button>
        <button type="button" className={f.button} aria-pressed={op === 'sub'} onClick={() => toOp('sub')}>{t('sub')}</button>
        <button type="button" className={f.button} disabled={sameDen || cut} onClick={() => setCut(true)}>{t('cut')}</button>
      </div>
      <div className={f.row}>
        {PRESETS.map(p => <button key={`${p.s.a}${p.s.b}${p.op}`} type="button" className={f.button}
          aria-pressed={op === p.op && a === p.s.a && b === p.s.b && c === p.s.c && d === p.s.d}
          onClick={() => { setS(p.s); setOp(p.op); setCut(false); setNote(''); }}>
          <MathText text={`$${fr(p.s.a, p.s.b)} ${p.op === 'add' ? '+' : '-'} ${fr(p.s.c, p.s.d)}$`} /></button>)}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'common-cut': CommonCut,
};
