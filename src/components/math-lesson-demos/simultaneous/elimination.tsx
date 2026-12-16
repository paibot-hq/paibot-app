import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { PRESETS, combine, eqText, solveRest, stepMultiplier, times, type Eq, type Op } from './elimination-math';

// simultaneous/elimination's demo. combine (step 3): each equation times a multiplier, then added or subtracted; once a
// letter's coefficient is 0 it is gone, and the one-letter equation left gives both values.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}

const minus = (v: number) => String(v).replace('-', '−');
const T = {
  title: { ja: '何倍かして足す・引く', en: 'Multiply, then add or subtract', zh: '乘一个数，再相加或相减' },
  top: { ja: '上の式', en: 'top equation', zh: '上面的式子' },
  bottom: { ja: '下の式', en: 'bottom equation', zh: '下面的式子' },
  times: (lang: Lang, m: number) => ({ ja: `（${minus(m)} 倍）`, en: `(× ${minus(m)})`, zh: `（× ${minus(m)}）` })[lang],
  down: (lang: Lang, which: string) => ({ ja: `${which}の倍率を下げる`, en: `Lower the ${which}'s multiplier`, zh: `减小${which}的倍数` })[lang],
  up: (lang: Lang, which: string) => ({ ja: `${which}の倍率を上げる`, en: `Raise the ${which}'s multiplier`, zh: `增大${which}的倍数` })[lang],
  ops: {
    add: { ja: '足す', en: 'Add', zh: '相加' },
    topMinus: { ja: '引く（上 − 下）', en: 'Subtract (top − bottom)', zh: '相减（上 − 下）' },
    bottomMinus: { ja: '引く（下 − 上）', en: 'Subtract (bottom − top)', zh: '相减（下 − 上）' },
  } as Record<Op, Record<Lang, string>>,
  gone: (lang: Lang, l: string) => ({ ja: `${l} が消えた`, en: `${l} is gone`, zh: `${l} 消去了` })[lang],
  notYet: { ja: 'まだどちらも消えていない', en: 'Neither letter is gone yet', zh: '还没有消去任何一个未知数' },
  neg: (lang: Lang, s: string) => ({ ja: `両辺に −1 をかけると ${s}`, en: `Multiply both sides by −1: ${s}`, zh: `两边乘 −1，得 ${s}` })[lang],
  div: (lang: Lang, k: number, s: string) => ({ ja: `両辺を ${minus(k)} でわると ${s}`, en: `Divide both sides by ${minus(k)}: ${s}`, zh: `两边除以 ${minus(k)}，得 ${s}` })[lang],
  sub: (lang: Lang, e: string, s: string) => ({ ja: `上の式 ${e} に代入すると ${s}`, en: `Substitute into the top equation ${e}: ${s}`, zh: `代入上面的式子 ${e}，得 ${s}` })[lang],
  presets: { ja: '例', en: 'Examples', zh: '例子' },
};

// A term "3x", "x", "−x" (first) or " + 3y", " − y" (after another).
function term(k: number, letter: string, first: boolean) {
  const mag = Math.abs(k) === 1 ? letter : `${Math.abs(k)}${letter}`;
  return first ? (k < 0 ? `−${mag}` : mag) : (k < 0 ? ` − ${mag}` : ` + ${mag}`);
}
// The result line, with a coefficient-0 term kept but faded ("0x − 5y", "5x + 0y").
function ResultLine({ e }: { e: Eq }) {
  const [p, q, r] = e;
  if (p !== 0 && q !== 0) return <>{eqText(e)}</>;
  const fade = (t: string) => <span style={{ opacity: 0.35 }}>{t}</span>;
  return <>{p === 0 ? fade('0x') : term(p, 'x', true)}{q === 0 ? fade(' + 0y') : term(q, 'y', false)} = {minus(r)}</>;
}

function MultiplierRow({ lang, which, eq, m, onM }: { lang: Lang; which: string; eq: Eq; m: number; onM: (m: number) => void }) {
  const lower = stepMultiplier(m, -1), higher = stepMultiplier(m, 1);
  return <div style={{ display: 'grid', gridTemplateColumns: '88px 1fr', alignItems: 'center', gap: '.5rem' }}>
    <div style={{ display: 'flex', gap: 0 }}>
      <button type="button" className={f.button} style={{ minWidth: 44 }} aria-label={T.down(lang, which)} disabled={lower === null} onClick={() => lower !== null && onM(lower)}>−</button>
      <button type="button" className={f.button} style={{ minWidth: 44 }} aria-label={T.up(lang, which)} disabled={higher === null} onClick={() => higher !== null && onM(higher)}>＋</button>
    </div>
    <div style={{ fontSize: 18, lineHeight: 1.5, fontVariantNumeric: 'tabular-nums' }}>
      <div>{eqText(eq)} <span className={f.line} style={{ display: 'inline' }}>{T.times(lang, m)}</span></div>
      {m !== 1 && <div className={f.big} style={{ fontSize: 18 }}>{eqText(times(eq, m))}</div>}
    </div>
  </div>;
}

function Combine() {
  const lang = useLang();
  const [preset, setPreset] = useState(0);
  const [m, setM] = useState<[number, number]>([1, 1]);
  const [op, setOp] = useState<Op>('add');
  const [top, bottom] = PRESETS[preset];
  const a = times(top, m[0]), b = times(bottom, m[1]);
  const result = combine(a, b, op);
  const rest = solveRest(result, top);

  let lines: string[] = [];
  if (rest) {
    const solved = `${rest.letter} = ${rest.value}`;
    const first = rest.coef === 1 ? solved : rest.coef === -1 ? T.neg(lang, solved) : T.div(lang, rest.coef, solved);
    lines = [first, T.sub(lang, eqText(top), `${rest.other} = ${rest.otherValue}`)];
  }

  return (
    <Card lang={lang} title={T.title[lang]}>
      <div style={{ display: 'grid', gap: '.6rem' }}>
        <MultiplierRow lang={lang} which={T.top[lang]} eq={top} m={m[0]} onM={v => setM([v, m[1]])} />
        <MultiplierRow lang={lang} which={T.bottom[lang]} eq={bottom} m={m[1]} onM={v => setM([m[0], v])} />
      </div>
      <div className={f.row} role="group">
        {(['add', 'topMinus', 'bottomMinus'] as const).map(o => <button key={o} type="button" className={f.button} style={{ minWidth: 104, minHeight: 44 }}
          aria-pressed={op === o} onClick={() => setOp(o)}>{T.ops[o][lang]}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big} style={{ fontSize: 18 }}><ResultLine e={result} /></span>
        {rest ? <>
          <span className={f.line}><b>{T.gone(lang, rest.gone)}</b></span>
          {lines.map(l => <span key={l} className={f.line}>{l}</span>)}
        </> : <span className={f.line}>{T.notYet[lang]}</span>}
      </p>
      <div className={f.row} role="group" aria-label={T.presets[lang]}>
        {PRESETS.map((p, i) => <button key={i} type="button" className={f.button} aria-pressed={preset === i}
          onClick={() => { setPreset(i); setM([1, 1]); setOp('add'); }}>{eqText(p[0])}{lang === 'en' ? ', ' : '、'}{eqText(p[1])}</button>)}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'combine': () => <Combine />,
};
