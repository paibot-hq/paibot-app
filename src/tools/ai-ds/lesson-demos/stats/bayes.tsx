import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import {
  CLASSES, CLASS_LABELS, EPIDEMIC, MAX_ROUNDS, PEOPLE, RARE, START_WORDS, WORDS, WORD_LABELS, counts, isWhole, naiveBayes, posterior,
  rounded, showCount, type Setting,
} from './bayes-math';

// stats/bayes's demos. population-grid (step 0): 1000 people as dots (the sick first, red), the positives framed;
// P(sick | positive) is the red share of the framed. ":retest" (step 4) tests the positives again: the others fade, and the
// posterior becomes the next prior. naive-words (step 5): a spam filter's prior × word likelihoods, with and without
// Laplace smoothing.

const T = {
  ja: {
    titleBasic: '有病率と検査の性能を変えて、陽性の人の中の病気の人を数える',
    titleRetest: '「もう一度検査」を押して、事後確率が更新される様子を見る',
    rare: 'まれな病気（2%）', epidemic: '流行期（20%）',
    aria: (prev: number, round: number) => `1000 人の点。病気の人 ${prev} 人が赤、${round === 1 ? '' : `${round}回とも`}陽性の人を四角で囲む`,
    legend: (round: number) => `赤：病気の人　灰：健康な人　四角の枠：${round === 1 ? '' : `${round}回とも`}陽性${round > 1 ? '　薄い点：前の検査で陰性だった人' : ''}`,
    noPositive: '陽性の人がいないので計算できません',
    first: (pos: string, sick: string) => `陽性 ${pos} 人のうち病気 ${sick} 人`,
    later: (round: number, sick: string, healthy: string) => `${round}回とも陽性：病気 ${sick} 人・健康 ${healthy} 人`,
    p: (round: number) => `P(病気 | ${round === 1 ? '' : `${round}回とも`}陽性)`,
    byFormula: '（式で計算）', posterior: '事後確率', nth: (i: number) => `${i}回目`,
    rounding: '人数が整数にならないので、図の点は四捨五入しています。% は人数の比ではなく式で計算しています。',
    noFalse: '偽陽性率が 0% なので、偽陽性は起きません。',
    again: 'もう一度検査', restart: '最初から', maxRounds: (n: number) => `検査は ${n} 回までです`,
    prev: '有病率', fpr: '偽陽性率', sensMore: '感度を変える', sens: '感度',
    sensNote: '感度 = P(陽性 | 病気)、偽陽性率 = 1 − 特異度 = P(陽性 | 健康)',
    wordsTitle: '単語をメールに入れたり外したりして、スパムの判定を見る', wordsGroup: 'メールに入れる単語',
    mail: 'メール：', noWords: '（単語なし）', sep: '・', noSmooth: 'スムージングなし', smooth: 'ラプラススムージング',
    caption: '学習データの語の回数（語彙数 4）', total: '合計',
    likeRule: (smooth: boolean) => `P(語 | クラス) = ${smooth ? '(回数 + 1) ÷ (合計 + 4)' : '回数 ÷ 合計'}`,
    prior: (p: number) => `（事前確率 ${p}）`, predicted: '　◀ 予測', score: 'スコア', post: (p: string) => `事後 ${p}`,
    bothZero: 'どちらのスコアも 0 なので比べられません。',
    zero: (name: string) => `${name}の学習データに一度も出ない語なので、${name}のスコアが 0 になりました。`,
    none: '語を1つも入れていないので、事後確率は事前確率のままです。',
    predict: (name: string, p: string) => `予測：${name}（事後確率 ${p}）`,
  },
  en: {
    titleBasic: 'Change the prevalence and the test, and count the sick among the positives',
    titleRetest: 'Press "Test again" and watch the posterior probability update',
    rare: 'Rare disease (2%)', epidemic: 'Flu season (20%)',
    aria: (prev: number, round: number) => `1000 people as dots. The ${prev} sick people are red; the people who tested positive${round === 1 ? '' : ` in all ${round} tests`} are framed`,
    legend: (round: number) => `Red: sick · Gray: healthy · Square frame: positive${round === 1 ? '' : ` in all ${round} tests`}${round > 1 ? ' · Faded dots: negative on an earlier test' : ''}`,
    noPositive: "Nobody tested positive, so it can't be computed",
    first: (pos: string, sick: string) => `Of ${pos} positives, ${sick} are sick`,
    later: (round: number, sick: string, healthy: string) => `Positive in all ${round} tests: ${sick} sick, ${healthy} healthy`,
    p: (round: number) => `P(sick | positive${round === 1 ? '' : ` in all ${round} tests`})`,
    byFormula: ' (by the formula)', posterior: 'Posterior', nth: (i: number) => `Test ${i}`,
    rounding: "The counts aren't whole numbers, so the dots in the figure are rounded. The % is computed by the formula, not from the counts.",
    noFalse: 'The false positive rate is 0%, so there are no false positives.',
    again: 'Test again', restart: 'Start over', maxRounds: (n: number) => `Up to ${n} tests`,
    prev: 'Prevalence', fpr: 'False positive rate', sensMore: 'Change the sensitivity', sens: 'Sensitivity',
    sensNote: 'Sensitivity = P(positive | sick), false positive rate = 1 − specificity = P(positive | healthy)',
    wordsTitle: 'Add words to the email or take them out, and see the spam verdict', wordsGroup: 'Words in the email',
    mail: 'Email: ', noWords: '(no words)', sep: ', ', noSmooth: 'No smoothing', smooth: 'Laplace smoothing',
    caption: 'Word counts in the training data (vocabulary size 4)', total: 'Total',
    likeRule: (smooth: boolean) => `P(word | class) = ${smooth ? '(count + 1) ÷ (total + 4)' : 'count ÷ total'}`,
    prior: (p: number) => ` (prior probability ${p})`, predicted: ' ◀ Prediction', score: 'Score', post: (p: string) => `Posterior ${p}`,
    bothZero: "Both scores are 0, so they can't be compared.",
    zero: (name: string) => `A word never appears in the ${name} training data, so the ${name} score became 0.`,
    none: 'No words are in the email, so the posterior probabilities stay at the priors.',
    predict: (name: string, p: string) => `Prediction: ${name} (posterior probability ${p})`,
  },
  zh: {
    titleBasic: '调整患病率和检查的性能，数一数阳性者中的患病者',
    titleRetest: '点击“再检查一次”，看后验概率如何更新',
    rare: '罕见疾病（2%）', epidemic: '流行期（20%）',
    aria: (prev: number, round: number) => `1000 人的点。患病的 ${prev} 人为红色，${round === 1 ? '' : `${round} 次都`}阳性的人用方框框起`,
    legend: (round: number) => `红：患病的人　灰：健康的人　方框：${round === 1 ? '' : `${round} 次都`}阳性${round > 1 ? '　浅色点：之前检查为阴性的人' : ''}`,
    noPositive: '没有阳性的人，无法计算',
    first: (pos: string, sick: string) => `阳性 ${pos} 人中患病 ${sick} 人`,
    later: (round: number, sick: string, healthy: string) => `${round} 次都阳性：患病 ${sick} 人、健康 ${healthy} 人`,
    p: (round: number) => `P(患病 | ${round === 1 ? '' : `${round} 次都`}阳性)`,
    byFormula: '（用公式计算）', posterior: '后验概率', nth: (i: number) => `第 ${i} 次`,
    rounding: '人数不是整数，所以图中的点做了四舍五入。% 不是用人数之比，而是用公式计算的。',
    noFalse: '假阳性率为 0%，所以不会出现假阳性。',
    again: '再检查一次', restart: '从头开始', maxRounds: (n: number) => `最多检查 ${n} 次`,
    prev: '患病率', fpr: '假阳性率', sensMore: '调整灵敏度', sens: '灵敏度',
    sensNote: '灵敏度 = P(阳性 | 患病)，假阳性率 = 1 − 特异度 = P(阳性 | 健康)',
    wordsTitle: '把词放进邮件或拿出来，看垃圾邮件的判定', wordsGroup: '邮件中的词',
    mail: '邮件：', noWords: '（没有词）', sep: '、', noSmooth: '不做平滑', smooth: '拉普拉斯平滑',
    caption: '训练数据中各词的次数（词汇量 4）', total: '合计',
    likeRule: (smooth: boolean) => `P(词 | 类别) = ${smooth ? '(次数 + 1) ÷ (合计 + 4)' : '次数 ÷ 合计'}`,
    prior: (p: number) => `（先验概率 ${p}）`, predicted: '　◀ 预测', score: '得分', post: (p: string) => `后验 ${p}`,
    bothZero: '两个得分都是 0，无法比较。',
    zero: (name: string) => `有一个词在${name}的训练数据中一次也没有出现，所以${name}的得分变成了 0。`,
    none: '邮件中一个词也没有，所以后验概率仍等于先验概率。',
    predict: (name: string, p: string) => `预测：${name}（后验概率 ${p}）`,
  },
} satisfies Record<Lang, Record<string, unknown>>;

