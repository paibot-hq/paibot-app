import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { fixed } from '../linear-function/kit/format';
import { C, Card, f, useLoc, type T3 } from '../linear-function/kit/plane';
import { BIN, BINS, HI, LO, binOf, draw, mean, population, rng, theorySd } from './study-design-math';

// linear-models/study-design, step 2 (strata-vs-srs): a seeded school of 1200 (three grades sleeping 8, 7 and 6 hours on
// average); each press draws 60 by (a) simple random sampling and (b) proportional stratified sampling (25, 20, 15), and
// the two histograms of the sample means fill up: both centre on the population mean, (b) about half as wide. After one
// draw, the 60 + 60 chosen stay marked on the band (and (a)'s count of first-year students is given) until the next press.

const W = {
  title: { ja: '層化抽出は、推定値の散らばりが小さい', en: 'Stratified sampling gives estimates that scatter less', zh: '分层抽样的估计值分散更小' },
  band: { ja: '母集団 1200 人の睡眠時間（学年別）', en: 'Hours of sleep of all 1200 students, by grade', zh: '总体 1200 人的睡眠时间（按年级）' },
  grade: { ja: '{g}年', en: 'Year {g}', zh: '{g}年级' },
  popMean: { ja: '母集団の平均 {m} 時間', en: 'Population mean {m} h', zh: '总体平均 {m} 小时' },
  once: { ja: '1回選ぶ', en: 'Draw once', zh: '抽 1 次' },
  x100: { ja: '100回選ぶ', en: 'Draw 100 times', zh: '抽 100 次' },
  x1000: { ja: '1000回選ぶ', en: 'Draw 1000 times', zh: '抽 1000 次' },
  reset: { ja: 'リセット', en: 'Reset', zh: '重置' },
  shown: { ja: '濃い点：(a) で選ばれた 60 人（各行の上）、(b) の 60 人（各行の下）', en: 'Dark dots: the 60 chosen by (a) (top of each row) and by (b) (bottom of each row)', zh: '深色点为 (a) 选中的 60 人（各行上方）和 (b) 的 60 人（各行下方）' },
  took: { ja: 'このとき (a) が選んだ1年は {n} 人（(b) はいつも 25 人）', en: 'This time (a) took {n} first-year students ((b) always takes 25)', zh: '这次 (a) 选了一年级 {n} 人（(b) 总是 25 人）' },
  srs: { ja: '(a) 単純無作為抽出 60 人', en: '(a) Simple random sample of 60', zh: '(a) 简单随机抽样 60 人' },
  strat: { ja: '(b) 層化抽出（1年 25・2年 20・3年 15 人）', en: '(b) Stratified sample (years 1–3: 25, 20, 15)', zh: '(b) 分层抽样（一年级 25、二年级 20、三年级 15 人）' },
  stats: { ja: 'これまでの推定値の平均 {m}、標準偏差 {s}', en: 'Mean of the estimates so far {m}, standard deviation {s}', zh: '目前估计值的平均 {m}，标准差 {s}' },
  theory: { ja: '理論上の標準偏差 約 {s}', en: 'Theoretical standard deviation about {s}', zh: '理论标准差约 {s}' },
  odd: { ja: '1年が 20 人以下または 30 人以上だった回', en: 'Draws with 20 or fewer, or 30 or more, first-year students', zh: '一年级人数在 20 人以下或 30 人以上的次数' },
  count: { ja: '選んだ回数：{n}', en: 'Draws so far: {n}', zh: '已抽次数 {n}' },
  full: { ja: '10000 回に達しました', en: 'Reached 10000 draws', zh: '已达 10000 次' },
  hours: { ja: '時間', en: 'h', zh: '小时' },
  tallest: { ja: '{n} 回', en: '{n} draws', zh: '{n} 次' },
  note: {
    ja: 'どちらの方法も推定値の平均は母集団の平均に近い（偏りはない）。ちがうのは散らばりの大きさ',
    en: 'Both methods give estimates whose average is close to the population mean (no bias). What differs is how widely they scatter.',
    zh: '两种方法的估计值平均都接近总体平均（没有偏差）。不同的是分散的大小。',
  },
} satisfies Record<string, T3>;

const POP = population();
const POP_MEAN = mean(POP.map(s => s.hours));
const THEORY = theorySd(POP);
const MAX = 10000;
const GRADE_COLOR = [C.blue, C.green, C.purple];
const ZH_GRADE = ['一', '二', '三'];

