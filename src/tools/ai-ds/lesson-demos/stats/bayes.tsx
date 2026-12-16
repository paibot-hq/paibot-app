import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  CLASSES, EPIDEMIC, MAX_ROUNDS, PEOPLE, RARE, START_WORDS, WORDS, counts, isWhole, naiveBayes, posterior, rounded, showCount,
  type Setting,
} from './bayes-math';

// stats/bayes's demos. population-grid (step 0): 1000 people as dots (the sick first, red), the positives framed;
// P(sick | positive) is the red share of the framed. ":retest" (step 4) tests the positives again: the others fade, and the
// posterior becomes the next prior. naive-words (step 5): a spam filter's prior × word likelihoods, with and without
// Laplace smoothing.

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
  const times = round === 1 ? '' : `${round}回とも`;

  return (
    <DemoCard title={variant === 'basic' ? '有病率と検査の性能を変えて、陽性の人の中の病気の人を数える' : '「もう一度検査」を押して、事後確率が更新される様子を見る'}>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={s.prev === RARE.prev && s.sens === RARE.sens && s.fpr === RARE.fpr} onClick={() => change(RARE)}>まれな病気（2%）</button>
        <button type="button" className={f.button} aria-pressed={s.prev === EPIDEMIC.prev && s.sens === EPIDEMIC.sens && s.fpr === EPIDEMIC.fpr} onClick={() => change(EPIDEMIC)}>流行期（20%）</button>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`1000 人の点。病気の人 ${s.prev} 人が赤、${times}陽性の人を四角で囲む`}>
          <path d={paths.healthyFaded} className={f.fMuted} fillOpacity={0.15} />
          <path d={paths.sickFaded} style={{ fill: 'var(--error)', fillOpacity: 0.18 }} />
          <path d={paths.healthy} className={f.fMuted} fillOpacity={0.55} />
          <path d={paths.sick} style={{ fill: 'var(--error)' }} />
          <path d={paths.frame} className={f.sText} strokeWidth={1.1} />
        </svg>
      </div>
      <p className={f.readout}>赤：病気の人　灰：健康な人　四角の枠：{times}陽性{round > 1 && '　薄い点：前の検査で陰性だった人'}</p>
      <div className={f.readout} aria-live="polite">
        {post === null ? <span className={f.warnLine}>陽性の人がいないので計算できません</span> : <>
          <span className={f.big}>
            {round === 1 ? `陽性 ${showCount(c.positive)} 人のうち病気 ${showCount(c.sick)} 人`
              : `${round}回とも陽性：病気 ${showCount(c.sick)} 人・健康 ${showCount(c.healthy)} 人`}
            {' → '}P(病気 | {times}陽性) ≈ {pct1(post)}{!exact && '（式で計算）'}
          </span>
          <Bar value={post} label="事後確率" />
          {round > 1 && <span className={f.line}>{history.map((p, i) => `${i + 1}回目 ${p === null ? '—' : pct1(p)}`).join(' → ')}</span>}
          {!exact && <span className={f.line}>人数が整数にならないので、図の点は四捨五入しています。% は人数の比ではなく式で計算しています。</span>}
        </>}
        {s.fpr === 0 && <span className={f.line}>偽陽性率が 0% なので、偽陽性は起きません。</span>}
      </div>
      {variant === 'retest' && <div className={f.row}>
        <button type="button" className={f.button} disabled={round >= MAX_ROUNDS || post === null} onClick={() => setRound(round + 1)}>もう一度検査</button>
        <button type="button" className={f.button} disabled={round === 1} onClick={() => setRound(1)}>最初から</button>
        {round >= MAX_ROUNDS && <span className={f.readout} style={{ alignSelf: 'center' }}>検査は {MAX_ROUNDS} 回までです</span>}
      </div>}
      <DemoStepper label="有病率" valueText={`${fmt(s.prev / 10, 1)}%`} min={0.5} max={50} step={0.5} value={s.prev / 10}
        onChange={v => change({ prev: Math.round(v * 10) })} />
      <DemoStepper label="偽陽性率" valueText={`${s.fpr}%`} min={0} max={20} step={1} value={s.fpr} onChange={v => change({ fpr: Math.round(v) })} />
      <details className={f.more}>
        <summary>感度を変える</summary>
        <DemoStepper label="感度" valueText={`${s.sens}%`} min={50} max={100} step={1} value={s.sens} onChange={v => change({ sens: Math.round(v) })} />
        <p className={f.readout}>感度 = P(陽性 | 病気)、偽陽性率 = 1 − 特異度 = P(陽性 | 健康)</p>
      </details>
    </DemoCard>
  );
}

