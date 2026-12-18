import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { BIAS_FIRST_ORDER, BIAS_KINDS, BIAS_KIND_LABEL, BIAS_SCENES, RUNS, TRUE_RATE, shuffled, survey, type BiasKind } from './bias-math';

// data/bias' demos. survey-sim (step 0): twenty surveys of a population whose satisfaction is 52%, drawn with the share of
// young respondents and the number of respondents chosen; the estimates (dots, on an axis fixed at 0-100%) gather more
// tightly as the surveys grow, around the thick line (their expectation), which stays put unless weighted.
// bias-sort (step 4): eight scenes, one at a time, each matched to one of the eight biases.

const TOTALS = [100, 1000, 100000] as const;

// What the demos say, in each language.
const JA = {
  total: (n: number) => n === 100000 ? '10万人' : `${n}人`,
  weighted: (b: string) => `層ごとの満足率を 0.4 と 0.6 で重み付け：偏り ${b} ポイント`,
  same: '回答者の構成が母集団と同じ：偏り 0 ポイント',
  biased: (b: string) => `偏り：${b} ポイント（件数を増やしても変わりません）`,
  simTitle: '回答者の構成と件数を変えて、調査を20回くり返す',
  lines: (truth: string, expected: string) => <>点線：真の満足率 <b>{truth}%</b>　太線：推定の期待値 <b>{expected}%</b></>,
  dots: (runs: number, lo: string, hi: string) => `点：${runs}回の推定（幅 ${lo}〜${hi}%）`,
  fig: '20回の調査の満足率の推定値を0から100%の軸に並べた図',
  respondents: (y: string, o: string) => <>回答者：若年層 <b>{y}人</b>（満足率 70%）、高年層 <b>{o}人</b>（満足率 40%）</>,
  expectation: '期待値',
  plus: '＋',
  weightedFormula: '（重み付けすると 0.4 × 0.7 ＋ 0.6 × 0.4 = 0.52）',
  oneLayer: '一方の層の回答がないので重み付けできない',
  small: (young: boolean, n: number) => `この層は回答者が少なく、重み付け後のばらつきが大きい（${young ? '若年層' : '高年層'} ${n}人）`,
  repeat: '調査を20回くり返す',
  totalGroup: '回答者の数',
  shareNote: '回答者に占める若年層の割合（母集団では 40%）',
  shareLabel: '若年層の割合',
  weight: '母集団の割合（0.4 と 0.6）で重み付け',
  sortTitle: '場面を、8種類の偏りに仕分ける',
  score: (n: number, k: number) => `${n}問中 ${k}問正解（1回目の答えで数えています）`,
  again: 'もう一度',
  retry: '（間違えた場面をもう一度）',
  kinds: '偏りの種類',
  right: '○ 正解',
  wrong: (answer: string) => `× 違います。正解は「${answer}」`,
  comesBack: 'この場面は最後にもう一度出ます。',
  result: '結果を見る',
  next: '次へ',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    total: (n: number) => `${n.toLocaleString('en-US')} people`,
    weighted: (b: string) => `Each group's satisfaction rate weighted by 0.4 and 0.6: bias ${b} points`,
    same: 'The respondents have the same makeup as the population: bias 0 points',
    biased: (b: string) => `Bias: ${b} points (adding responses doesn't change it)`,
    simTitle: 'Change the makeup and number of respondents, and repeat the survey 20 times',
    lines: (truth: string, expected: string) => <>Dotted line: true satisfaction rate <b>{truth}%</b>   Thick line: expected value of the estimate <b>{expected}%</b></>,
    dots: (runs: number, lo: string, hi: string) => `Dots: ${runs} estimates (range ${lo}–${hi}%)`,
    fig: 'The satisfaction-rate estimates of 20 surveys on an axis from 0 to 100%',
    respondents: (y: string, o: string) => <>Respondents: young <b>{y}</b> (70% satisfied), older <b>{o}</b> (40% satisfied)</>,
    expectation: 'Expected value',
    plus: '+',
    weightedFormula: ' (weighted: 0.4 × 0.7 + 0.6 × 0.4 = 0.52)',
    oneLayer: 'One group has no responses, so you can\'t weight',
    small: (young: boolean, n: number) => `This group has few respondents, so the estimates vary a lot after weighting (${young ? 'young' : 'older'}: ${n})`,
    repeat: 'Repeat the survey 20 times',
    totalGroup: 'Number of respondents',
    shareNote: 'Share of young people among respondents (40% in the population)',
    shareLabel: 'Young share',
    weight: 'Weight by the population shares (0.4 and 0.6)',
    sortTitle: 'Sort the scenes into the 8 kinds of bias',
    score: (n: number, k: number) => `${k} of ${n} correct (counting first answers)`,
    again: 'Try again',
    retry: ' (a scene you missed, once more)',
    kinds: 'Kinds of bias',
    right: '○ Correct',
    wrong: (answer: string) => `× Not quite. The answer is "${answer}"`,
    comesBack: ' This scene comes back once more at the end.',
    result: 'See the result',
    next: 'Next',
  },
  zh: {
    total: (n: number) => n === 100000 ? '10 万人' : `${n} 人`,
    weighted: (b: string) => `把各层的满意率用 0.4 和 0.6 加权：偏差 ${b} 个百分点`,
    same: '回答者的构成与总体相同：偏差 0 个百分点',
    biased: (b: string) => `偏差：${b} 个百分点（增加件数也不会改变）`,
    simTitle: '改变回答者的构成和件数，把调查重复 20 次',
    lines: (truth: string, expected: string) => <>虚线：真实的满意率 <b>{truth}%</b>　粗线：估计的期望值 <b>{expected}%</b></>,
    dots: (runs: number, lo: string, hi: string) => `点：${runs} 次的估计（范围 ${lo}〜${hi}%）`,
    fig: '把 20 次调查的满意率估计值排在 0 到 100% 的轴上的图',
    respondents: (y: string, o: string) => <>回答者：年轻层 <b>{y} 人</b>（满意率 70%），年长层 <b>{o} 人</b>（满意率 40%）</>,
    expectation: '期望值',
    plus: '＋',
    weightedFormula: '（加权后为 0.4 × 0.7 ＋ 0.6 × 0.4 = 0.52）',
    oneLayer: '其中一层没有回答，无法加权',
    small: (young: boolean, n: number) => `这一层的回答者很少，加权后的波动很大（${young ? '年轻层' : '年长层'} ${n} 人）`,
    repeat: '把调查重复 20 次',
    totalGroup: '回答者的人数',
    shareNote: '年轻层在回答者中所占的比例（总体中为 40%）',
    shareLabel: '年轻层的比例',
    weight: '按总体的比例（0.4 和 0.6）加权',
    sortTitle: '把场景分到 8 种偏差中',
    score: (n: number, k: number) => `${n} 题中答对 ${k} 题（按第 1 次的回答计算）`,
    again: '再来一次',
    retry: '（答错的场景再来一次）',
    kinds: '偏差的种类',
    right: '○ 正确',
    wrong: (answer: string) => `× 不对。正确答案是“${answer}”`,
    comesBack: '这个场景最后还会再出现一次。',
    result: '查看结果',
    next: '下一题',
  },
};
const points = (x: number) => {
  const r = Math.round(x * 10) / 10;
  const text = Math.abs(r) < 0.05 ? '0' : (Number.isInteger(r) ? String(Math.abs(r)) : Math.abs(r).toFixed(1));
  return r > 0.05 ? `+${text}` : r < -0.05 ? `−${text}` : text;
};

