import { useState, type CSSProperties } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import {
  ANGLE_MAX, ANGLE_MIN, ANGLE_STEP, LEN_MAX, LEN_MIN, LEN_STEP, PRESETS, START, T_MIN,
  bounds, clampT, conditions, corners, diagonals, family, isParallelogram, name, numText, topSide, type Name, type Pt, type Shape,
} from './quadrilaterals-math';

// shapes/quadrilaterals' demo. family (step 3): change sides AB and AD and angle A of parallelogram ABCD and watch its
// name change (parallelogram, rhombus, rectangle, square); "Trapezoid" lets the top side DC be shorter, so only one pair
// of sides stays parallel; "Diagonals" draws AC and BD and checks how they cross.

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: '辺と角を変えると、四角形の名前が変わる',
    names: { square: '正方形', rectangle: '長方形', rhombus: 'ひし形', parallelogram: '平行四辺形', trapezoid: '台形' } as Record<Name, string>,
    ab: '辺 AB', ad: '辺 AD', angle: '角 A', dc: '辺 DC',
    pairs: (n: number) => `向かい合う辺の平行：${n}組`,
    equal: (y: boolean) => `4つの辺の長さがすべて等しい：${y ? 'はい' : 'いいえ'}`,
    right: (y: boolean) => `4つの角がすべて直角：${y ? 'はい' : 'いいえ'}`,
    family: (ns: string[]) => `${ns.join('・')}の仲間でもあります`,
    bisect: (y: boolean) => `O で真ん中どうしが交わる：${y ? 'はい' : 'いいえ'}`,
    same: (y: boolean) => `2本の長さが等しい：${y ? 'はい' : 'いいえ'}`,
    perp: (y: boolean) => `垂直に交わる：${y ? 'はい' : 'いいえ'}`,
    trap: '台形にする', diag: '対角線を見る',
    presets: { start: 'AB 6・AD 4・70°', rhombus: 'AB 5・AD 5・50°', rectangle: 'AB 7・AD 4・90°', square: 'AB 5・AD 5・90°' } as Record<string, string>,
    more: 'ほかの形にする',
    fig: (n: string, s: Shape) => `四角形 ABCD。辺 AB ${numText(s.ab)} cm、辺 AD ${numText(s.ad)} cm、角 A ${s.angle}°。名前は${n}です。`,
  },
  en: {
    title: 'Change the sides and angles, and the name changes',
    names: { square: 'square', rectangle: 'rectangle', rhombus: 'rhombus', parallelogram: 'parallelogram', trapezoid: 'trapezoid' } as Record<Name, string>,
    ab: 'Side AB', ad: 'Side AD', angle: 'Angle A', dc: 'Side DC',
    pairs: (n: number) => `Pairs of parallel opposite sides: ${n}`,
    equal: (y: boolean) => `All 4 sides the same length: ${y ? 'yes' : 'no'}`,
    right: (y: boolean) => `All 4 angles right angles: ${y ? 'yes' : 'no'}`,
    family: (ns: string[]) => `It is also in the ${ns.length > 1 ? `${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]}` : ns[0]} family.`,
    bisect: (y: boolean) => `They cut each other in half at O: ${y ? 'yes' : 'no'}`,
    same: (y: boolean) => `The 2 are the same length: ${y ? 'yes' : 'no'}`,
    perp: (y: boolean) => `They cross at right angles: ${y ? 'yes' : 'no'}`,
    trap: 'Make a trapezoid', diag: 'Show the diagonals',
    presets: { start: 'AB 6, AD 4, 70°', rhombus: 'AB 5, AD 5, 50°', rectangle: 'AB 7, AD 4, 90°', square: 'AB 5, AD 5, 90°' } as Record<string, string>,
    more: 'Try other shapes',
    fig: (n: string, s: Shape) => `Quadrilateral ABCD. Side AB ${numText(s.ab)} cm, side AD ${numText(s.ad)} cm, angle A ${s.angle}°. It is a ${n}.`,
  },
  zh: {
    title: '改变边和角，四边形的名称也会变',
    names: { square: '正方形', rectangle: '长方形', rhombus: '菱形', parallelogram: '平行四边形', trapezoid: '梯形' } as Record<Name, string>,
    ab: '边 AB', ad: '边 AD', angle: '角 A', dc: '边 DC',
    pairs: (n: number) => `平行的对边有 ${n} 组`,
    equal: (y: boolean) => (y ? '4 条边长度都相等' : '4 条边长度不都相等'),
    right: (y: boolean) => (y ? '4 个角都是直角' : '4 个角不都是直角'),
    family: (ns: string[]) => `它也属于${ns.join('、')}一类。`,
    bisect: (y: boolean) => (y ? '在 O 处互相平分' : '不在 O 处互相平分'),
    same: (y: boolean) => (y ? '2 条长度相等' : '2 条长度不相等'),
    perp: (y: boolean) => (y ? '互相垂直' : '不互相垂直'),
    trap: '变成梯形', diag: '看对角线',
    presets: { start: 'AB 6、AD 4、70°', rhombus: 'AB 5、AD 5、50°', rectangle: 'AB 7、AD 4、90°', square: 'AB 5、AD 5、90°' } as Record<string, string>,
    more: '换成别的形状',
    fig: (n: string, s: Shape) => `四边形 ABCD。边 AB ${numText(s.ab)} cm，边 AD ${numText(s.ad)} cm，角 A ${s.angle}°。它是${n}。`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const W = 320, H = 200, PX = 18;
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const unit = (x: number, y: number) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l] as const; };

