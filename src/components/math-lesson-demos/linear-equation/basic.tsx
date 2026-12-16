import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { PRESETS, divisible, equation, type Pans } from './basic-math';

// linear-equation/basic's demo. balance (step 1): boxes of x g and weights on a level balance, ax + b = cx + d. Taking
// the same off both pans keeps it level (each move named as a property of equality); "take from the left pan only" tips it
// 8° and stops everything but "undo".

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}

const T = {
  title: { ja: 'てんびんの両方の皿から、同じものを取る', en: 'Take the same thing off both pans of the balance', zh: '从天平两边拿走同样的东西' },
  box: { ja: '両方から箱を1個取る', en: 'Take 1 box off each pan', zh: '两边各拿走 1 个盒子' },
  weight: (lang: Lang, g: number) => ({ ja: `両方からおもりを ${g} g 取る`, en: `Take ${g} g off each pan`, zh: `两边各拿走 ${g} g 砝码` })[lang],
  divide: { ja: '箱の数でわける', en: 'Divide by the number of boxes', zh: '按盒子的个数平分' },
  leftOnly: { ja: '左の皿だけから取る', en: 'Take from the left pan only', zh: '只从左盘拿' },
  undo: { ja: 'もとに戻す', en: 'Undo', zh: '还原' },
  reset: { ja: '最初から', en: 'Start over', zh: '从头开始' },
  amount: { ja: 'おもりを取る量', en: 'Weight to take', zh: '要拿走的砝码' },
  tipped: { ja: 'つり合わない（等式が成り立たない）', en: 'Not level (the equation no longer holds)', zh: '不平衡（等式不成立）' },
  subX: (lang: Lang, n: number) => { const t = n === 1 ? 'x' : `${n}x`; return { ja: `両辺から ${t} をひく`, en: `Subtract ${t} from both sides`, zh: `两边同时减去 ${t}` }[lang]; },
  subN: (lang: Lang, n: number) => ({ ja: `両辺から ${n} をひく`, en: `Subtract ${n} from both sides`, zh: `两边同时减去 ${n}` })[lang],
  div: (lang: Lang, k: number) => ({ ja: `両辺を ${k} でわる`, en: `Divide both sides by ${k}`, zh: `两边同时除以 ${k}` })[lang],
  each: (lang: Lang, m: number, k: number) => ({ ja: `箱1つは ${m} ÷ ${k} = ${m / k} g`, en: `One box is ${m} ÷ ${k} = ${m / k} g`, zh: `1 个盒子是 ${m} ÷ ${k} = ${m / k} g` })[lang],
  level: { ja: 'つり合っています', en: 'Level', zh: '平衡' },
};

type Log = { kind: 'x' | 'n'; n: number } | { kind: 'div'; k: number; m: number } | null;
const BOX = 28, GAP2 = 2, PAN = 150;

// One pan's load: boxes in rows of 4 (2px apart), the weight as one block 4px to their right.
function Load({ cx, y, boxes, grams }: { cx: number; y: number; boxes: number; grams: number }) {
  const left = cx - PAN / 2;
  return <g>
    {Array.from({ length: boxes }, (_, i) => {
      const col = i % 4, row = Math.floor(i / 4);
      const bx = left + col * (BOX + GAP2), by = y - BOX - row * (BOX + GAP2);
      return <g key={i}>
        <rect x={bx} y={by} width={BOX} height={BOX} rx={3} className={f.fSoft} />
        <rect x={bx} y={by} width={BOX} height={BOX} rx={3} className={f.sAccent} strokeWidth={1.5} />
        <text x={bx + BOX / 2} y={by + 19} textAnchor="middle" className={f.tAccent}>x</text>
      </g>;
    })}
    {grams > 0 && <g>
      <rect x={left + 4 * (BOX + GAP2) - GAP2 + 4} y={y - 40} width={28} height={40} rx={4} style={{ fill: 'var(--muted)', fillOpacity: 0.35, stroke: 'var(--text)', strokeWidth: 1 }} />
      <text x={left + 4 * (BOX + GAP2) - GAP2 + 18} y={y - 24} textAnchor="middle" className={f.tText} style={{ fontSize: 11, fontWeight: 700 }}>{grams}</text>
      <text x={left + 4 * (BOX + GAP2) - GAP2 + 18} y={y - 10} textAnchor="middle" className={f.tText} style={{ fontSize: 11 }}>g</text>
    </g>}
  </g>;
}