function SurveySim() {
  const t = T[useLang()];
  const [pct, setPct] = useState(80);
  const [total, setTotal] = useState(1000);
  const [weight, setWeight] = useState(false);
  const [seed, setSeed] = useState(1);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const s = survey(pct, total, weight, seed);
  const w = Math.max(260, width), h = 118, padX = 16;
  const X = (v: number) => padX + (v / 100) * (w - 2 * padX);
  const rowY = 52, axisY = 92;
  const lo = Math.min(...s.estimates), hi = Math.max(...s.estimates);

  const changePct = (x: number) => {
    setPct(x);
    if (x === 0 || x === 100) setWeight(false);
  };

  let status: string, tone: 'ok' | 'warn' | undefined;
  if (s.weighted) { status = t.weighted(points(s.bias)); tone = 'ok'; }
  else if (pct === 40) { status = t.same; tone = 'ok'; }
  else { status = t.biased(points(s.bias)); tone = Math.abs(s.bias) >= 0.05 ? 'warn' : 'ok'; }

  return (
    <DemoCard title={t.simTitle}>
      <div className={f.readout}>
        <div>{t.lines(fmt(100 * TRUE_RATE, 0), fmt(s.expected, 1))}</div>
        <div>{t.dots(RUNS, fmt(lo, 1), fmt(hi, 1))}</div>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.fig}>
          <line x1={padX} x2={w - padX} y1={axisY} y2={axisY} className={f.sMuted} />
          {[0, 20, 40, 60, 80, 100].map(t => <g key={t}>
            <line x1={X(t)} x2={X(t)} y1={axisY - 4} y2={axisY + 4} className={f.sMuted} />
            <text x={X(t)} y={axisY + 18} textAnchor="middle" className={f.tMuted}>{t}%</text>
          </g>)}
          <line x1={X(100 * TRUE_RATE)} x2={X(100 * TRUE_RATE)} y1={14} y2={axisY} className={`${f.sText} ${f.dash}`} strokeWidth={1.5} />
          <line x1={X(s.expected)} x2={X(s.expected)} y1={22} y2={axisY - 6} className={f.sAccent} strokeWidth={5} strokeOpacity={0.6} />
          {s.estimates.map((e, i) => <circle key={i} cx={X(e)} cy={rowY} r={6} className={f.fAccent} fillOpacity={0.35} />)}
        </svg>
      </div>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div className={f.readout}>
        <div>{t.respondents(s.nYoung.toLocaleString('ja-JP'), s.nOld.toLocaleString('ja-JP'))}</div>
        <div>{t.expectation} = {fmt(pct / 100, 2)} × 0.7 {t.plus} {fmt(1 - pct / 100, 2)} × 0.4{s.weighted ? t.weightedFormula : ''}</div>
        {!s.weightable && <div style={{ color: 'var(--error)' }}>{t.oneLayer}</div>}
        {s.weighted && s.small && <div style={{ color: 'var(--error)' }}>{t.small(s.nYoung < s.nOld, Math.min(s.nYoung, s.nOld))}</div>}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setSeed(seed + 1)}>{t.repeat}</button>
      </div>
      <div className={f.row} role="group" aria-label={t.totalGroup}>
        {TOTALS.map(n => <button key={n} type="button" className={f.button} aria-pressed={total === n} onClick={() => setTotal(n)}>{t.total(n)}</button>)}
      </div>
      <p className={f.readout}>{t.shareNote}</p>
      <DemoStepper label={t.shareLabel} valueText={`${pct}%`} min={0} max={100} step={5} value={pct} onChange={changePct} />
      <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem', minHeight: 44, fontSize: '.92rem', opacity: s.weightable ? 1 : 0.6 }}>
        <input type="checkbox" checked={s.weighted} disabled={!s.weightable} onChange={e => setWeight(e.target.checked)}
          style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} />
        {t.weight}
      </label>
    </DemoCard>
  );
}

