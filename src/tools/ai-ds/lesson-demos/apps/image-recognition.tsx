import { useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  SWIN_CUTS, SWIN_GRID, SWIN_M, VIT_FINE, VIT_PATCHES, VIT_SIZES, swinGlobalWeights, swinWindowOf, swinWindowWeights, swinWindows, vitCounts, vitToken,
  type SwinMode,
} from './image-recognition-math';
import { type Lang, useLang } from '../lang';

const T = {
  ja: {
    picked: (n: number, r: number, c: number) => `トークン ${n} 番（上から ${r} 行目、左から ${c} 列目）`,
    tooFine: 'マスが細かいのでタップは使えません。トークン番号で選んでください。',
    tapHint: 'マスをタップするか番号を選ぶと、そのパッチのトークン番号を出します。',
    vTitle: '画像とパッチの大きさを選んで、トークンの数を見る',
    sizeGroup: '画像サイズ',
    size: '画像サイズ H',
    patch: 'パッチサイズ P',
    vAria: (h: number, p: number, n: number) => `${h}×${h} 画素の猫の画像を ${p}×${p} 画素のパッチ ${n} 枚に区切った図`,
    token: 'トークン番号',
    side: '1辺のパッチ数',
    count: 'パッチ数',
    values: 'パッチ1枚の値の数',
    later: 'この先で使う数',
    seq: '系列長',
    seqNote: '（パッチの列の先頭に、どのパッチにも対応しないクラストークンを 1 個足す）',
    weights: '注意の重みの数',
    weightsNote: '（すべてのトークンの組）',
    sNormal: (r: number, c: number, n: number) => `パッチ (${r}, ${c}) と同じ窓の ${n} 枚を色付けしました。色は太線の窓の中に収まります。`,
    sCross: (r: number, c: number, h: number, w: number) => `パッチ (${r}, ${c}) の窓（${h}×${w}）は、通常の区切りの境界（点線）をまたいで広がっています。`,
    sEdge: (r: number, c: number, h: number, w: number) => `パッチ (${r}, ${c}) の窓は端の ${h}×${w} の小さな窓です。中央寄りのパッチをタップすると、境界をまたぐ窓が見えます。`,
    sTitle: 'パッチをタップして、同じ窓に入るパッチを見る',
    normal: '通常の区切り',
    shifted: 'ずらした区切り',
    sAria: (normal: boolean, r: number, c: number) => `8×8 パッチの格子を${normal ? '4×4 の窓 4 つ' : 'ずらした区切りの窓 9 つ'}に分けた図。選んだパッチ (${r}, ${c})`,
    nWindows: '窓の数',
    perWindow: '1つの窓のパッチ数',
    edgeNote: '（ずらした区切りでは、端の窓は 4 か 8）',
    global: '全体で Self-Attention',
    globalW: '：注意の重み 64² = ',
    windowW: '窓ごとの注意の重みの合計',
    colon: '：',
    real: '実際の Swin Transformer は端の小さな窓をまとめて計算するので、計算量は通常の区切りと同じです。',
    coords: '座標は左上を (0, 0) とする（行, 列）。点線は通常の区切りの境界です。',
  },
  en: {
    picked: (n: number, r: number, c: number) => `Token ${n} (row ${r} from the top, column ${c} from the left)`,
    tooFine: "The cells are too small to tap. Choose by token number.",
    tapHint: "Tap a cell or choose a number to see that patch's token number.",
    vTitle: 'Choose the image and patch sizes, and see the number of tokens',
    sizeGroup: 'Image size',
    size: 'Image size H',
    patch: 'Patch size P',
    vAria: (h: number, p: number, n: number) => `A ${h}×${h}-pixel image of a cat divided into ${n} patches of ${p}×${p} pixels`,
    token: 'Token number',
    side: 'Patches per side',
    count: 'Number of patches',
    values: 'Values in 1 patch',
    later: 'Numbers used later',
    seq: 'Sequence length',
    seqNote: ' (1 class token, matching no patch, is added at the start of the sequence of patches)',
    weights: 'Number of attention weights',
    weightsNote: ' (every pair of tokens)',
    sNormal: (r: number, c: number, n: number) => `The ${n} patches in the same window as patch (${r}, ${c}) are colored. The color stays inside a window with a thick border.`,
    sCross: (r: number, c: number, h: number, w: number) => `The window of patch (${r}, ${c}) (${h}×${w}) spreads across the boundaries of the normal division (dotted lines).`,
    sEdge: (r: number, c: number, h: number, w: number) => `The window of patch (${r}, ${c}) is a small ${h}×${w} window at the edge. Tap a patch nearer the center to see a window that crosses a boundary.`,
    sTitle: 'Tap a patch and see the patches in the same window',
    normal: 'Normal division',
    shifted: 'Shifted division',
    sAria: (normal: boolean, r: number, c: number) => `An 8×8 grid of patches divided into ${normal ? '4 windows of 4×4' : '9 windows of the shifted division'}. Chosen patch (${r}, ${c})`,
    nWindows: 'Number of windows',
    perWindow: 'Patches in 1 window',
    edgeNote: ' (in the shifted division, windows at the edge have 4 or 8)',
    global: 'Self-Attention over everything',
    globalW: ': attention weights 64² = ',
    windowW: 'Total attention weights over the windows',
    colon: ': ',
    real: 'The real Swin Transformer computes the small windows at the edges together, so the computation is the same as with the normal division.',
    coords: 'Coordinates are (row, column) with the top left at (0, 0). The dotted lines are the boundaries of the normal division.',
  },
  zh: {
    picked: (n: number, r: number, c: number) => `第 ${n} 号 token（从上数第 ${r} 行，从左数第 ${c} 列）`,
    tooFine: '格子太小，无法点击。请用 token 编号选择。',
    tapHint: '点击格子或选择编号，就会显示该图块的 token 编号。',
    vTitle: '选择图像和图块的大小，看 token 的数量',
    sizeGroup: '图像大小',
    size: '图像大小 H',
    patch: '图块大小 P',
    vAria: (h: number, p: number, n: number) => `把 ${h}×${h} 像素的猫的图像划分成 ${n} 个 ${p}×${p} 像素图块的图`,
    token: 'token 编号',
    side: '每边的图块数',
    count: '图块数',
    values: '1 个图块中值的个数',
    later: '后面要用到的数',
    seq: '序列长度',
    seqNote: '（在图块序列的开头加上 1 个不对应任何图块的类别 token）',
    weights: '注意力权重的个数',
    weightsNote: '（所有 token 的组合）',
    sNormal: (r: number, c: number, n: number) => `给与图块 (${r}, ${c}) 在同一窗口中的 ${n} 个图块上了色。颜色都落在粗线窗口之内。`,
    sCross: (r: number, c: number, h: number, w: number) => `图块 (${r}, ${c}) 的窗口（${h}×${w}）跨越了常规划分的边界（点线）。`,
    sEdge: (r: number, c: number, h: number, w: number) => `图块 (${r}, ${c}) 的窗口是边上 ${h}×${w} 的小窗口。点击靠近中央的图块，就能看到跨越边界的窗口。`,
    sTitle: '点击图块，看同一窗口中的图块',
    normal: '常规划分',
    shifted: '移动后的划分',
    sAria: (normal: boolean, r: number, c: number) => `把 8×8 图块的网格分成${normal ? ' 4 个 4×4 窗口' : '移动后划分的 9 个窗口'}的图。选中的图块 (${r}, ${c})`,
    nWindows: '窗口数',
    perWindow: '1 个窗口的图块数',
    edgeNote: '（移动后的划分中，边上的窗口为 4 或 8）',
    global: '在整体上做 Self-Attention',
    globalW: '：注意力权重 64² = ',
    windowW: '各窗口注意力权重的合计',
    colon: '：',
    real: '实际的 Swin Transformer 会把边上的小窗口合在一起计算，所以计算量与常规划分相同。',
    coords: '坐标以左上为 (0, 0)，表示为（行, 列）。点线是常规划分的边界。',
  },
} satisfies Record<Lang, unknown>;

