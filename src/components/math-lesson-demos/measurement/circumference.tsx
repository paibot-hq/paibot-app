import { useEffect, useState, type CSSProperties } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { DIAMETERS, START_DIAMETER, circumference, circumferenceText, nextDiameter, numText, rollAt } from './circumference-math';

// measurement/circumference's demo. unroll (step 1): a circle with a marked point rolls once along a line (about 2 s) and
// leaves its circumference as a coloured segment; "Lay out diameters" puts 3 diameters under it, and what is left is about
// 0.14 of a diameter, for every circle (diameter 3 to 8 cm, − / +; 1 cm = 10px).

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: '円を転がして、円周と直径を比べる',
    diameter: '直径',
    less: '直径を 0.5 cm 小さくする',
    more: '直径を 0.5 cm 大きくする',
    roll: '1回転転がす',
    lay: '直径をならべる',
    again: '最初にもどす',
    line1: (c: string, d: string) => `円周 約 ${c} cm ＝ 直径 ${d} cm の 3 本ぶんと少し`,
    line2: '円周 ÷ 直径 ＝ 3.14…（どの直径でも同じ）',
    rest: 'あと 約 0.14 本ぶん',
    numbers: '番号は直径の何本目か',
    fig: (d: string, phase: Phase) => `直径 ${d} cm の円。${phase === 'start' ? '直線の上にあります。' : phase === 'laid' ? '転がした長さ（円周）の下に、直径を3本並べています。' : '直線の上を1回転転がして、円周の長さの線を残しました。'}`,
  },
  en: {
    title: 'Roll the circle and compare the circumference with the diameter',
    diameter: 'Diameter',
    less: 'Make the diameter 0.5 cm smaller',
    more: 'Make the diameter 0.5 cm larger',
    roll: 'Roll once',
    lay: 'Lay out diameters',
    again: 'Start over',
    line1: (c: string, d: string) => `Circumference about ${c} cm = 3 diameters of ${d} cm and a little more`,
    line2: 'Circumference ÷ diameter = 3.14… (the same for every diameter)',
    rest: 'about 0.14 more',
    numbers: 'Numbers: which diameter it is',
    fig: (d: string, phase: Phase) => `A circle with diameter ${d} cm. ${phase === 'start' ? 'It sits on a line.' : phase === 'laid' ? 'Under the rolled length (the circumference), 3 diameters are laid out.' : 'It rolled once along the line and left a segment as long as its circumference.'}`,
  },
  zh: {
    title: '滚动圆，比较周长和直径',
    diameter: '直径',
    less: '直径减小 0.5 cm',
    more: '直径增大 0.5 cm',
    roll: '滚动 1 圈',
    lay: '排上直径',
    again: '重新开始',
    line1: (c: string, d: string) => `周长 约 ${c} cm ＝ 3 条 ${d} cm 的直径再多一点`,
    line2: '周长 ÷ 直径 ＝ 3.14…（不管直径是多少都一样）',
    rest: '还多 约 0.14 条',
    numbers: '数字表示第几条直径',
    fig: (d: string, phase: Phase) => `直径 ${d} cm 的圆。${phase === 'start' ? '放在直线上。' : phase === 'laid' ? '在滚过的长度（周长）下面，排了 3 条直径。' : '在直线上滚动了 1 圈，留下了和周长一样长的线段。'}`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

type Phase = 'start' | 'rolling' | 'rolled' | 'laid';
const W = 360, H = 178, PX = 10, X0 = 14, LINE = 96, ROW = 116;
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k));