function Balance() {
  const lang = useLang();
  const [preset, setPreset] = useState(0);
  const [pans, setPans] = useState<Pans>(PRESETS[0]);
  const [amount, setAmount] = useState(10);
  const [log, setLog] = useState<Log>(null);
  const [tipped, setTipped] = useState<Pans | null>(null); // the level state before "left only"
  const most = Math.min(pans.lb, pans.rb);
  const amt = Math.min(amount, Math.max(10, most));
  const split = divisible(pans);

  const load = (i: number) => { setPreset(i); setPans(PRESETS[i]); setLog(null); setTipped(null); setAmount(10); };
  const takeBox = () => {
    setPans(p => ({ ...p, la: p.la - 1, ra: p.ra - 1 }));
    setLog(l => (l?.kind === 'x' ? { kind: 'x', n: l.n + 1 } : { kind: 'x', n: 1 }));
  };
  const takeWeight = () => {
    setPans(p => ({ ...p, lb: p.lb - amt, rb: p.rb - amt }));
    setLog(l => (l?.kind === 'n' ? { kind: 'n', n: l.n + amt } : { kind: 'n', n: amt }));
    setAmount(10);
  };
  const divide = () => {
    if (!split) return;
    setPans(split.boxesLeft ? { la: 1, lb: 0, ra: 0, rb: split.m / split.k } : { la: 0, lb: split.m / split.k, ra: 1, rb: 0 });
    setLog({ kind: 'div', k: split.k, m: split.m });
  };
  const leftOnly = () => {
    setTipped(pans);
    setPans(p => (p.lb > 0 ? { ...p, lb: p.lb - 10 } : { ...p, la: p.la - 1 }));
  };
  const undo = () => { if (tipped) { setPans(tipped); setTipped(null); } };

  // A pan balance with its pans on top: the beam turns about its middle, each pan stays level on its post.
  const W = 340, H = 200, cx = W / 2, beamY = 150, arm = 84;
  const angle = tipped ? 8 : 0, rad = (angle * Math.PI) / 180;
  const end = (s: -1 | 1) => ({ x: cx + s * arm * Math.cos(rad), y: beamY + s * arm * Math.sin(rad) });
  const lp = end(-1), rp = end(1), post = 10;
  const logText = !log ? null : log.kind === 'div' ? T.div(lang, log.k) : log.kind === 'x' ? T.subX(lang, log.n) : T.subN(lang, log.n);
  const disabled = tipped !== null;
  const eq = equation(pans);

  return (
    <Card lang={lang} title={T.title[lang]}>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${eq}. ${tipped ? T.tipped[lang] : T.level[lang]}`}>
          <polygon points={`${cx},${beamY} ${cx - 18},${H - 4} ${cx + 18},${H - 4}`} style={{ fill: 'var(--line)' }} />
          {([[lp, pans.la, pans.lb], [rp, pans.ra, pans.rb]] as const).map(([p, boxes, grams], i) => <g key={i}>
            <line x1={p.x} x2={p.x} y1={p.y} y2={p.y - post} className={f.sText} strokeWidth={3} />
            <line x1={p.x - PAN / 2 - 4} x2={p.x + PAN / 2 + 4} y1={p.y - post} y2={p.y - post} className={f.sText} strokeWidth={4} strokeLinecap="round" />
            <Load cx={p.x} y={p.y - post - 2} boxes={boxes} grams={grams} />
          </g>)}
          <line x1={lp.x} y1={lp.y} x2={rp.x} y2={rp.y} className={f.sText} strokeWidth={5} strokeLinecap="round" />
          <circle cx={cx} cy={beamY} r={5} className={f.fText} />
        </svg>
      </div>
      <div className={f.readout} aria-live="polite">
        <span className={f.big}>{eq}</span>
        {tipped ? <span className={f.warnLine}>{T.tipped[lang]}</span>
          : logText && <span className={f.line} style={{ color: 'var(--accent)', fontWeight: 700 }}>{logText}</span>}
        {!tipped && log?.kind === 'div' && <span className={f.line}>{T.each(lang, log.m, log.k)}</span>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '.5rem' }}>
        <button type="button" className={f.button} disabled={disabled || pans.la < 1 || pans.ra < 1} onClick={takeBox}>{T.box[lang]}</button>
        <button type="button" className={f.button} disabled={disabled || most < 10} onClick={takeWeight}>{T.weight(lang, amt)}</button>
        <button type="button" className={f.button} disabled={disabled || !split} onClick={divide}>{T.divide[lang]}</button>
        <button type="button" className={f.button} disabled={disabled || (pans.lb < 10 && pans.la < 1)} onClick={leftOnly}>{T.leftOnly[lang]}</button>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', flexWrap: 'wrap' }}>
        <span>{T.amount[lang]} <b>{amt} g</b></span>
        <button type="button" className={f.button} aria-label={`${T.amount[lang]} −10 g`} disabled={disabled || amt <= 10} onClick={() => setAmount(amt - 10)}>−</button>
        <button type="button" className={f.button} aria-label={`${T.amount[lang]} +10 g`} disabled={disabled || amt + 10 > most} onClick={() => setAmount(amt + 10)}>＋</button>
        {tipped && <button type="button" className={f.button} onClick={undo}>{T.undo[lang]}</button>}
        <button type="button" className={f.button} onClick={() => load(preset)}>{T.reset[lang]}</button>
      </div>
      <div className={f.row}>
        {PRESETS.map((p, i) => <button key={i} type="button" className={f.button} aria-pressed={preset === i} onClick={() => load(i)}>{equation(p)}</button>)}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'balance': () => <Balance />,
};
