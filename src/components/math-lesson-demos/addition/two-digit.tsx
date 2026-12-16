import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles as ds, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { addOk, addParts, split, subOk, subParts } from './two-digit-math';

// addition/two-digit's demo. blocks (step 0): ten-rods and ones. Adding: p on the top row, q below; "put together" makes
// one row, and when there are 10 ones or more "make a rod" turns 10 of them into a rod. Subtracting (the lesson's later
// step): p alone; "break a rod" when its ones are fewer than q's, then "take q" greys out what is taken. The column method
// beside the blocks follows each step (the carried 1, the crossed-out tens digit).

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={ds.card} aria-label={title}>
    <div className={ds.head}><span className={ds.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>{children}
  </section>;
}

const T = {
  title: { ja: '10 のまとまりどうし、ばらどうし', en: 'Groups of ten with groups, ones with ones', zh: '十和十合起来，一和一合起来' },
  add: { ja: 'たし算', en: 'Addition', zh: '加法' },
  sub: { ja: 'ひき算', en: 'Subtraction', zh: '减法' },
  together: { ja: '合わせる', en: 'Put together', zh: '合起来' },
  rod: { ja: '10 こを棒にする', en: 'Make 10 ones a rod', zh: '把 10 个变成一根' },
  breakRod: { ja: '棒を 1 本ばらす', en: 'Break a rod into 10', zh: '把一根拆成 10 个' },
  take: { ja: 'をとる', en: 'Take away', zh: '拿走' },
  zero: { ja: '答えは 0', en: 'The answer is 0', zh: '答案是 0' },
};

