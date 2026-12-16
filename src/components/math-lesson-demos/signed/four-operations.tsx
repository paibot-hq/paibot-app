import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { answer, equation, first, fits, moveOf, num, ruleOf, switchMode, term, type Mode } from './four-operations-math';

// signed/four-operations's demo. number-line (step 0): a number line from −10 to 10; the start a, an arrow |b| long to the
// right (adding a positive number) or to the left (a negative one) and the answer under its tip. "Subtract" draws a − b as
// a + (−b). a and b with −/＋, or scrub the figure sideways (or drag the tip) to move the answer.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
// − and ＋ that stop at the bounds (so a button is disabled there, which DemoStepper's are not).
function Pm({ label, text, canDec, canInc, onDec, onInc }: { label: string; text: string; canDec: boolean; canInc: boolean; onDec: () => void; onInc: () => void }) {
  const lang = useLang();
  const less = { ja: `${label}を 1 減らす`, en: `Decrease ${label} by 1`, zh: `将${label}减少 1` }[lang];
  const more = { ja: `${label}を 1 増やす`, en: `Increase ${label} by 1`, zh: `将${label}增加 1` }[lang];
  return <div className={f.row} style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
    <span style={{ flex: 1, fontSize: '.92rem' }}>{label} <b style={{ fontVariantNumeric: 'tabular-nums' }}>{text}</b></span>
    <button type="button" className={f.button} aria-label={less} disabled={!canDec} onClick={onDec}>−</button>
    <button type="button" className={f.button} aria-label={more} disabled={!canInc} onClick={onInc}>+</button>
  </div>;
}

const T = {
  title: { ja: '数直線の上を、右へ・左へ進む', en: 'Moving right and left on the number line', zh: '在数轴上向右、向左走' },
  add: { ja: 'たす', en: 'Add', zh: '加' },
  sub: { ja: 'ひく', en: 'Subtract', zh: '减' },
  a: { ja: 'はじめの数', en: 'Starting number', zh: '起始的数' },
  bAdd: { ja: 'たす数', en: 'Number added', zh: '加上的数' },
  bSub: { ja: 'ひく数', en: 'Number subtracted', zh: '减去的数' },
  reset: { ja: '答えが数直線に入るように、ひく数を 0 に戻しました', en: 'The number subtracted was set back to 0 so that the answer stays on the line', zh: '为了让答案在数轴上，把减去的数改回了 0' },
  resetAdd: { ja: '答えが数直線に入るように、たす数を 0 に戻しました', en: 'The number added was set back to 0 so that the answer stays on the line', zh: '为了让答案在数轴上，把加上的数改回了 0' },
  tip: { ja: '着く位置', en: 'Where it lands', zh: '到达的位置' },
};

function ruleText(a: number, m: number, mode: Mode, lang: Lang) {
  const rule = ruleOf(a, m), ans = a + m;
  const sign = (x: number) => (x > 0 ? '+' : '−');
  const big = Math.max(Math.abs(a), Math.abs(m)), small = Math.min(Math.abs(a), Math.abs(m));
  switch (rule) {
    case 'zero-move': return { ja: `0 を${mode === 'add' ? 'たして' : 'ひいて'}も数は変わりません`, en: `${mode === 'add' ? 'Adding' : 'Subtracting'} 0 does not change the number`, zh: `${mode === 'add' ? '加上' : '减去'} 0，数不变` }[lang];
    case 'zero-start': return { ja: '0 から進むので、着く位置は進んだ数そのものです', en: 'Starting from 0, you land on the move itself', zh: '从 0 出发，到达的位置就是所走的数' }[lang];
    case 'cancel': return mode === 'add'
      ? { ja: '絶対値が等しく符号がちがうので和は 0', en: 'Equal absolute values with different signs: the sum is 0', zh: '绝对值相等、符号不同，和是 0' }[lang]
      : { ja: '同じ数をひくと 0', en: 'Subtracting the same number gives 0', zh: '减去同一个数得 0' }[lang];
    case 'same': return {
      ja: `符号が同じ：絶対値の和 ${Math.abs(a)} + ${Math.abs(m)} = ${big + small} に、共通の符号（${sign(a)}）をつけて ${num(ans)}`,
      en: `Same signs: add the absolute values, ${Math.abs(a)} + ${Math.abs(m)} = ${big + small}, and attach the common sign (${sign(a)}): ${num(ans)}`,
      zh: `符号相同: 绝对值相加 ${Math.abs(a)} + ${Math.abs(m)} = ${big + small}，写上共同的符号（${sign(a)}），得 ${num(ans)}`,
    }[lang];
    default: return {
      ja: `符号がちがう：絶対値の差 ${big} − ${small} = ${big - small} に、絶対値の大きいほうの符号（${sign(ans)}）をつけて ${num(ans)}`,
      en: `Different signs: take the difference of the absolute values, ${big} − ${small} = ${big - small}, and attach the sign of the larger one (${sign(ans)}): ${num(ans)}`,
      zh: `符号不同: 绝对值相减 ${big} − ${small} = ${big - small}，写上绝对值较大的数的符号（${sign(ans)}），得 ${num(ans)}`,
    }[lang];
  }
}

