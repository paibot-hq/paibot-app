import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles as ds, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { makeTen, placesAfter, takeFromTen } from './carry-math';

// addition/carry's demo. ten-frame (step 0): two ten frames (2 rows of 5). Adding: a red counters on the left, b blue on
// the right; "make 10" moves counters one by one from the smaller number into the bigger one's empty cells. Subtracting
// (the lesson's later steps): 10 + c as a full frame and c counters; "take from 10" greys out d of the 10.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={ds.card} aria-label={title}>
    <div className={ds.head}><span className={ds.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>{children}
  </section>;
}
function Pm({ label, text, canDec, canInc, onDec, onInc }: { label: string; text: string; canDec: boolean; canInc: boolean; onDec: () => void; onInc: () => void }) {
  return <div className={f.row} style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
    <span style={{ flex: 1, fontSize: '.92rem' }}>{label} <b style={{ fontVariantNumeric: 'tabular-nums' }}>{text}</b></span>
    <button type="button" className={f.button} aria-label={`${label} −1`} disabled={!canDec} onClick={onDec}>−</button>
    <button type="button" className={f.button} aria-label={`${label} +1`} disabled={!canInc} onClick={onInc}>＋</button>
  </div>;
}

const T = {
  title: { ja: '10 のわくで、10 をつくる', en: 'Making 10 in ten frames', zh: '在十格框里凑成 10' },
  add: { ja: 'たし算', en: 'Addition', zh: '加法' },
  sub: { ja: 'ひき算', en: 'Subtraction', zh: '减法' },
  a: { ja: 'たされる数（赤）', en: 'First number (red)', zh: '第一个加数（红）' },
  b: { ja: 'たす数（青）', en: 'Number added (blue)', zh: '第二个加数（蓝）' },
  c: { ja: '一の位（青）', en: 'Ones (blue)', zh: '个位（蓝）' },
  d: { ja: 'ひく数', en: 'Number subtracted', zh: '减数' },
  make: { ja: '10 をつくる', en: 'Make 10', zh: '凑成 10' },
  take: { ja: '10 からひく', en: 'Take from 10', zh: '从 10 里减' },
  exact: { ja: 'ちょうど 10（十の位が 1、一の位が 0）', en: 'Exactly 10 (1 in the tens place, 0 in the ones place)', zh: '正好 10（十位是 1，个位是 0）' },
};

const CELL = 28, GAP = 20, FRAME_W = 5 * CELL, W = 2 * FRAME_W + GAP, H = 2 * CELL;
const cellXY = (frame: number, cell: number) => ({ x: frame * (FRAME_W + GAP) + (cell % 5) * CELL + CELL / 2, y: Math.floor(cell / 5) * CELL + CELL / 2 });

