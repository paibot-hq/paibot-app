import { useMemo, useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { M_MAX, TRUE_ACC, bestOf, mean, retestScore, scoreGap, settingScores } from './validation-math';

// eval/validation's demos. test-peek (step 2): M settings whose true accuracy is all 0.80, each scored on the same n test
// cases; the best of them (red) comes out above 0.80, more so for many settings and few cases. Measuring the chosen setting
// again on new test data (green) brings it back round 0.80.

const FIRST_DRAW = 24; // a typical draw: the best of 50 on 200 cases is 0.86
const Y_LO = 0.6, Y_HI = 1;
const PRESETS = [
  { label: '1 通りだけ', m: 1, n: 200 },
  { label: '50 通り試す', m: 50, n: 200 },
  { label: 'テストを増やす', m: 50, n: 2000 },
];

function TestPeek() {
  const [m, setM] = useState(50);
  const [n, setN] = useState(200);
  const [draw, setDraw] = useState(FIRST_DRAW);
  // The green points: retests number from..from+count−1 (cleared by moving `from` on, so a new one is a new draw).
  const [rt, setRt] = useState({ from: 0, count: 0 });
  const clear = () => setRt(r => ({ from: r.from + r.count, count: 0 }));
  const scores = useMemo(() => settingScores(n, draw), [n, draw]);
  const best = bestOf(scores, m);
  const gap = scoreGap(best.score);
  const greens = useMemo(() => Array.from({ length: rt.count }, (_, i) => retestScore(n, draw, rt.from + i)), [n, draw, rt]);

  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(280, width), h = 230;
  const g = { l: 40, r: 70, t: 12, b: 26 };
  const plotR = w - g.r; // the settings end here; the retests' column is to the right
  const Y = (v: number) => g.t + (Y_HI - Math.min(Y_HI, Math.max(Y_LO, v))) / (Y_HI - Y_LO) * (h - g.t - g.b);
  const X = (i: number) => g.l + 8 + (m === 1 ? (plotR - g.l - 16) / 2 : i / (m - 1) * (plotR - g.l - 16));
  const greenX = (i: number) => plotR + 22 + ((i * 7) % 5 - 2) * 5;
  const r = m > 60 ? 2.6 : m > 25 ? 3.2 : 4;

  const load = (mm: number, nn: number) => { setM(mm); setN(nn); clear(); };
  const off = (v: number) => v < Y_LO || v > Y_HI;

  return (
    <DemoCard title="試す設定の数を増やすと、いちばんの点数は甘くなる">
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>テストでいちばん：{fmt(gap.shown, 3)}</span>
        <span className={f.line}>（{m === 1 ? '設定は1つだけ' : `${m} 通りのうち設定 ${best.index + 1}`}、テストデータ {n} 件。本当の正解率はどれも {fmt(TRUE_ACC)}）</span>
        {rt.count > 0 && <span className={f.line}><b>測り直しの平均：{fmt(mean(greens), 3)}（{rt.count} 回）</b></span>}
      </p>
      <p className={f.status} data-tone={m === 1 ? 'ok' : gap.dir === 'higher' && gap.gap >= 0.03 ? 'warn' : undefined}>
        {m === 1 ? '選んでいないので、点数は 0.80 のまわりにばらつくだけです。'
          : gap.dir === 'same' ? 'いちばんの点数は本当の値と同じです。'
          : `いちばんの点数は本当の値より ${fmt(gap.gap, 3)} ${gap.dir === 'higher' ? '高く' : '低く'}出ています。`}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`${m} 通りの設定のテストでの正解率の点と、選ばれた設定を新しいテストデータで測り直した点の図`}>
          {[0.6, 0.7, 0.8, 0.9, 1].map(v => <g key={v}>
            <line x1={g.l} x2={w - 4} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 6} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v.toFixed(2)}</text>
          </g>)}
          <line x1={g.l} x2={w - 4} y1={Y(TRUE_ACC)} y2={Y(TRUE_ACC)} className={`${f.sText} ${f.dash}`} strokeWidth={1.5} />
          <line x1={plotR + 4} x2={plotR + 4} y1={g.t} y2={h - g.b} className={f.sLine} />
          {scores.slice(0, m).map((v, i) => i === best.index ? null
            : <circle key={i} cx={X(i)} cy={Y(v)} r={r} className={f.fAccent} fillOpacity={off(v) ? 0.4 : 0.75} />)}
          <circle cx={X(best.index)} cy={Y(best.score)} r={5.5} style={{ fill: 'var(--error)' }} />
          {greens.map((v, i) => <circle key={i} cx={greenX(i)} cy={Y(v)} r={4} className={f.fOk} fillOpacity={0.85} />)}
          {greens.length > 0 && <line x1={plotR + 10} x2={plotR + 34} y1={Y(mean(greens))} y2={Y(mean(greens))} className={f.sOk} strokeWidth={2.5} />}
          <text x={(g.l + plotR) / 2} y={h - 8} textAnchor="middle" className={f.tMuted}>設定 1〜{m}</text>
          <text x={plotR + 22} y={h - 8} textAnchor="middle" className={f.tMuted}>測り直し</text>
        </svg>
      </div>
      <p className={f.readout}>
        <span className={f.line}>縦軸はテストでの正解率で、点線が本当の値 0.80 です。</span>
        <span className={f.line}>赤い点：テストでいちばんの設定。緑の点：その設定を新しいテストデータで測り直した点数（横線はその平均）。</span>
      </p>
      <DemoStepper label="試す設定の数 M" valueText={`${m}`} min={1} max={M_MAX} step={1} value={m}
        onChange={x => { setM(x); clear(); }} />
      <DemoStepper label="テストデータの件数 n" valueText={`${n}`} min={50} max={2000} step={50} value={n}
        onChange={x => { setN(x); clear(); }} />
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setRt(r => ({ ...r, count: r.count + 1 }))}>新しいテストデータで測り直す</button>
        <button type="button" className={f.button} onClick={() => { setDraw(d => d + 1); clear(); }}>乱数を引き直す</button>
      </div>
      <div className={f.row}>
        {PRESETS.map(p => <button key={p.label} type="button" className={f.button} aria-pressed={m === p.m && n === p.n}
          onClick={() => load(p.m, p.n)}>{p.label}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'test-peek': () => <TestPeek />,
};
