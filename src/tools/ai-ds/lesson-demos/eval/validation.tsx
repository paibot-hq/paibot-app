import { useMemo, useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import { M_MAX, TRUE_ACC, bestOf, mean, retestScore, scoreGap, settingScores } from './validation-math';

// eval/validation's demos. test-peek (step 2): M settings whose true accuracy is all 0.80, each scored on the same n test
// cases; the best of them (red) comes out above 0.80, more so for many settings and few cases. Measuring the chosen setting
// again on new test data (green) brings it back round 0.80.

const FIRST_DRAW = 24; // a typical draw: the best of 50 on 200 cases is 0.86
const Y_LO = 0.6, Y_HI = 1;
const PRESETS: { label: Record<Lang, string>; m: number; n: number }[] = [
  { label: { ja: '1 通りだけ', en: 'Just 1', zh: '只试 1 种' }, m: 1, n: 200 },
  { label: { ja: '50 通り試す', en: 'Try 50', zh: '试 50 种' }, m: 50, n: 200 },
  { label: { ja: 'テストを増やす', en: 'More test data', zh: '增加测试数据' }, m: 50, n: 2000 },
];
const JA = {
  title: '試す設定の数を増やすと、いちばんの点数は甘くなる',
  best: (v: string) => `テストでいちばん：${v}`,
  detail: (m: number, index: number, n: number, acc: string) => `（${m === 1 ? '設定は1つだけ' : `${m} 通りのうち設定 ${index}`}、テストデータ ${n} 件。本当の正解率はどれも ${acc}）`,
  retests: (v: string, k: number) => `測り直しの平均：${v}（${k} 回）`,
  one: '選んでいないので、点数は 0.80 のまわりにばらつくだけです。',
  same: 'いちばんの点数は本当の値と同じです。',
  off: (gap: string, higher: boolean) => `いちばんの点数は本当の値より ${gap} ${higher ? '高く' : '低く'}出ています。`,
  svgAria: (m: number) => `${m} 通りの設定のテストでの正解率の点と、選ばれた設定を新しいテストデータで測り直した点の図`,
  settings: (m: number) => `設定 1〜${m}`,
  retestAxis: '測り直し',
  axisNote: '縦軸はテストでの正解率で、点線が本当の値 0.80 です。',
  dotsNote: '赤い点：テストでいちばんの設定。緑の点：その設定を新しいテストデータで測り直した点数（横線はその平均）。',
  m: '試す設定の数 M',
  n: 'テストデータの件数 n',
  retest: '新しいテストデータで測り直す',
  redraw: '乱数を引き直す',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Try more settings, and the best score gets too generous',
    best: (v: string) => `Best on the test: ${v}`,
    detail: (m: number, index: number, n: number, acc: string) => `(${m === 1 ? 'just 1 setting' : `setting ${index} of ${m}`}, ${n} test cases; every setting's true accuracy is ${acc})`,
    retests: (v: string, k: number) => `Mean of the re-measurements: ${v} (${k} ${k === 1 ? 'time' : 'times'})`,
    one: 'Nothing was chosen, so the score just scatters around 0.80.',
    same: 'The best score equals the true value.',
    off: (gap: string, higher: boolean) => `The best score comes out ${gap} ${higher ? 'higher' : 'lower'} than the true value.`,
    svgAria: (m: number) => `Test accuracy of each of the ${m} settings, and the chosen setting re-measured on new test data`,
    settings: (m: number) => `Settings 1–${m}`,
    retestAxis: 'Re-measured',
    axisNote: 'The vertical axis is the accuracy on the test; the dashed line is the true value, 0.80.',
    dotsNote: 'Red dot: the setting that was best on the test. Green dots: that setting re-measured on new test data (the line is their mean).',
    m: 'Number of settings tried, M',
    n: 'Number of test cases, n',
    retest: 'Re-measure on new test data',
    redraw: 'Draw new random numbers',
  },
  zh: {
    title: '尝试的设置越多，最好的分数就越偏高',
    best: (v: string) => `测试中最好：${v}`,
    detail: (m: number, index: number, n: number, acc: string) => `（${m === 1 ? '只有 1 种设置' : `${m} 种中的设置 ${index}`}，测试数据 ${n} 条。所有设置真正的准确率都是 ${acc}）`,
    retests: (v: string, k: number) => `重新测的平均：${v}（${k} 次）`,
    one: '没有经过挑选，所以分数只是在 0.80 附近波动。',
    same: '最好的分数与真实值相同。',
    off: (gap: string, higher: boolean) => `最好的分数比真实值${higher ? '高' : '低'}了 ${gap}。`,
    svgAria: (m: number) => `${m} 种设置在测试中的准确率，以及用新的测试数据重新测量所选设置的结果的示意图`,
    settings: (m: number) => `设置 1～${m}`,
    retestAxis: '重新测',
    axisNote: '纵轴是测试中的准确率，虚线是真实值 0.80。',
    dotsNote: '红点：测试中最好的设置。绿点：用新的测试数据重新测量该设置得到的分数（横线是它们的平均）。',
    m: '尝试的设置数 M',
    n: '测试数据的条数 n',
    retest: '用新的测试数据重新测',
    redraw: '重新抽取随机数',
  },
};

function TestPeek() {
  const lang = useLang(), t = T[lang];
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
    <DemoCard title={t.title}>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{t.best(fmt(gap.shown, 3))}</span>
        <span className={f.line}>{t.detail(m, best.index + 1, n, fmt(TRUE_ACC))}</span>
        {rt.count > 0 && <span className={f.line}><b>{t.retests(fmt(mean(greens), 3), rt.count)}</b></span>}
      </p>
      <p className={f.status} data-tone={m === 1 ? 'ok' : gap.dir === 'higher' && gap.gap >= 0.03 ? 'warn' : undefined}>
        {m === 1 ? t.one
          : gap.dir === 'same' ? t.same
          : t.off(fmt(gap.gap, 3), gap.dir === 'higher')}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={t.svgAria(m)}>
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
          <text x={(g.l + plotR) / 2} y={h - 8} textAnchor="middle" className={f.tMuted}>{t.settings(m)}</text>
          <text x={plotR + 22} y={h - 8} textAnchor="middle" className={f.tMuted}>{t.retestAxis}</text>
        </svg>
      </div>
      <p className={f.readout}>
        <span className={f.line}>{t.axisNote}</span>
        <span className={f.line}>{t.dotsNote}</span>
      </p>
      <DemoStepper label={t.m} valueText={`${m}`} min={1} max={M_MAX} step={1} value={m}
        onChange={x => { setM(x); clear(); }} />
      <DemoStepper label={t.n} valueText={`${n}`} min={50} max={2000} step={50} value={n}
        onChange={x => { setN(x); clear(); }} />
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setRt(r => ({ ...r, count: r.count + 1 }))}>{t.retest}</button>
        <button type="button" className={f.button} onClick={() => { setDraw(d => d + 1); clear(); }}>{t.redraw}</button>
      </div>
      <div className={f.row}>
        {PRESETS.map(p => <button key={p.label.ja} type="button" className={f.button} aria-pressed={m === p.m && n === p.n}
          onClick={() => load(p.m, p.n)}>{p.label[lang]}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'test-peek': () => <TestPeek />,
};