function TenFrame() {
  const lang = useLang();
  const reduced = useReducedMotion();
  const [mode, setMode] = useState<'add' | 'sub'>('add');
  const [a, setA] = useState(8), [b, setB] = useState(5);
  const [c, setC] = useState(4), [d, setD] = useState(9);
  const [done, setDone] = useState(false);
  const t = (k: keyof typeof T) => T[k][lang];
  const set = (fn: () => void) => { fn(); setDone(false); };

  const m = makeTen(a, b), s = takeFromTen(c, d);
  // The counters: [key, frame, cell, colour, greyed, order in which it moves].
  const counters: { key: string; frame: number; cell: number; red: boolean; grey: boolean; order: number }[] = [];
  if (mode === 'add') {
    const at = done && m ? placesAfter(a, b) : { a: Array.from({ length: a }, (_, i) => [0, i]), b: Array.from({ length: b }, (_, i) => [1, i]) };
    at.a.forEach(([fr, cell], i) => counters.push({ key: `a${i}`, frame: fr, cell, red: true, grey: false, order: a - 1 - i }));
    at.b.forEach(([fr, cell], i) => counters.push({ key: `b${i}`, frame: fr, cell, red: false, grey: false, order: b - 1 - i }));
  } else {
    for (let i = 0; i < 10; i++) counters.push({ key: `t${i}`, frame: 0, cell: i, red: true, grey: done && s.fromTen && i >= 10 - d, order: 9 - i });
    for (let i = 0; i < c; i++) counters.push({ key: `c${i}`, frame: 1, cell: i, red: false, grey: false, order: 0 });
  }

  let readout: string, extra = '';
  if (mode === 'add') {
    if (!m) readout = { ja: `10 をこえません（${a} + ${b} = ${a + b}）`, en: `It does not pass 10 (${a} + ${b} = ${a + b})`, zh: `不超过 10（${a} + ${b} = ${a + b}）` }[lang];
    else if (!done) readout = `${a} + ${b} = ?`;
    else { readout = m.steps; if (m.sum === 10) extra = t('exact'); }
  } else if (!s.fromTen) readout = { ja: `一の位からそのままひけます（${s.steps}）`, en: `You can subtract straight from the ones (${s.steps})`, zh: `可以直接从个位减（${s.steps}）` }[lang];
  else readout = done ? s.steps : `${10 + c} − ${d} = ?`;
  const giveText = mode === 'add' && m && done && m.sum > 10 ? {
    ja: `${m.big === 'a' ? a : b} はあと ${m.give} で 10。${m.big === 'a' ? b : a} を ${m.give} と ${m.rest} に分けました`,
    en: `${m.big === 'a' ? a : b} needs ${m.give} more to make 10, so ${m.big === 'a' ? b : a} was split into ${m.give} and ${m.rest}`,
    zh: `${m.big === 'a' ? a : b} 再加 ${m.give} 就是 10，所以把 ${m.big === 'a' ? b : a} 分成 ${m.give} 和 ${m.rest}`,
  }[lang] : '';

  const preset = (pm: 'add' | 'sub', x: number, y: number) => {
    setMode(pm); setDone(false);
    if (pm === 'add') { setA(x); setB(y); } else { setC(x - 10); setD(y); }
  };
  return (
    <Card lang={lang} title={t('title')}>
      <div className={f.row} role="group">
        <button type="button" className={f.button} aria-pressed={mode === 'add'} onClick={() => set(() => setMode('add'))}>{t('add')}</button>
        <button type="button" className={f.button} aria-pressed={mode === 'sub'} onClick={() => set(() => setMode('sub'))}>{t('sub')}</button>
      </div>
      <div className={f.svgWrap}>
        <svg viewBox={`-2 -2 ${W + 4} ${H + 4}`} width="100%" style={{ maxWidth: 420 }} role="img" aria-label={readout}>
          {[0, 1].map(frame => <g key={frame}>
            {Array.from({ length: 10 }, (_, cell) => <rect key={cell} x={frame * (FRAME_W + GAP) + (cell % 5) * CELL} y={Math.floor(cell / 5) * CELL}
              width={CELL} height={CELL} className={f.sMuted} />)}
            <rect x={frame * (FRAME_W + GAP)} y={0} width={FRAME_W} height={H} className={f.sText} strokeWidth={2} />
          </g>)}
          {counters.map(k => {
            const p = cellXY(k.frame, k.cell);
            return <circle key={`${mode}${k.key}`} cx={0} cy={0} r={11} strokeWidth={k.grey ? 1.5 : 0}
              style={{
                fill: k.grey ? 'transparent' : k.red ? 'var(--error)' : 'var(--accent)', stroke: 'var(--muted)', strokeDasharray: k.grey ? '3 3' : undefined,
                transform: `translate(${p.x}px, ${p.y}px)`, transition: reduced ? undefined : `transform .4s ease ${done ? k.order * 0.25 : 0}s, fill .3s ease ${k.order * 0.15}s`,
              }} />;
          })}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{readout}</span>
        {giveText && <span className={f.line}>{giveText}</span>}
        {extra && <span className={f.line}>{extra}</span>}
      </p>
      {mode === 'add' ? <>
        <Pm label={t('a')} text={String(a)} canDec={a > 1} canInc={a < 9} onDec={() => set(() => setA(a - 1))} onInc={() => set(() => setA(a + 1))} />
        <Pm label={t('b')} text={String(b)} canDec={b > 1} canInc={b < 9} onDec={() => set(() => setB(b - 1))} onInc={() => set(() => setB(b + 1))} />
      </> : <>
        <Pm label={t('c')} text={`${10 + c}`} canDec={c > 1} canInc={c < 9} onDec={() => set(() => setC(c - 1))} onInc={() => set(() => setC(c + 1))} />
        <Pm label={t('d')} text={String(d)} canDec={d > 1} canInc={d < 9} onDec={() => set(() => setD(d - 1))} onInc={() => set(() => setD(d + 1))} />
      </>}
      <div className={f.row}>
        {mode === 'add'
          ? <button type="button" className={f.button} disabled={!m || done} onClick={() => setDone(true)}>{t('make')}</button>
          : s.fromTen && <button type="button" className={f.button} disabled={done} onClick={() => setDone(true)}>{t('take')}</button>}
      </div>
      <div className={f.row}>
        {([['add', 7, 9, '7 + 9'], ['add', 9, 8, '9 + 8'], ['sub', 11, 5, '11 − 5'], ['sub', 16, 8, '16 − 8']] as const).map(([pm, x, y, label]) =>
          <button key={label} type="button" className={f.button} aria-pressed={mode === pm && (pm === 'add' ? a === x && b === y : c === x - 10 && d === y)}
            onClick={() => preset(pm, x, y)}>{label}</button>)}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'ten-frame': TenFrame,
};
