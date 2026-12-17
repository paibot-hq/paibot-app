import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { ARMS, BEST_ARM, FIRST_SEED, averageRuns, clampEpsilon, estimates, greedyArms, greedyChance, pullMany, pulls, start, total, type Bandit } from './reinforcement-learning-math';

// ml/reinforcement-learning's demo. bandit (step 5): three arms (hit with probability 0.3, 0.5, 0.6, hidden until asked) played
// by ε-greedy. Each arm's pulls and estimate, the total and mean reward, the share of pulls on the best arm, and the cumulative
// reward against the ideal 0.6 × pulls; "100 回やり直した平均" compares ε = 0, 0.1 and 1 over 100 fixed runs of 200 pulls.

const PRESETS = [['ε = 0（活用だけ）', 0], ['ε = 0.1', 0.1], ['ε = 1（探索だけ）', 1]] as const;
const pct = (x: number) => `${fmt(x * 100, 0)}%`;

function BanditDemo() {
  const [epsilon, setEpsilon] = useState(0.1);
  const [seed, setSeed] = useState(FIRST_SEED);
  const [b, setB] = useState<Bandit>(() => start(FIRST_SEED));
  const [reveal, setReveal] = useState(false);
  const [averages, setAverages] = useState<{ eps: number; reward: number; best: number }[] | null>(null);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width;

  const n = pulls(b), sum = total(b), est = estimates(b), greedy = greedyArms(b);
  const share = n ? b.bestPulls / n : 0;

  // The arms' estimates as bars.
  const g = { l: 8, r: 8 }, row = 50, h1 = row * ARMS.length + 4;
  const BX = (v: number) => g.l + v * (w - g.l - g.r);
  // The cumulative reward.
  const h2 = Math.round(Math.min(Math.max(w * 0.55, 180), 260)), g2 = { l: 40, r: 12, t: 22, b: 38 };
  const xMax = Math.max(200, n), yMax = Math.max(0.6 * xMax, sum, 1);
  const X = (i: number) => g2.l + i / xMax * (w - g2.l - g2.r), Y = (v: number) => h2 - g2.b - v / yMax * (h2 - g2.t - g2.b);
  const step = Math.max(1, Math.ceil(n / 400)); // at most about 400 vertices
  let path = `M${X(0).toFixed(1)},${Y(0).toFixed(1)}`;
  let lastIndex = -1;
  for (let i = step - 1; i < n; i += step) { path += `L${X(i + 1).toFixed(1)},${Y(b.cumulative[i]).toFixed(1)}`; lastIndex = i; }
  if (n && lastIndex !== n - 1) path += `L${X(n).toFixed(1)},${Y(sum).toFixed(1)}`;
  const yTicks = [0, Math.round(yMax / 2), Math.round(yMax)];

  const reset = (s = seed) => setB(start(s));

  return (
    <DemoCard title="ε を変えて腕を引き、稼いだ報酬を比べる">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h1} viewBox={`0 0 ${w} ${h1}`} role="img" aria-label="3本の腕の推定値と引いた回数の棒">
          {ARMS.map((p, i) => {
            const y = i * row, on = greedy.length === 1 && greedy[0] === i;
            return <g key={i}>
              <text x={g.l} y={y + 15} className={on ? f.tAccent : f.tText}>
                腕 {i + 1}：{b.counts[i]} 回、推定値 {est[i].toFixed(2)}{reveal ? `（本当は ${p}）` : ''}
              </text>
              <rect x={BX(0)} y={y + 22} width={BX(1) - BX(0)} height={16} className={f.sLine} rx={2} />
              <rect x={BX(0)} y={y + 22} width={Math.max(0, BX(est[i]) - BX(0))} height={16} className={on ? f.fAccent : f.fMuted} rx={2} />
              {reveal && <line x1={BX(p)} x2={BX(p)} y1={y + 18} y2={y + 42} className={`${f.sText} ${f.dash}`} strokeWidth={2} />}
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>引いた回数</b> {n}　<b>合計報酬</b> {sum}　<b>平均報酬</b> {n ? fmt(sum / n, 3) : '—'}</span>
        <span className={f.line}><b>いちばん良い腕{reveal ? `（腕 ${BEST_ARM + 1}）` : ''}を引いた割合</b> {n ? pct(share) : '—'}</span>
        <span className={f.line}>{greedy.length === 1
          ? `今の推定値で最大は腕 ${greedy[0] + 1}。次にこの腕が選ばれる確率 = 1 − ε + ε/3 = ${fmt(greedyChance(epsilon), 3)}`
          : `推定値が最大の腕が ${greedy.length} 本で同点です（活用のときは、その中から等確率に選びます）。`}</span>
      </p>
      <div className={f.svgWrap}>
        <svg width={w} height={h2} viewBox={`0 0 ${w} ${h2}`} role="img" aria-label="累積報酬の折れ線と、理想の 0.6 × 回数の点線">
          <text x={w - g2.r} y={13} textAnchor="end" className={f.tMuted}>累積報酬（点線は理想の 0.6 × 回数）</text>
          {yTicks.map(v => <g key={v}>
            <line x1={g2.l} x2={w - g2.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g2.l - 6} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {[0, Math.round(xMax / 2), xMax].map(v => <text key={v} x={X(v)} y={h2 - g2.b + 16} textAnchor="middle" className={f.tMuted}>{v}</text>)}
          <text x={(g2.l + w - g2.r) / 2} y={h2 - 3} textAnchor="middle" className={f.tMuted}>引いた回数</text>
          <line x1={X(0)} y1={Y(0)} x2={X(xMax)} y2={Y(0.6 * xMax)} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />
          {n > 0 && <path d={path} className={f.sAccent} strokeWidth={2} />}
        </svg>
      </div>
      <DemoStepper label="ε" valueText={fmt(epsilon, 2)} min={0} max={1} step={0.05} value={epsilon} onChange={x => setEpsilon(clampEpsilon(x))} />
      <div className={f.row}>
        {PRESETS.map(([label, value]) => <button key={label} type="button" className={f.button} aria-pressed={epsilon === value}
          onClick={() => setEpsilon(value)}>{label}</button>)}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setB(pullMany(b, epsilon, 1))}>1 回引く</button>
        <button type="button" className={f.button} onClick={() => setB(pullMany(b, epsilon, 200))}>200 回引く</button>
        <button type="button" className={f.button} onClick={() => reset()}>最初に戻す</button>
        <button type="button" className={f.button} onClick={() => { const next = seed + 1; setSeed(next); reset(next); }}>別の乱数で</button>
      </div>
      <p className={f.readout}>ε = 0 では、序盤に当たった腕に張り付いて、いちばん良い腕をほとんど引かないことがあります。1回の試行では運の差が大きいので、平均でも比べてください。</p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={reveal} onClick={() => setReveal(!reveal)}>{reveal ? '本当の確率を隠す' : '腕の本当の確率を見る'}</button>
        <button type="button" className={f.button} disabled={averages !== null}
          onClick={() => setAverages([0, 0.1, 1].map(eps => ({ eps, ...averageRuns(eps) })))}>100 回やり直した平均</button>
      </div>
      {averages && <div style={{ overflowX: 'auto' }}>
        <table className={f.readout} style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right' }}>
          <caption style={{ textAlign: 'left', captionSide: 'top' }}>200 回引く試行を 100 回くり返した平均（乱数の種は固定）</caption>
          <thead><tr><th scope="col" style={{ textAlign: 'left' }}>ε</th><th scope="col">平均報酬</th><th scope="col">良い腕を引いた割合</th></tr></thead>
          <tbody>{averages.map(a => <tr key={a.eps}>
            <th scope="row" style={{ textAlign: 'left' }}>{a.eps}</th><td>{fmt(a.reward, 3)}</td><td>{pct(a.best)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'bandit': () => <BanditDemo />,
};
