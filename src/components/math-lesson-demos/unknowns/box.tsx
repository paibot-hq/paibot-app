import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { MODES, START, backward, box, parts, valid, whole, type Mode } from './box-math';

// unknowns/box's demo. tape (step 1): an equation with □ as a tape diagram, the whole above and its parts below (their
// lengths in proportion); □ is always found by working backward from the whole and the part you know.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}

// A − or ＋ button: a tap steps once, holding it steps by `big` every 0.25 s after 0.45 s.
function HoldButton({ label, text, disabled, onStep }: { label: string; text: string; disabled: boolean; onStep: (big: boolean) => boolean }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  useEffect(() => clear, []);
  const start = () => {
    held.current = false;
    clear();
    const repeat = () => { held.current = true; if (onStep(true)) timer.current = setTimeout(repeat, 250); else clear(); };
    timer.current = setTimeout(repeat, 450);
  };
  return <button type="button" className={f.button} aria-label={label} disabled={disabled}
    onPointerDown={start} onPointerUp={clear} onPointerLeave={clear} onPointerCancel={clear} onContextMenu={e => e.preventDefault()}
    onClick={() => { if (held.current) { held.current = false; return; } onStep(false); }}>{text}</button>;
}

const T = {
  title: { ja: 'テープ図で □ を求める', en: 'Find □ with a tape diagram', zh: '用线段图求 □' },
  whole: { ja: '全体', en: 'Whole', zh: '总数' },
  known: { ja: 'わかっている部分', en: 'the part you know', zh: '已知的部分' },
  and: { ja: 'と', en: 'and', zh: '和' },
  times: (lang: Lang, a: number) => ({ ja: `□ が ${a} つ分`, en: `${a} times □`, zh: `${a} 个 □` })[lang],
  show: { ja: '□ を見る', en: 'Show □', zh: '看 □' },
  hold: { ja: 'ボタンを長押しすると 5 ずつ変わります。', en: 'Hold a button down to change by 5.', zh: '长按按钮，每次变化 5。' },
};
const EQ: Record<Mode, (a: number, b: number) => string> = {
  add: (a, b) => `□ + ${a} = ${b}`,
  sub: (a, b) => `□ − ${a} = ${b}`,
  subFrom: (a, b) => `${a} − □ = ${b}`,
  mul: (a, b) => `□ × ${a} = ${b}`,
};
const MODE_LABEL: Record<Mode, string> = { add: '□ + a = b', sub: '□ − a = b', subFrom: 'a − □ = b', mul: '□ × a = b' };

