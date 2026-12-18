import { useState } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { C, GROUPS, HW, N, setOf, setSize, shade, type Norm } from './normalization-math';

// nn/normalization's demos. axes-cube (step 4): a tensor (N, C, H×W) = (4, 8, 6) as four slabs of 8 channels × 6 positions;
// the cells that share one mean and variance with the tapped cell are strong, the other sets in two faint colours.

const NORMS: Norm[] = ['batch', 'layer', 'instance', 'group'];

interface Words {
  label: Record<Norm, string>; what: Record<Norm, string>; title: string; groups: string; sets: (size: number, count: number) => string;
  normLine: (label: string, what: string) => string; paren: (s: string) => string; sameLayer: string; sameInstance: string; colon: string;
  aria: (size: number) => string; nAxis: (n: number) => string; sample: (n: number) => string; picked: string; cAxis: string; hwAxis: string;
  note: (n: number, c: number, k: number) => string;
}
const T = {
  ja: {
    label: { batch: 'バッチ', layer: 'レイヤー', instance: 'インスタンス', group: 'グループ' },
    what: {
      batch: 'チャネルごとに、N・H・W をまとめる',
      layer: 'サンプルごとに、C・H・W をまとめる',
      instance: 'サンプルごと・チャネルごとに、H・W だけをまとめる',
      group: 'サンプルごと・チャネルのグループごとにまとめる',
    },
    title: '正規化の種類を切り替えて、平均を共有するマスを見る',
    groups: 'グループ数 G',
    sets: (size, count) => `1組 ${size} 個 × ${count} 組`,
    normLine: (l, w) => `${l}正規化：${w}`, paren: s => `（${s}）`,
    sameLayer: 'レイヤー正規化と同じ範囲', sameInstance: 'インスタンス正規化と同じ範囲', colon: '：',
    aria: size => `形 (N, C, H×W) = (${N}, ${C}, ${HW}) のテンソル。選んだマスと同じ組の ${size} マスを強く塗っています`,
    nAxis: n => `N（サンプル）：${n} 枚の層`, sample: n => `サンプル ${n}`, picked: '選んだマス',
    cAxis: 'C（チャネル）', hwAxis: 'H×W（画像の中の位置）',
    note: (n, c, k) => `マスをタップすると、そのマスと同じ組（1組の平均・分散を共有する範囲）が濃く塗られます。今はサンプル ${n}・チャネル ${c}・位置 ${k} のマスです。`,
  },
  en: {
    label: { batch: 'Batch', layer: 'Layer', instance: 'Instance', group: 'Group' },
    what: {
      batch: 'for each channel, groups N, H and W together',
      layer: 'for each sample, groups C, H and W together',
      instance: 'for each sample and each channel, groups only H and W together',
      group: 'groups values for each sample and each group of channels',
    },
    title: 'Switch the kind of normalization and see which cells share a mean',
    groups: 'Number of groups G',
    sets: (size, count) => `${size} cells a set × ${count} sets`,
    normLine: (l, w) => `${l} normalization: ${w}`, paren: s => ` (${s})`,
    sameLayer: 'the same range as layer normalization', sameInstance: 'the same range as instance normalization', colon: ': ',
    aria: size => `A tensor of shape (N, C, H×W) = (${N}, ${C}, ${HW}). The ${size} cells in the same set as the chosen cell are filled strongly`,
    nAxis: n => `N (samples): ${n} slabs`, sample: n => `Sample ${n}`, picked: 'Chosen cell',
    cAxis: 'C (channels)', hwAxis: 'H×W (image position)',
    note: (n, c, k) => `Tap a cell, and the cells in its set (the range that shares 1 mean and variance) are filled darker. The chosen cell now is sample ${n}, channel ${c}, position ${k}.`,
  },
  zh: {
    label: { batch: '批', layer: '层', instance: '实例', group: '组' },
    what: {
      batch: '对每个通道，把 N、H、W 放在一起',
      layer: '对每个样本，把 C、H、W 放在一起',
      instance: '对每个样本、每个通道，只把 H、W 放在一起',
      group: '对每个样本、每组通道放在一起',
    },
    title: '切换归一化的种类，看哪些格子共用均值',
    groups: '组数 G',
    sets: (size, count) => `每组 ${size} 个 × ${count} 组`,
    normLine: (l, w) => `${l}归一化：${w}`, paren: s => `（${s}）`,
    sameLayer: '与层归一化的范围相同', sameInstance: '与实例归一化的范围相同', colon: '：',
    aria: size => `形状为 (N, C, H×W) = (${N}, ${C}, ${HW}) 的张量。与所选格子同组的 ${size} 个格子涂成深色`,
    nAxis: n => `N（样本）：${n} 片`, sample: n => `样本 ${n}`, picked: '所选格子',
    cAxis: 'C（通道）', hwAxis: 'H×W（图像中的位置）',
    note: (n, c, k) => `点击一个格子，与它同组（共用 1 组均值和方差的范围）的格子会涂成深色。当前是样本 ${n}、通道 ${c}、位置 ${k} 的格子。`,
  },
} satisfies Record<Lang, Words>;

