import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { METHOD_LABEL, minmaxLeakChange, scaler, type Method } from './preprocessing-math';

// data/preprocessing's scaler demo (step 4): five training values on a number line and the same values scaled by min-max,
// standardisation or robust scaling; a new value (a red diamond marked 新) is scaled with the training values' numbers, or, with the leak box
// ticked, with numbers computed from all six.

const METHODS: readonly Method[] = ['minmax', 'standard', 'robust'];
const niceStep = (span: number) => {
  const raw = span / 5, p = 10 ** Math.floor(Math.log10(raw)), r = raw / p;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * p;
};
// The new value's mark: a diamond (not a dot like the training values), so that it does not rest on its colour alone.
const diamond = (x: number, y: number, r = 7) => `${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`;
const ticks = (lo: number, hi: number) => {
  const step = niceStep(hi - lo), out: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) out.push(Number(t.toFixed(6)));
  return out;
};

// What the demo says, in each language. `side`: 1 above, −1 below, 0 neither.
const JA = {
  inside: '新しいデータは訓練データの範囲内なので、今回は最小値・最大値は変わりません（範囲の外の値だと変わります）',
  minMoved: (a: string, b: string) => `最小値 ${a} → ${b}`,
  maxMoved: (a: string, b: string) => `最大値 ${a} → ${b}`,
  join: '、',
  moved: (what: string) => `評価用データに合わせて物差しが変わった（${what}）。新しいデータも必ず 0〜1 に収まる`,
  inRange: (x: number, z: string) => `新しいデータ ${x} → ${z}：範囲内（0〜1 に収まる）`,
  outRange: (x: number, z: string) => `新しいデータ ${x} → ${z}：訓練データの範囲の外なので、0〜1 に収まらないのは正しい`,
  std: (x: number, z: string, n: string, side: number) => `新しいデータ ${x} → ${z}：平均から標準偏差 ${n} 個分${side > 0 ? '上' : side < 0 ? '下' : ''}`,
  iqr: (x: number, z: string, n: string, side: number) => `新しいデータ ${x} → ${z}：中央値から四分位範囲 ${n} 個分${side > 0 ? '上' : side < 0 ? '下' : ''}`,
  usedLeak: '6個（訓練5個＋新しいデータ）',
  usedTrain: '訓練データ5個',
  minmax: (lo: string, hi: string) => `最小値 ${lo}、最大値 ${hi}`,
  standard: (m: string, sd: string) => `平均 ${m}、標準偏差 ${sd}`,
  robust: (med: string, iqr: string, q1: string, q3: string) => `中央値 ${med}、四分位範囲 ${iqr}（第1四分位数 ${q1}、第3四分位数 ${q3}）`,
  title: '方式を切り替えて、変換後の値と新しいデータを見る',
  methods: '変換の方式',
  fig: '元の値の数直線と、変換後の値の数直線',
  raw: '元の値',
  scaled: '変換後',
  mark: '新',
  leakInStep: '評価用データを計算に入れる手順になっている（リーク）',
  leaked: '評価用データの情報が漏れている',
  train: '訓練データ',
  sep: '：',
  newData: '新しいデータ',
  newMark: '（赤のひし形「新」）',
  usedFor: '変換に使う値',
  used: (what: string) => `（${what}）`,
  noOutlier: '外れ値なし（80）',
  outlier: '外れ値あり（400）',
  fifth: '5個目の訓練データ',
  leakBox: '新しいデータも含めて計算（リーク）',
  bigFifth: '5個目が大きいと、新しいデータ（0〜120）はほとんど訓練データの範囲に入ります。範囲の外を見るときは、5個目を 80 に戻してください。',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    inside: 'The new value is inside the training data\'s range, so this time the minimum and maximum don\'t change (a value outside the range would change them)',
    minMoved: (a: string, b: string) => `minimum ${a} → ${b}`,
    maxMoved: (a: string, b: string) => `maximum ${a} → ${b}`,
    join: ', ',
    moved: (what: string) => `The yardstick changed to fit the evaluation data (${what}). The new value always lands in 0–1`,
    inRange: (x: number, z: string) => `New value ${x} → ${z}: inside the range (lands in 0–1)`,
    outRange: (x: number, z: string) => `New value ${x} → ${z}: outside the training data's range, so it's right that it doesn't land in 0–1`,
    std: (x: number, z: string, n: string, side: number) => `New value ${x} → ${z}: ${n} standard deviations ${side > 0 ? 'above' : side < 0 ? 'below' : 'from'} the mean`,
    iqr: (x: number, z: string, n: string, side: number) => `New value ${x} → ${z}: ${n} IQRs ${side > 0 ? 'above' : side < 0 ? 'below' : 'from'} the median`,
    usedLeak: '6 values (5 training + the new value)',
    usedTrain: '5 training values',
    minmax: (lo: string, hi: string) => `minimum ${lo}, maximum ${hi}`,
    standard: (m: string, sd: string) => `mean ${m}, standard deviation ${sd}`,
    robust: (med: string, iqr: string, q1: string, q3: string) => `median ${med}, IQR ${iqr} (first quartile ${q1}, third quartile ${q3})`,
    title: 'Switch the method and see the scaled values and the new value',
    methods: 'Scaling method',
    fig: 'A number line of the original values and a number line of the scaled values',
    raw: 'Original',
    scaled: 'Scaled',
    mark: 'New',
    leakInStep: 'The procedure puts the evaluation data into the calculation (leakage)',
    leaked: 'Information from the evaluation data is leaking',
    train: 'Training data',
    sep: ': ',
    newData: 'New value',
    newMark: ' (red diamond "New")',
    usedFor: 'Values used for scaling',
    used: (what: string) => ` (${what})`,
    noOutlier: 'No outlier (80)',
    outlier: 'With outlier (400)',
    fifth: '5th training value',
    leakBox: 'Include the new value in the calculation (leakage)',
    bigFifth: 'When the 5th value is large, almost any new value (0–120) falls inside the training data\'s range. To see a value outside the range, set the 5th value back to 80.',
  },
  zh: {
    inside: '新数据在训练数据的范围内，所以这次最小值和最大值不变（范围之外的值会使它们改变）',
    minMoved: (a: string, b: string) => `最小值 ${a} → ${b}`,
    maxMoved: (a: string, b: string) => `最大值 ${a} → ${b}`,
    join: '，',
    moved: (what: string) => `尺子随评估用数据改变了（${what}）。新数据也一定会落在 0〜1 之内`,
    inRange: (x: number, z: string) => `新数据 ${x} → ${z}：在范围内（落在 0〜1 之内）`,
    outRange: (x: number, z: string) => `新数据 ${x} → ${z}：在训练数据的范围之外，所以不落在 0〜1 之内是正确的`,
    std: (x: number, z: string, n: string, side: number) => `新数据 ${x} → ${z}：${side > 0 ? '比平均数高' : side < 0 ? '比平均数低' : '与平均数相差'} ${n} 个标准差`,
    iqr: (x: number, z: string, n: string, side: number) => `新数据 ${x} → ${z}：${side > 0 ? '比中位数高' : side < 0 ? '比中位数低' : '与中位数相差'} ${n} 个四分位距`,
    usedLeak: '6 个（训练数据 5 个＋新数据）',
    usedTrain: '训练数据 5 个',
    minmax: (lo: string, hi: string) => `最小值 ${lo}，最大值 ${hi}`,
    standard: (m: string, sd: string) => `平均数 ${m}，标准差 ${sd}`,
    robust: (med: string, iqr: string, q1: string, q3: string) => `中位数 ${med}，四分位距 ${iqr}（第 1 四分位数 ${q1}，第 3 四分位数 ${q3}）`,
    title: '切换方法，查看变换后的值和新数据',
    methods: '变换方法',
    fig: '原始值的数轴和变换后的值的数轴',
    raw: '原始值',
    scaled: '变换后',
    mark: '新',
    leakInStep: '步骤中把评估用数据放进了计算（数据泄漏）',
    leaked: '评估用数据的信息泄漏了',
    train: '训练数据',
    sep: '：',
    newData: '新数据',
    newMark: '（红色菱形“新”）',
    usedFor: '变换所用的值',
    used: (what: string) => `（${what}）`,
    noOutlier: '无离群值（80）',
    outlier: '有离群值（400）',
    fifth: '第 5 个训练数据',
    leakBox: '把新数据也算进去（数据泄漏）',
    bigFifth: '第 5 个值很大时，新数据（0〜120）几乎都落在训练数据的范围内。想看范围之外的情况，请把第 5 个值改回 80。',
  },
};

