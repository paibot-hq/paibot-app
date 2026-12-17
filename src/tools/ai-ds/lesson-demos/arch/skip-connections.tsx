import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { A_MAX, A_MIN, A_START, PATHS, exact, factor, product, times, total, type Path } from './skip-connections-math';

// arch/skip-connections' demos. paths (step 2): three scalar residual blocks, each with a lane through F (derivative a_i)
// and a shortcut (×1). The 8 ways the gradient (1 from upstream) can go back to the input are listed with their factors; a
// tap draws that path on the figure. Their sum equals (1 + a₁)(1 + a₂)(1 + a₃); "スキップなし" leaves only a₁a₂a₃.

const SUB = ['₁', '₂', '₃'];
const pathName = (p: Path) => p.map((lane, i) => (lane === 'F' ? `F${SUB[i]}` : '近道')).join('・');
const allSkip = (p: Path) => p.every(lane => lane === 'skip');

function Figure({ a, skip, chosen }: { a: readonly number[]; skip: boolean; chosen: Path | null }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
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
      aria-label={chosen ? `選んだ道：${pathName(chosen)}、倍率 ${exact(factor(chosen, a))}` : '3つの残差ブロックと、勾配が戻る道'}>
      <text x={cx} y={16} textAnchor="middle" className={f.tText}>上流の勾配 1（出力側）</text>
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
          {skip && <text x={sx + 6} y={yTop(i) + blockH / 2 + 4} className={ok && onS ? f.tOk : f.tMuted}>近道 ×1</text>}
          <text x={w - 4} y={yTop(i) + 16} textAnchor="end" className={f.tMuted}>ブロック{i + 1}</text>
        </g>;
      })}
      {[0, 1, 2, 3].map(k => <circle key={k} cx={cx} cy={top + k * blockH} r={4} className={f.fText} />)}
      <text x={cx} y={h - 8} textAnchor="middle" className={f.tText}>入力 x（ここまで戻る勾配の合計）</text>
    </svg>
  </div>;
}

function SkipPaths() {
  const [a, setA] = useState<number[]>([...A_START]);
  const [skip, setSkip] = useState(true);
  const [chosen, setChosen] = useState<Path | null>(PATHS[7]);
  const paths = skip ? PATHS : PATHS.slice(0, 1);
  const sum = total(a, true), none = total(a, false), shown = skip ? sum : none;
  const setOne = (i: number, x: number) => setA(old => old.map((v, j) => (j === i ? Math.min(A_MAX, Math.max(A_MIN, Math.round(x * 20) / 20)) : v)));
  const picked = chosen && (skip || chosen === PATHS[0]) ? chosen : null;

  return (
    <DemoCard title="道をタップして、勾配が入力まで戻る倍率を比べる">
      <div className={f.row} role="group" aria-label="スキップ接続">
        <button type="button" className={f.button} aria-pressed={skip} onClick={() => setSkip(true)}>スキップあり</button>
        <button type="button" className={f.button} aria-pressed={!skip} onClick={() => { setSkip(false); setChosen(PATHS[0]); }}>スキップなし</button>
      </div>
      <div className={f.readout} aria-live="polite">
        <span className={f.big} style={{ fontSize: '1.05rem' }}>合計 = {exact(shown)}　<span style={{ fontWeight: 400, color: 'var(--muted)' }}>（スキップなしなら a₁a₂a₃ = {exact(none)}）</span></span>
        {skip ? <span className={f.line}>8 通りの和 = (1 + a₁)(1 + a₂)(1 + a₃) = ({exact(1 + a[0])})({exact(1 + a[1])})({exact(1 + a[2])}) = {exact(product(a))}</span>
          : <span className={f.line}>F だけを通る1本：a₁a₂a₃ = ({exact(a[0])})({exact(a[1])})({exact(a[2])}) = {exact(none)}</span>}
        {skip && sum < 1 - 1e-12 && <span className={f.line}>全部近道の道の倍率は 1 のままですが、負の倍率の道が足されるので、合計は 1 を下回ります。</span>}
      </div>
      <Figure a={a} skip={skip} chosen={picked} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }} role="group" aria-label="勾配が戻る道">
        {paths.map(p => {
          const ok = allSkip(p), on = picked === p;
          return <button key={p.join()} type="button" className={f.button} aria-pressed={on} onClick={() => setChosen(p)}
            style={{ textAlign: 'left', fontSize: '.85rem', padding: '.3rem .5rem', ...(ok ? { borderColor: 'var(--success)', color: 'var(--success)' } : null) }}>
            <span style={{ display: 'block' }}>{pathName(p)}</span>
            <b style={{ fontVariantNumeric: 'tabular-nums' }}>×{times(exact(factor(p, a)), factor(p, a))}</b>{ok && <span>（いつも 1）</span>}
          </button>;
        })}
      </div>
      <details className={f.more}>
        <summary>各ブロックの F の微分 a₁・a₂・a₃ を変える</summary>
        {a.map((v, i) => <DemoStepper key={i} label={`a${SUB[i]}`} valueText={fmt(v)} min={A_MIN} max={A_MAX} step={0.05} value={v} onChange={x => setOne(i, x)} />)}
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'paths': () => <SkipPaths />,
};
