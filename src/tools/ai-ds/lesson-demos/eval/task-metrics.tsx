import { useState } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import { MAX_DETECTIONS, N_GT_MAX, N_GT_MIN, averagePrecision, tpCount } from './task-metrics-math';

// eval/task-metrics's demos. ap-ranking (step 2): one class's detections in order of confidence, each TP or FP (tap a chip
// to switch it), the precision at each rank, and the non-interpolated AP: the precisions at the TP ranks over the number of
// objects, drawn as the area under the precision-recall staircase.

const EXAMPLE = [true, false, true, true, false, false, true]; // 例題2, N_GT = 5: AP ≈ 0.598

const JA = {
  title: 'TP と FP を入れ替えて、AP の変わり方を見る',
  intro: '信頼度の高い順の判定です。チップをタップすると TP と FP が入れ替わります。',
  chipAria: (rank: number, kind: string) => `${rank}位：${kind}（タップで切り替え）`,
  chip: (rank: number, kind: string) => `${rank}位 ${kind}`,
  full: (n: number) => `正解物体は ${n} 個なので、TP はこれ以上増やせません`,
  add: '検出を追加',
  remove: '最後を削除',
  nGt: '正解物体の数',
  dec: '正解物体の数を 1 減らす',
  inc: '正解物体の数を 1 増やす',
  incButton: '＋',
  headers: ['順位', '判定', 'その順位までの適合率'],
  sum: 'TP の行の適合率の和',
  missed: (k: number) => `見逃した ${k} 個は、足す側には何も加えず、分母にだけ入ります。`,
  svgAria: (ap: string) => `再現率と適合率の階段。塗った面積が AP = ${ap}`,
  recall: '再現率（TP の数 ÷ N',
  recallEnd: '）',
  precision: '適合率',
  note: (n: number) => `TP ごとに再現率が 1/${n} 進み、そのときの適合率の高さの帯を足した面積が AP です（白抜きの点は FP の順位）。`,
  perfect: '完ぺき',
  example: '例題',
  misses: '見逃しあり',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Swap TPs and FPs and see how AP changes',
    intro: 'Detections in order of confidence, highest first. Tap a chip to switch it between TP and FP.',
    chipAria: (rank: number, kind: string) => `Rank ${rank}: ${kind} (tap to switch)`,
    chip: (rank: number, kind: string) => `#${rank} ${kind}`,
    full: (n: number) => `There ${n === 1 ? 'is 1 true object' : `are ${n} true objects`}, so you can't add any more TPs`,
    add: 'Add a detection',
    remove: 'Remove the last',
    nGt: 'Number of true objects',
    dec: 'Decrease the number of true objects by 1',
    inc: 'Increase the number of true objects by 1',
    incButton: '+',
    headers: ['Rank', 'Result', 'Precision up to that rank'],
    sum: 'sum of the precisions in the TP rows',
    missed: (k: number) => k === 1 ? 'The 1 missed object adds nothing to the sum and only enters the denominator.'
      : `The ${k} missed objects add nothing to the sum and only enter the denominator.`,
    svgAria: (ap: string) => `Recall-precision staircase. The shaded area is AP = ${ap}`,
    recall: 'Recall (number of TPs ÷ N',
    recallEnd: ')',
    precision: 'Precision',
    note: (n: number) => `Each TP moves recall on by 1/${n}; adding up the strips as high as the precision at that point gives the area, which is AP (hollow dots are the FP ranks).`,
    perfect: 'Perfect',
    example: 'Example',
    misses: 'With misses',
  },
  zh: {
    title: '交换 TP 和 FP，看看 AP 怎样变化',
    intro: '这是按置信度从高到低排列的判定。点击小块，TP 和 FP 就会互换。',
    chipAria: (rank: number, kind: string) => `第 ${rank} 名：${kind}（点击切换）`,
    chip: (rank: number, kind: string) => `第 ${rank} 名 ${kind}`,
    full: (n: number) => `正确物体只有 ${n} 个，所以 TP 不能再增加了`,
    add: '添加检测',
    remove: '删除最后一个',
    nGt: '正确物体数',
    dec: '正确物体数减 1',
    inc: '正确物体数加 1',
    incButton: '+',
    headers: ['名次', '判定', '截至该名次的精确率'],
    sum: 'TP 行的精确率之和',
    missed: (k: number) => `漏检的 ${k} 个物体不会给加和一方增加任何东西，只计入分母。`,
    svgAria: (ap: string) => `召回率与精确率的阶梯。涂色的面积是 AP = ${ap}`,
    recall: '召回率（TP 数 ÷ N',
    recallEnd: '）',
    precision: '精确率',
    note: (n: number) => `每出现一个 TP，召回率前进 1/${n}；把当时精确率高度的条带加起来，得到的面积就是 AP（空心点是 FP 的名次）。`,
    perfect: '完美',
    example: '例题',
    misses: '有漏检',
  },
};