function AxesCube() {
  const t: Words = T[useLang()];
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
  const same = norm === 'group' && g === 1 ? t.sameLayer : norm === 'group' && g === C ? t.sameInstance : '';

  return (
    <DemoCard title={t.title}>
      <div className={f.row}>
        {NORMS.map(x => <button key={x} type="button" className={f.button} aria-pressed={norm === x} onClick={() => setNorm(x)}>{t.label[x]}</button>)}
      </div>
      <div className={f.row} style={{ alignItems: 'center' }}>
        <span style={{ fontSize: '.9rem', color: norm === 'group' ? undefined : 'var(--muted)' }}>{t.groups}</span>
        {GROUPS.map(x => <button key={x} type="button" className={f.button} disabled={norm !== 'group'} aria-pressed={norm === 'group' && g === x}
          onClick={() => setG(x)}>{x}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{t.sets(size, count)}</span>
        <span className={f.line}>{t.normLine(t.label[norm], t.what[norm])}
          {norm === 'batch' && t.paren(`N×H×W = ${N}×${HW}`)}{norm === 'layer' && t.paren(`C×H×W = ${C}×${HW}`)}
          {norm === 'instance' && t.paren(`H×W = ${HW}`)}{norm === 'group' && t.paren(`(C/G)×H×W = ${C / g}×${HW}`)}</span>
        {same && <span className={f.line}><b>G = {g}</b>{t.colon}{same}</span>}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={fw} height={fh} viewBox={`0 0 ${fw} ${fh}`} role="img"
          aria-label={t.aria(size)}>
          <text x={left} y={12} className={f.tText}>{t.nAxis(N)}</text>
          {Array.from({ length: N }, (_, n) => <g key={n}>
            <text x={ox(n)} y={oy(n) - 5} className={f.tMuted}>{t.sample(n + 1)}</text>
            {Array.from({ length: C }, (_, c) => Array.from({ length: HW }, (_, k) => {
              const on = setOf(norm, g, n, c) === target;
              const picked = n === pick.n && c === pick.c && k === pick.k;
              return <rect key={`${c}-${k}`} x={ox(n) + k * cell} y={oy(n) + c * cell} width={cell} height={cell}
                style={on ? { fill: 'var(--accent)', fillOpacity: 0.85, stroke: 'var(--bg)' }
                  : { fill: shade(norm, g, n, c) ? 'var(--muted)' : 'var(--accent)', fillOpacity: shade(norm, g, n, c) ? 0.2 : 0.1, stroke: 'var(--bg)' }}
                strokeWidth={1} onClick={() => setPick({ n, c, k })}>
                {picked && <title>{t.picked}</title>}
              </rect>;
            }))}
            <rect x={ox(n) + pick.k * cell + 1.5} y={oy(n) + pick.c * cell + 1.5} width={cell - 3} height={cell - 3}
              className={f.sText} strokeWidth={2.5} style={{ display: n === pick.n ? undefined : 'none', pointerEvents: 'none' }} />
            {n % 2 === 0 && <text transform={`translate(${left - 5} ${oy(n) + slabH / 2}) rotate(-90)`} textAnchor="middle" className={f.tMuted}>{t.cAxis}</text>}
            <text x={ox(n) + slabW / 2} y={oy(n) + slabH + 14} textAnchor="middle" className={f.tMuted} style={{ fontSize: 10 }}>{t.hwAxis}</text>
          </g>)}
        </svg>
      </div>
      <p className={f.readout}>{t.note(pick.n + 1, pick.c + 1, pick.k + 1)}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'axes-cube': () => <AxesCube />,
};