// apps/image-recognition's demos. vit-patches (step 1): a cat cut into P×P patches, the counts ViT gets from them, and a
// patch's token number, picked by a tap (up to VIT_TAP_MAX patches a side) or by number. The class token, the sequence
// length and the attention weights (steps[2] and [4]) are folded away. swin-windows (step 5): an 8×8 grid of patches in M = 4 windows, normal or shifted by 2;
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
  const t = T[useLang()];
  const [h, setH] = useState<number>(224);
  const [p, setP] = useState<number>(16);
  const [picked, setPicked] = useState<number | null>(null); // a token number, 1..N
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const c = vitCounts(h, p);
  const s = Math.max(200, Math.min(width, 380) - 4);
  const W = s + 4, H = s + 4;
  const ox = 2, oy = 2, cell = s / c.side;

  const choose = (nextH: number, nextP: number) => { setH(nextH); setP(nextP); setPicked(null); };
  const onClick = (event: ReactMouseEvent<SVGSVGElement>) => {
    if (!c.tappable) return;
    const { x, y } = svgPoint(event, W, H);
    const col = Math.floor((x - ox) / cell), row = Math.floor((y - oy) / cell);
    if (col < 0 || row < 0 || col >= c.side || row >= c.side) return;
    setPicked(vitToken(row, col, c.side));
  };

  const lines: number[] = [];
  for (let k = 1; k < c.side; k++) lines.push(k * cell);
  const pr = picked ? Math.floor((picked - 1) / c.side) : -1, pc = picked ? (picked - 1) % c.side : -1;

  let status: string;
  if (picked !== null) status = t.picked(picked, pr + 1, pc + 1);
  else if (!c.tappable) status = t.tooFine;
  else status = t.tapHint;

  return (
    <DemoCard title={t.vTitle}>
      <div className={f.row} style={{ flexWrap: 'nowrap' }}>
        <div role="group" aria-label={t.sizeGroup} style={groupStyle}>
          <span style={legend}>{t.size}</span>
          <div style={groupButtons}>
            {VIT_SIZES.map(x => <button key={x} type="button" className={f.button} style={tightButton} aria-pressed={h === x} onClick={() => choose(x, p)}>{x}</button>)}
          </div>
        </div>
        <div role="group" aria-label={t.patch} style={groupStyle}>
          <span style={legend}>{t.patch}</span>
          <div style={groupButtons}>
            {VIT_PATCHES.map(x => <button key={x} type="button" className={f.button} style={tightButton} aria-pressed={p === x} onClick={() => choose(h, x)}>{x}</button>)}
          </div>
        </div>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" onClick={onClick} style={{ cursor: c.tappable ? 'pointer' : 'default' }}
          aria-label={t.vAria(h, p, c.n)}>
          <g transform={`translate(${ox},${oy})`}>
            <svg width={s} height={s} overflow="hidden"><Cat s={s} /></svg>
            {lines.map(x => <g key={x}>
              <line x1={x} y1={0} x2={x} y2={s} className={f.sAccent} strokeWidth={c.side > VIT_FINE ? 0.6 : 1} strokeOpacity={0.7} />
              <line x1={0} y1={x} x2={s} y2={x} className={f.sAccent} strokeWidth={c.side > VIT_FINE ? 0.6 : 1} strokeOpacity={0.7} />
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
      <DemoStepper label={t.token} valueText={picked === null ? '—' : `${picked}`} min={1} max={c.n} step={1} value={picked ?? 1}
        onChange={x => setPicked(Math.min(c.n, Math.max(1, Math.round(x))))} />
      <div className={f.readout}>
        <span className={f.line}><b>{t.side}</b> H/P = {h}/{p} = {c.side}</span>
        <span className={f.line}><b>{t.count}</b> N = {c.side}² = {c.n}</span>
        <span className={f.line}><b>{t.values}</b> P×P×3 = {p}×{p}×3 = {c.values}</span>
      </div>
      <details className={f.more}>
        <summary>{t.later}</summary>
        <div className={f.readout}>
          <span className={f.line}><b>{t.seq}</b> N + 1 = {c.seq}{t.seqNote}</span>
          <span className={f.line}><b>{t.weights}</b> (N + 1)² = {c.weights}{t.weightsNote}</span>
        </div>
      </details>
    </DemoCard>
  );
}

function SwinWindows() {
  const t = T[useLang()];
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
    ? t.sNormal(sel[0], sel[1], win.patches)
    : crosses
      ? t.sCross(sel[0], sel[1], win.r1 - win.r0, win.c1 - win.c0)
      : t.sEdge(sel[0], sel[1], win.r1 - win.r0, win.c1 - win.c0);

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
    <DemoCard title={t.sTitle}>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={mode === 'normal'} onClick={() => setMode('normal')}>{t.normal}</button>
        <button type="button" className={f.button} aria-pressed={mode === 'shifted'} onClick={() => setMode('shifted')}>{t.shifted}</button>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={W} height={W} viewBox={`0 0 ${W} ${W}`} role="img" onClick={onClick} style={{ cursor: 'pointer' }}
          aria-label={t.sAria(mode === 'normal', sel[0], sel[1])}>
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
        <span className={f.line}><b>{t.nWindows}</b> {windows.length}</span>
        <span className={f.line}><b>{t.perWindow}</b> M² = {SWIN_M}² = {SWIN_M * SWIN_M}{mode === 'shifted' && t.edgeNote}</span>
        <span className={f.line}><b>{t.global}</b>{t.globalW}{swinGlobalWeights()}</span>
        <span className={f.line}><b>{t.windowW}</b>{t.colon}{mode === 'normal' ? `4×16² = ${swinWindowWeights('normal')}` : `4×4² + 4×8² + 16² = ${swinWindowWeights('shifted')}`}</span>
        {mode === 'shifted' && <span className={f.line}>{t.real}</span>}
        <span className={f.line}>{t.coords}</span>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'vit-patches': () => <VitPatches />,
  'swin-windows': () => <SwinWindows />,
};
