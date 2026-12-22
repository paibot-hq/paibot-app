import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { ARMS, BEST_ARM, FIRST_SEED, averageRuns, clampEpsilon, estimates, greedyArms, greedyChance, pullMany, pulls, start, total, type Bandit } from './reinforcement-learning-math';

// ml/reinforcement-learning's demo. bandit (step 5): three arms (hit with probability 0.3, 0.5, 0.6, hidden until asked) played
// by ε-greedy. Each arm's pulls and estimate, the total and mean reward, the share of pulls on the best arm, and the cumulative
// reward against the ideal 0.6 × pulls; "100 回やり直した平均" compares ε = 0, 0.1 and 1 over 100 fixed runs of 200 pulls.

const JA = {
  title: 'ε を変えて腕を引き、稼いだ報酬を比べる', barsAria: '3本の腕の推定値と引いた回数の棒',
  arm: (k: number, n: number, e: string) => `腕 ${k}：${n} 回、推定値 ${e}`, truly: (p: number) => `（本当は ${p}）`,
  pulls: '引いた回数', total: '合計報酬', mean: '平均報酬', sep: '　',
  bestShare: (arm: string) => `いちばん良い腕${arm}を引いた割合`, bestArm: (k: number) => `（腕 ${k}）`,
  greedy: (k: number, p: string) => `今の推定値で最大は腕 ${k}。次にこの腕が選ばれる確率 = 1 − ε + ε/3 = ${p}`,
  tie: (n: number) => `推定値が最大の腕が ${n} 本で同点です（活用のときは、その中から等確率に選びます）。`,
  lineAria: '累積報酬の折れ線と、理想の 0.6 × 回数の点線', lineTitle: '累積報酬（点線は理想の 0.6 × 回数）',
  exploit: 'ε = 0（活用だけ）', explore: 'ε = 1（探索だけ）',
  pull1: '1 回引く', pull200: '200 回引く', reset: '最初に戻す', reseed: '別の乱数で',
  note: 'ε = 0 では、序盤に当たった腕に張り付いて、いちばん良い腕をほとんど引かないことがあります。1回の試行では運の差が大きいので、平均でも比べてください。',
  hide: '本当の確率を隠す', show: '腕の本当の確率を見る', average: '100 回やり直した平均',
  caption: '200 回引く試行を 100 回くり返した平均（乱数の種は固定）', meanCol: '平均報酬', shareCol: '良い腕を引いた割合',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Change ε, pull the arms, and compare the rewards earned', barsAria: 'Bars of the 3 arms\' estimates and pull counts',
    arm: (k: number, n: number, e: string) => `Arm ${k}: ${n} ${n === 1 ? 'pull' : 'pulls'}, estimate ${e}`, truly: (p: number) => ` (actually ${p})`,
    pulls: 'Pulls', total: 'Total reward', mean: 'Mean reward', sep: '  ',
    bestShare: (arm: string) => `Share of pulls on the best arm${arm}`, bestArm: (k: number) => ` (arm ${k})`,
    greedy: (k: number, p: string) => `Arm ${k} has the largest estimate now. Probability it's chosen next = 1 − ε + ε/3 = ${p}`,
    tie: (n: number) => `${n} arms are tied for the largest estimate (when exploiting, one of them is chosen with equal probability).`,
    lineAria: 'Line of the cumulative reward, and a dotted line of the ideal 0.6 × pulls', lineTitle: 'Cumulative reward (dotted: the ideal 0.6 × pulls)',
    exploit: 'ε = 0 (exploit only)', explore: 'ε = 1 (explore only)',
    pull1: 'Pull 1 time', pull200: 'Pull 200 times', reset: 'Reset', reseed: 'Different random numbers',
    note: 'With ε = 0, it can stick to an arm that paid out early and hardly ever pull the best arm. Luck makes a big difference in a single run, so compare the averages too.',
    hide: 'Hide the true probabilities', show: 'Show the arms\' true probabilities', average: 'Average over 100 runs',
    caption: 'Average of 100 runs of 200 pulls each (fixed random seeds)', meanCol: 'Mean reward', shareCol: 'Share of pulls on the best arm',
  },
  zh: {
    title: '改变 ε 拉动拉杆，比较赚到的奖励', barsAria: '3 支臂的估计值和被拉次数的条形',
    arm: (k: number, n: number, e: string) => `臂 ${k}：${n} 次，估计值 ${e}`, truly: (p: number) => `（实际是 ${p}）`,
    pulls: '拉的次数', total: '奖励合计', mean: '平均奖励', sep: '　',
    bestShare: (arm: string) => `拉最好的臂${arm}的比例`, bestArm: (k: number) => `（臂 ${k}）`,
    greedy: (k: number, p: string) => `按目前的估计值，最大的是臂 ${k}。下次选中这支臂的概率 = 1 − ε + ε/3 = ${p}`,
    tie: (n: number) => `估计值最大的臂有 ${n} 支并列（利用时，从中等概率地选择）。`,
    lineAria: '累积奖励的折线与理想的 0.6 × 次数的虚线', lineTitle: '累积奖励（虚线为理想的 0.6 × 次数）',
    exploit: 'ε = 0（只利用）', explore: 'ε = 1（只探索）',
    pull1: '拉 1 次', pull200: '拉 200 次', reset: '恢复初始状态', reseed: '换一组随机数',
    note: 'ε = 0 时，可能会一直拉开局就中奖的那支臂，几乎不去拉最好的臂。1 次试验中运气的差别很大，所以也请比较平均值。',
    hide: '隐藏真实概率', show: '查看各臂的真实概率', average: '重复 100 次的平均',
    caption: '把拉 200 次的试验重复 100 次的平均（随机数种子固定）', meanCol: '平均奖励', shareCol: '拉好臂的比例',
  },
};