function Tape() {
  const lang = useLang();
  const [mode, setMode] = useState<Mode>('add');
  const [vals, setVals] = useState(START);
  const [shown, setShown] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>(340);
  const { a, b } = vals[mode];
  const x = box(mode, a, b), all = whole(mode, a, b);
  const [l, op, r] = backward(mode, a, b);
  const sep = lang === 'en' ? ', ' : '、';

  const setAB = (na: number, nb: number) => { setVals(v => ({ ...v, [mode]: { a: na, b: nb } })); setShown(false); };
  // One step of a or b (in × mode: a keeps □ and b moves by a); false when it cannot be made.
  const step = (key: 'a' | 'b', d: number) => (big: boolean) => {
    const n = big && mode !== 'mul' ? 5 : 1;
    let na = a, nb = b;
    if (mode === 'mul') { if (key === 'a') { na = a + d; nb = na * x; } else nb = b + d * a; }
    else if (key === 'a') na = a + d * n; else nb = b + d * n;
    if (!valid(mode, na, nb)) return false;
    setAB(na, nb);
    return true;
  };
  const can = (key: 'a' | 'b', d: number) => {
    if (mode === 'mul') return key === 'a' ? valid(mode, a + d, (a + d) * x) : valid(mode, a, b + d * a);
    return key === 'a' ? valid(mode, a + d, b) : valid(mode, a, b + d);
  };

  // The tapes: 90% of the width, the parts in proportion to their numbers.
  const w = Math.max(280, width), tw = Math.round(w * 0.9), x0 = (w - tw) / 2, th = 34, y1 = 26, y2 = 84;
  const ps = parts(mode, a, b).map(p => (p === null ? x : p));
  const labels = parts(mode, a, b).map(p => (p === null ? '□' : String(p)));
  const scale = tw / all;
  let acc = x0;
  const segs = ps.map((v, i) => { const s = { x: acc, w: v * scale, label: labels[i] }; acc += v * scale; return s; });
  const wholeLabel = mode === 'sub' ? '□' : String(all);
  const h = 150;

  return (
    <Card lang={lang} title={T.title[lang]}>
      <p className={f.readout}><span className={f.big}>{EQ[mode](a, b)}</span></p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${EQ[mode](a, b)}. □ = ${l} ${op} ${r}`}>
          <text x={w / 2} y={y1 - 8} textAnchor="middle" className={f.tText} fontWeight={700}>{T.whole[lang]} {wholeLabel}</text>
          <rect x={x0} y={y1} width={tw} height={th} rx={3} style={{ fill: 'var(--muted)', fillOpacity: 0.18, stroke: 'var(--text)', strokeWidth: 1.5 }} />
          <line x1={x0} x2={x0} y1={y1} y2={y2 + th} className={`${f.sMuted} ${f.dash}`} />
          <line x1={x0 + tw} x2={x0 + tw} y1={y1} y2={y2 + th} className={`${f.sMuted} ${f.dash}`} />
          {segs.map((s, i) => {
            const unknown = s.label === '□';
            const small = s.w < 40 && mode !== 'mul';
            const showLabel = mode !== 'mul' || i === 0;
            return <g key={i}>
              <rect x={s.x} y={y2} width={s.w} height={th} style={{ fill: unknown ? 'var(--accent)' : 'var(--success)', fillOpacity: unknown ? 0.22 : 0.2, stroke: 'var(--text)', strokeWidth: 1.5 }} />
              {showLabel && (small ? <>
                <line x1={s.x + s.w / 2} x2={s.x + s.w / 2} y1={y2 + th} y2={y2 + th + 10} className={f.sMuted} />
                <text x={s.x + s.w / 2} y={y2 + th + 24} textAnchor="middle" className={unknown ? f.tAccent : f.tText}>{unknown && shown ? x : s.label}</text>
              </> : <text x={s.x + s.w / 2} y={y2 + th / 2 + 5} textAnchor="middle" className={unknown ? f.tAccent : f.tText}>{unknown && shown ? x : s.label}</text>)}
            </g>;
          })}
          {mode === 'mul' && <text x={x0 + tw / 2} y={y2 + th + 24} textAnchor="middle" className={f.tMuted}>{T.times(lang, a)}</text>}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{mode === 'mul' ? `${T.whole[lang]} ${all}${sep}${T.times(lang, a)}`
          : mode === 'sub' ? `${T.whole[lang]} □${sep}${T.known[lang]} ${a} ${T.and[lang]} ${b}`
          : `${T.whole[lang]} ${all}${sep}${T.known[lang]} ${mode === 'add' ? a : b}`}</span>
        <span className={f.big}>□ = {l} {op} {r}{shown ? ` = ${x}` : ''}</span>
      </p>
      <div className={f.row} role="group">
        {MODES.map(m => <button key={m} type="button" className={f.button} aria-pressed={mode === m} onClick={() => { setMode(m); setShown(false); }}>{MODE_LABEL[m]}</button>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.5rem' }}>
        {(['a', 'b'] as const).map(key => <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '.35rem' }}>
          <HoldButton label={`${key} −`} text="−" disabled={!can(key, -1)} onStep={step(key, -1)} />
          <b style={{ minWidth: '3.6em', textAlign: 'center' }}>{key} = {key === 'a' ? a : b}</b>
          <HoldButton label={`${key} +`} text="＋" disabled={!can(key, 1)} onStep={step(key, 1)} />
        </div>)}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={shown} onClick={() => setShown(true)}>{T.show[lang]}</button>
      </div>
      {mode !== 'mul' && <p className={f.readout}>{T.hold[lang]}</p>}
    </Card>
  );
}

export const demos: LessonDemos = {
  'tape': () => <Tape />,
};
