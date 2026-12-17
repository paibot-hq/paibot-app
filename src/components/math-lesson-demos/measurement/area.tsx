import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { APEX_MAX, APEX_MIN, BASE, HEIGHT, SHIFT_MAX, SHIFT_MIN, baseExtension, cmText, isWhole, parallelogram, shearTriangles, slantSide, triSides, type Pt } from './area-math';

// measurement/area's demo. shear (step 1): a parallelogram with base 6 cm and height 4 cm on a 1 cm grid; slide its top
// side (drag sideways on the figure, or ← →) and the slanted sides grow while the area stays 24 cm². The dotted 6 × 4
// rectangle and the two same-colour triangles show the cut-and-move. "Make a triangle" shrinks the top side to an apex.

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: '上の辺をずらしても、面積は同じ',
    titleTri: '頂点をずらしても、面積は同じ',
    base: '底辺 6 cm、高さ 4 cm',
    slant: (x: string, whole: boolean) => `斜めの辺の長さ ${whole ? '' : '約 '}${x} cm`,
    slantSame: '斜めの辺の長さ 4 cm（高さと同じ）',
    sides: (l: string, lw: boolean, r: string, rw: boolean) => `左の辺 ${lw ? '' : '約 '}${l} cm、右の辺 ${rw ? '' : '約 '}${r} cm`,
    area: '面積 6 × 4 ＝ 24 cm²',
    areaTri: '面積 6 × 4 ÷ 2 ＝ 12 cm²',
    hint: '色のついた2つの三角形は同じ形です。はみ出た三角形を、欠けたところへ動かすと、点線の長方形になります。',
    hintTri: '頂点がどこにあっても、底辺は 6 cm、高さは 4 cm のままです。',
    toTri: '三角形にする',
    toPara: '平行四辺形にもどす',
    left: '左へ 1 cm',
    right: '右へ 1 cm',
    height: '高さ 4 cm',
    drag: '図を横になぞると、上の辺が動きます。',
    dragTri: '図を横になぞると、頂点が動きます。',
    fig: (s: string) => `方眼の上の平行四辺形。底辺 6 cm、高さ 4 cm。上の辺の左はしは ${s}。`,
    figTri: (s: string) => `方眼の上の三角形。底辺 6 cm、高さ 4 cm。頂点は ${s}。`,
    pos: (x: number) => (x === 0 ? '底辺の左はしの真上' : x > 0 ? `底辺の左はしから右へ ${x} cm` : `底辺の左はしから左へ ${-x} cm`),
  },
  en: {
    title: 'Slide the top side: the area stays the same',
    titleTri: 'Slide the top vertex: the area stays the same',
    base: 'Base 6 cm, height 4 cm',
    slant: (x: string, whole: boolean) => `Slanted side: ${whole ? '' : 'about '}${x} cm`,
    slantSame: 'Slanted side: 4 cm (same as the height)',
    sides: (l: string, lw: boolean, r: string, rw: boolean) => `Left side ${lw ? '' : 'about '}${l} cm, right side ${rw ? '' : 'about '}${r} cm`,
    area: 'Area 6 × 4 = 24 cm²',
    areaTri: 'Area 6 × 4 ÷ 2 = 12 cm²',
    hint: 'The two colored triangles are the same. Move the one sticking out into the gap, and you get the dotted rectangle.',
    hintTri: 'Wherever the top vertex is, the base is still 6 cm and the height is still 4 cm.',
    toTri: 'Make a triangle',
    toPara: 'Back to a parallelogram',
    left: '1 cm to the left',
    right: '1 cm to the right',
    height: 'height 4 cm',
    drag: 'Slide your finger sideways on the picture to move the top side.',
    dragTri: 'Slide your finger sideways on the picture to move the top vertex.',
    fig: (s: string) => `A parallelogram on a grid. Base 6 cm, height 4 cm. The left end of the top side is ${s}.`,
    figTri: (s: string) => `A triangle on a grid. Base 6 cm, height 4 cm. The top vertex is ${s}.`,
    pos: (x: number) => (x === 0 ? 'right above the left end of the base' : x > 0 ? `${x} cm to the right of the base's left end` : `${-x} cm to the left of the base's left end`),
  },
  zh: {
    title: '移动上面的边，面积不变',
    titleTri: '移动顶点，面积不变',
    base: '底 6 cm，高 4 cm',
    slant: (x: string, whole: boolean) => `斜着的边长 ${whole ? '' : '约 '}${x} cm`,
    slantSame: '斜着的边长 4 cm（和高相同）',
    sides: (l: string, lw: boolean, r: string, rw: boolean) => `左边的边 ${lw ? '' : '约 '}${l} cm，右边的边 ${rw ? '' : '约 '}${r} cm`,
    area: '面积 6 × 4 = 24 cm²',
    areaTri: '面积 6 × 4 ÷ 2 = 12 cm²',
    hint: '两个涂色的三角形形状相同。把多出来的三角形移到缺的地方，就成了虚线的长方形。',
    hintTri: '不管顶点在哪里，底都是 6 cm，高都是 4 cm。',
    toTri: '变成三角形',
    toPara: '变回平行四边形',
    left: '向左 1 cm',
    right: '向右 1 cm',
    height: '高 4 cm',
    drag: '在图上横着滑动手指，上面的边就会移动。',
    dragTri: '在图上横着滑动手指，顶点就会移动。',
    fig: (s: string) => `方格上的平行四边形。底 6 cm，高 4 cm。上面的边的左端在${s}。`,
    figTri: (s: string) => `方格上的三角形。底 6 cm，高 4 cm。顶点在${s}。`,
    pos: (x: number) => (x === 0 ? '底的左端正上方' : x > 0 ? `底的左端往右 ${x} cm 处` : `底的左端往左 ${-x} cm 处`),
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const W = 320, H = 124, PX = 20;
const X = (x: number) => 20 + (x + 4) * PX;
const Y = (y: number) => 16 + (HEIGHT - y) * PX;
const pts = (p: readonly Pt[]) => p.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ');
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const piece: CSSProperties = { fill: 'var(--success)', fillOpacity: 0.4, stroke: 'none' };
const shape: CSSProperties = { fill: 'var(--accent)', fillOpacity: 0.1, stroke: 'var(--text)', strokeWidth: 2.5, strokeLinejoin: 'round' };

// A right-angle mark at the foot (x, 0) of a height, on the side `dir` (+1 right, −1 left).
const RightMark = ({ x, dir }: { x: number; dir: 1 | -1 }) => {
  const a = X(x), b = Y(0), k = 9 * dir;
  return <polyline points={`${a + k},${b} ${a + k},${b - 9} ${a},${b - 9}`} className={f.sMuted} strokeWidth={1.5} />;
};

function Shear() {
  const lang = useLang(), t = T[lang];
  const [tri, setTri] = useState(false);
  const [s, setS] = useState(2); // the top side's left end (parallelogram)
  const [p, setP] = useState(5); // the apex (triangle)
  const value = tri ? p : s, lo = tri ? APEX_MIN : SHIFT_MIN, hi = tri ? APEX_MAX : SHIFT_MAX;
  const set = (v: number) => (tri ? setP : setS)(clamp(v, lo, hi));

  // A tap changes nothing; the shape follows the finger once it has moved 6px sideways (and more than up or down).
  const drag = useRef<{ x: number; y: number; id: number; on: boolean; start: number } | null>(null);
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, start: value };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    const scale = W / (svgRef.current?.getBoundingClientRect().width || W);
    set(Math.round(d.start + ((event.clientX - d.x) * scale) / PX));
  };
  const stop = () => { drag.current = null; };
  const svgRef = useRef<SVGSVGElement>(null);

  const toggle = () => {
    if (tri) setS(clamp(p - 3, SHIFT_MIN, SHIFT_MAX));
    else setP(clamp(s + 3, APEX_MIN, APEX_MAX));
    setTri(!tri);
  };

  // The height drops from (foot, 4); on a side of the triangle (p = 0 or 6) it is that side, labelled outside.
  const foot = value;
  const onSide = tri && (p === 0 || p === BASE);
  const ext = baseExtension(foot);
  const pieces = tri ? null : shearTriangles(s);
  const outline: Pt[] = tri ? [[0, 0], [BASE, 0], [p, HEIGHT]] : parallelogram(s);
  const [l, r] = triSides(p);
  // The height's label goes right of the dashed line, unless that is the rectangle's own side (s = 0) or it would run out
  // of the frame (the apex far right).
  const labelLeftOfHeight = (!tri && s === 0) || X(foot) + 42 > W;

  return (
    <DemoCard title={tri ? t.titleTri : t.title}>
      <div className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}>
        <svg ref={svgRef} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={(tri ? t.figTri : t.fig)(t.pos(value))}>
          {Array.from({ length: 15 }, (_, i) => <line key={`v${i}`} x1={X(i - 4)} x2={X(i - 4)} y1={Y(0)} y2={Y(HEIGHT)} className={f.sLine} />)}
          {Array.from({ length: 5 }, (_, i) => <line key={`h${i}`} x1={X(-4)} x2={X(10)} y1={Y(i)} y2={Y(i)} className={f.sLine} />)}
          {!tri && <rect x={X(0)} y={Y(HEIGHT)} width={BASE * PX} height={HEIGHT * PX} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />}
          {pieces && <><polygon points={pts(pieces.out)} style={piece} /><polygon points={pts(pieces.gap)} style={piece} /></>}
          <polygon points={pts(outline)} style={shape} />
          {ext && <line x1={X(ext[0])} x2={X(ext[1])} y1={Y(0)} y2={Y(0)} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />}
          {onSide ? <>
            <RightMark x={p} dir={p === 0 ? 1 : -1} />
            <text x={p === 0 ? X(0) - 6 : X(BASE) + 6} y={Y(2) + 4} textAnchor={p === 0 ? 'end' : 'start'} className={f.tAccent} style={halo}>{t.height}</text>
          </> : <>
            {(tri || s !== 0) && <line x1={X(foot)} x2={X(foot)} y1={Y(HEIGHT)} y2={Y(0)} className={`${f.sAccent} ${f.dash}`} strokeWidth={2} />}
            <RightMark x={foot} dir={foot >= BASE ? -1 : 1} />
            <text x={X(foot) + (labelLeftOfHeight ? -6 : 6)} y={Y(2) + 4} textAnchor={labelLeftOfHeight ? 'end' : 'start'} className={f.tAccent} style={halo}>4 cm</text>
          </>}
          <text x={X(BASE / 2)} y={Y(0) + 19} textAnchor="middle" className={f.tText} style={halo}>6 cm</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>{t.base}</b></span>
        <span className={f.line}>{tri ? t.sides(cmText(l), isWhole(l), cmText(r), isWhole(r)) : s === 0 ? t.slantSame : t.slant(cmText(slantSide(s)), isWhole(slantSide(s)))}</span>
        <span className={f.big}>{tri ? t.areaTri : t.area}</span>
        {(tri || s !== 0) && <span className={f.line}>{tri ? t.hintTri : t.hint}</span>}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-label={t.left} disabled={value <= lo} onClick={() => set(value - 1)}>←</button>
        <button type="button" className={f.button} aria-label={t.right} disabled={value >= hi} onClick={() => set(value + 1)}>→</button>
        <button type="button" className={f.button} onClick={toggle}>{tri ? t.toPara : t.toTri}</button>
      </div>
      <p className={f.readout}>{tri ? t.dragTri : t.drag}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'shear': () => <Shear />,
};
