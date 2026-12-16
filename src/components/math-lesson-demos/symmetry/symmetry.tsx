import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import {
  LINE_NAMES, LINE_SHAPE, POINT_NAMES, POINT_SHAPE, covers, foldScale, lineInfo, mateSides, numText, pointInfo, sidesAt, turn,
  type Mode, type Pt,
} from './symmetry-math';

// symmetry/symmetry's demo, in two modes. fold-turn (line symmetry, step 2): tap a vertex of hexagon ABCDEF to see its
// corresponding point, where the segment between them meets the axis (G), and the two equal lengths; "Fold" folds the
// right half onto the left. fold-turn:point (point symmetry, step 4): tap a vertex of PQRSTU to see its corresponding
// point across O and the two equal distances; "Turn half a turn" turns the shape about O, and at 180° it fits.

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: { line: '折ると重なる形：線対称', point: '半回転で重なる形：点対称' },
    modes: { line: '線対称', point: '点対称' },
    tap: '頂点をタップしてください。',
    pair: (a: string, b: string) => `点${a} と 点${b} が対応する点です。`,
    lineLen: (a: string, b: string, x: number, y: number) => `${a}G ＝ ${x} マス、${b}G ＝ ${y} マス`,
    onAxis: (a: string) => `${a} は軸の上にあるので、対応する点は ${a} 自身です。`,
    pointLen: (a: string, b: string, x: string, y: string) => `O${a} ＝ 約 ${x} マス、O${b} ＝ 約 ${y} マス`,
    fold: '折ってみる', unfold: '広げる', folded: '右半分が左半分にぴったり重なりました。',
    turn: '半回転させる', turned: 'ぴったり重なりました。', turning: (d: number) => `${d}° 回したところ`,
    vertex: (a: string) => `頂点${a}`,
    fig: { line: '対称の軸が真ん中にある、線対称な六角形 ABCDEF。', point: '対称の中心 O のまわりの、点対称な六角形 PQRSTU。' },
  },
  en: {
    title: { line: 'Shapes that match when folded: line symmetry', point: 'Shapes that match after half a turn: point symmetry' },
    modes: { line: 'Line symmetry', point: 'Point symmetry' },
    tap: 'Tap a vertex.',
    pair: (a: string, b: string) => `Points ${a} and ${b} are corresponding points.`,
    lineLen: (a: string, b: string, x: number, y: number) => `${a}G = ${x} squares, ${b}G = ${y} squares`,
    onAxis: (a: string) => `${a} is on the line of symmetry, so its corresponding point is ${a} itself.`,
    pointLen: (a: string, b: string, x: string, y: string) => `O${a} = about ${x} squares, O${b} = about ${y} squares`,
    fold: 'Fold it', unfold: 'Unfold', folded: 'The right half fits exactly on the left half.',
    turn: 'Turn it half a turn', turned: 'It fits exactly.', turning: (d: number) => `Turned ${d}°`,
    vertex: (a: string) => `Vertex ${a}`,
    fig: { line: 'Line-symmetric hexagon ABCDEF with the line of symmetry down the middle.', point: 'Point-symmetric hexagon PQRSTU around the center of symmetry O.' },
  },
  zh: {
    title: { line: '对折后能重合的轴对称图形', point: '转半圈后能重合的中心对称图形' },
    modes: { line: '轴对称', point: '中心对称' },
    tap: '请点击顶点。',
    pair: (a: string, b: string) => `点 ${a} 和点 ${b} 是对应点。`,
    lineLen: (a: string, b: string, x: number, y: number) => `${a}G = ${x} 格，${b}G = ${y} 格`,
    onAxis: (a: string) => `${a} 在对称轴上，所以它的对应点就是 ${a} 自己。`,
    pointLen: (a: string, b: string, x: string, y: string) => `O${a} = 约 ${x} 格，O${b} = 约 ${y} 格`,
    fold: '对折看看', unfold: '展开', folded: '右半边和左半边完全重合了。',
    turn: '转半圈', turned: '完全重合了。', turning: (d: number) => `转了 ${d}°`,
    vertex: (a: string) => `顶点 ${a}`,
    fig: { line: '对称轴在正中间的轴对称六边形 ABCDEF。', point: '绕对称中心 O 的中心对称六边形 PQRSTU。' },
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const W = 320, H = 260, S = 26, AXIS = 160, LINE_BASE = H - S, CX = 160, CY = 130;
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k));
const unit = (x: number, y: number) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l] as const; };
const linePage = (p: Pt) => [AXIS + p[0] * S, LINE_BASE - p[1] * S] as const;
const pointPage = (p: Pt) => [CX + p[0] * S, CY - p[1] * S] as const;
const poly = (ps: (readonly [number, number])[]) => ps.map(p => p.join(',')).join(' ');
const shapeStyle: CSSProperties = { fill: 'var(--accent)', fillOpacity: 0.1, stroke: 'var(--text)', strokeWidth: 2.2, strokeLinejoin: 'round' };

