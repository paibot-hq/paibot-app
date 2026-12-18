import { useState } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { BEST_SSE, INIT1, INIT2, POINTS, emptyClusters, randomInit, runToEnd, start, step, type KState, type Pt } from './clustering-math';

// ml/clustering's demo. kmeans-steps (step 1): k-means with k = 3 on twelve fixed points, one step a press ("割り当て" and
// "重心を更新" in turn), with the SSE after each step as a line. 初期値1 reaches 4.958; 初期値2 stops at a worse local solution.

type Preset = 'init1' | 'init2' | 'random';

const JA = {
  title: 'ボタンを1回ずつ押して、割り当てと重心の更新をくり返す',
  init1: '初期値1', init2: '初期値2（悪い例）', random: 'ランダム（データ点から3つ）', aria: '12 個の点と3つの重心（×印）の散布図',
  legend: (shape: readonly string[]) => `× が重心（1・2・3）。点の形と色が所属クラスタ：1 は${shape[0]}、2 は${shape[1]}、3 は${shape[2]}（灰色の丸は未割り当て）。`,
  shape: ['丸', '四角', '三角'] as readonly string[],
  local: (best: string) => `局所的な解で止まりました（初期値1の ${best} より大きい）`,
  converged: '収束しました（割り当てを計算し直しても変わりません）',
  notYet: 'まだ割り当てていません。「割り当て」を押してください。',
  assigned: '各点を最も近い重心に割り当てました。次は「重心を更新」です。',
  updated: '重心を所属する点の平均に動かしました。次は「割り当て」です。',
  empty: (ks: string) => `重心 ${ks} には点がありません（データ点から選び直すなどが必要）。この重心はそのまま動かしません。`, join: '・',
  assign: '割り当て', update: '重心を更新', toEnd: '最後まで進める', reset: '最初に戻す',
  unassigned: '—（未割り当て）', histAssign: '割り当て', histUpdate: '更新',
  sseAria: '段階ごとの SSE の折れ線', sseTitle: '段階ごとの SSE', noPoints: 'まだ点がありません',
  afterAssign: ' 割り当ての後', afterUpdate: ' 重心の更新の後（横軸は段階の番号）',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Press the buttons one at a time to repeat assignment and centroid updates',
    init1: 'Start 1', init2: 'Start 2 (a bad one)', random: 'Random (3 of the data points)', aria: 'Scatter plot of 12 points and 3 centroids (× marks)',
    legend: (shape: readonly string[]) => `× marks the centroids (1, 2, 3). A point's shape and color show its cluster: 1 is a ${shape[0]}, 2 a ${shape[1]}, 3 a ${shape[2]} (gray circles aren't assigned yet).`,
    shape: ['circle', 'square', 'triangle'],
    local: (best: string) => `Stopped at a local solution (larger than Start 1's ${best})`,
    converged: 'Converged (recomputing the assignments changes nothing)',
    notYet: 'Nothing assigned yet. Press "Assign".',
    assigned: 'Each point is assigned to its nearest centroid. Next: "Update centroids".',
    updated: 'The centroids moved to the mean of their points. Next: "Assign".',
    empty: (ks: string) => `Centroid ${ks} has no points (you'd need to pick it again from the data points, for example). It stays where it is.`, join: ', ',
    assign: 'Assign', update: 'Update centroids', toEnd: 'Run to the end', reset: 'Reset',
    unassigned: '— (not assigned)', histAssign: 'assign', histUpdate: 'update',
    sseAria: 'Line of the SSE at each step', sseTitle: 'SSE at each step', noPoints: 'No points yet',
    afterAssign: ' After assigning  ', afterUpdate: ' After updating the centroids (the horizontal axis is the step number)',
  },
  zh: {
    title: '一次按一下按钮，反复进行分配和质心更新',
    init1: '初始值 1', init2: '初始值 2（坏例子）', random: '随机（从数据点中取 3 个）', aria: '12 个点和 3 个质心（× 号）的散点图',
    legend: (shape: readonly string[]) => `× 是质心（1、2、3）。点的形状和颜色表示所属的簇：1 是${shape[0]}，2 是${shape[1]}，3 是${shape[2]}（灰色的圆表示尚未分配）。`,
    shape: ['圆形', '方形', '三角形'],
    local: (best: string) => `停在了局部解（比初始值 1 的 ${best} 大）`,
    converged: '已收敛（重新计算分配也不会变化）',
    notYet: '还没有分配。请按“分配”。',
    assigned: '已把每个点分配给最近的质心。下一步是“更新质心”。',
    updated: '已把质心移到所属点的平均位置。下一步是“分配”。',
    empty: (ks: string) => `质心 ${ks} 没有分到点（需要从数据点中重新选取等）。这个质心保持不动。`, join: '、',
    assign: '分配', update: '更新质心', toEnd: '一直运行到最后', reset: '恢复初始状态',
    unassigned: '—（未分配）', histAssign: '分配', histUpdate: '更新',
    sseAria: '各步骤 SSE 的折线', sseTitle: '各步骤的 SSE', noPoints: '还没有点',
    afterAssign: ' 分配之后　', afterUpdate: ' 更新质心之后（横轴是步骤编号）',
  },
};
const fill = [f.fAccent, f.fOk, f.fText], stroke = [f.sAccent, f.sOk, f.sText], text = [f.tAccent, f.tOk, f.tText];