function Unroll() {
  const lang = useLang(), t = T[lang];
  const [d, setD] = useState(START_DIAMETER);
  const [phase, setPhase] = useState<Phase>('start');
  const [u, setU] = useState(0); // how far through the roll
  const reduced = useReducedMotion();

  useEffect(() => {
    if (phase !== 'rolling') return;
    if (reduced) { setU(1); setPhase('rolled'); return; }
    let raf = 0;
    const start = performance.now();
    const frame = (time: number) => {
      const k = Math.min(1, (time - start) / 2000);
      setU(ease(k));
      if (k < 1) raf = requestAnimationFrame(frame);
      else setPhase('rolled');
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, reduced]);

  const reset = (next: number) => { setD(next); setPhase('start'); setU(0); };
  const roll = rollAt(d, u, X0, PX);
  const startX = X0 + roll.r, c = circumference(d) * PX, dw = d * PX;
  const dText = numText(d);
  const remStart = startX + 3 * dw, remEnd = startX + c;

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.fig(dText, phase)}>
          <line x1={4} x2={W - 4} y1={LINE} y2={LINE} className={f.sMuted} strokeWidth={1.5} />
          {u > 0 && <line x1={startX} x2={roll.cx} y1={LINE} y2={LINE} className={f.sAccent} strokeWidth={5} strokeLinecap="butt" />}
          <circle cx={roll.cx} cy={LINE - roll.r} r={roll.r} className={f.sText} strokeWidth={2} />
          <line x1={roll.cx} y1={LINE - roll.r} x2={roll.markX} y2={LINE - roll.r + roll.markDy} className={f.sMuted} strokeWidth={1.2} />
          <circle cx={roll.markX} cy={LINE - roll.r + roll.markDy} r={4.5} style={{ fill: 'var(--error)' }} />
          {u > 0 && <circle cx={startX} cy={LINE} r={3} style={{ fill: 'var(--error)' }} />}
          {phase === 'laid' && <>
            {[0, 1, 2].map(i => <g key={i}>
              <line x1={startX + i * dw + 1} x2={startX + (i + 1) * dw - 1} y1={ROW} y2={ROW} className={i % 2 ? f.sMuted : f.sText} strokeWidth={6} />
              <text x={startX + (i + 0.5) * dw} y={ROW + 17} textAnchor="middle" className={f.tText} style={{ fontSize: 12 }}>{i + 1}</text>
            </g>)}
            <line x1={remStart} x2={remEnd} y1={ROW} y2={ROW} style={{ stroke: 'var(--error)' }} strokeWidth={6} />
            <line x1={(remStart + remEnd) / 2} x2={remEnd + 4} y1={ROW + 4} y2={ROW + 26} className={f.sMuted} strokeWidth={1} />
            <text x={remEnd + 6} y={ROW + 38} textAnchor="end" className={f.tError} style={halo}>{t.rest}</text>
            <text x={4} y={H - 4} className={f.tMuted}>{t.numbers}</text>
          </>}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{t.line1(circumferenceText(d), dText)}</span>
        <span className={f.line}><b>{t.line2}</b></span>
      </p>
      <div className={f.stepper} style={{ gridTemplateColumns: '44px auto 44px', justifyContent: 'start' }}>
        <span style={{ gridColumn: '1 / -1', fontSize: '.9rem' }}>{t.diameter}</span>
        <button type="button" className={f.button} aria-label={t.less} disabled={d === DIAMETERS[0]} onClick={() => reset(nextDiameter(d, -1))}>−</button>
        <output style={{ minWidth: '4em', textAlign: 'center', fontWeight: 700 }}>{dText} cm</output>
        <button type="button" className={f.button} aria-label={t.more} disabled={d === DIAMETERS[DIAMETERS.length - 1]} onClick={() => reset(nextDiameter(d, 1))}>＋</button>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={phase !== 'start'} onClick={() => setPhase('rolling')}>{t.roll}</button>
        <button type="button" className={f.button} disabled={phase !== 'rolled'} onClick={() => setPhase('laid')}>{t.lay}</button>
        {phase === 'laid' && <button type="button" className={f.button} onClick={() => reset(d)}>{t.again}</button>}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'unroll': () => <Unroll />,
};