const CW = 12, CH = 8, RG = 4, SQ = 8, SG = 2;
interface Block { key: string; x: number; y: number; w: number; h: number; grey?: boolean }
const rodCells = (prefix: string, count: number) => Array.from({ length: count }, (_, r) => Array.from({ length: 10 }, (_, k) => `${prefix}R${r}c${k}`));
const oneKeys = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}O${i}`);

// One row of blocks with its bottom at y: rods from the left, then the ones 5 to a row, stacked upwards.
function layRow(rods: string[][], ones: string[], y: number, grey: Set<string>): Block[] {
  const out: Block[] = [];
  rods.forEach((cells, r) => cells.forEach((key, k) => out.push({ key, x: r * (CW + RG), y: y - (k + 1) * CH, w: CW, h: CH, grey: grey.has(key) })));
  const ox = Math.max(1, rods.length) * (CW + RG) + 6;
  ones.forEach((key, i) => out.push({ key, x: ox + (i % 5) * (SQ + SG), y: y - (Math.floor(i / 5) + 1) * (SQ + SG), w: SQ, h: SQ, grey: grey.has(key) }));
  return out;
}

function Blocks() {
  const lang = useLang();
  const reduced = useReducedMotion();
  const [mode, setMode] = useState<'add' | 'sub'>('add');
  const [p, setP] = useState(38), [q, setQ] = useState(45);
  const [phase, setPhase] = useState(0);
  const t = (k: keyof typeof T) => T[k][lang];
  const P = split(p), Q = split(q);
  const A = addParts(p, q), S = subParts(p, q);
  const ok = mode === 'add' ? addOk : subOk;
  const change = (np: number, nq: number) => { if (ok(np, nq)) { setP(np); setQ(nq); setPhase(0); } };
  const toMode = (m: 'add' | 'sub') => {
    setMode(m); setPhase(0);
    if (m === 'add') { setP(38); setQ(45); } else { setP(61); setQ(27); }
  };

  // The blocks of this step.
  const pR = rodCells('p', P.tens), pO = oneKeys('p', P.ones), qR = rodCells('q', Q.tens), qO = oneKeys('q', Q.ones);
  let blocks: Block[];
  if (mode === 'add') {
    if (phase === 0) blocks = [...layRow(pR, pO, 86, new Set()), ...layRow(qR, qO, 182, new Set())];
    else {
      const ones = [...pO, ...qO];
      const rods = [...pR, ...qR];
      if (phase === 2) rods.push(ones.splice(0, 10));
      blocks = layRow(rods, ones, 134, new Set());
    }
  } else {
    const rods = [...pR], ones = [...pO];
    if (phase >= 1 && S.borrow) ones.push(...rods.pop()!);
    const grey = new Set<string>();
    if (phase === 2 || (phase >= 1 && !S.borrow)) {
      ones.slice(ones.length - Q.ones).forEach(k => grey.add(k));
      rods.slice(rods.length - Q.tens).forEach(cells => cells.forEach(k => grey.add(k)));
    }
    blocks = layRow(rods, ones, 134, grey);
  }

  // What may be pressed now.
  const canTogether = mode === 'add' && phase === 0;
  const canRod = mode === 'add' && phase === 1 && A.ones >= 10;
  const canBreak = mode === 'sub' && phase === 0 && S.borrow;
  const canTake = mode === 'sub' && ((phase === 0 && !S.borrow) || (phase === 1 && S.borrow));
  const finished = mode === 'add' ? (phase === 2 || (phase === 1 && A.ones < 10)) : (phase === 2 || (phase === 1 && !S.borrow));

  let say: string;
  if (mode === 'add') {
    if (phase === 0) say = { ja: `まとまり ${P.tens} 本と ${Q.tens} 本、ばら ${P.ones} こと ${Q.ones} こ`, en: `${P.tens} and ${Q.tens} rods, ${P.ones} and ${Q.ones} ones`, zh: `${P.tens} 根和 ${Q.tens} 根，${P.ones} 个和 ${Q.ones} 个` }[lang];
    else if (phase === 1 && A.ones >= 10) say = { ja: `まとまり ${P.tens + Q.tens} 本、ばら ${A.ones} こ：ばらが 10 こ以上あります`, en: `${P.tens + Q.tens} rods and ${A.ones} ones: 10 ones or more`, zh: `${P.tens + Q.tens} 根，${A.ones} 个：零散的有 10 个以上` }[lang];
    else if (phase === 1) say = { ja: `まとまり ${A.tens} 本、ばら ${A.ones} こで ${A.sum}`, en: `${A.tens} rods and ${A.ones} ones make ${A.sum}`, zh: `${A.tens} 根和 ${A.ones} 个，是 ${A.sum}` }[lang];
    else say = { ja: `ばら 10 こを棒 1 本にして十の位へ 1 くり上げ：まとまり ${A.tens} 本、ばら ${A.onesDigit} こで ${A.sum}`, en: `10 ones became a rod, carrying 1 to the tens: ${A.tens} rods and ${A.onesDigit} ones make ${A.sum}`, zh: `把 10 个变成一根，向十位进 1：${A.tens} 根和 ${A.onesDigit} 个，是 ${A.sum}` }[lang];
  } else if (finished) say = S.diff === 0 ? t('zero') : { ja: `のこりは ${S.diff}`, en: `${S.diff} are left`, zh: `剩下 ${S.diff}` }[lang];
  else if (phase === 0 && S.borrow) say = { ja: `一の位の ${P.ones} から ${Q.ones} はひけません`, en: `${Q.ones} cannot be taken from the ${P.ones} ones`, zh: `个位的 ${P.ones} 减不了 ${Q.ones}` }[lang];
  else if (phase === 1) say = { ja: `棒を 1 本ばらして、まとまり ${S.tensLeft} 本、ばら ${S.onesLeft} こ`, en: `One rod broken into 10: ${S.tensLeft} rods and ${S.onesLeft} ones`, zh: `拆开一根：${S.tensLeft} 根，${S.onesLeft} 个` }[lang];
  else say = { ja: `一の位からそのままひけます`, en: `The ones can be taken straight away`, zh: `个位可以直接减` }[lang];

  // The column method.
  const cx = { op: 14, tens: 44, ones: 70 }, rows = { mark: 16, p: 42, q: 72, bar: 82, ans: 108 };
  const showCarry = mode === 'add' && phase === 2;
  const showBorrow = mode === 'sub' && phase >= 1 && S.borrow;
  const ans = mode === 'add' ? A.sum : S.diff;
  const ansDigits = mode === 'add' ? split(A.sum) : split(S.diff);
  const big = { fontSize: 20 };
  const column = <svg viewBox="0 0 96 118" width={110} role="img" aria-label={`${p} ${mode === 'add' ? '+' : '−'} ${q}${finished ? ` = ${ans}` : ''}`}>
    {showCarry && <text x={cx.tens - 9} y={rows.q - 16} className={f.tAccent} style={{ fontSize: 11 }}>1</text>}
    {showBorrow && <>
      <text x={cx.tens} y={rows.mark} textAnchor="middle" className={f.tAccent} style={{ fontSize: 13 }}>{S.tensLeft}</text>
      <line x1={cx.tens - 8} x2={cx.tens + 8} y1={rows.p + 2} y2={rows.p - 18} className={f.sAccent} strokeWidth={1.5} />
      <text x={cx.ones - 11} y={rows.p - 12} className={f.tAccent} style={{ fontSize: 11 }}>1</text>
    </>}
    <text x={cx.tens} y={rows.p} textAnchor="middle" className={f.tText} style={big}>{P.tens}</text>
    <text x={cx.ones} y={rows.p} textAnchor="middle" className={f.tText} style={big}>{P.ones}</text>
    <text x={cx.op} y={rows.q} textAnchor="middle" className={f.tText} style={big}>{mode === 'add' ? '+' : '−'}</text>
    {Q.tens > 0 && <text x={cx.tens} y={rows.q} textAnchor="middle" className={f.tText} style={big}>{Q.tens}</text>}
    <text x={cx.ones} y={rows.q} textAnchor="middle" className={f.tText} style={big}>{Q.ones}</text>
    <line x1={2} x2={92} y1={rows.bar} y2={rows.bar} className={f.sText} strokeWidth={1.5} />
    {finished && <>
      {ansDigits.tens > 0 && <text x={cx.tens} y={rows.ans} textAnchor="middle" className={f.tAccent} style={big}>{ansDigits.tens}</text>}
      <text x={cx.ones} y={rows.ans} textAnchor="middle" className={f.tAccent} style={big}>{ansDigits.ones}</text>
    </>}
  </svg>;

  const step = (label: string, delta: number, of: 'p' | 'q') => {
    const np = of === 'p' ? p + delta : p, nq = of === 'q' ? q + delta : q;
    return <button key={label} type="button" className={f.button} aria-label={`${of === 'p' ? p : q} ${label}`} disabled={!ok(np, nq)} onClick={() => change(np, nq)}>{label}</button>;
  };
  const stepRow = (of: 'p' | 'q') => <div className={f.row} style={{ alignItems: 'center', flexWrap: 'nowrap', gap: '.3rem' }}>
    <b style={{ minWidth: '2.2em', fontVariantNumeric: 'tabular-nums' }}>{of === 'p' ? p : q}</b>
    {step('−10', -10, of)}{step('−1', -1, of)}{step('＋1', 1, of)}{step('＋10', 10, of)}
  </div>;

  return (
    <Card lang={lang} title={t('title')}>
      <div className={f.row} role="group">
        <button type="button" className={f.button} aria-pressed={mode === 'add'} onClick={() => toMode('add')}>{t('add')}</button>
        <button type="button" className={f.button} aria-pressed={mode === 'sub'} onClick={() => toMode('sub')}>{t('sub')}</button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '.6rem' }}>
        <svg viewBox="-2 -2 214 190" width="100%" style={{ maxWidth: 260, flex: '1 1 200px' }} role="img" aria-label={say}>
          {blocks.map(b => <rect key={b.key} x={0} y={0} width={1} height={1} vectorEffect="non-scaling-stroke" strokeWidth={b.grey ? 1 : 0.8}
            strokeDasharray={b.grey ? '2 2' : undefined}
            style={{ fill: b.grey ? 'transparent' : 'var(--accent)', fillOpacity: b.grey ? 0 : 0.55, stroke: b.grey ? 'var(--muted)' : 'var(--accent)',
              transform: `translate(${b.x}px, ${b.y}px) scale(${b.w}, ${b.h})`, transition: reduced ? undefined : 'transform .45s ease, fill-opacity .3s' }} />)}
          {mode === 'sub' && phase < 2 && !(phase === 1 && !S.borrow) && <text x={208} y={14} textAnchor="end" className={f.tMuted}>− {q}</text>}
        </svg>
        {column}
      </div>
      <p className={f.readout} aria-live="polite"><span className={f.big}>{say}</span></p>
      <div className={f.row}>
        {mode === 'add' ? <>
          <button type="button" className={f.button} disabled={!canTogether} onClick={() => setPhase(1)}>{t('together')}</button>
          <button type="button" className={f.button} disabled={!canRod} onClick={() => setPhase(2)}>{t('rod')}</button>
        </> : <>
          <button type="button" className={f.button} disabled={!canBreak} onClick={() => setPhase(1)}>{t('breakRod')}</button>
          <button type="button" className={f.button} disabled={!canTake} onClick={() => setPhase(S.borrow ? 2 : 1)}>{lang === 'ja' ? `${q} ${t('take')}` : `${t('take')} ${q}`}</button>
        </>}
      </div>
      {stepRow('p')}
      {stepRow('q')}
      <div className={f.row}>
        {(mode === 'add' ? [[25, 49], [66, 17]] : [[80, 35], [53, 18]]).map(([x, y]) => <button key={x} type="button" className={f.button}
          aria-pressed={p === x && q === y} onClick={() => { setP(x); setQ(y); setPhase(0); }}>{x} {mode === 'add' ? '+' : '−'} {y}</button>)}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'blocks': Blocks,
};
