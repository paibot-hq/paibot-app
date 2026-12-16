import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { END_MAX, END_MIN, GAP, PRESETS, inside, intervalText, num, verdict, type EndKind, type Interval, type Verdict } from './conditions-math';

// logic/conditions's demo. intervals (step 3): the truth sets P and Q of two conditions on x as bands over a number line;
// drag an end (in halves), tap it to make it included ●, excluded ○ or none (the band runs on), and read whether
// P ⊂ Q and Q ⊂ P hold, with a counterexample (red ×) when not.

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
  title: { ja: '真理集合の包含を数直線で見る', en: 'Inclusion of truth sets on a number line', zh: '在数轴上看真值集合的包含关系' },
  holds: { ja: '成り立つ', en: 'holds', zh: '成立' },
  fails: (lang: Lang, x: string) => ({ ja: `成り立たない（反例 x = ${x}）`, en: `does not hold (counterexample x = ${x})`, zh: `不成立（反例 x = ${x}）` })[lang],
  all: { ja: 'すべての実数', en: 'all real numbers', zh: '全体实数' },
  verdict: (lang: Lang, v: Verdict) => {
    const word = {
      both: { ja: '必要十分条件', en: 'necessary and sufficient', zh: '充要条件' },
      sufficient: { ja: '十分条件であるが、必要条件ではない', en: 'sufficient but not necessary', zh: '充分但不必要条件' },
      necessary: { ja: '必要条件であるが、十分条件ではない', en: 'necessary but not sufficient', zh: '必要但不充分条件' },
      neither: { ja: '十分条件でも必要条件でもない', en: 'neither sufficient nor necessary', zh: '既不充分也不必要条件' },
    }[v][lang];
    return { ja: `p は q であるための${word}`, en: `p is ${word} for q`, zh: `p 是 q 的${word}` }[lang];
  },
  kinds: { in: { ja: '含む', en: 'included', zh: '包含' }, out: { ja: '含まない', en: 'excluded', zh: '不包含' }, inf: { ja: '端なし', en: 'no end', zh: '无端点' } } as Record<EndKind, Record<Lang, string>>,
  lo: { ja: '左端', en: 'left end', zh: '左端' },
  hi: { ja: '右端', en: 'right end', zh: '右端' },
  how: {
    ja: '端をドラッグすると 0.5 ずつ動きます。端をタップすると「含む ●」→「含まない ○」→「端なし」の順に切りかわります。',
    en: 'Drag an end to move it by 0.5. Tap an end to switch: included ● → excluded ○ → no end.',
    zh: '拖动端点，每次移动 0.5。点按端点，依次切换为“包含 ●”→“不包含 ○”→“无端点”。',
  },
  presets: {
    sufficient: { ja: '十分', en: 'Sufficient', zh: '充分' },
    necessary: { ja: '必要', en: 'Necessary', zh: '必要' },
    both: { ja: '必要十分', en: 'Both', zh: '充要' },
    neither: { ja: 'どちらでもない', en: 'Neither', zh: '都不是' },
  },
};

type Row = 'P' | 'Q';
type Side = 'lo' | 'hi';
const NEXT: Record<EndKind, EndKind> = { in: 'out', out: 'inf', inf: 'in' };
const snap = (v: number) => Math.round(v * 2) / 2;

