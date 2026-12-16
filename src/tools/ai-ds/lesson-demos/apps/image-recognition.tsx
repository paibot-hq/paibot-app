import { useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  SWIN_CUTS, SWIN_GRID, SWIN_M, VIT_PATCHES, VIT_SIZES, swinGlobalWeights, swinWindowOf, swinWindowWeights, swinWindows, vitCounts, vitToken,
  type SwinMode,
} from './image-recognition-math';

// apps/image-recognition's demos. vit-patches (step 1): a cat cut into P×P patches, the counts ViT gets from them, and a
// patch's token number on a tap. swin-windows (step 5): an 8×8 grid of patches in M = 4 windows, normal or shifted by 2;
// a tap colours the patches in the same window.

// Where a click falls on an SVG drawn at `size` (viewBox units).
function svgPoint(event: ReactMouseEvent<SVGSVGElement>, width: number, height: number) {
  const rect = event.currentTarget.getBoundingClientRect();
  return { x: (event.clientX - rect.left) * (width / rect.width), y: (event.clientY - rect.top) * (height / rect.height) };
}

const groupStyle: CSSProperties = { display: 'grid', gap: '.25rem', flex: '1 1 0', minWidth: 0 };
const groupButtons: CSSProperties = { display: 'flex', gap: '.25rem' };
const tightButton: CSSProperties = { flex: '1 1 0', padding: '.3rem .2rem', minWidth: 0 };
const legend: CSSProperties = { fontSize: '.85rem', color: 'var(--muted)' };

// A schematic cat in the unit square (0..1), scaled to s.
function Cat({ s }: { s: number }) {
  const p = (x: number) => (x * s).toFixed(1);
  return <g aria-hidden="true">
    <rect x={0} y={0} width={s} height={s} className={f.fSoft} />
    <polygon points={`${p(0.2)},${p(0.42)} ${p(0.26)},${p(0.1)} ${p(0.44)},${p(0.28)}`} className={f.fSoft} style={{ stroke: 'var(--text)' }} strokeWidth={1.5} />
    <polygon points={`${p(0.8)},${p(0.42)} ${p(0.74)},${p(0.1)} ${p(0.56)},${p(0.28)}`} className={f.fSoft} style={{ stroke: 'var(--text)' }} strokeWidth={1.5} />
    <ellipse cx={s * 0.5} cy={s * 0.56} rx={s * 0.34} ry={s * 0.3} className={f.fSoft} style={{ stroke: 'var(--text)' }} strokeWidth={1.5} />
    <ellipse cx={s * 0.38} cy={s * 0.5} rx={s * 0.045} ry={s * 0.065} className={f.fText} />
    <ellipse cx={s * 0.62} cy={s * 0.5} rx={s * 0.045} ry={s * 0.065} className={f.fText} />
    <polygon points={`${p(0.46)},${p(0.6)} ${p(0.54)},${p(0.6)} ${p(0.5)},${p(0.65)}`} className={f.fText} />
    <path d={`M${p(0.5)} ${p(0.65)} Q${p(0.47)} ${p(0.71)} ${p(0.42)} ${p(0.69)} M${p(0.5)} ${p(0.65)} Q${p(0.53)} ${p(0.71)} ${p(0.58)} ${p(0.69)}`}
      className={f.sText} strokeWidth={1.3} />
    {[-1, 1].map(side => [0.6, 0.66].map(y => <line key={`${side}${y}`} x1={s * (0.5 + side * 0.12)} y1={s * y} x2={s * (0.5 + side * 0.4)}
      y2={s * (y + (y - 0.63) * 1.5)} className={f.sMuted} strokeWidth={1} />))}
    <ellipse cx={s * 0.5} cy={s * 1.02} rx={s * 0.42} ry={s * 0.16} className={f.fSoft} style={{ stroke: 'var(--text)' }} strokeWidth={1.5} />
  </g>;
}