const sceneBox: CSSProperties = { border: '1px solid var(--line)', borderRadius: 10, padding: '.6rem .7rem', background: 'var(--surface)', lineHeight: 1.6 };
const grid2: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '.4rem' };

interface Quiz { queue: number[]; pos: number; chosen: BiasKind | null; correct: number; retried: number[] }
const start = (order: number[]): Quiz => ({ queue: order, pos: 0, chosen: null, correct: 0, retried: [] });

function BiasSort() {
  const lang = useLang(), t = T[lang];
  const [q, setQ] = useState<Quiz>(() => start([...BIAS_FIRST_ORDER]));
  const done = q.pos >= q.queue.length;
  const index = q.queue[q.pos];
  const scene = done ? null : BIAS_SCENES[index];
  const second = !done && q.queue.indexOf(index) < q.pos;

  const choose = (kind: BiasKind) => {
    if (!scene || q.chosen) return;
    const right = kind === scene.answer;
    const again = !right && !second && !q.retried.includes(index);
    setQ({
      ...q, chosen: kind, correct: q.correct + (right && !second ? 1 : 0),
      queue: again ? [...q.queue, index] : q.queue, retried: again ? [...q.retried, index] : q.retried,
    });
  };
  const next = () => setQ({ ...q, pos: q.pos + 1, chosen: null });
  const restart = () => setQ(start(shuffled(BIAS_SCENES.length, Math.random)));

  if (done) return (
    <DemoCard title={t.sortTitle}>
      <p className={f.status} data-tone={q.correct === BIAS_SCENES.length ? 'ok' : undefined} aria-live="polite">
        {t.score(BIAS_SCENES.length, q.correct)}
      </p>
      <div className={f.row}><button type="button" className={f.button} onClick={restart}>{t.again}</button></div>
    </DemoCard>
  );

  const right = q.chosen === scene!.answer;
  return (
    <DemoCard title={t.sortTitle}>
      <p className={f.readout}>{Math.min(q.pos + 1, q.queue.length)} / {q.queue.length}{second ? t.retry : ''}</p>
      <div style={sceneBox}>{scene!.text[lang]}</div>
      <div style={grid2} role="group" aria-label={t.kinds}>
        {BIAS_KINDS.map(kind => <button key={kind} type="button" className={f.button} aria-pressed={q.chosen === kind}
          disabled={!!q.chosen && q.chosen !== kind && kind !== scene!.answer} onClick={() => choose(kind)}
          style={q.chosen && kind === scene!.answer ? { borderColor: 'var(--success)', color: 'var(--success)' } : undefined}>{BIAS_KIND_LABEL[kind][lang]}</button>)}
      </div>
      <div aria-live="polite">
        {q.chosen && <>
          <p className={f.status} data-tone={right ? 'ok' : 'warn'}>{right ? t.right : t.wrong(BIAS_KIND_LABEL[scene!.answer][lang])}</p>
          <p className={f.readout}>{scene!.why[lang]}{!right && !second ? t.comesBack : ''}</p>
        </>}
      </div>
      {q.chosen && <div className={f.row}><button type="button" className={f.button} onClick={next}>{q.pos + 1 >= q.queue.length ? t.result : t.next}</button></div>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'survey-sim': () => <SurveySim />,
  'bias-sort': () => <BiasSort />,
};