const PRESETS = [['exploit', 0], [null, 0.1], ['explore', 1]] as const;
const pct = (x: number) => `${fmt(x * 100, 0)}%`;

function BanditDemo() {
  const t = T[useLang()];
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
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h1} viewBox={`0 0 ${w} ${h1}`} role="img" aria-label={t.barsAria}>
          {ARMS.map((p, i) => {
            const y = i * row, on = greedy.length === 1 && greedy[0] === i;
            return <g key={i}>
              <text x={g.l} y={y + 15} className={on ? f.tAccent : f.tText}>
                {t.arm(i + 1, b.counts[i], est[i].toFixed(2))}{reveal ? t.truly(p) : ''}
              </text>
              <rect x={BX(0)} y={y + 22} width={BX(1) - BX(0)} height={16} className={f.sLine} rx={2} />
              <rect x={BX(0)} y={y + 22} width={Math.max(0, BX(est[i]) - BX(0))} height={16} className={on ? f.fAccent : f.fMuted} rx={2} />
              {reveal && <line x1={BX(p)} x2={BX(p)} y1={y + 18} y2={y + 42} className={`${f.sText} ${f.dash}`} strokeWidth={2} />}
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>{t.pulls}</b> {n}{t.sep}<b>{t.total}</b> {sum}{t.sep}<b>{t.mean}</b> {n ? fmt(sum / n, 3) : '—'}</span>
        <span className={f.line}><b>{t.bestShare(reveal ? t.bestArm(BEST_ARM + 1) : '')}</b> {n ? pct(share) : '—'}</span>
        <span className={f.line}>{greedy.length === 1
          ? t.greedy(greedy[0] + 1, fmt(greedyChance(epsilon), 3))
          : t.tie(greedy.length)}</span>
      </p>
      <div className={f.svgWrap}>
        <svg width={w} height={h2} viewBox={`0 0 ${w} ${h2}`} role="img" aria-label={t.lineAria}>
          <text x={w - g2.r} y={13} textAnchor="end" className={f.tMuted}>{t.lineTitle}</text>
          {yTicks.map(v => <g key={v}>
            <line x1={g2.l} x2={w - g2.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g2.l - 6} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {[0, Math.round(xMax / 2), xMax].map(v => <text key={v} x={X(v)} y={h2 - g2.b + 16} textAnchor="middle" className={f.tMuted}>{v}</text>)}
          <text x={(g2.l + w - g2.r) / 2} y={h2 - 3} textAnchor="middle" className={f.tMuted}>{t.pulls}</text>
          <line x1={X(0)} y1={Y(0)} x2={X(xMax)} y2={Y(0.6 * xMax)} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />
          {n > 0 && <path d={path} className={f.sAccent} strokeWidth={2} />}
        </svg>
      </div>
      <DemoStepper label="ε" valueText={fmt(epsilon, 2)} min={0} max={1} step={0.05} value={epsilon} onChange={x => setEpsilon(clampEpsilon(x))} />
      <div className={f.row}>
        {PRESETS.map(([key, value]) => <button key={value} type="button" className={f.button} aria-pressed={epsilon === value}
          onClick={() => setEpsilon(value)}>{key ? t[key] : `ε = ${value}`}</button>)}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setB(pullMany(b, epsilon, 1))}>{t.pull1}</button>
        <button type="button" className={f.button} onClick={() => setB(pullMany(b, epsilon, 200))}>{t.pull200}</button>
        <button type="button" className={f.button} onClick={() => reset()}>{t.reset}</button>
        <button type="button" className={f.button} onClick={() => { const next = seed + 1; setSeed(next); reset(next); }}>{t.reseed}</button>
      </div>
      <p className={f.readout}>{t.note}</p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={reveal} onClick={() => setReveal(!reveal)}>{reveal ? t.hide : t.show}</button>
        <button type="button" className={f.button} disabled={averages !== null}
          onClick={() => setAverages([0, 0.1, 1].map(eps => ({ eps, ...averageRuns(eps) })))}>{t.average}</button>
      </div>
      {averages && <div style={{ overflowX: 'auto' }}>
        <table className={f.readout} style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'right' }}>
          <caption style={{ textAlign: 'left', captionSide: 'top' }}>{t.caption}</caption>
          <thead><tr><th scope="col" style={{ textAlign: 'left' }}>ε</th><th scope="col">{t.meanCol}</th><th scope="col">{t.shareCol}</th></tr></thead>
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
