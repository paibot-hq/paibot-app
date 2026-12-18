import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { A_MAX, A_MIN, A_START, PATHS, exact, factor, product, times, total, type Path } from './skip-connections-math';

// arch/skip-connections' demos. paths (step 2): three scalar residual blocks, each with a lane through F (derivative a_i)
// and a shortcut (×1). The 8 ways the gradient (1 from upstream) can go back to the input are listed with their factors; a
// tap draws that path on the figure. Their sum equals (1 + a₁)(1 + a₂)(1 + a₃); "スキップなし" leaves only a₁a₂a₃.

const SUB = ['₁', '₂', '₃'];
const T = {
  ja: {
    shortcut: '近道', join: '・', chosen: (name: string, x: string) => `選んだ道：${name}、倍率 ${x}`, figure: '3つの残差ブロックと、勾配が戻る道',
    upstream: '上流の勾配 1（出力側）', block: (i: number) => `ブロック${i}`, input: '入力 x（ここまで戻る勾配の合計）',
    title: '道をタップして、勾配が入力まで戻る倍率を比べる', skip: 'スキップ接続', withSkip: 'スキップあり', noSkip: 'スキップなし',
    total: '合計', ifNone: (x: string) => `（スキップなしなら a₁a₂a₃ = ${x}）`, sum8: '8 通りの和', onlyF: 'F だけを通る1本：',
    below1: '全部近道の道の倍率は 1 のままですが、負の倍率の道が足されるので、合計は 1 を下回ります。', paths: '勾配が戻る道',
    always1: '（いつも 1）', change: '各ブロックの F の微分 a₁・a₂・a₃ を変える',
  },
  en: {
    shortcut: 'shortcut', join: ' · ', chosen: (name: string, x: string) => `Chosen path: ${name}, multiplier ${x}`, figure: '3 residual blocks and the paths the gradient takes back',
    upstream: 'Upstream gradient 1 (output side)', block: (i: number) => `Block ${i}`, input: 'Input x (the sum of the gradients that reach it)',
    title: 'Tap a path and compare the multipliers the gradient gets on its way back to the input', skip: 'Skip connections', withSkip: 'With skip', noSkip: 'Without skip',
    total: 'Total', ifNone: (x: string) => `(without skip, a₁a₂a₃ = ${x})`, sum8: 'Sum of the 8 paths', onlyF: 'The 1 path through F only: ',
    below1: 'The all-shortcut path\'s multiplier stays 1, but paths with negative multipliers are added, so the total falls below 1.', paths: 'Paths the gradient takes back',
    always1: ' (always 1)', change: 'Change the derivatives a₁, a₂, a₃ of each block\'s F',
  },
  zh: {
    shortcut: '捷径', join: '·', chosen: (name: string, x: string) => `选中的通路：${name}，倍率 ${x}`, figure: '3 个残差块和梯度返回的通路',
    upstream: '上游梯度 1（输出端）', block: (i: number) => `块 ${i}`, input: '输入 x（返回到这里的梯度之和）',
    title: '点击通路，比较梯度返回到输入时的倍率', skip: '跳跃连接', withSkip: '有跳跃连接', noSkip: '无跳跃连接',
    total: '合计', ifNone: (x: string) => `（无跳跃连接时 a₁a₂a₃ = ${x}）`, sum8: '8 条通路之和', onlyF: '只经过 F 的 1 条：',
    below1: '全走捷径的通路倍率仍是 1，但加上了倍率为负的通路，所以合计小于 1。', paths: '梯度返回的通路',
    always1: '（始终为 1）', change: '改变各块中 F 的导数 a₁、a₂、a₃',
  },
} satisfies Record<Lang, {
  shortcut: string; join: string; chosen: (name: string, x: string) => string; figure: string; upstream: string; block: (i: number) => string;
  input: string; title: string; skip: string; withSkip: string; noSkip: string; total: string; ifNone: (x: string) => string; sum8: string;
  onlyF: string; below1: string; paths: string; always1: string; change: string;
}>;
const pathName = (p: Path, lang: Lang) => p.map((lane, i) => (lane === 'F' ? `F${SUB[i]}` : T[lang].shortcut)).join(T[lang].join);
const allSkip = (p: Path) => p.every(lane => lane === 'skip');