const COLS = 40, ROWS = 25;
const pct1 = (p: number) => `${fmt(p * 100, 1)}%`;

function Bar({ value, label }: { value: number; label: string }) {
  return <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', margin: '.2rem 0' }}>
    <span style={{ flex: '0 0 auto', fontSize: '.85rem', color: 'var(--muted)', minWidth: '4.5em' }}>{label}</span>
    <div style={{ flex: '1 1 auto', height: 14, border: '1px solid var(--line)', borderRadius: 4, overflow: 'hidden' }}>
      <div style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, height: '100%', background: 'var(--accent)' }} />
    </div>
  </div>;
}

function PopulationGrid({ variant }: { variant: 'basic' | 'retest' }) {
  const lang = useLang(), t = T[lang];
  const [s, setS] = useState<Setting>(RARE);
  const [round, setRound] = useState(1); // tests taken by the people still in view
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const cell = Math.max(6, Math.min(12, Math.floor(Math.max(240, width) / COLS)));
  const w = cell * COLS, h = cell * ROWS;
  const change = (next: Partial<Setting>) => { setS({ ...s, ...next }); setRound(1); };

  // Who is positive after `k` tests: the first rounded(count) of the sick and of the healthy.
  const grid = (k: number) => { const c = counts(s, k); return { sick: rounded(c.sick), healthy: rounded(c.healthy) }; };
  const now = grid(round), before = grid(round - 1);
  const dot = (i: number) => { const x = (i % COLS + 0.5) * cell, y = (Math.floor(i / COLS) + 0.5) * cell, r = cell * 0.3; return `M${x - r},${y}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0`; };
  const paths = { sick: '', healthy: '', sickFaded: '', healthyFaded: '', frame: '' };
  for (let i = 0; i < PEOPLE; i++) {
    const sick = i < s.prev, j = sick ? i : i - s.prev;
    const active = sick ? j < before.sick : j < before.healthy;
    const positive = active && (sick ? j < now.sick : j < now.healthy);
    if (sick) paths[active ? 'sick' : 'sickFaded'] += dot(i); else paths[active ? 'healthy' : 'healthyFaded'] += dot(i);
    if (positive) { const x = (i % COLS) * cell, y = Math.floor(i / COLS) * cell; paths.frame += `M${x + 0.6},${y + 0.6}h${cell - 1.2}v${cell - 1.2}h${-(cell - 1.2)}Z`; }
  }

  const c = counts(s, round), post = posterior(s, round);
  const exact = isWhole(c.sick) && isWhole(c.positive);
  const history = Array.from({ length: round }, (_, i) => posterior(s, i + 1));

  return (
    <DemoCard title={variant === 'basic' ? t.titleBasic : t.titleRetest}>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={s.prev === RARE.prev && s.sens === RARE.sens && s.fpr === RARE.fpr} onClick={() => change(RARE)}>{t.rare}</button>
        <button type="button" className={f.button} aria-pressed={s.prev === EPIDEMIC.prev && s.sens === EPIDEMIC.sens && s.fpr === EPIDEMIC.fpr} onClick={() => change(EPIDEMIC)}>{t.epidemic}</button>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={t.aria(s.prev, round)}>
          <path d={paths.healthyFaded} className={f.fMuted} fillOpacity={0.15} />
          <path d={paths.sickFaded} style={{ fill: 'var(--error)', fillOpacity: 0.18 }} />
          <path d={paths.healthy} className={f.fMuted} fillOpacity={0.55} />
          <path d={paths.sick} style={{ fill: 'var(--error)' }} />
          <path d={paths.frame} className={f.sText} strokeWidth={1.1} />
        </svg>
      </div>
      <p className={f.readout}>{t.legend(round)}</p>
      <div className={f.readout} aria-live="polite">
        {post === null ? <span className={f.warnLine}>{t.noPositive}</span> : <>
          <span className={f.big}>
            {round === 1 ? t.first(showCount(c.positive, lang), showCount(c.sick, lang))
              : t.later(round, showCount(c.sick, lang), showCount(c.healthy, lang))}
            {' → '}{t.p(round)} ≈ {pct1(post)}{!exact && t.byFormula}
          </span>
          <Bar value={post} label={t.posterior} />
          {round > 1 && <span className={f.line}>{history.map((p, i) => `${t.nth(i + 1)} ${p === null ? '—' : pct1(p)}`).join(' → ')}</span>}
          {!exact && <span className={f.line}>{t.rounding}</span>}
        </>}
        {s.fpr === 0 && <span className={f.line}>{t.noFalse}</span>}
      </div>
      {variant === 'retest' && <div className={f.row}>
        <button type="button" className={f.button} disabled={round >= MAX_ROUNDS || post === null} onClick={() => setRound(round + 1)}>{t.again}</button>
        <button type="button" className={f.button} disabled={round === 1} onClick={() => setRound(1)}>{t.restart}</button>
        {round >= MAX_ROUNDS && <span className={f.readout} style={{ alignSelf: 'center' }}>{t.maxRounds(MAX_ROUNDS)}</span>}
      </div>}
      <DemoStepper label={t.prev} valueText={`${fmt(s.prev / 10, 1)}%`} min={0.5} max={50} step={0.5} value={s.prev / 10}
        onChange={v => change({ prev: Math.round(v * 10) })} />
      <DemoStepper label={t.fpr} valueText={`${s.fpr}%`} min={0} max={20} step={1} value={s.fpr} onChange={v => change({ fpr: Math.round(v) })} />
      <details className={f.more}>
        <summary>{t.sensMore}</summary>
        <DemoStepper label={t.sens} valueText={`${s.sens}%`} min={50} max={100} step={1} value={s.sens} onChange={v => change({ sens: Math.round(v) })} />
        <p className={f.readout}>{t.sensNote}</p>
      </details>
    </DemoCard>
  );
}