function ApRanking() {
  const lang = useLang(), t = T[lang];
  const [flags, setFlags] = useState<boolean[]>(EXAMPLE);
  const [nGt, setNGt] = useState(5);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const tp = tpCount(flags);
  const full = tp >= nGt;
  const { rows, sum, ap } = averagePrecision(flags, nGt);
  const tpRows = rows.filter(r => r.tp);

  const toggle = (i: number) => {
    if (!flags[i] && full) return;
    setFlags(list => list.map((x, j) => j === i ? !x : x));
  };
  const load = (next: boolean[], gt: number) => { setFlags(next); setNGt(gt); };
  const isPreset = (next: boolean[], gt: number) => gt === nGt && next.length === flags.length && next.every((x, i) => x === flags[i]);

  // The precision-recall figure.
  const w = Math.min(Math.max(280, width), 420), h = Math.round(w * 0.72);
  const g = { l: 38, r: 12, t: 10, b: 36 };
  const X = (v: number) => g.l + v * (w - g.l - g.r), Y = (v: number) => g.t + (1 - v) * (h - g.t - g.b);
  let stair = `M${X(0)} ${Y(0)}`;
  tpRows.forEach((r, k) => { stair += `L${X(k / nGt)} ${Y(r.precision)}L${X((k + 1) / nGt)} ${Y(r.precision)}`; });
  stair += `L${X(tpRows.length / nGt)} ${Y(0)}Z`;

  const formula = tpRows.length === 0 ? `AP = 0 ÷ ${nGt} = 0`
    : `AP = (${tpRows.map(r => `${r.tpSoFar}/${r.rank}`).join(' + ')}) ÷ ${nGt} = ${fmt(sum, 3)} ÷ ${nGt} = ${fmt(ap, 3)}`;

  return (
    <DemoCard title={t.title}>
      <p className={f.readout}>{t.intro}</p>
      <div className={f.row}>
        {flags.map((x, i) => <button key={i} type="button" className={f.button} aria-pressed={x} disabled={!x && full}
          aria-label={t.chipAria(i + 1, x ? 'TP' : 'FP')} onClick={() => toggle(i)}
          style={x ? { borderColor: 'var(--accent)', color: 'var(--accent)', fontWeight: 700 } : undefined}>
          {t.chip(i + 1, x ? 'TP' : 'FP')}
        </button>)}
      </div>
      <p className={f.status} data-tone={full && flags.some(x => !x) ? 'warn' : undefined} aria-live="polite">
        {full && flags.some(x => !x) ? t.full(nGt) : ''}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={flags.length >= MAX_DETECTIONS} onClick={() => setFlags([...flags, false])}>{t.add}</button>
        <button type="button" className={f.button} disabled={flags.length <= 1} onClick={() => setFlags(flags.slice(0, -1))}>{t.remove}</button>
      </div>
      <div className={f.stepper} style={{ display: 'flex', gap: '.35rem' }}>
        <span style={{ flex: '1 1 auto', fontSize: '.9rem' }}>{t.nGt} N<sub>GT</sub> <output>{nGt}</output></span>
        <button type="button" className={f.button} aria-label={t.dec} disabled={nGt <= Math.max(N_GT_MIN, tp)}
          onClick={() => setNGt(Math.max(N_GT_MIN, tp, nGt - 1))}>−</button>
        <button type="button" className={f.button} aria-label={t.inc} disabled={nGt >= N_GT_MAX}
          onClick={() => setNGt(Math.min(N_GT_MAX, nGt + 1))}>{t.incButton}</button>
      </div>
      <table style={{ borderCollapse: 'collapse', fontSize: '.9rem', fontVariantNumeric: 'tabular-nums', margin: '.5rem 0' }}>
        <thead><tr>
          {t.headers.map(hd => <th key={hd} style={{ padding: '.2rem .6rem', borderBottom: '1px solid var(--line)', textAlign: 'left' }}>{hd}</th>)}
        </tr></thead>
        <tbody>
          {rows.map(r => <tr key={r.rank} style={r.tp ? { fontWeight: 700, color: 'var(--accent)' } : { color: 'var(--muted)' }}>
            <td style={{ padding: '.15rem .6rem' }}>{r.rank}</td>
            <td style={{ padding: '.15rem .6rem' }}>{r.tp ? 'TP' : 'FP'}</td>
            <td style={{ padding: '.15rem .6rem' }}>{r.tpSoFar}/{r.rank} = {fmt(r.precision, 3)}</td>
          </tr>)}
        </tbody>
      </table>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>AP = {fmt(ap, 3)}</span>
        <span className={f.line}>AP = ({t.sum}) ÷ N<sub>GT</sub></span>
        <span className={f.line}>{formula}</span>
        {tp < nGt && <span className={f.line}>{t.missed(nGt - tp)}</span>}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.svgAria(fmt(ap, 3))}>
          {[0, 0.25, 0.5, 0.75, 1].map(v => <g key={v}>
            <line x1={X(0)} x2={X(1)} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={X(0) - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {Array.from({ length: nGt + 1 }, (_, k) => <g key={k}>
            <line x1={X(k / nGt)} x2={X(k / nGt)} y1={Y(0)} y2={Y(0) + 4} className={f.sMuted} />
            {(nGt <= 5 || k % 2 === 0 || k === nGt) && <text x={X(k / nGt)} y={Y(0) + 16} textAnchor="middle" className={f.tMuted}>{k === 0 ? '0' : k === nGt ? '1' : `${k}/${nGt}`}</text>}
          </g>)}
          <path d={stair} className={f.fSoft} />
          <path d={stair} className={f.sAccent} strokeWidth={2} strokeLinejoin="round" />
          {rows.map(r => <circle key={r.rank} cx={X(r.recall)} cy={Y(r.precision)} r={r.tp ? 4.5 : 3.5}
            className={r.tp ? f.fAccent : f.sMuted} strokeWidth={1.5} />)}
          <text x={(X(0) + X(1)) / 2} y={h - 4} textAnchor="middle" className={f.tText}>{t.recall}<tspan baselineShift="sub" fontSize="9">GT</tspan>{t.recallEnd}</text>
          <text x={X(0) + 4} y={g.t + 13} className={f.tText}>{t.precision}</text>
        </svg>
      </div>
      <p className={f.readout}>{t.note(nGt)}</p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={isPreset(Array(nGt).fill(true), nGt)}
          onClick={() => load(Array(nGt).fill(true), nGt)}>{t.perfect}</button>
        <button type="button" className={f.button} aria-pressed={isPreset(EXAMPLE, 5)} onClick={() => load(EXAMPLE, 5)}>{t.example}</button>
        <button type="button" className={f.button} aria-pressed={isPreset([true, true], 4)} onClick={() => load([true, true], 4)}>{t.misses}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'ap-ranking': () => <ApRanking />,
};
