import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { BIAS_FIRST_ORDER, BIAS_KINDS, BIAS_SCENES, RUNS, TRUE_RATE, shuffled, survey, type BiasKind } from './bias-math';

// data/bias' demos. survey-sim (step 0): twenty surveys of a population whose satisfaction is 52%, drawn with the share of
// young respondents and the number of respondents chosen; the estimates (dots, on an axis fixed at 0-100%) gather more
// tightly as the surveys grow, around the thick line (their expectation), which stays put unless weighted.
// bias-sort (step 4): eight scenes, one at a time, each matched to one of the eight biases.

const TOTALS = [[100, '100人'], [1000, '1000人'], [100000, '10万人']] as const;
const points = (x: number) => {
  const r = Math.round(x * 10) / 10;
  const text = Math.abs(r) < 0.05 ? '0' : (Number.isInteger(r) ? String(Math.abs(r)) : Math.abs(r).toFixed(1));
  return r > 0.05 ? `+${text}` : r < -0.05 ? `−${text}` : text;
};

function SurveySim() {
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
  if (s.weighted) { status = `層ごとの満足率を 0.4 と 0.6 で重み付け：偏り ${points(s.bias)} ポイント`; tone = 'ok'; }
  else if (pct === 40) { status = '回答者の構成が母集団と同じ：偏り 0 ポイント'; tone = 'ok'; }
  else { status = `偏り：${points(s.bias)} ポイント（件数を増やしても変わりません）`; tone = Math.abs(s.bias) >= 0.05 ? 'warn' : 'ok'; }

  return (
    <DemoCard title="回答者の構成と件数を変えて、調査を20回くり返す">
      <div className={f.readout}>
        <div>点線：真の満足率 <b>{fmt(100 * TRUE_RATE, 0)}%</b>　太線：推定の期待値 <b>{fmt(s.expected, 1)}%</b></div>
        <div>点：{RUNS}回の推定（幅 {fmt(lo, 1)}〜{fmt(hi, 1)}%）</div>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="20回の調査の満足率の推定値を0から100%の軸に並べた図">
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
        <div>回答者：若年層 <b>{s.nYoung.toLocaleString('ja-JP')}人</b>（満足率 70%）、高年層 <b>{s.nOld.toLocaleString('ja-JP')}人</b>（満足率 40%）</div>
        <div>期待値 = {fmt(pct / 100, 2)} × 0.7 ＋ {fmt(1 - pct / 100, 2)} × 0.4{s.weighted ? '（重み付けすると 0.4 × 0.7 ＋ 0.6 × 0.4 = 0.52）' : ''}</div>
        {!s.weightable && <div style={{ color: 'var(--error)' }}>一方の層の回答がないので重み付けできない</div>}
        {s.weighted && s.small && <div style={{ color: 'var(--error)' }}>この層は回答者が少なく、重み付け後のばらつきが大きい（{s.nYoung < s.nOld ? '若年層' : '高年層'} {Math.min(s.nYoung, s.nOld)}人）</div>}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setSeed(seed + 1)}>調査を20回くり返す</button>
      </div>
      <div className={f.row} role="group" aria-label="回答者の数">
        {TOTALS.map(([n, label]) => <button key={n} type="button" className={f.button} aria-pressed={total === n} onClick={() => setTotal(n)}>{label}</button>)}
      </div>
      <p className={f.readout}>回答者に占める若年層の割合（母集団では 40%）</p>
      <DemoStepper label="若年層の割合" valueText={`${pct}%`} min={0} max={100} step={5} value={pct} onChange={changePct} />
      <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem', minHeight: 44, fontSize: '.92rem', opacity: s.weightable ? 1 : 0.6 }}>
        <input type="checkbox" checked={s.weighted} disabled={!s.weightable} onChange={e => setWeight(e.target.checked)}
          style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} />
        母集団の割合（0.4 と 0.6）で重み付け
      </label>
    </DemoCard>
  );
}

const sceneBox: CSSProperties = { border: '1px solid var(--line)', borderRadius: 10, padding: '.6rem .7rem', background: 'var(--surface)', lineHeight: 1.6 };
const grid2: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '.4rem' };

interface Quiz { queue: number[]; pos: number; chosen: BiasKind | null; correct: number; retried: number[] }
const start = (order: number[]): Quiz => ({ queue: order, pos: 0, chosen: null, correct: 0, retried: [] });

function BiasSort() {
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
    <DemoCard title="場面を、8種類の偏りに仕分ける">
      <p className={f.status} data-tone={q.correct === BIAS_SCENES.length ? 'ok' : undefined} aria-live="polite">
        {BIAS_SCENES.length}問中 {q.correct}問正解（1回目の答えで数えています）
      </p>
      <div className={f.row}><button type="button" className={f.button} onClick={restart}>もう一度</button></div>
    </DemoCard>
  );

  const right = q.chosen === scene!.answer;
  return (
    <DemoCard title="場面を、8種類の偏りに仕分ける">
      <p className={f.readout}>{Math.min(q.pos + 1, q.queue.length)} / {q.queue.length}{second ? '（間違えた場面をもう一度）' : ''}</p>
      <div style={sceneBox}>{scene!.text}</div>
      <div style={grid2} role="group" aria-label="偏りの種類">
        {BIAS_KINDS.map(kind => <button key={kind} type="button" className={f.button} aria-pressed={q.chosen === kind}
          disabled={!!q.chosen && q.chosen !== kind && kind !== scene!.answer} onClick={() => choose(kind)}
          style={q.chosen && kind === scene!.answer ? { borderColor: 'var(--success)', color: 'var(--success)' } : undefined}>{kind}</button>)}
      </div>
      <div aria-live="polite">
        {q.chosen && <>
          <p className={f.status} data-tone={right ? 'ok' : 'warn'}>{right ? '○ 正解' : `× 違います。正解は「${scene!.answer}」`}</p>
          <p className={f.readout}>{scene!.why}{!right && !second ? 'この場面は最後にもう一度出ます。' : ''}</p>
        </>}
      </div>
      {q.chosen && <div className={f.row}><button type="button" className={f.button} onClick={next}>{q.pos + 1 >= q.queue.length ? '結果を見る' : '次へ'}</button></div>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'survey-sim': () => <SurveySim />,
  'bias-sort': () => <BiasSort />,
};