interface Tally { n: number; srs: number[]; odd: number[]; strat: number[]; s: [number, number]; q: [number, number]; t: [number, number] }
const empty = (): Tally => ({ n: 0, srs: Array(BINS).fill(0), odd: Array(BINS).fill(0), strat: Array(BINS).fill(0), s: [0, 0], q: [0, 0], t: [0, 0] });

function StrataVsSrs() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const gen = useRef(rng(7));
  const [tally, setTally] = useState<Tally>(empty);
  // The last single draw, marked on the band until the next press.
  const [shown, setShown] = useState<{ srs: number[]; strat: number[]; grade1: number } | null>(null);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 520);

  const run = (times: number) => {
    const k = Math.min(times, MAX - tally.n);
    if (k <= 0) return;
    const next: Tally = { n: tally.n + k, srs: [...tally.srs], odd: [...tally.odd], strat: [...tally.strat], s: [...tally.s], q: [...tally.q], t: [...tally.t] };
    let last = null;
    for (let i = 0; i < k; i++) {
      const d = draw(POP, gen.current);
      (d.grade1 <= 20 || d.grade1 >= 30 ? next.odd : next.srs)[binOf(d.srsMean)]++;
      next.strat[binOf(d.stratMean)]++;
      next.s[0] += d.srsMean; next.q[0] += d.srsMean ** 2; next.s[1] += d.stratMean; next.q[1] += d.stratMean ** 2;
      last = d;
    }
    setTally(next);
    setShown(times === 1 && last ? { srs: last.srs, strat: last.strat, grade1: last.grade1 } : null);
  };
  const reset = () => { gen.current = rng(7); setTally(empty()); setShown(null); };

  // The band: one row per grade, a dot per student over 4.5…9.5 hours.
  const bx0 = 4.5, bx1 = 10, bl = 44, br = 8;
  const BX = (x: number) => bl + ((x - bx0) / (bx1 - bx0)) * (w - bl - br);
  const rowH = 30, bandH = 3 * rowH + 20;
  const srsSet = new Set(shown?.srs), stratSet = new Set(shown?.strat);
  // The histograms: shared x (6.6…7.8) and shared y (the tallest bar of either).
  const hl = 8, hr = 8, hh = 120;
  const HX = (x: number) => hl + ((x - LO) / (HI - LO)) * (w - hl - hr);
  const ymax = Math.max(1, ...tally.srs.map((v, i) => v + tally.odd[i]), ...tally.strat);
  const HY = (v: number) => hh - 18 - (v / ymax) * (hh - 26);
  const stat = (j: 0 | 1) => {
    const n = tally.n, m = n ? tally.s[j] / n : 0, v = n > 1 ? Math.max(0, (tally.q[j] - n * m * m) / (n - 1)) : 0;
    return t('stats').replace('{m}', n ? fixed(m, 3) : '—').replace('{s}', n > 1 ? fixed(Math.sqrt(v), 3) : '—');
  };
  const hist = (title: string, layers: [number[], string][], j: 0 | 1, theory: number) => (
    <div>
      <p className={f.readout} style={{ marginTop: 8 }}>
        <span className={f.line}><b>{title}</b></span>
        <span className={f.line}>{stat(j)}</span>
        <span className={f.line}>{t('theory').replace('{s}', fixed(theory, 2))}</span>
      </p>
      <svg width={w} height={hh} viewBox={`0 0 ${w} ${hh}`} role="img" aria-label={`${title}: ${stat(j)}`}>
        {layers.map(([bins, color], li) => bins.map((v, i) => {
          if (!v) return null;
          const below = li ? layers[0][0][i] : 0;
          return <rect key={`${li}-${i}`} x={HX(LO + i * BIN) + 0.3} y={HY(below + v)} width={Math.max(1, HX(LO + BIN) - HX(LO) - 0.6)} height={HY(below) - HY(below + v)} style={{ fill: color }} />;
        }))}
        <line x1={HX(POP_MEAN)} y1={4} x2={HX(POP_MEAN)} y2={hh - 18} style={{ stroke: C.text }} strokeWidth={1.4} strokeDasharray="3 3" />
        <line x1={hl} y1={hh - 18} x2={w - hr} y2={hh - 18} className={f.sMuted} />
        {[6.6, 6.8, 7, 7.2, 7.4, 7.6, 7.8].map(x => <text key={x} x={HX(x)} y={hh - 4} textAnchor={x === LO ? 'start' : x === HI ? 'end' : 'middle'} className={f.tMuted} style={{ fontSize: 11 }}>{x.toFixed(1)}</text>)}
        <text x={w - hr} y={hh - 22} textAnchor="end" className={f.tMuted} style={{ fontSize: 11 }}>{t('hours')}</text>
        {/* The count of the tallest bar, as the scale of the bars. */}
        {tally.n > 0 && <>
          <line x1={hl} y1={HY(ymax)} x2={w - hr} y2={HY(ymax)} className={f.sLine} strokeDasharray="2 3" />
          <text x={hl + 2} y={HY(ymax) + 12} className={f.tMuted} style={{ fontSize: 11 }}>{t('tallest').replace('{n}', String(ymax))}</text>
        </>}
      </svg>
    </div>
  );
  const full = tally.n >= MAX;
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <p className={f.readout}>{t('band')}</p>
        <svg width={w} height={bandH} viewBox={`0 0 ${w} ${bandH}`} role="img" aria-label={`${t('band')}. ${t('popMean').replace('{m}', fixed(POP_MEAN, 2))}`}>
          {[0, 1, 2].map(g => <text key={g} x={4} y={g * rowH + rowH / 2 + 4} className={f.tMuted} style={{ fontSize: 11 }}>{t('grade').replace('{g}', loc === 'zh' ? ZH_GRADE[g] : String(g + 1))}</text>)}
          {POP.map((s, i) => {
            const y = s.grade * rowH + rowH / 2;
            return <circle key={i} cx={BX(s.hours)} cy={y} r={1.5} style={{ fill: GRADE_COLOR[s.grade] }} opacity={0.35} />;
          })}
          {shown && POP.map((s, i) => {
            const y = s.grade * rowH + rowH / 2;
            return srsSet.has(i) || stratSet.has(i) ? <g key={`h${i}`}>
              {srsSet.has(i) && <circle cx={BX(s.hours)} cy={y - 8} r={2.2} style={{ fill: C.text }} />}
              {stratSet.has(i) && <circle cx={BX(s.hours)} cy={y + 8} r={2.2} style={{ fill: C.text }} />}
            </g> : null;
          })}
          <line x1={BX(POP_MEAN)} y1={0} x2={BX(POP_MEAN)} y2={3 * rowH} style={{ stroke: C.text }} strokeWidth={1.4} strokeDasharray="3 3" />
          <line x1={bl} y1={3 * rowH} x2={w - br} y2={3 * rowH} className={f.sMuted} />
          {[5, 6, 7, 8, 9].map(x => <text key={x} x={BX(x)} y={bandH - 4} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }}>{x}</text>)}
          <text x={w - br} y={bandH - 4} textAnchor="end" className={f.tMuted} style={{ fontSize: 11 }}>{t('hours')}</text>
        </svg>
        <p className={f.readout}>{t('popMean').replace('{m}', fixed(POP_MEAN, 2))}</p>
        {/* Its space is kept when nothing is marked, so that the buttons below never move. */}
        <p className={f.readout} aria-hidden={!shown} style={shown ? undefined : { visibility: 'hidden' }}>
          <span className={f.line}>{t('shown')}</span>
          <span className={f.line}>{t('took').replace('{n}', String(shown?.grade1 ?? 25))}</span>
        </p>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button type="button" className={f.button} disabled={full} onClick={() => run(1)}>{t('once')}</button>
        <button type="button" className={f.button} disabled={full} onClick={() => run(100)}>{t('x100')}</button>
        <button type="button" className={f.button} disabled={full} onClick={() => run(1000)}>{t('x1000')}</button>
        <button type="button" className={f.button} disabled={!tally.n} onClick={reset}>{t('reset')}</button>
      </div>
      <p className={f.readout} aria-live="polite">{t('count').replace('{n}', String(tally.n))}{full ? ` — ${t('full')}` : ''}</p>
      {hist(t('srs'), [[tally.srs, C.blue], [tally.odd, C.orange]], 0, THEORY.srs)}
      <p className={f.readout}><span style={{ display: 'inline-block', width: 10, height: 10, background: C.orange, marginRight: 6 }} />{t('odd')}</p>
      {hist(t('strat'), [[tally.strat, C.green]], 1, THEORY.strat)}
      <p className={f.readout}>{t('note')}</p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'strata-vs-srs': () => <StrataVsSrs />,
};