const sig = (x: number) => (x === 0 ? '0' : Number((x * (1 + 1e-12)).toPrecision(3)).toString()); // 0.05625 → 0.0563

function NaiveWords() {
  const lang = useLang(), t = T[lang], words = WORD_LABELS[lang], names = CLASS_LABELS[lang];
  const [inMail, setInMail] = useState<boolean[]>(START_WORDS);
  const [smooth, setSmooth] = useState(false);
  const result = naiveBayes(inMail, smooth);
  const none = !inMail.some(Boolean);
  const valid = result.every(r => r.posterior !== null);
  const best = valid ? (result[0].score >= result[1].score ? 0 : 1) : -1;
  const cell = { padding: '.2rem .3rem', textAlign: 'center' as const, borderTop: '1px solid var(--line)' };

  return (
    <DemoCard title={t.wordsTitle}>
      <div className={f.row} role="group" aria-label={t.wordsGroup}>
        {WORDS.map((word, i) => <button key={word} type="button" className={f.button} aria-pressed={inMail[i]}
          onClick={() => setInMail(inMail.map((x, j) => (j === i ? !x : x)))}>{inMail[i] ? `✓ ${words[i]}` : words[i]}</button>)}
      </div>
      <p className={f.readout}>{t.mail}{none ? t.noWords : words.filter((_, i) => inMail[i]).join(t.sep)}</p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={!smooth} onClick={() => setSmooth(false)}>{t.noSmooth}</button>
        <button type="button" className={f.button} aria-pressed={smooth} onClick={() => setSmooth(true)}>{t.smooth}</button>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.85rem', fontVariantNumeric: 'tabular-nums' }}>
        <caption style={{ textAlign: 'left', fontSize: '.85rem', color: 'var(--muted)' }}>{t.caption}</caption>
        <thead><tr><th />{WORDS.map((word, i) => <th key={word} style={{ padding: '.2rem .1rem' }}>{words[i]}</th>)}<th>{t.total}</th></tr></thead>
        <tbody>{CLASSES.map((c, ci) => <tr key={c.name}>
          <th style={{ ...cell, textAlign: 'left' }}>{names[ci]}</th>
          {c.counts.map((x, i) => <td key={i} style={cell}>{x}</td>)}
          <td style={cell}>{c.counts.reduce((a, b) => a + b, 0)}</td>
        </tr>)}</tbody>
      </table>
      <p className={f.readout}>{t.likeRule(smooth)}</p>
      {result.map((r, ci) => <div key={r.name} className={f.readout} style={{ borderTop: '1px solid var(--line)', paddingTop: '.3rem' }}>
        <div><b>{names[ci]}</b>{t.prior(r.prior)}{ci === best && <b style={{ color: 'var(--accent)' }}>{t.predicted}</b>}</div>
        {r.likes.map(l => <div key={l.word}>P({words[l.i]} | {names[ci]}) = {l.num}/{l.den} = {fmt(l.p, 3)}</div>)}
        <div>{t.score} = {[String(r.prior), ...r.likes.map(l => fmt(l.p, 3))].join(' × ')} = {sig(r.score)}</div>
        {r.posterior !== null && <Bar value={r.posterior} label={t.post(fmt(r.posterior))} />}
      </div>)}
      <p className={f.status} data-tone={result.some(r => r.score === 0) ? 'warn' : undefined} aria-live="polite">
        {!valid ? t.bothZero
          : result.some(r => r.score === 0) ? t.zero(names[result.findIndex(r => r.score === 0)])
            : none ? t.none
              : t.predict(names[best], fmt(result[best].posterior!))}
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'population-grid': () => <PopulationGrid variant="basic" />,
  'population-grid:retest': () => <PopulationGrid variant="retest" />,
  'naive-words': () => <NaiveWords />,
};
