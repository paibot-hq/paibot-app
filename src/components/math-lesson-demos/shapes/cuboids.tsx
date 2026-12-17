import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { NETS, bounds, centroid, faces, folded, oppositeOf, oppositePairs, project, type NetKey } from './cuboids-math';

// shapes/cuboids's demo. net-fold (step 3): a cube's net (three of the 1-4-1 nets), seen from diagonally above; fold every
// crease at once with the slider or "Fold up" / "Unfold" (the second square of the strip stays as the bottom). Once it has
// been a cube, the three pairs of opposite faces are listed and outlined alike, flat or folded; tap a face to light up the
// face opposite it.

type Lang = 'ja' | 'en' | 'zh';
const NO = ['', '①', '②', '③', '④', '⑤', '⑥'];
const T = {
  ja: {
    title: '展開図を組み立てて、向かい合う面を見つける',
    nets: { cross: '十字の形', left: '上も下も左はし', zigzag: '上は左・下は右' } as Record<NetKey, string>,
    netsLabel: '展開図',
    fold: '組み立てる', unfold: '広げる', slider: '組み立て',
    pair: (a: number, b: number) => `${NO[a]} と ${NO[b]} が向かい合う`,
    picked: (a: number, b: number) => `${NO[a]} と向かい合うのは ${NO[b]} です。`,
    progress: (t: number) => (t === 0 ? '展開図です。' : t === 100 ? '立方体になりました。' : `組み立て中（${t}%）`),
    hint: '面をタップすると、向かい合う面が光ります。',
    found: '同じ線の模様でかこんだ2つの面が、向かい合う面です。',
    face: (n: number) => `面 ${NO[n]}`,
    fig: (t: number) => `立方体の展開図${t === 0 ? '' : t === 100 ? 'を組み立てた立方体' : `を ${t}% 組み立てたところ`}。ななめ上から見た図。`,
  },
  en: {
    title: 'Fold up the net and find the opposite faces',
    nets: { cross: 'Cross', left: 'Both on the left', zigzag: 'Top left, bottom right' } as Record<NetKey, string>,
    netsLabel: 'Net',
    fold: 'Fold up', unfold: 'Unfold', slider: 'Folded',
    pair: (a: number, b: number) => `${NO[a]} and ${NO[b]} are opposite`,
    picked: (a: number, b: number) => `The face opposite ${NO[a]} is ${NO[b]}.`,
    progress: (t: number) => (t === 0 ? 'This is the net.' : t === 100 ? 'It is a cube now.' : `Folding (${t}%)`),
    hint: 'Tap a face to light up the face opposite it.',
    found: 'Two faces outlined with the same kind of line are opposite each other.',
    face: (n: number) => `Face ${NO[n]}`,
    fig: (t: number) => `A cube's net${t === 0 ? '' : t === 100 ? ', folded into a cube' : `, ${t}% folded`}, seen from diagonally above.`,
  },
  zh: {
    title: '把展开图折起来，找出相对的面',
    nets: { cross: '十字形', left: '上下都在左端', zigzag: '上在左、下在右' } as Record<NetKey, string>,
    netsLabel: '展开图',
    fold: '折起来', unfold: '展开', slider: '折起的程度',
    pair: (a: number, b: number) => `${NO[a]} 和 ${NO[b]} 相对`,
    picked: (a: number, b: number) => `和 ${NO[a]} 相对的是 ${NO[b]}。`,
    progress: (t: number) => (t === 0 ? '这是展开图。' : t === 100 ? '折成了正方体。' : `正在折（${t}%）`),
    hint: '点一个面，和它相对的面就会亮起来。',
    found: '用同样的线围起来的两个面，是相对的面。',
    face: (n: number) => `面 ${NO[n]}`,
    fig: (t: number) => `正方体的展开图${t === 0 ? '' : t === 100 ? '折成的正方体' : `折起了 ${t}%`}。从斜上方看的图。`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const W = 320, H = 214;
// Six face colours from the theme's own (drawn see-through, so they read on a light or a dark page).
const COLOURS = ['var(--error)', 'var(--accent)', 'var(--success)', 'color-mix(in srgb, var(--accent) 50%, var(--error))', 'var(--muted)', 'color-mix(in srgb, var(--error) 45%, var(--success))'];
const PATTERNS = ['none', '9 5', '2 4'];
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k));