// Runs progress from where it is to target over a second (at once when motion is reduced); restart() replays 0 → 1.
function useProgress(target: number, replay: number) {
  const reduced = useReducedMotion();
  const [k, setK] = useState(target);
  const now = useRef(k);
  now.current = k;
  useEffect(() => {
    if (reduced) { setK(target); return; }
    const from = replay && target === 1 && now.current === 1 ? 0 : now.current;
    if (from === target) return;
    let raf = 0;
    const start = performance.now();
    const frame = (time: number) => {
      const u = Math.min(1, (time - start) / 1000);
      setK(from + (target - from) * ease(u));
      if (u < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [target, replay, reduced]);
  return k;
}

function Grid({ x0, y0 }: { x0: number; y0: number }) {
  const xs = [], ys = [];
  for (let x = x0 % S; x <= W; x += S) xs.push(x);
  for (let y = y0 % S; y <= H; y += S) ys.push(y);
  return <g>
    {xs.map(x => <line key={`v${x}`} x1={x} x2={x} y1={0} y2={H} className={f.sLine} />)}
    {ys.map(y => <line key={`h${y}`} x1={0} x2={W} y1={y} y2={y} className={f.sLine} />)}
  </g>;
}

// A tappable vertex: a 40px circle that picks it (Enter or Space too).
function Hit({ x, y, label, pressed, onPick }: { x: number; y: number; label: string; pressed: boolean; onPick: () => void }) {
  const onKey = (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPick(); } };
  return <circle cx={x} cy={y} r={20} fill="transparent" role="button" tabIndex={0} aria-label={label} aria-pressed={pressed}
    style={{ cursor: 'pointer' }} onClick={onPick} onKeyDown={onKey} />;
}

function FoldTurn({ start }: { start: Mode }) {
  const lang = useLang(), t = T[lang];
  const [mode, setMode] = useState<Mode>(start);
  const [pick, setPick] = useState<number | null>(null);
  const [folded, setFolded] = useState(false);
  const [turns, setTurns] = useState(0);
  const foldK = useProgress(folded ? 1 : 0, 0);
  const turnK = useProgress(turns ? 1 : 0, turns);
  const switchTo = (m: Mode) => { setMode(m); setPick(null); setFolded(false); setTurns(0); };

  const names = mode === 'line' ? LINE_NAMES : POINT_NAMES;
  const shape = mode === 'line' ? LINE_SHAPE : POINT_SHAPE;
  const page = mode === 'line' ? linePage : pointPage;
  const P = shape.map(page);
  const moving = mode === 'line' ? foldK > 0 : turns > 0 && turnK < 1;
  const deg = Math.round(turnK * 180);

  // Where a vertex's letter goes: 14px out (outside the corner in line mode, away from O in point mode).
  const labelAt = (i: number) => {
    const v = P[i];
    if (mode === 'point') { const [ux, uy] = unit(v[0] - CX, v[1] - CY); return [v[0] + ux * 14, v[1] + uy * 14 + 5] as const; }
    const a = P[(i + 5) % 6], c = P[(i + 1) % 6], u1 = unit(a[0] - v[0], a[1] - v[1]), u2 = unit(c[0] - v[0], c[1] - v[1]);
    const [ux, uy] = unit(-(u1[0] + u2[0]), -(u1[1] + u2[1]));
    return [v[0] + ux * 14, v[1] + uy * 14 + 5] as const;
  };

  let readout: ReactNode = <span className={f.line}>{t.tap}</span>;
  let extra: ReactNode = null;
  if (pick !== null && mode === 'line') {
    const info = lineInfo(pick), a = names[pick], b = names[info.mate];
    readout = info.onAxis
      ? <span className={f.line}><b>{t.onAxis(a)}</b></span>
      : <><span className={f.line}>{t.pair(a, b)}</span><span className={f.big}>{t.lineLen(a, b, info.toG, info.mateToG)}</span></>;
    if (!info.onAxis && !moving) {
      const g = linePage(info.G), q = P[pick], r = P[info.mate];
      extra = <g>
        <line x1={q[0]} y1={q[1]} x2={r[0]} y2={r[1]} className={f.sAccent} strokeWidth={2} />
        <path d={`M${g[0]},${g[1] - 9} L${g[0] + 9},${g[1] - 9} L${g[0] + 9},${g[1]}`} className={f.sAccent} style={{ fill: 'none' }} strokeWidth={1.6} />
        <circle cx={g[0]} cy={g[1]} r={3.5} className={f.fAccent} />
        <text x={g[0] - 9} y={g[1] + 17} textAnchor="middle" className={f.tAccent} style={{ ...halo, fontWeight: 700 }}>G</text>
      </g>;
    }
  } else if (pick !== null) {
    const info = pointInfo(pick), a = names[pick], b = names[info.mate];
    readout = <><span className={f.line}>{t.pair(a, b)}</span><span className={f.big}>{t.pointLen(a, b, numText(info.d), numText(info.mateD))}</span></>;
    if (!moving) {
      const q = P[pick], r = P[info.mate];
      extra = <line x1={q[0]} y1={q[1]} x2={r[0]} y2={r[1]} className={f.sAccent} strokeWidth={2} />;
    }
  }
  const lit = (i: number) => pick !== null && (i === pick || i === (mode === 'line' ? lineInfo(pick).mate : pointInfo(pick).mate));
  const litSides = pick !== null && mode === 'line' && !moving ? [...sidesAt(pick), ...mateSides(pick)] : [];
  const status = mode === 'line'
    ? (foldK === 1 ? t.folded : null)
    : (turns && turnK === 1 && covers(180) ? t.turned : moving ? t.turning(deg) : null);

  // Line mode: the right half (A B C D) folds about the axis by scaling its x; the left half (A D E F) stays.
  const sx = foldScale(foldK);
  const right = [P[0], P[1], P[2], P[3]], left = [P[0], P[3], P[4], P[5]];
  const turned = POINT_SHAPE.map(p => pointPage(turn(p, deg)));

  return (
    <DemoCard title={t.title[mode]}>
      <div className={f.row} role="group">
        {(['line', 'point'] as const).map(m => <button key={m} type="button" className={f.button} aria-pressed={mode === m} onClick={() => switchTo(m)}>{t.modes[m]}</button>)}
      </div>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.fig[mode]}>
          <g aria-hidden="true">
          {mode === 'line' ? <Grid x0={AXIS} y0={LINE_BASE} /> : <Grid x0={CX} y0={CY} />}
          {mode === 'line' ? <>
            <polygon points={poly(left)} style={{ ...shapeStyle, stroke: 'none' }} />
            <polyline points={poly([P[0], P[5], P[4], P[3]])} style={{ ...shapeStyle, fill: 'none' }} />
            <g transform={`translate(${AXIS},0) scale(${sx},1) translate(${-AXIS},0)`}>
              <polygon points={poly(right)} style={{ ...shapeStyle, stroke: 'none' }} />
              <polyline points={poly(right)} vectorEffect="non-scaling-stroke" style={{ ...shapeStyle, fill: 'none' }} />
            </g>
            <line x1={AXIS} x2={AXIS} y1={4} y2={H - 4} className={f.dash} style={{ stroke: 'var(--error)', strokeWidth: 2 }} />
          </> : <>
            <polygon points={poly(P)} style={shapeStyle} />
            {turns ? <polygon points={poly(turned)} style={{ fill: 'var(--success)', fillOpacity: 0.18, stroke: 'var(--success)', strokeWidth: 2, strokeOpacity: 0.8, strokeLinejoin: 'round' }} /> : null}
            <circle cx={CX} cy={CY} r={4.5} className={f.fText} />
            <text x={CX - 12} y={CY + 17} textAnchor="middle" className={f.tText} style={{ ...halo, fontWeight: 700 }}>O</text>
          </>}
          {litSides.map(([a, b]) => <line key={`${a}${b}`} x1={P[a][0]} y1={P[a][1]} x2={P[b][0]} y2={P[b][1]} className={f.sAccent} strokeWidth={4.5} strokeLinecap="round" />)}
          {extra}
          {P.map((v, i) => {
            const hidden = mode === 'line' && foldK > 0 && (i === 1 || i === 2);
            if (hidden) return null;
            const [lx, ly] = labelAt(i);
            return <g key={i}>
              <circle cx={v[0]} cy={v[1]} r={lit(i) ? 6 : 3.5} style={{ fill: lit(i) ? 'var(--accent)' : 'var(--text)' }} />
              <text x={lx} y={ly} textAnchor="middle" className={lit(i) ? f.tAccent : f.tText} style={{ ...halo, fontWeight: 700 }}>{names[i]}</text>
            </g>;
          })}
          {/* The turning copy carries one vertex (the picked one, else P) as a dot, so one sees where it lands. */}
          {mode === 'point' && turns ? (() => { const [x, y] = turned[pick ?? 0]; return <circle cx={x} cy={y} r={6} style={{ fill: 'var(--success)', stroke: 'var(--surface-strong)', strokeWidth: 2 }} />; })() : null}
          </g>
          {mode === 'line' && foldK > 0 && foldK < 1 ? null : P.map((v, i) => (mode === 'line' && foldK > 0 && (i === 1 || i === 2)) ? null
            : <Hit key={`h${i}`} x={v[0]} y={v[1]} label={t.vertex(names[i])} pressed={pick === i} onPick={() => setPick(i)} />)}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        {readout}
        {/* While it turns, the angle is shown but not announced at every frame. */}
        {status && <span className={f.line} aria-hidden={moving && mode === 'point' ? true : undefined} style={{ color: 'var(--success)', fontWeight: 700 }}>{status}</span>}
      </p>
      <div className={f.row}>
        {mode === 'line'
          ? <button type="button" className={f.button} onClick={() => setFolded(x => !x)}>{folded ? t.unfold : t.fold}</button>
          : <button type="button" className={f.button} disabled={moving} onClick={() => setTurns(x => x + 1)}>{t.turn}</button>}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'fold-turn': () => <FoldTurn start="line" />,
  'fold-turn:point': () => <FoldTurn start="point" />,
};