function VitPatches() {
  const [h, setH] = useState<number>(224);
  const [p, setP] = useState<number>(16);
  const [picked, setPicked] = useState<number | null>(null); // a token number: 0 is the class token
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const c = vitCounts(h, p);
  const top = 40; // the class token's row above the grid
  const s = Math.max(200, Math.min(width, 380) - 4);
  const W = s + 4, H = s + top + 4;
  const ox = 2, oy = top, cell = s / c.side;

  const choose = (nextH: number, nextP: number) => { setH(nextH); setP(nextP); setPicked(null); };
  const onClick = (event: ReactMouseEvent<SVGSVGElement>) => {
    if (!c.tappable) return;
    const { x, y } = svgPoint(event, W, H);
    if (x >= ox && x <= ox + 34 && y >= 6 && y <= 34) { setPicked(0); return; }
    const col = Math.floor((x - ox) / cell), row = Math.floor((y - oy) / cell);
    if (col < 0 || row < 0 || col >= c.side || row >= c.side) return;
    setPicked(vitToken(row, col, c.side));
  };

  const lines: number[] = [];
  for (let k = 1; k < c.side; k++) lines.push(k * cell);
  const pr = picked && picked > 0 ? Math.floor((picked - 1) / c.side) : -1, pc = picked && picked > 0 ? (picked - 1) % c.side : -1;

  let status: string;
  if (!c.tappable) status = 'マスが細かいのでタップは使えません。';
  else if (picked === null) status = 'マスをタップすると、そのパッチのトークン番号を出します。';
  else if (picked === 0) status = 'トークン 0 番：クラストークン（画像のどこにも対応しない、まとめ役）';
  else status = `トークン ${picked} 番（上から ${pr + 1} 行目、左から ${pc + 1} 列目）`;

  return (
    <DemoCard title="画像とパッチの大きさを選んで、トークンの数を見る">
      <div className={f.row} style={{ flexWrap: 'nowrap' }}>
        <div role="group" aria-label="画像サイズ" style={groupStyle}>
          <span style={legend}>画像サイズ H</span>
          <div style={groupButtons}>
            {VIT_SIZES.map(x => <button key={x} type="button" className={f.button} style={tightButton} aria-pressed={h === x} onClick={() => choose(x, p)}>{x}</button>)}
          </div>
        </div>
        <div role="group" aria-label="パッチサイズ P" style={groupStyle}>
          <span style={legend}>パッチサイズ P</span>
          <div style={groupButtons}>
            {VIT_PATCHES.map(x => <button key={x} type="button" className={f.button} style={tightButton} aria-pressed={p === x} onClick={() => choose(h, x)}>{x}</button>)}
          </div>
        </div>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" onClick={onClick} style={{ cursor: c.tappable ? 'pointer' : 'default' }}
          aria-label={`${h}×${h} 画素の猫の画像を ${p}×${p} 画素のパッチ ${c.n} 枚に区切った図`}>
          <rect x={ox} y={6} width={34} height={28} rx={4} className={picked === 0 ? f.fAccent : f.fSoft} />
          <rect x={ox} y={6} width={34} height={28} rx={4} className={picked === 0 ? f.sAccent : f.sMuted} strokeWidth={1.2} />
          <text x={ox + 17} y={25} textAnchor="middle" className={f.tText} style={picked === 0 ? { fill: 'var(--surface, var(--bg))' } : undefined}>0</text>
          <text x={ox + 42} y={25} className={f.tMuted}>クラストークン（格子の外に 1 個足す）</text>
          <g transform={`translate(${ox},${oy})`}>
            <svg width={s} height={s} overflow="hidden"><Cat s={s} /></svg>
            {lines.map(x => <g key={x}>
              <line x1={x} y1={0} x2={x} y2={s} className={f.sAccent} strokeWidth={c.side > 24 ? 0.6 : 1} strokeOpacity={0.7} />
              <line x1={0} y1={x} x2={s} y2={x} className={f.sAccent} strokeWidth={c.side > 24 ? 0.6 : 1} strokeOpacity={0.7} />
            </g>)}
            <rect x={0} y={0} width={s} height={s} className={f.sText} strokeWidth={1.5} />
            {pr >= 0 && <>
              <rect x={pc * cell} y={pr * cell} width={cell} height={cell} className={f.fAccent} fillOpacity={0.45} />
              <rect x={pc * cell} y={pr * cell} width={cell} height={cell} className={f.sAccent} strokeWidth={2.5} />
              {cell >= 22 && <text x={pc * cell + cell / 2} y={pr * cell + cell / 2 + 4} textAnchor="middle" className={f.tText} fontWeight={700}>{picked}</text>}
            </>}
          </g>
        </svg>
      </div>
      <p className={f.status} aria-live="polite">{status}</p>
      <div className={f.readout}>
        <span className={f.line}><b>1辺のパッチ数</b> H/P = {h}/{p} = {c.side}</span>
        <span className={f.line}><b>パッチ数</b> N = {c.side}² = {c.n}</span>
        <span className={f.line}><b>パッチ1枚の値の数</b> P×P×3 = {p}×{p}×3 = {c.values}</span>
        <span className={f.line}><b>系列長</b> N + 1 = {c.seq}（クラストークンを足す）</span>
        <span className={f.line}><b>注意の重みの数</b> (N + 1)² = {c.weights}</span>
      </div>
    </DemoCard>
  );
}