function NetFold() {
  const lang = useLang(), t = T[lang];
  const [net, setNet] = useState<NetKey>('cross');
  const [pct, setPct] = useState(0);
  const [target, setTarget] = useState<number | null>(null); // where the animation goes
  const [picked, setPicked] = useState<number | null>(null);
  const [found, setFound] = useState(false); // has been a cube (for this net)
  const reduced = useReducedMotion();
  const pctNow = useRef(pct);
  pctNow.current = pct;

  useEffect(() => { if (pct === 100) setFound(true); }, [pct]);
  useEffect(() => {
    if (target === null) return;
    if (reduced) { setPct(target); setTarget(null); return; }
    const from = pctNow.current, ms = (Math.abs(target - from) / 100) * 1400;
    if (ms === 0) { setTarget(null); return; }
    let raf = 0;
    const start = performance.now();
    const frame = (time: number) => {
      const u = Math.min(1, (time - start) / ms);
      setPct(Math.round((from + (target - from) * ease(u)) * 10) / 10);
      if (u < 1) raf = requestAnimationFrame(frame);
      else setTarget(null);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);

  const list = useMemo(() => faces(net), [net]);
  const box = useMemo(() => bounds(net), [net]);
  const pairs = useMemo(() => oppositePairs(net), [net]);
  const s = Math.min(1, (W - 16) / (box.x1 - box.x0), (H - 16) / (box.y1 - box.y0));
  const ox = (W - (box.x1 - box.x0) * s) / 2 - box.x0 * s, oy = (H + (box.y1 - box.y0) * s) / 2 + box.y0 * s;
  const shown = Math.round(pct);
  const other = picked === null ? null : oppositeOf(net, picked);
  const lit = (no: number) => no === picked || no === other;
  const shape = folded(net, pct * 0.9).map((corners, i) => {
    const ps = corners.map(project), c = project(centroid(corners));
    return { face: list[i], pts: ps.map(p => `${(ox + p.x * s).toFixed(1)},${(oy - p.y * s).toFixed(1)}`).join(' '), cx: ox + c.x * s, cy: oy - c.y * s, depth: c.depth };
  });
  const order = [...shape].sort((p, q) => p.depth - q.depth); // far to near
  // Face numbers that would print over another: a lit face's number wins, then the nearer face's; the other is left out
  // (a far face's number shows again when it lights up).
  const hiddenNo = new Set<number>();
  const kept: { cx: number; cy: number }[] = [];
  for (const sh of [...shape].sort((p, q) => Number(lit(q.face.no)) - Number(lit(p.face.no)) || q.depth - p.depth)) {
    if (kept.some(k => Math.hypot(k.cx - sh.cx, k.cy - sh.cy) < 22)) hiddenNo.add(sh.face.no);
    else kept.push(sh);
  }
  const pairOf = (no: number) => pairs.findIndex(p => p.includes(no));
  const pick = (no: number) => setPicked(p => (p === no ? null : no));
  const onKey = (no: number) => (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(no); } };

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.netsLabel}>
        {(Object.keys(NETS) as NetKey[]).map(key => <button key={key} type="button" className={f.button} aria-pressed={net === key}
          onClick={() => { setNet(key); setPct(0); setTarget(null); setPicked(null); setFound(false); }}>{t.nets[key]}</button>)}
      </div>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.fig(shown)}>
          {order.map(({ face, pts, cx, cy }, rank) => {
            const fade = 0.72 - (1 - rank / 5) * 0.42 * (pct / 100);
            const pattern = found ? PATTERNS[pairOf(face.no)] : 'none';
            return <g key={face.no} role="button" tabIndex={0} aria-label={t.face(face.no)} aria-pressed={lit(face.no)} onClick={() => pick(face.no)} onKeyDown={onKey(face.no)} style={{ cursor: 'pointer' }}>
              <polygon points={pts} style={{ fill: COLOURS[face.no - 1], fillOpacity: lit(face.no) ? 0.92 : fade, stroke: lit(face.no) ? 'var(--text)' : found ? 'var(--text)' : 'var(--surface-strong)',
                strokeWidth: lit(face.no) ? 4 : found ? 2.2 : 1.5, strokeDasharray: lit(face.no) ? undefined : pattern === 'none' ? undefined : pattern, strokeLinejoin: 'round', strokeLinecap: 'round' }} />
              {!hiddenNo.has(face.no) && <text aria-hidden="true" x={cx} y={cy + 6} textAnchor="middle" className={f.tText} style={{ ...halo, fontSize: 17, fontWeight: 700, opacity: rank < 3 && pct > 50 && !lit(face.no) ? 0.45 : 1 }}>{NO[face.no]}</text>}
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        {/* Only the flat net and the finished cube are announced, not every frame of the folding. */}
        <span className={f.line} aria-hidden={shown !== 0 && shown !== 100 ? true : undefined}><b>{t.progress(shown)}</b></span>
        {picked !== null && other !== null && <span className={f.big}>{t.picked(picked, other)}</span>}
        {shown === 100 && pairs.map(([a, b]) => <span key={a} className={f.line}>{t.pair(a, b)}</span>)}
        {found && <span className={f.line}>{t.found}</span>}
        {picked === null && <span className={f.line}>{t.hint}</span>}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={pct === 100} onClick={() => setTarget(100)}>{t.fold}</button>
        <button type="button" className={f.button} disabled={pct === 0} onClick={() => setTarget(0)}>{t.unfold}</button>
      </div>
      <DemoStepper label={t.slider} valueText={`${shown}%`} min={0} max={100} step={1} bump={10} value={shown}
        onChange={x => { setTarget(null); setPct(x); }} />
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'net-fold': () => <NetFold />,
};