const sig = (x: number) => (x === 0 ? '0' : Number((x * (1 + 1e-12)).toPrecision(3)).toString()); // 0.05625 → 0.0563

function NaiveWords() {
  const [inMail, setInMail] = useState<boolean[]>(START_WORDS);
  const [smooth, setSmooth] = useState(false);
  const result = naiveBayes(inMail, smooth);
  const none = !inMail.some(Boolean);
  const valid = result.every(r => r.posterior !== null);
  const best = valid ? (result[0].score >= result[1].score ? 0 : 1) : -1;
  const cell = { padding: '.2rem .3rem', textAlign: 'center' as const, borderTop: '1px solid var(--line)' };

  return (
    <DemoCard title="単語をメールに入れたり外したりして、スパムの判定を見る">
      <div className={f.row} role="group" aria-label="メールに入れる単語">
        {WORDS.map((word, i) => <button key={word} type="button" className={f.button} aria-pressed={inMail[i]}
          onClick={() => setInMail(inMail.map((x, j) => (j === i ? !x : x)))}>{inMail[i] ? `✓ ${word}` : word}</button>)}
      </div>
      <p className={f.readout}>メール：{none ? '（単語なし）' : WORDS.filter((_, i) => inMail[i]).join('・')}</p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={!smooth} onClick={() => setSmooth(false)}>スムージングなし</button>
        <button type="button" className={f.button} aria-pressed={smooth} onClick={() => setSmooth(true)}>ラプラススムージング</button>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.85rem', fontVariantNumeric: 'tabular-nums' }}>
        <caption style={{ textAlign: 'left', fontSize: '.85rem', color: 'var(--muted)' }}>学習データの語の回数（語彙数 4）</caption>
        <thead><tr><th />{WORDS.map(word => <th key={word} style={{ padding: '.2rem .1rem' }}>{word}</th>)}<th>合計</th></tr></thead>
        <tbody>{CLASSES.map(c => <tr key={c.name}>
          <th style={{ ...cell, textAlign: 'left' }}>{c.name}</th>
          {c.counts.map((x, i) => <td key={i} style={cell}>{x}</td>)}
          <td style={cell}>{c.counts.reduce((a, b) => a + b, 0)}</td>
        </tr>)}</tbody>
      </table>
      <p className={f.readout}>P(語 | クラス) = {smooth ? '(回数 + 1) ÷ (合計 + 4)' : '回数 ÷ 合計'}</p>
      {result.map((r, ci) => <div key={r.name} className={f.readout} style={{ borderTop: '1px solid var(--line)', paddingTop: '.3rem' }}>
        <div><b>{r.name}</b>（事前確率 {r.prior}）{ci === best && <b style={{ color: 'var(--accent)' }}>　◀ 予測</b>}</div>
        {r.likes.map(l => <div key={l.word}>P({l.word} | {r.name}) = {l.num}/{l.den} = {fmt(l.p, 3)}</div>)}
        <div>スコア = {[String(r.prior), ...r.likes.map(l => fmt(l.p, 3))].join(' × ')} = {sig(r.score)}</div>
        {r.posterior !== null && <Bar value={r.posterior} label={`事後 ${fmt(r.posterior)}`} />}
      </div>)}
      <p className={f.status} data-tone={result.some(r => r.score === 0) ? 'warn' : undefined} aria-live="polite">
        {!valid ? 'どちらのスコアも 0 なので比べられません。'
          : result.find(r => r.score === 0) ? `${result.find(r => r.score === 0)!.name}の学習データに一度も出ない語なので、${result.find(r => r.score === 0)!.name}のスコアが 0 になりました。`
            : none ? '語を1つも入れていないので、事後確率は事前確率のままです。'
              : `予測：${result[best].name}（事後確率 ${fmt(result[best].posterior!)}）`}
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'population-grid': () => <PopulationGrid variant="basic" />,
  'population-grid:retest': () => <PopulationGrid variant="retest" />,
  'naive-words': () => <NaiveWords />,
};