function Family() {
  const lang = useLang(), t = T[lang];
  const [s, setS] = useState<Shape>(START);
  const [diag, setDiag] = useState(false);
  const set = (patch: Partial<Shape>) => setS(old => {
    const next = { ...old, ...patch };
    return { ...next, t: clampT(next.t, next.ab) };
  });

  // Page coordinates: the figure's box centred in the frame, y down.
  const b = bounds(s);
  const ox = (W - (b.right - b.left) * PX) / 2 - b.left * PX, oy = (H + b.height * PX) / 2;
  const toPage = (p: Pt) => [ox + p[0] * PX, oy - p[1] * PX] as const;
  const cm = corners(s), A = toPage(cm.A), B = toPage(cm.B), C = toPage(cm.C), D = toPage(cm.D);
  const mid = [(A[0] + B[0] + C[0] + D[0]) / 4, (A[1] + B[1] + C[1] + D[1]) / 4];
  const par = isParallelogram(s), n = name(s), cond = conditions(s), dg = diagonals(s);
  const right = Math.abs(s.angle - 90) < 0.5;

  // A side's length label: 14px from its midpoint, away from the middle of the shape.
  const sideLabel = (p: readonly [number, number], q: readonly [number, number], len: number, key: string) => {
    const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    let [nx, ny] = unit(q[1] - p[1], p[0] - q[0]);
    if (nx * (m[0] - mid[0]) + ny * (m[1] - mid[1]) < 0) { nx = -nx; ny = -ny; }
    return <text key={key} x={m[0] + 14 * nx} y={m[1] + 14 * ny + 4} textAnchor="middle" className={f.tAccent} style={{ ...halo, fontSize: 12 }}>{numText(len)} cm</text>;
  };
  // Ticks across a side: one or two short strokes at its middle.
  const ticks = (p: readonly [number, number], q: readonly [number, number], count: number, key: string) => {
    const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], [ux, uy] = unit(q[0] - p[0], q[1] - p[1]);
    return <g key={key}>{Array.from({ length: count }, (_, i) => {
      const c = [m[0] + ux * (i - (count - 1) / 2) * 5, m[1] + uy * (i - (count - 1) / 2) * 5];
      return <line key={i} x1={c[0] - uy * 6} y1={c[1] + ux * 6} x2={c[0] + uy * 6} y2={c[1] - ux * 6} className={f.sText} strokeWidth={1.6} />;
    })}</g>;
  };
  // The mark at corner v between its sides toward p and q: a small square for a right angle, else an arc.
  const angleMark = (v: readonly [number, number], p: readonly [number, number], q: readonly [number, number], key: string, tone: string) => {
    const a = unit(p[0] - v[0], p[1] - v[1]), c = unit(q[0] - v[0], q[1] - v[1]);
    if (right) {
      const r = 10;
      return <path key={key} d={`M${v[0] + a[0] * r},${v[1] + a[1] * r} L${v[0] + (a[0] + c[0]) * r},${v[1] + (a[1] + c[1]) * r} L${v[0] + c[0] * r},${v[1] + c[1] * r}`} style={{ fill: 'none', stroke: tone, strokeWidth: 1.8 }} />;
    }
    const r = 16, sweep = a[0] * c[1] - a[1] * c[0] > 0 ? 1 : 0;
    return <path key={key} d={`M${v[0] + a[0] * r},${v[1] + a[1] * r} A${r},${r} 0 0 ${sweep} ${v[0] + c[0] * r},${v[1] + c[1] * r}`} style={{ fill: 'none', stroke: tone, strokeWidth: 1.8 }} />;
  };
  // A corner's letter: 13px out along the outside bisector of its angle, clear of both sides' labels.
  const vertexLabel = (v: readonly [number, number], p: readonly [number, number], q: readonly [number, number], label: string) => {
    const a = unit(p[0] - v[0], p[1] - v[1]), c = unit(q[0] - v[0], q[1] - v[1]);
    const [ux, uy] = unit(-(a[0] + c[0]), -(a[1] + c[1]));
    return <text key={label} x={v[0] + ux * 13} y={v[1] + uy * 13 + 5} textAnchor="middle" className={f.tText} style={{ ...halo, fontWeight: 700 }}>{label}</text>;
  };
  const bis = unit((B[0] - A[0]) / (s.ab || 1) + (D[0] - A[0]) / (s.ad || 1), (B[1] - A[1]) / (s.ab || 1) + (D[1] - A[1]) / (s.ad || 1));
  const angleR = s.angle < 40 ? 44 : 32;
  const equalAll = cond.equalSides && par;
  const O = toPage(dg.O);
  const yes = (y: boolean) => (y ? { color: 'var(--success)' } : undefined);

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.fig(t.names[n], s)}>
          <polygon points={[A, B, C, D].map(p => p.join(',')).join(' ')} style={{ fill: 'var(--accent)', fillOpacity: 0.1, stroke: 'var(--text)', strokeWidth: 2.4, strokeLinejoin: 'round' }} />
          {diag && <>
            <line x1={A[0]} y1={A[1]} x2={C[0]} y2={C[1]} className={`${f.sAccent} ${f.dash}`} strokeWidth={1.8} />
            <line x1={B[0]} y1={B[1]} x2={D[0]} y2={D[1]} className={`${f.sAccent} ${f.dash}`} strokeWidth={1.8} />
            <circle cx={O[0]} cy={O[1]} r={4} className={f.fAccent} />
            <text x={O[0]} y={O[1] + 17} textAnchor="middle" className={f.tAccent} style={{ ...halo, fontWeight: 700 }}>O</text>
          </>}
          {angleMark(A, B, D, 'a', 'var(--accent)')}
          {par && <>{angleMark(C, D, B, 'c', 'var(--accent)')}{angleMark(B, C, A, 'b', 'var(--muted)')}{angleMark(D, A, C, 'd', 'var(--muted)')}</>}
          {par && (equalAll
            ? [ticks(A, B, 1, 'tab'), ticks(B, C, 1, 'tbc'), ticks(C, D, 1, 'tcd'), ticks(D, A, 1, 'tda')]
            : [ticks(A, B, 1, 'tab'), ticks(C, D, 1, 'tcd'), ticks(B, C, 2, 'tbc'), ticks(D, A, 2, 'tda')])}
          {sideLabel(A, B, s.ab, 'lab')}
          {sideLabel(D, A, s.ad, 'lad')}
          {sideLabel(C, D, topSide(s), 'ldc')}
          {par && sideLabel(B, C, s.ad, 'lbc')}
          <text x={A[0] + bis[0] * angleR} y={A[1] + bis[1] * angleR + 4} textAnchor="middle" className={f.tAccent} style={{ ...halo, fontSize: 12, fontWeight: 700 }}>{s.angle}°</text>
          {vertexLabel(A, B, D, 'A')}{vertexLabel(B, C, A, 'B')}{vertexLabel(C, D, B, 'C')}{vertexLabel(D, A, C, 'D')}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{t.names[n]}</span>
        <span className={f.line}>{t.pairs(cond.pairs)}</span>
        {par && <>
          <span className={f.line} style={yes(cond.equalSides)}>{t.equal(cond.equalSides)}</span>
          <span className={f.line} style={yes(cond.rightAngles)}>{t.right(cond.rightAngles)}</span>
        </>}
        {family(n).length > 0 && <span className={f.line}><b>{t.family(family(n).map(x => t.names[x]))}</b></span>}
      </p>
      {diag && <p className={f.readout}>
        <span className={f.line} style={yes(dg.bisect)}>{t.bisect(dg.bisect)}</span>
        <span className={f.line} style={yes(dg.equal)}>{t.same(dg.equal)}</span>
        <span className={f.line} style={yes(dg.perpendicular)}>{t.perp(dg.perpendicular)}</span>
      </p>}
      <div>
        <DemoStepper label={t.ab} valueText={`${numText(s.ab)} cm`} min={LEN_MIN} max={LEN_MAX} step={LEN_STEP} value={s.ab} onChange={x => set({ ab: x })} />
        <DemoStepper label={t.ad} valueText={`${numText(s.ad)} cm`} min={LEN_MIN} max={LEN_MAX} step={LEN_STEP} value={s.ad} onChange={x => set({ ad: x })} />
        <DemoStepper label={t.angle} valueText={`${s.angle}°`} min={ANGLE_MIN} max={ANGLE_MAX} step={ANGLE_STEP} value={s.angle} onChange={x => set({ angle: x })} />
        {s.trap && <DemoStepper label={t.dc} valueText={`${numText(topSide(s))} cm`} min={T_MIN} max={s.ab} step={LEN_STEP} value={topSide(s)} onChange={x => set({ t: x })} />}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={s.trap} onClick={() => set({ trap: !s.trap, t: s.trap ? s.t : Math.max(T_MIN, s.ab - 2) })}>{t.trap}</button>
        <button type="button" className={f.button} aria-pressed={diag} onClick={() => setDiag(x => !x)}>{t.diag}</button>
      </div>
      <details className={f.more}>
        <summary>{t.more}</summary>
        <div className={f.row}>
          {PRESETS.map(p => <button key={p.key} type="button" className={f.button}
            aria-pressed={!s.trap && s.ab === p.ab && s.ad === p.ad && s.angle === p.angle}
            onClick={() => set({ ab: p.ab, ad: p.ad, angle: p.angle, trap: false })}>{t.presets[p.key]}</button>)}
        </div>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'family': () => <Family />,
};