function Figure({ a, skip, chosen }: { a: readonly number[]; skip: boolean; chosen: Path | null }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const lang = useLang(), t = T[lang];
  const w = Math.max(240, Math.min(width, 420)), blockH = 74, top = 34, h = top + 3 * blockH + 34;
  const cx = w / 2, fx = w * 0.3, sx = w * 0.72;
  // Block 3 is at the top (nearest the output), block 1 at the bottom (nearest the input).
  const yTop = (i: number) => top + (2 - i) * blockH, yBot = (i: number) => yTop(i) + blockH;
  const lane = (i: number, x: number, on: boolean, ok: boolean, dashed: boolean) => {
    const y1 = yTop(i), y2 = yBot(i);
    const d = `M${cx},${y1} C${x},${y1} ${x},${y1} ${x},${y1 + 16} V${y2 - 16} C${x},${y2} ${x},${y2} ${cx},${y2}`;
    return <path d={d} className={on ? (ok ? f.sOk : f.sAccent) : f.sMuted} strokeWidth={on ? 4 : 1.5}
      strokeOpacity={on ? 1 : 0.6} strokeDasharray={dashed ? '4 4' : undefined} />;
  };
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
      aria-label={chosen ? t.chosen(pathName(chosen, lang), exact(factor(chosen, a))) : t.figure}>
      <text x={cx} y={16} textAnchor="middle" className={f.tText}>{t.upstream}</text>
      {[2, 1, 0].map(i => {
        const onF = !!chosen && chosen[i] === 'F', onS = !!chosen && chosen[i] === 'skip';
        const ok = !!chosen && allSkip(chosen);
        return <g key={i}>
          {lane(i, fx, onF, false, false)}
          {skip && lane(i, sx, onS, ok, false)}
          <rect x={fx - 34} y={yTop(i) + blockH / 2 - 15} width={68} height={30} rx={6} className={f.sAccent} strokeWidth={1.5}
            style={{ fill: 'var(--bg)' }} />
          <text x={fx} y={yTop(i) + blockH / 2 - 1} textAnchor="middle" className={f.tText}>F{SUB[i]}</text>
          <text x={fx} y={yTop(i) + blockH / 2 + 12} textAnchor="middle" className={f.tMuted}>×{times(fmt(a[i]), a[i])}</text>
          {skip && <text x={sx + 6} y={yTop(i) + blockH / 2 + 4} className={ok && onS ? f.tOk : f.tMuted}>{t.shortcut} ×1</text>}
          <text x={w - 4} y={yTop(i) + 16} textAnchor="end" className={f.tMuted}>{t.block(i + 1)}</text>
        </g>;
      })}
      {[0, 1, 2, 3].map(k => <circle key={k} cx={cx} cy={top + k * blockH} r={4} className={f.fText} />)}
      <text x={cx} y={h - 8} textAnchor="middle" className={f.tText}>{t.input}</text>
    </svg>
  </div>;
}

function SkipPaths() {
  const [a, setA] = useState<number[]>([...A_START]);
  const [skip, setSkip] = useState(true);
  const [chosen, setChosen] = useState<Path | null>(PATHS[7]);
  const lang = useLang(), t = T[lang];
  const paths = skip ? PATHS : PATHS.slice(0, 1);
  const sum = total(a, true), none = total(a, false), shown = skip ? sum : none;
  const setOne = (i: number, x: number) => setA(old => old.map((v, j) => (j === i ? Math.min(A_MAX, Math.max(A_MIN, Math.round(x * 20) / 20)) : v)));
  const picked = chosen && (skip || chosen === PATHS[0]) ? chosen : null;

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.skip}>
        <button type="button" className={f.button} aria-pressed={skip} onClick={() => setSkip(true)}>{t.withSkip}</button>
        <button type="button" className={f.button} aria-pressed={!skip} onClick={() => { setSkip(false); setChosen(PATHS[0]); }}>{t.noSkip}</button>
      </div>
      <div className={f.readout} aria-live="polite">
        <span className={f.big} style={{ fontSize: '1.05rem' }}>{t.total} = {exact(shown)}　<span style={{ fontWeight: 400, color: 'var(--muted)' }}>{t.ifNone(exact(none))}</span></span>
        {skip ? <span className={f.line}>{t.sum8} = (1 + a₁)(1 + a₂)(1 + a₃) = ({exact(1 + a[0])})({exact(1 + a[1])})({exact(1 + a[2])}) = {exact(product(a))}</span>
          : <span className={f.line}>{t.onlyF}a₁a₂a₃ = ({exact(a[0])})({exact(a[1])})({exact(a[2])}) = {exact(none)}</span>}
        {skip && sum < 1 - 1e-12 && <span className={f.line}>{t.below1}</span>}
      </div>
      <Figure a={a} skip={skip} chosen={picked} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }} role="group" aria-label={t.paths}>
        {paths.map(p => {
          const ok = allSkip(p), on = picked === p;
          return <button key={p.join()} type="button" className={f.button} aria-pressed={on} onClick={() => setChosen(p)}
            style={{ textAlign: 'left', fontSize: '.85rem', padding: '.3rem .5rem', ...(ok ? { borderColor: 'var(--success)', color: 'var(--success)' } : null) }}>
            <span style={{ display: 'block' }}>{pathName(p, lang)}</span>
            <b style={{ fontVariantNumeric: 'tabular-nums' }}>×{times(exact(factor(p, a)), factor(p, a))}</b>{ok && <span>{t.always1}</span>}
          </button>;
        })}
      </div>
      <details className={f.more}>
        <summary>{t.change}</summary>
        {a.map((v, i) => <DemoStepper key={i} label={`a${SUB[i]}`} valueText={fmt(v)} min={A_MIN} max={A_MAX} step={0.05} value={v} onChange={x => setOne(i, x)} />)}
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'paths': () => <SkipPaths />,
};
