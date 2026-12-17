import { useState } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { C, GROUPS, HW, N, setOf, setSize, shade, type Norm } from './normalization-math';

// nn/normalization's demos. axes-cube (step 4): a tensor (N, C, H×W) = (4, 8, 6) as four slabs of 8 channels × 6 positions;
// the cells that share one mean and variance with the tapped cell are strong, the other sets in two faint colours.

const NORMS: { key: Norm; label: string }[] = [
  { key: 'batch', label: 'バッチ' },
  { key: 'layer', label: 'レイヤー' },
  { key: 'instance', label: 'インスタンス' },
  { key: 'group', label: 'グループ' },
];
const WHAT: Record<Norm, string> = {
  batch: 'チャネルごとに、N・H・W をまとめる',
  layer: 'サンプルごとに、C・H・W をまとめる',
  instance: 'サンプルごと・チャネルごとに、H・W だけをまとめる',
  group: 'サンプルごと・チャネルのグループごとにまとめる',
};

function AxesCube() {
  const [norm, setNorm] = useState<Norm>('batch');
  const [g, setG] = useState(2);
  const [pick, setPick] = useState({ n: 0, c: 0, k: 0 }); // the top-left cell
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(280, Math.min(width, 520));
  const left = 18, gap = 14;
  const cell = Math.max(20, Math.min(30, Math.floor((w - left - gap - 8) / (2 * HW))));
  const slabW = cell * HW, slabH = cell * C, head = 18, foot = 18;
  const blockH = head + slabH + foot;
  const fw = left + 2 * slabW + gap + 4, fh = 18 + 2 * blockH + 8;
  const ox = (n: number) => left + (n % 2) * (slabW + gap), oy = (n: number) => 18 + Math.floor(n / 2) * (blockH + 4) + head;

  const target = setOf(norm, g, pick.n, pick.c);
  const { size, count } = setSize(norm, g);
  const same = norm === 'group' && g === 1 ? 'レイヤー正規化と同じ範囲' : norm === 'group' && g === C ? 'インスタンス正規化と同じ範囲' : '';

  return (
    <DemoCard title="正規化の種類を切り替えて、平均を共有するマスを見る">
      <div className={f.row}>
        {NORMS.map(x => <button key={x.key} type="button" className={f.button} aria-pressed={norm === x.key} onClick={() => setNorm(x.key)}>{x.label}</button>)}
      </div>
      <div className={f.row} style={{ alignItems: 'center' }}>
        <span style={{ fontSize: '.9rem', color: norm === 'group' ? undefined : 'var(--muted)' }}>グループ数 G</span>
        {GROUPS.map(x => <button key={x} type="button" className={f.button} disabled={norm !== 'group'} aria-pressed={norm === 'group' && g === x}
          onClick={() => setG(x)}>{x}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>1組 {size} 個 × {count} 組</span>
        <span className={f.line}>{NORMS.find(x => x.key === norm)!.label}正規化：{WHAT[norm]}
          {norm === 'batch' && `（N×H×W = ${N}×${HW}）`}{norm === 'layer' && `（C×H×W = ${C}×${HW}）`}
          {norm === 'instance' && `（H×W = ${HW}）`}{norm === 'group' && `（(C/G)×H×W = ${C / g}×${HW}）`}</span>
        {same && <span className={f.line}><b>G = {g}</b>：{same}</span>}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={fw} height={fh} viewBox={`0 0 ${fw} ${fh}`} role="img"
          aria-label={`形 (N, C, H×W) = (${N}, ${C}, ${HW}) のテンソル。選んだマスと同じ組の ${size} マスを強く塗っています`}>
          <text x={left} y={12} className={f.tText}>N（サンプル）：{N} 枚の層</text>
          {Array.from({ length: N }, (_, n) => <g key={n}>
            <text x={ox(n)} y={oy(n) - 5} className={f.tMuted}>サンプル {n + 1}</text>
            {Array.from({ length: C }, (_, c) => Array.from({ length: HW }, (_, k) => {
              const on = setOf(norm, g, n, c) === target;
              const picked = n === pick.n && c === pick.c && k === pick.k;
              return <rect key={`${c}-${k}`} x={ox(n) + k * cell} y={oy(n) + c * cell} width={cell} height={cell}
                style={on ? { fill: 'var(--accent)', fillOpacity: 0.85, stroke: 'var(--bg)' }
                  : { fill: shade(norm, g, n, c) ? 'var(--muted)' : 'var(--accent)', fillOpacity: shade(norm, g, n, c) ? 0.2 : 0.1, stroke: 'var(--bg)' }}
                strokeWidth={1} onClick={() => setPick({ n, c, k })}>
                {picked && <title>選んだマス</title>}
              </rect>;
            }))}
            <rect x={ox(n) + pick.k * cell + 1.5} y={oy(n) + pick.c * cell + 1.5} width={cell - 3} height={cell - 3}
              className={f.sText} strokeWidth={2.5} style={{ display: n === pick.n ? undefined : 'none', pointerEvents: 'none' }} />
            {n % 2 === 0 && <text transform={`translate(${left - 5} ${oy(n) + slabH / 2}) rotate(-90)`} textAnchor="middle" className={f.tMuted}>C（チャネル）</text>}
            <text x={ox(n) + slabW / 2} y={oy(n) + slabH + 14} textAnchor="middle" className={f.tMuted} style={{ fontSize: 10 }}>H×W（画像の中の位置）</text>
          </g>)}
        </svg>
      </div>
      <p className={f.readout}>マスをタップすると、そのマスと同じ組（1組の平均・分散を共有する範囲）が濃く塗られます。今はサンプル {pick.n + 1}・チャネル {pick.c + 1}・位置 {pick.k + 1} のマスです。</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'axes-cube': () => <AxesCube />,
};