const W = 320, L = 15, R = 15, Y = 74, H = 104;
const X = (v: number) => L + (v + 10) / 20 * (W - L - R);
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function NumberLine() {
  const lang = useLang();
  const [mode, setMode] = useState<Mode>('add');
  const [a, setA] = useState(2);
  const [b, setB] = useState(-5);
  const [note, setNote] = useState('');
  const m = moveOf(b, mode), c = answer(a, b, mode);
  const t = (k: keyof typeof T) => T[k][lang];
  const load = (nm: Mode, na: number, nb: number) => { setMode(nm); setA(na); setB(nb); setNote(''); };
  const change = (na: number, nb: number) => { if (fits(na, nb, mode)) { setA(na); setB(nb); setNote(''); } };
  const toMode = (nm: Mode) => {
    if (nm === mode) return;
    const s = switchMode(a, b, nm);
    setMode(nm); setB(s.b);
    setNote(s.reset ? (nm === 'sub' ? t('reset') : t('resetAdd')) : '');
  };

  // Scrub sideways (or drag the tip): the answer follows the finger, so b changes; a tap changes nothing.
  const drag = useRef<{ x: number; y: number; id: number; on: boolean } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (W / (rect.width || W));
    const target = clamp(Math.round((x - L) / (W - L - R) * 20 - 10), -10, 10);
    const nb = mode === 'add' ? target - a : a - target;
    change(a, clamp(nb, -10, 10));
  };
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    change(a, mode === 'add' ? b + step : b - step);
  };

  // The labels −10, −5, 0, 5, 10, left out next to a or the answer (they would overlap).
  const marks = [-10, -5, 0, 5, 10].filter(v => Math.abs(v - a) > 1 && Math.abs(v - c) > 1);
  const ay = Y - 24, dir = Math.sign(m), x1 = X(a), x2 = X(c), head = 8;
  const eq = equation(a, b, mode);
  return (
    <DemoCard title={t('title')}>
      <div className={f.row} role="group">
        <button type="button" className={f.button} aria-pressed={mode === 'add'} onClick={() => toMode('add')}>{t('add')}</button>
        <button type="button" className={f.button} aria-pressed={mode === 'sub'} onClick={() => toMode('sub')}>{t('sub')}</button>
      </div>
      {mode === 'sub' && <p className={f.readout}>
        <b>{`${first(a)} − ${term(b)} = ${first(a)} + ${term(-b)}`}</b>　{{ ja: '（b をひく ＝ −b をたす）', en: '(subtracting b = adding −b)', zh: '（减去 b ＝ 加上 −b）' }[lang]}
      </p>}
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 520 }} role="group" aria-label={eq}
          onPointerDown={event => { drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false }; }}
          onPointerMove={onPointerMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}
          onPointerLeave={() => { if (!drag.current?.on) drag.current = null; }}>
          <line x1={L - 6} x2={W - R + 6} y1={Y} y2={Y} className={f.sText} strokeWidth={1.5} />
          {Array.from({ length: 21 }, (_, i) => <line key={i} x1={X(i - 10)} x2={X(i - 10)} y1={Y - (i % 5 ? 4 : 7)} y2={Y + (i % 5 ? 4 : 7)}
            className={(i - 10) % 5 ? f.sMuted : f.sText} />)}
          {marks.map(v => <text key={v} x={X(v)} y={Y + 21} textAnchor="middle" className={f.tMuted}>{num(v)}</text>)}
          <circle cx={x1} cy={Y} r={5} className={f.fText} />
          <text x={x1} y={Y + 22} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{num(a)}</text>
          {m !== 0 && <>
            <line x1={x1} x2={x2 - dir * head} y1={ay} y2={ay} className={f.sAccent} strokeWidth={3} />
            <polygon points={`${x2},${ay} ${x2 - dir * head},${ay - 5} ${x2 - dir * head},${ay + 5}`} className={f.fAccent} />
            <line x1={x2} x2={x2} y1={ay} y2={Y} className={`${f.sAccent} ${f.dash}`} />
            <circle cx={x2} cy={Y} r={6} className={f.fAccent} />
            <text x={(x1 + x2) / 2} y={ay - 7} textAnchor="middle" className={f.tMuted}>{m > 0 ? `+${m}` : num(m)}</text>
            <text x={x2} y={Y - 32 - 14} textAnchor="middle" className={f.tAccent} style={{ fontSize: 15 }}>{num(c)}</text>
          </>}
          <circle cx={x2} cy={ay} r={20} fill="transparent" className={f.grip} tabIndex={0} role="slider" aria-label={t('tip')}
            aria-valuemin={-10} aria-valuemax={10} aria-valuenow={c} aria-valuetext={eq} onKeyDown={onKey} />
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{eq}</span>
        <span className={f.line}>{ruleText(a, m, mode, lang)}</span>
        {note && <span className={f.warnLine}>{note}</span>}
      </p>
      <Pm label={t('a')} text={num(a)} canDec={fits(a - 1, b, mode)} canInc={fits(a + 1, b, mode)} onDec={() => change(a - 1, b)} onInc={() => change(a + 1, b)} />
      <Pm label={mode === 'add' ? t('bAdd') : t('bSub')} text={term(b)} canDec={fits(a, b - 1, mode)} canInc={fits(a, b + 1, mode)}
        onDec={() => change(a, b - 1)} onInc={() => change(a, b + 1)} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={mode === 'add' && a === -6 && b === 4} onClick={() => load('add', -6, 4)}>(−6) + (+4)</button>
        <button type="button" className={f.button} aria-pressed={mode === 'sub' && a === -1 && b === 7} onClick={() => load('sub', -1, 7)}>(−1) − (+7)</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'number-line': NumberLine,
};