function SwinWindows() {
  const [mode, setMode] = useState<SwinMode>('normal');
  const [sel, setSel] = useState<[number, number]>([2, 2]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const cell = Math.max(36, Math.floor((Math.min(width, 420) - 4) / SWIN_GRID));
  const s = cell * SWIN_GRID, W = s + 4;
  const win = swinWindowOf(mode, sel[0], sel[1]);
  const windows = swinWindows(mode);

  const onClick = (event: ReactMouseEvent<SVGSVGElement>) => {
    const { x, y } = svgPoint(event, W, W);
    const col = Math.floor((x - 2) / cell), row = Math.floor((y - 2) / cell);
    if (col < 0 || row < 0 || col >= SWIN_GRID || row >= SWIN_GRID) return;
    setSel([row, col]);
  };

  const crosses = mode === 'shifted' && SWIN_CUTS.normal.slice(1, -1).some(b => (win.r0 < b && win.r1 > b) || (win.c0 < b && win.c1 > b));
  const status = mode === 'normal'
    ? `パッチ (${sel[0]}, ${sel[1]}) と同じ窓の ${win.patches} 枚を色付けしました。色は太線の窓の中に収まります。`
    : crosses
      ? `パッチ (${sel[0]}, ${sel[1]}) の窓（${win.r1 - win.r0}×${win.c1 - win.c0}）は、通常の区切りの境界（点線）をまたいで広がっています。`
      : `パッチ (${sel[0]}, ${sel[1]}) の窓は端の ${win.r1 - win.r0}×${win.c1 - win.c0} の小さな窓です。中央寄りのパッチをタップすると、境界をまたぐ窓が見えます。`;

  const cells = [];
  for (let r = 0; r < SWIN_GRID; r++) {
    for (let c = 0; c < SWIN_GRID; c++) {
      const inWin = r >= win.r0 && r < win.r1 && c >= win.c0 && c < win.c1, me = r === sel[0] && c === sel[1];
      cells.push(<rect key={`${r},${c}`} x={2 + c * cell} y={2 + r * cell} width={cell} height={cell}
        className={me ? f.fAccent : inWin ? f.fAccent : f.fSoft} fillOpacity={me ? 0.85 : inWin ? 0.32 : 0.5} />);
    }
  }
  const gridLines: number[] = [];
  for (let k = 1; k < SWIN_GRID; k++) gridLines.push(2 + k * cell);

  return (
    <DemoCard title="パッチをタップして、同じ窓に入るパッチを見る">
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={mode === 'normal'} onClick={() => setMode('normal')}>通常の区切り</button>
        <button type="button" className={f.button} aria-pressed={mode === 'shifted'} onClick={() => setMode('shifted')}>ずらした区切り</button>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={W} height={W} viewBox={`0 0 ${W} ${W}`} role="img" onClick={onClick} style={{ cursor: 'pointer' }}
          aria-label={`8×8 パッチの格子を${mode === 'normal' ? '4×4 の窓 4 つ' : 'ずらした区切りの窓 9 つ'}に分けた図。選んだパッチ (${sel[0]}, ${sel[1]})`}>
          {cells}
          {gridLines.map(x => <g key={x}>
            <line x1={x} y1={2} x2={x} y2={2 + s} className={f.sLine} />
            <line x1={2} y1={x} x2={2 + s} y2={x} className={f.sLine} />
          </g>)}
          {mode === 'shifted' && SWIN_CUTS.normal.slice(1, -1).map(b => <g key={`old${b}`}>
            <line x1={2 + b * cell} y1={2} x2={2 + b * cell} y2={2 + s} className={`${f.sMuted} ${f.dash}`} strokeWidth={2} />
            <line x1={2} y1={2 + b * cell} x2={2 + s} y2={2 + b * cell} className={`${f.sMuted} ${f.dash}`} strokeWidth={2} />
          </g>)}
          {windows.map(w => <rect key={`${w.r0},${w.c0}`} x={2 + w.c0 * cell} y={2 + w.r0 * cell} width={(w.c1 - w.c0) * cell}
            height={(w.r1 - w.r0) * cell} className={f.sText} strokeWidth={3} />)}
          <text x={2 + sel[1] * cell + cell / 2} y={2 + sel[0] * cell + cell / 2 + 4} textAnchor="middle" className={f.tText} fontWeight={700}
            style={{ fill: 'var(--surface, var(--bg))' }}>{`${sel[0]},${sel[1]}`}</text>
        </svg>
      </div>
      <p className={f.status} aria-live="polite">{status}</p>
      <div className={f.readout}>
        <span className={f.line}><b>窓の数</b> {windows.length}</span>
        <span className={f.line}><b>1つの窓のパッチ数</b> M² = {SWIN_M}² = {SWIN_M * SWIN_M}{mode === 'shifted' && '（ずらした区切りでは、端の窓は 4 か 8）'}</span>
        <span className={f.line}><b>全体で Self-Attention</b>：注意の重み 64² = {swinGlobalWeights()}</span>
        <span className={f.line}><b>窓ごとの注意の重みの合計</b>：{mode === 'normal' ? `4×16² = ${swinWindowWeights('normal')}` : `4×4² + 4×8² + 16² = ${swinWindowWeights('shifted')}`}</span>
        {mode === 'shifted' && <span className={f.line}>実際の Swin Transformer は端の小さな窓をまとめて計算するので、計算量は通常の区切りと同じです。</span>}
        <span className={f.line}>座標は左上を (0, 0) とする（行, 列）。点線は通常の区切りの境界です。</span>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'vit-patches': () => <VitPatches />,
  'swin-windows': () => <SwinWindows />,
};