function Marker({ x, y, cluster }: { x: number; y: number; cluster: number | null }) {
  if (cluster === null) return <circle cx={x} cy={y} r={6} className={f.fMuted} fillOpacity={0.7} />;
  if (cluster === 0) return <circle cx={x} cy={y} r={6.5} className={fill[0]} />;
  if (cluster === 1) return <rect x={x - 6} y={y - 6} width={12} height={12} className={fill[1]} />;
  return <polygon points={`${x},${y - 7.5} ${x - 7},${y + 5.5} ${x + 7},${y + 5.5}`} className={fill[2]} />;
}

function KmeansSteps() {
  const t = T[useLang()];
  const [preset, setPreset] = useState<Preset>('init1');
  const [seed, setSeed] = useState(1);
  const [initial, setInitial] = useState<readonly Pt[]>(INIT1);
  const [s, setS] = useState<KState>(() => start(INIT1));
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = Math.round(Math.min(w * 0.85, 340));
  const g = { l: 26, r: 10, t: 10, b: 24 };
  const X = (v: number) => g.l + v / 9 * (w - g.l - g.r), Y = (v: number) => h - g.b - v / 8 * (h - g.t - g.b);

  const load = (p: Preset) => {
    let c: readonly Pt[] = p === 'init1' ? INIT1 : INIT2;
    if (p === 'random') { const next = seed + 1; setSeed(next); c = randomInit(next); }
    setPreset(p); setInitial(c); setS(start(c));
  };

  const empty = emptyClusters(s.assignment);
  const last = s.history.length ? s.history[s.history.length - 1] : undefined;
  const local = s.converged && last !== undefined && Number(last.sse.toFixed(3)) > BEST_SSE;
  let status: string, tone: 'ok' | 'warn' | undefined;
  if (s.converged && local) { status = t.local(BEST_SSE.toFixed(3)); tone = 'warn'; }
  else if (s.converged) { status = t.converged; tone = 'ok'; }
  else if (!s.assignment) status = t.notYet;
  else status = s.next === 'update' ? t.assigned : t.updated;

  // The SSE line.
  const h2 = 110, g2 = { l: 40, r: 14, t: 12, b: 20 };
  const top = Math.max(1, ...s.history.map(x => x.sse));
  const n = Math.max(4, s.history.length);
  const X2 = (i: number) => g2.l + (n === 1 ? 0 : i / (n - 1)) * (w - g2.l - g2.r);
  const Y2 = (v: number) => h2 - g2.b - v / top * (h2 - g2.t - g2.b);
  const line = s.history.map((x, i) => `${i ? 'L' : 'M'}${X2(i).toFixed(1)},${Y2(x.sse).toFixed(1)}`).join('');

  return (
    <DemoCard title={t.title}>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={preset === 'init1'} onClick={() => load('init1')}>{t.init1}</button>
        <button type="button" className={f.button} aria-pressed={preset === 'init2'} onClick={() => load('init2')}>{t.init2}</button>
        <button type="button" className={f.button} aria-pressed={preset === 'random'} onClick={() => load('random')}>{t.random}</button>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.aria}>
          {[0, 2, 4, 6, 8].map(v => <g key={`x${v}`}>
            <line x1={X(v)} x2={X(v)} y1={g.t} y2={h - g.b} className={f.sLine} />
            <text x={X(v)} y={h - 6} textAnchor="middle" className={f.tMuted}>{v}</text>
          </g>)}
          {[0, 2, 4, 6, 8].map(v => <g key={`y${v}`}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 6} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {POINTS.map((p, i) => <Marker key={i} x={X(p[0])} y={Y(p[1])} cluster={s.assignment ? s.assignment[i] : null} />)}
          {s.centroids.map((c, k) => {
            const x = X(c[0]), y = Y(c[1]);
            return <g key={k}>
              <line x1={x - 9} y1={y - 9} x2={x + 9} y2={y + 9} className={stroke[k]} strokeWidth={3.5} strokeLinecap="round" />
              <line x1={x - 9} y1={y + 9} x2={x + 9} y2={y - 9} className={stroke[k]} strokeWidth={3.5} strokeLinecap="round" />
              <text x={Math.min(w - 10, x + 11)} y={Math.max(14, y - 9)} className={text[k]}>{k + 1}</text>
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout}>{t.legend(t.shape)}</p>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      {empty.length > 0 && <p className={f.status} data-tone="warn">{t.empty(empty.map(k => k + 1).join(t.join))}</p>}
      <div className={f.row}>
        <button type="button" className={f.button} disabled={s.converged || s.next !== 'assign'} onClick={() => setS(step(s))}>{t.assign}</button>
        <button type="button" className={f.button} disabled={s.converged || s.next !== 'update'} onClick={() => setS(step(s))}>{t.update}</button>
        <button type="button" className={f.button} disabled={s.converged} onClick={() => setS(runToEnd(s))}>{t.toEnd}</button>
        <button type="button" className={f.button} onClick={() => setS(start(initial))}>{t.reset}</button>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>SSE = {last ? last.sse.toFixed(3) : t.unassigned}</span>
        {s.history.length > 0 && <span className={f.line}>{s.history.map(x => `${x.kind === 'assign' ? t.histAssign : t.histUpdate} ${x.sse.toFixed(3)}`).join(' → ')}</span>}
      </p>
      <div className={f.svgWrap}>
        <svg width={w} height={h2} viewBox={`0 0 ${w} ${h2}`} role="img" aria-label={t.sseAria}>
          <text x={w - g2.r} y={g2.t + 2} textAnchor="end" className={f.tMuted}>{t.sseTitle}</text>
          {s.history.length === 0 && <text x={(g2.l + w - g2.r) / 2} y={h2 / 2 + 4} textAnchor="middle" className={f.tMuted}>{t.noPoints}</text>}
          {s.history.length > 0 && [0, top].map(v => <g key={v}>
            <line x1={g2.l} x2={w - g2.r} y1={Y2(v)} y2={Y2(v)} className={f.sLine} />
            <text x={g2.l - 6} y={Y2(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, v >= 10 ? 0 : 1)}</text>
          </g>)}
          {line && <path d={line} className={f.sAccent} strokeWidth={2} />}
          {s.history.map((x, i) => x.kind === 'assign'
            ? <circle key={i} cx={X2(i)} cy={Y2(x.sse)} r={4} className={f.fAccent} />
            : <rect key={i} x={X2(i) - 4} y={Y2(x.sse) - 4} width={8} height={8} className={f.fText} />)}
          {s.history.length <= 12 && s.history.map((x, i) => <text key={`t${i}`} x={X2(i)} y={h2 - 5} textAnchor="middle" className={f.tMuted}>{i + 1}</text>)}
        </svg>
      </div>
      <p className={f.readout}>
        <svg width={10} height={10} viewBox="0 0 10 10" aria-hidden="true" style={{ verticalAlign: -1 }}><circle cx={5} cy={5} r={4} className={f.fAccent} /></svg>{t.afterAssign}
        <svg width={10} height={10} viewBox="0 0 10 10" aria-hidden="true" style={{ verticalAlign: -1 }}><rect x={1} y={1} width={8} height={8} className={f.fText} /></svg>{t.afterUpdate}
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'kmeans-steps': () => <KmeansSteps />,
};