function Scaler() {
  const lang = useLang(), t = T[lang];
  const [method, setMethod] = useState<Method>('minmax');
  const [x5, setX5] = useState(80);
  const [newX, setNewX] = useState(86);
  const [leak, setLeak] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const r = scaler(x5, newX, method, leak), fit = r.fit;

  const w = Math.max(260, width), h = 176, padL = 16, padR = 16;
  const topY = 52, botY = 134;
  const rawHi = Math.ceil(Math.max(120, x5) / 20) * 20;
  const RX = (x: number) => padL + (x / rawHi) * (w - padL - padR);
  const all = [...r.scaled, r.newScaled, 0, ...(method === 'minmax' ? [1] : [])];
  let lo = Math.min(...all), hi = Math.max(...all);
  const pad = Math.max(0.1, (hi - lo) * 0.08);
  lo -= pad; hi += pad;
  const SX = (x: number) => padL + ((x - lo) / (hi - lo)) * (w - padL - padR);

  let status: string, tone: 'ok' | 'warn' | undefined;
  const z = r.newScaled;
  const change = minmaxLeakChange(x5, newX);
  if (method === 'minmax') {
    if (leak && !change.changed) status = t.inside;
    else if (leak) {
      const moved = [
        change.minFrom !== change.minTo ? t.minMoved(fmt(change.minFrom, 0), fmt(change.minTo, 0)) : '',
        change.maxFrom !== change.maxTo ? t.maxMoved(fmt(change.maxFrom, 0), fmt(change.maxTo, 0)) : '',
      ].filter(Boolean).join(t.join);
      status = t.moved(moved); tone = 'warn';
    }
    else if (r.inRange) status = t.inRange(newX, fmt(z));
    else status = t.outRange(newX, fmt(z));
  } else {
    const side = Math.abs(z) < 0.005 ? 0 : z > 0 ? 1 : -1;
    status = method === 'standard' ? t.std(newX, fmt(z), fmt(Math.abs(z)), side) : t.iqr(newX, fmt(z), fmt(Math.abs(z)), side);
  }
  const used = leak ? t.usedLeak : t.usedTrain;
  const params = method === 'minmax' ? t.minmax(fmt(fit.min, 1), fmt(fit.max, 1))
    : method === 'standard' ? t.standard(fmt(fit.mean), fmt(fit.sd))
      : t.robust(fmt(fit.median), fmt(fit.iqr), fmt(fit.q1), fmt(fit.q3));

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.methods}>
        {METHODS.map(m => <button key={m} type="button" className={f.button} aria-pressed={method === m} onClick={() => setMethod(m)}>{METHOD_LABEL[m][lang]}</button>)}
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.fig}>
          <text x={padL} y={16} className={f.tText}>{t.raw}</text>
          <line x1={padL} x2={w - padR} y1={topY} y2={topY} className={f.sMuted} />
          {ticks(0, rawHi).map(t => <g key={`r${t}`}>
            <line x1={RX(t)} x2={RX(t)} y1={topY - 4} y2={topY + 4} className={f.sMuted} />
            <text x={RX(t)} y={topY + 18} textAnchor="middle" className={f.tMuted}>{t}</text>
          </g>)}
          <text x={padL} y={botY - 30} className={f.tText}>{t.scaled}</text>
          <line x1={padL} x2={w - padR} y1={botY} y2={botY} className={f.sMuted} />
          {method === 'minmax' && <rect x={SX(0)} y={botY - 9} width={Math.max(0, SX(1) - SX(0))} height={18} className={f.fSoft} />}
          {ticks(lo, hi).map(t => <g key={`s${t}`}>
            <line x1={SX(t)} x2={SX(t)} y1={botY - 4} y2={botY + 4} className={f.sMuted} />
            <text x={SX(t)} y={botY + 18} textAnchor="middle" className={f.tMuted}>{fmt(t, Math.abs(t - Math.round(t)) < 1e-9 ? 0 : Math.abs(t * 10 - Math.round(t * 10)) < 1e-9 ? 1 : 2)}</text>
          </g>)}
          {r.train.map((x, i) => <line key={`m${i}`} x1={RX(x)} y1={topY + 6} x2={SX(r.scaled[i])} y2={botY - 7} className={f.sLine} />)}
          <line x1={RX(newX)} y1={topY + 6} x2={SX(r.newScaled)} y2={botY - 7} stroke="var(--error)" strokeOpacity={0.4} strokeDasharray="3 3" />
          {r.train.map((x, i) => <g key={`p${i}`}>
            <circle cx={RX(x)} cy={topY} r={6} className={f.fAccent} fillOpacity={0.85} />
            <circle cx={SX(r.scaled[i])} cy={botY} r={6} className={f.fAccent} fillOpacity={0.85} />
          </g>)}
          <polygon points={diamond(RX(newX), topY)} fill="var(--error)" />
          <text x={RX(newX)} y={topY - 11} textAnchor="middle" className={f.tError}>{t.mark}</text>
          <polygon points={diamond(SX(r.newScaled), botY)} fill="var(--error)" />
          <text x={SX(r.newScaled)} y={botY - 11} textAnchor="middle" className={f.tError}>{t.mark}</text>
        </svg>
      </div>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      {leak && <p className={f.status} data-tone={method === 'minmax' && !change.changed ? undefined : 'warn'}>
        {method === 'minmax' && !change.changed ? t.leakInStep : t.leaked}
      </p>}
      <div className={f.readout}>
        <div><b>{t.train}</b>{t.sep}{r.train.join(', ')} → {r.scaled.map(x => fmt(x)).join(', ')}</div>
        <div><b>{t.newData}</b>{t.newMark}{t.sep}{newX} → {fmt(r.newScaled)}</div>
        <div><b>{t.usedFor}</b>{t.used(used)}{t.sep}{params}</div>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={x5 === 80} onClick={() => setX5(80)}>{t.noOutlier}</button>
        <button type="button" className={f.button} aria-pressed={x5 === 400} onClick={() => setX5(400)}>{t.outlier}</button>
      </div>
      <DemoStepper label={t.fifth} valueText={String(x5)} min={80} max={400} step={5} value={x5} onChange={setX5} />
      <DemoStepper label={t.newData} valueText={String(newX)} min={0} max={120} step={1} value={newX} onChange={setNewX} />
      <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem', minHeight: 44, fontSize: '.92rem' }}>
        <input type="checkbox" checked={leak} onChange={e => setLeak(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} />
        {t.leakBox}
      </label>
      {x5 >= 120 && method === 'minmax' && !leak && <p className={f.readout}>{t.bigFifth}</p>}
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'scaler': () => <Scaler />,
};