function Intervals() {
  const lang = useLang();
  const [sets, setSets] = useState<Record<Row, Interval>>({ P: PRESETS.sufficient.P, Q: PRESETS.sufficient.Q });
  const [wrapRef, width] = useElementWidth<HTMLDivElement>(340);
  const w = Math.max(320, width), left = 30, right = 12, h = 182;
  const X = (v: number) => left + ((v + 6) / 12) * (w - left - right);
  const rowY: Record<Row, number> = { P: 40, Q: 92 };
  const lineY = 140;
  const colors: Record<Row, string> = { P: 'var(--accent)', Q: 'var(--success)' };

  const pq = inside(sets.P, sets.Q), qp = inside(sets.Q, sets.P);
  const v = verdict(sets.P, sets.Q);

  // Move an end to v, kept in −5..5 and at least GAP from the band's other end.
  const moveEnd = (row: Row, side: Side, to: number) => setSets(s => {
    const I = s[row];
    const at = side === 'lo' ? Math.min(Math.max(snap(to), END_MIN), I.hi.at - GAP) : Math.max(Math.min(snap(to), END_MAX), I.lo.at + GAP);
    return { ...s, [row]: { ...I, [side]: { ...I[side], at } } };
  });
  const cycle = (row: Row, side: Side) => setSets(s => ({ ...s, [row]: { ...s[row], [side]: { ...s[row][side], kind: NEXT[s[row][side].kind] } } }));

  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ row: Row; side: Side; id: number; x: number; moved: boolean } | null>(null);
  const toValue = (clientX: number) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = (clientX - rect.left) * (w / rect.width);
    return ((x - left) / (w - left - right)) * 12 - 6;
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    const grip = (event.target as Element).closest?.('[data-grip]');
    if (event.button || !grip) return;
    event.preventDefault();
    const [row, side] = grip.getAttribute('data-grip')!.split(':') as [Row, Side];
    drag.current = { row, side, id: event.pointerId, x: event.clientX, moved: false };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    if (!d.moved && Math.abs(event.clientX - d.x) < 6) return;
    d.moved = true;
    if (sets[d.row][d.side].kind !== 'inf') moveEnd(d.row, d.side, toValue(event.clientX));
  };
  const onPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (d && d.id === event.pointerId && !d.moved) cycle(d.row, d.side);
    drag.current = null;
  };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const onKey = (row: Row, side: Side) => (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); cycle(row, side); return; }
    const d = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 0.5 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -0.5 : 0;
    if (!d || sets[row][side].kind === 'inf') return;
    event.preventDefault();
    moveEnd(row, side, sets[row][side].at + d);
  };

  const band = (row: Row) => {
    const I = sets[row], y = rowY[row], c = colors[row];
    const x1 = I.lo.kind === 'inf' ? left - 4 : X(I.lo.at), x2 = I.hi.kind === 'inf' ? w - right + 4 : X(I.hi.at);
    const end = (side: Side) => {
      const e = I[side], inf = e.kind === 'inf';
      const x = inf ? (side === 'lo' ? left + 2 : w - right - 2) : X(e.at);
      const s = side === 'lo' ? -1 : 1;
      const label = `${row} ${T[side][lang]}: ${inf ? T.kinds.inf[lang] : (lang === 'en' ? `${num(e.at)} (${T.kinds[e.kind][lang]})` : `${num(e.at)}（${T.kinds[e.kind][lang]}）`)}`;
      return <g key={side}>
        {inf ? <path d={`M ${x + s * 8} ${y} L ${x - s * 6} ${y - 8} L ${x - s * 6} ${y + 8} Z`} style={{ fill: c }} />
          : <circle cx={x} cy={y} r={6.5} style={{ fill: e.kind === 'in' ? c : 'var(--bg)', stroke: c, strokeWidth: 2.5 }} />}
        <circle cx={x} cy={y} r={14} fill="transparent" data-grip={`${row}:${side}`} className={f.grip} style={{ cursor: inf ? 'pointer' : 'ew-resize' }}
          tabIndex={0} role="slider" aria-label={label} aria-valuetext={label} aria-valuemin={END_MIN} aria-valuemax={END_MAX} aria-valuenow={e.at} onKeyDown={onKey(row, side)} />
      </g>;
    };
    return <g key={row}>
      <text x={8} y={y + 5} className={f.tText} fontWeight={700} style={{ fill: c }}>{row}</text>
      <rect x={Math.min(x1, x2)} y={y - 4} width={Math.abs(x2 - x1)} height={8} rx={2} style={{ fill: c, fillOpacity: 0.45 }} />
      {/* the order matters: an included ● is drawn over the band */}
      {end('lo')}
      {end('hi')}
    </g>;
  };
  const cross = (row: Row, x: number) => {
    const px = X(x), y = rowY[row];
    return <g key={`x${row}`} style={{ pointerEvents: 'none' }}>
      <line x1={px} x2={px} y1={y + 10} y2={lineY} className={`${f.sError} ${f.dash}`} />
      <path d={`M ${px - 6} ${y - 18} L ${px + 6} ${y - 6} M ${px + 6} ${y - 18} L ${px - 6} ${y - 6}`} className={f.sError} strokeWidth={3} />
    </g>;
  };

  const line = (name: string, r: ReturnType<typeof inside>) => `${name}${lang === 'en' ? ': ' : '：'}${r.holds ? T.holds[lang] : T.fails(lang, num(r.x))}`;
  const setText = (row: Row) => `${row} = ${intervalText(sets[row]) ?? T.all[lang]}`;

  return (
    <Card lang={lang} title={T.title[lang]}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${setText('P')}; ${setText('Q')}`}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { drag.current = null; }}>
          <line x1={left - 6} x2={w - right + 6} y1={lineY} y2={lineY} className={f.sText} strokeWidth={1.5} />
          {Array.from({ length: 13 }, (_, i) => i - 6).map(t => <g key={t}>
            <line x1={X(t)} x2={X(t)} y1={lineY - 4} y2={lineY + 4} className={f.sMuted} />
            <text x={X(t)} y={lineY + 20} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }}>{num(t)}</text>
          </g>)}
          {[-6, -4, -2, 0, 2, 4, 6].map(t => <line key={`g${t}`} x1={X(t)} x2={X(t)} y1={20} y2={lineY - 6} className={f.sLine} strokeWidth={0.6} />)}
          {!pq.holds && cross('P', pq.x)}
          {!qp.holds && cross('Q', qp.x)}
          {band('P')}
          {band('Q')}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><span style={{ color: colors.P }}>{setText('P')}</span>{lang === 'en' ? ', ' : '、'}<span style={{ color: colors.Q }}>{setText('Q')}</span></span>
        <span className={pq.holds ? f.line : f.warnLine}>{line('P ⊂ Q', pq)}</span>
        <span className={qp.holds ? f.line : f.warnLine}>{line('Q ⊂ P', qp)}</span>
        <span className={f.big}>{T.verdict(lang, v)}</span>
      </p>
      <div className={f.row} role="group">
        {(['sufficient', 'necessary', 'both', 'neither'] as const).map(k => <button key={k} type="button" className={f.button}
          onClick={() => setSets({ P: PRESETS[k].P, Q: PRESETS[k].Q })}>{T.presets[k][lang]}</button>)}
      </div>
      <p className={f.readout}>{T.how[lang]}</p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'intervals': () => <Intervals />,
};
