import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import { SIMPSON_INITIAL, Z_ALPHA, Z_POWER, duration, sampleSize, simpson, type Alpha, type Arm, type Power } from './analysis-design-math';

// business/analysis-design's demos. simpson (step 2): two designs' CVR by device; the designs' mixes of devices can make the
// overall winner the opposite of every device's. ab-sample-size (step 5): the visitors an A/B test needs per group, against
// the difference to detect (a log scale), halved with one button.

const cell: CSSProperties = { padding: '.3rem .4rem', borderBottom: '1px solid var(--line)', textAlign: 'right', fontVariantNumeric: 'tabular-nums' };
const head: CSSProperties = { ...cell, textAlign: 'left', fontWeight: 600 };
const pctText = (x: number) => `${fmt(x, 2)}%`;
const PEOPLE: Record<Lang, (n: number) => string> = {
  ja: n => `${n.toLocaleString('ja-JP')}人`,
  en: n => `${n.toLocaleString('en-US')} ${n === 1 ? 'person' : 'people'}`,
  zh: n => `${n.toLocaleString('en-US')} 人`,
};
// 10^e on the log axis, short enough for a phone: 100, 1,000, 1万, 10万, 100万… (English: 10k, 100k, 1M…; Chinese: 1万…).
const POWER10: Record<Lang, (e: number) => string> = {
  ja: e => (e < 4 ? (10 ** e).toLocaleString('ja-JP') : `${10 ** (e - 4)}万`),
  en: e => (e < 4 ? (10 ** e).toLocaleString('en-US') : e < 6 ? `${10 ** (e - 3)}k` : `${10 ** (e - 6)}M`),
  zh: e => (e < 4 ? (10 ** e).toLocaleString('en-US') : `${10 ** (e - 4)}万`),
};

// 仅 PC / 仅手机: a space between Chinese and a Latin word.
const zhOnly = (layer: string) => (/^[A-Za-z]/.test(layer) ? `仅 ${layer}` : `仅${layer}`);

const SIMPSON_JA = {
  title: '2案の端末の構成を動かして、全体と層ごとの結論を比べる',
  a: 'A 案',
  b: 'B 案',
  tie: '同率',
  wins: (name: string) => `${name}が上`,
  layer: { pc: 'PC', sp: 'スマホ' },
  noVisitorsLayer: (layer: string) => `${layer}だけ：訪問者なし（判定から外す）`,
  layerLine: (layer: string, a: string, b: string, result: string) => `${layer}だけ：A ${a}、B ${b} → ${result}`,
  design: '案',
  overall: '全体',
  noVisitors: '訪問者なし',
  overallCvr: '全体の CVR',
  colon: '：',
  overallLine: (a: string, b: string, result: string) => `A ${a}、B ${b} → ${result}`,
  bAsA: 'B 案を A 案の構成で重み付けした CVR',
  bAsANote: (a: string) => `（A 案は ${a}）`,
  reversed: '全体と層ごとで結論が逆（シンプソンのパラドックス）',
  notReversed: '全体と層ごとで結論は逆になっていません',
  reversal: '逆転する例',
  sameMix: '構成が同じ',
  pcShare: 'PC の割合',
  pcShareNote: '（各案 4,000 人のうち）',
  changeCvr: 'CVR も変える',
  cvr: 'CVR',
  cvrNote: '（案・端末ごと）',
  armLayer: (arm: 'A' | 'B', layer: string) => `${arm}・${layer}`,
};
const T_SIMPSON: Record<Lang, typeof SIMPSON_JA> = {
  ja: SIMPSON_JA,
  en: {
    title: "Change the 2 versions' mix of devices, and compare the conclusions overall and in each group",
    a: 'Version A',
    b: 'Version B',
    tie: 'Tied',
    wins: (name: string) => `${name} is higher`,
    layer: { pc: 'PC', sp: 'Smartphone' },
    noVisitorsLayer: (layer: string) => `${layer} only: no visitors (left out of the verdict)`,
    layerLine: (layer: string, a: string, b: string, result: string) => `${layer} only: A ${a}, B ${b} → ${result}`,
    design: 'Version',
    overall: 'Overall',
    noVisitors: 'No visitors',
    overallCvr: 'Overall CVR',
    colon: ': ',
    overallLine: (a: string, b: string, result: string) => `A ${a}, B ${b} → ${result}`,
    bAsA: "Version B's CVR weighted by version A's makeup",
    bAsANote: (a: string) => ` (version A: ${a})`,
    reversed: "The overall conclusion is the opposite of each group's (Simpson's paradox)",
    notReversed: "The overall conclusion isn't the opposite of each group's",
    reversal: 'Example with a reversal',
    sameMix: 'Same makeup',
    pcShare: 'Share of PC',
    pcShareNote: ' (of the 4,000 visitors to each version)',
    changeCvr: 'Change the CVRs too',
    cvr: 'CVR',
    cvrNote: ' (by version and device)',
    armLayer: (arm: 'A' | 'B', layer: string) => `${arm}, ${layer}`,
  },
  zh: {
    title: '调整 2 个方案的终端构成，比较整体与各分层的结论',
    a: 'A 方案',
    b: 'B 方案',
    tie: '持平',
    wins: (name: string) => `${name}更高`,
    layer: { pc: 'PC', sp: '手机' },
    noVisitorsLayer: (layer: string) => `${zhOnly(layer)}：没有访客（不参与判定）`,
    layerLine: (layer: string, a: string, b: string, result: string) => `${zhOnly(layer)}：A ${a}，B ${b} → ${result}`,
    design: '方案',
    overall: '整体',
    noVisitors: '没有访客',
    overallCvr: '整体的 CVR',
    colon: '：',
    overallLine: (a: string, b: string, result: string) => `A ${a}，B ${b} → ${result}`,
    bAsA: '按 A 方案的构成加权后的 B 方案 CVR',
    bAsANote: (a: string) => `（A 方案为 ${a}）`,
    reversed: '整体与各分层的结论相反（辛普森悖论）',
    notReversed: '整体与各分层的结论没有相反',
    reversal: '出现逆转的例子',
    sameMix: '构成相同',
    pcShare: 'PC 的比例',
    pcShareNote: '（各方案 4,000 人中）',
    changeCvr: '也修改 CVR',
    cvr: 'CVR',
    cvrNote: '（按方案、终端）',
    armLayer: (arm: 'A' | 'B', layer: string) => `${arm}·${layer}`,
  },
};

function Simpson() {
  const lang = useLang();
  const t = T_SIMPSON[lang], people = PEOPLE[lang];
  const [a, setA] = useState<Arm>(SIMPSON_INITIAL.a);
  const [b, setB] = useState<Arm>(SIMPSON_INITIAL.b);
  const s = simpson(a, b);
  const name = (w: 'a' | 'b' | null) => (w === 'a' ? t.a : w === 'b' ? t.b : t.tie);
  const rows = [
    { arm: t.a, n: s.a, x: a },
    { arm: t.b, n: s.b, x: b },
  ];
  const layerLine = (i: 0 | 1) => {
    const layer = s.layers[i], key = i ? 'cvrSp' : 'cvrPc', layerName = t.layer[layer.id];
    if (!layer.has) return t.noVisitorsLayer(layerName);
    return t.layerLine(layerName, pctText(a[key]), pctText(b[key]), layer.win ? t.wins(name(layer.win)) : t.tie);
  };
  const sameMix = a.pcPct === 50 && b.pcPct === 50;
  const isInitial = JSON.stringify([a, b]) === JSON.stringify([SIMPSON_INITIAL.a, SIMPSON_INITIAL.b]);

  return (
    <DemoCard title={t.title}>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '.88rem' }}>
          <thead><tr><th style={head}>{t.design}</th><th style={cell}>{t.layer.pc}</th><th style={cell}>{t.layer.sp}</th><th style={cell}>{t.overall}</th></tr></thead>
          <tbody>
            {rows.map(row => <tr key={row.arm}>
              <th style={head}>{row.arm}</th>
              <td style={cell}>{row.n.nPc ? <>{people(row.n.nPc)}<br />{pctText(row.x.cvrPc)}</> : t.noVisitors}</td>
              <td style={cell}>{row.n.nSp ? <>{people(row.n.nSp)}<br />{pctText(row.x.cvrSp)}</> : t.noVisitors}</td>
              <td style={cell}>{people(4000)}<br /><b>{pctText(row.n.overall)}</b></td>
            </tr>)}
          </tbody>
        </table>
      </div>
      <div className={f.readout} aria-live="polite">
        <div><b>{t.overallCvr}</b>{t.colon}{t.overallLine(pctText(s.a.overall), pctText(s.b.overall), s.overall ? t.wins(name(s.overall)) : t.tie)}</div>
        <div><b>{layerLine(0)}</b></div>
        <div><b>{layerLine(1)}</b></div>
        <div><b>{t.bAsA}</b>{t.colon}{pctText(s.bAsA)}{t.bAsANote(pctText(s.a.overall))}</div>
      </div>
      <p className={f.status} data-tone={s.reversed ? 'warn' : undefined}>
        {s.reversed ? t.reversed : t.notReversed}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={isInitial} onClick={() => { setA(SIMPSON_INITIAL.a); setB(SIMPSON_INITIAL.b); }}>{t.reversal}</button>
        <button type="button" className={f.button} aria-pressed={sameMix} onClick={() => { setA({ ...a, pcPct: 50 }); setB({ ...b, pcPct: 50 }); }}>{t.sameMix}</button>
      </div>
      <p className={f.readout}><b>{t.pcShare}</b>{t.pcShareNote}</p>
      <DemoStepper label={t.a} valueText={`${a.pcPct}%`} min={0} max={100} step={5} value={a.pcPct} onChange={v => setA({ ...a, pcPct: v })} />
      <DemoStepper label={t.b} valueText={`${b.pcPct}%`} min={0} max={100} step={5} value={b.pcPct} onChange={v => setB({ ...b, pcPct: v })} />
      <details className={f.more}>
        <summary>{t.changeCvr}</summary>
        <p className={f.readout}><b>{t.cvr}</b>{t.cvrNote}</p>
        {([[t.armLayer('A', t.layer.pc), a, setA, 'cvrPc'], [t.armLayer('A', t.layer.sp), a, setA, 'cvrSp'], [t.armLayer('B', t.layer.pc), b, setB, 'cvrPc'], [t.armLayer('B', t.layer.sp), b, setB, 'cvrSp']] as const)
          .map(([label, arm, set, key]) => <DemoStepper key={label} label={label} valueText={`${arm[key].toFixed(1)}%`} min={0.5} max={10} step={0.1}
            value={arm[key]} onChange={v => set({ ...arm, [key]: Math.round(v * 10) / 10 })} />)}
      </details>
    </DemoCard>
  );
}

const AB_JA = {
  title: '検出したい差を小さくして、必要な人数を見る',
  needBigger: ['p', 'B', ' を p', 'A', ' より大きくしてください'],
  perGroup: (n: string) => `1群あたり ${n}`,
  total: (n: string) => `2群の合計 ${n}（`,
  totalTail: (pA: string, pB: string, d: string) => [` ${pA}% と p`, ` ${pB}%、差 ${d} ポイント）`],
  before: (n: string) => `差を半分にする前の ${n} の `,
  ratio: (r: string) => `${r} 倍`,
  beforeNote: ['（p', ' が変わると分散の項 p', '(1−p', ') も変わるので、ちょうど 4 倍にはなりません）'],
  days: (d: string) => `必要な日数 2n ÷ 1日の訪問者数 = ${d} 日 → `,
  weeks: (w: number) => `${w} 週`,
  weeksNote: '（7日単位に切り上げ）',
  enterDaily: '1日の訪問者数を入れると、必要な週数が出ます。',
  aria: '検出したい差と、1群あたりの必要な人数（対数目盛り）の曲線',
  xLabel: '検出したい差（ポイント）',
  halve: '差を半分にする',
  tooSmall: '差が 0.2 ポイントより小さいときは、半分にすると 0.1 ポイントを下回るので押せません。',
  current: '現在の CVR',
  target: '検出したい CVR',
  alpha: '有意水準 α（両側）',
  power: '検出力',
  daily: '1日の訪問者数（2群の合計）',
  dailyUnit: '人',
  formulaSep: '、 ',
  plus: '＋',
  formulaNote: ['（p', ' は現在の CVR、p', ' は検出したい CVR、検出力 = 1 − β）'],
};
const T_AB: Record<Lang, typeof AB_JA> = {
  ja: AB_JA,
  en: {
    title: 'Make the difference to detect smaller, and see the number of people needed',
    needBigger: ['Make p', 'B', ' larger than p', 'A', ''],
    perGroup: (n: string) => `${n} per group`,
    total: (n: string) => `${n} for the 2 groups together (`,
    totalTail: (pA: string, pB: string, d: string) => [` ${pA}% and p`, ` ${pB}%, a difference of ${d} points)`],
    before: (n: string) => `Compared with ${n} before halving the difference: `,
    ratio: (r: string) => `${r} times`,
    beforeNote: [' (when p', ' changes, the variance term p', '(1−p', ') changes too, so it isn\'t exactly 4 times)'],
    days: (d: string) => `Days needed: 2n ÷ visitors per day = ${d} days → `,
    weeks: (w: number) => `${w} ${w === 1 ? 'week' : 'weeks'}`,
    weeksNote: ' (rounded up to whole weeks)',
    enterDaily: 'Enter the visitors per day to see the number of weeks needed.',
    aria: 'Curve of the difference to detect and the number of people needed per group (log scale)',
    xLabel: 'Difference to detect (points)',
    halve: 'Halve the difference',
    tooSmall: "When the difference is under 0.2 points, halving it would go below 0.1 points, so the button can't be pressed.",
    current: 'Current CVR',
    target: 'CVR to detect',
    alpha: 'Significance level α (two-sided)',
    power: 'Power',
    daily: 'Visitors per day (both groups together)',
    dailyUnit: 'people',
    formulaSep: ', ',
    plus: '+',
    formulaNote: [' (p', ' is the current CVR, p', ' is the CVR to detect, and power = 1 − β)'],
  },
  zh: {
    title: '缩小想要检测的差异，看所需的人数',
    needBigger: ['请让 p', 'B', ' 大于 p', 'A', ''],
    perGroup: (n: string) => `每组 ${n}`,
    total: (n: string) => `2 组合计 ${n}（`,
    totalTail: (pA: string, pB: string, d: string) => [` ${pA}% 与 p`, ` ${pB}%，差 ${d} 个百分点）`],
    before: (n: string) => `是差异减半前 ${n} 的 `,
    ratio: (r: string) => `${r} 倍`,
    beforeNote: ['（p', ' 一变，方差项 p', '(1−p', ') 也会变，所以不正好是 4 倍）'],
    days: (d: string) => `所需天数 2n ÷ 每天访客数 = ${d} 天 → `,
    weeks: (w: number) => `${w} 周`,
    weeksNote: '（按 7 天向上取整）',
    enterDaily: '输入每天的访客数，就会显示所需的周数。',
    aria: '想要检测的差异与每组所需人数（对数刻度）的曲线',
    xLabel: '想要检测的差异（百分点）',
    halve: '把差异减半',
    tooSmall: '差异小于 0.2 个百分点时，减半后会低于 0.1 个百分点，所以无法按下。',
    current: '当前的 CVR',
    target: '想要检测的 CVR',
    alpha: '显著性水平 α（双侧）',
    power: '检验功效',
    daily: '每天的访客数（2 组合计）',
    dailyUnit: '人',
    formulaSep: '，',
    plus: '＋',
    formulaNote: ['（p', ' 是当前的 CVR，p', ' 是想要检测的 CVR，检验功效 = 1 − β）'],
  },
};

function AbSampleSize() {
  const lang = useLang();
  const tx = T_AB[lang], people = PEOPLE[lang], power10 = POWER10[lang];
  const [pA, setPA] = useState(5); // %
  const [diff, setDiff] = useState(1); // points
  const [alpha, setAlpha] = useState<Alpha>(5);
  const [power, setPower] = useState<Power>(80);
  const [dailyText, setDailyText] = useState('2000');
  const [before, setBefore] = useState<number | null>(null);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const pB = pA + diff;
  const n = sampleSize(pA / 100, pB / 100, alpha, power);
  const daily = Number(dailyText);
  const time = n !== null && dailyText.trim() !== '' && Number.isFinite(daily) ? duration(n, daily) : null;
  const change = (update: () => void) => { update(); setBefore(null); };

  const w = Math.max(260, Math.min(width, 520)), h = 200, l = 46, r = 12, t = 12, bt = 36;
  const curve = Array.from({ length: 50 }, (_, i) => 0.1 + i * 0.1).map(d => [d, sampleSize(pA / 100, (pA + d) / 100, alpha, power)!] as const);
  const nMin = Math.min(...curve.map(c => c[1]), n ?? Infinity), nMax = Math.max(...curve.map(c => c[1]), n ?? 0);
  const lo = Math.floor(Math.log10(nMin)), hi = Math.ceil(Math.log10(nMax));
  const X = (d: number) => l + ((d - 0.1) / 4.9) * (w - l - r);
  const Y = (v: number) => t + (h - t - bt) * (1 - (Math.log10(v) - lo) / Math.max(1, hi - lo));
  const path = curve.map(([d, v], i) => `${i ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(v).toFixed(1)}`).join('');

  return (
    <DemoCard title={tx.title}>
      <div className={f.readout} aria-live="polite">
        {n === null ? <span className={f.warnLine}>{tx.needBigger[0]}<sub>{tx.needBigger[1]}</sub>{tx.needBigger[2]}<sub>{tx.needBigger[3]}</sub>{tx.needBigger[4]}</span> : <>
          <span className={f.big}>{tx.perGroup(people(n))}</span>
          <span className={f.line}>{tx.total(people(2 * n))}p<sub>A</sub>{tx.totalTail(fmt(pA, 1), fmt(pB, 1), fmt(diff, 2))[0]}<sub>B</sub>{tx.totalTail(fmt(pA, 1), fmt(pB, 1), fmt(diff, 2))[1]}</span>
          {before !== null && <span className={f.line}>{tx.before(people(before))}<b>{tx.ratio(fmt(n / before, 2))}</b>
            {tx.beforeNote[0]}<sub>B</sub>{tx.beforeNote[1]}<sub>B</sub>{tx.beforeNote[2]}<sub>B</sub>{tx.beforeNote[3]}</span>}
          {time ? <span className={f.line}>{tx.days(fmt(time.days, 3))}<b>{tx.weeks(time.weeks)}</b>{tx.weeksNote}</span>
            : <span className={f.line}>{tx.enterDaily}</span>}
        </>}
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={tx.aria}>
          {Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map(e => <g key={e}>
            <line x1={l} x2={w - r} y1={Y(10 ** e)} y2={Y(10 ** e)} className={f.sLine} />
            <text x={l - 6} y={Y(10 ** e) + 4} textAnchor="end" className={f.tMuted}>{power10(e)}</text>
          </g>)}
          {[0.1, 1, 2, 3, 4, 5].map(d => <text key={d} x={X(d)} y={h - bt + 16} textAnchor="middle" className={f.tMuted}>{d}</text>)}
          <line x1={l} x2={w - r} y1={h - bt} y2={h - bt} className={f.sMuted} />
          <text x={(l + w - r) / 2} y={h - 4} textAnchor="middle" className={f.tText}>{tx.xLabel}</text>
          <path d={path} className={f.sAccent} strokeWidth={2.5} />
          {n !== null && <circle cx={X(diff)} cy={Y(n)} r={7} className={f.fAccent} />}
        </svg>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={n === null || diff / 2 < 0.1 - 1e-9}
          onClick={() => { setBefore(n); setDiff(diff / 2); }}>{tx.halve}</button>
      </div>
      {diff / 2 < 0.1 - 1e-9 && <p className={f.readout}>{tx.tooSmall}</p>}
      <DemoStepper label={tx.current} valueText={`${fmt(pA, 1)}%`} min={1} max={30} step={0.5} value={pA} onChange={v => change(() => setPA(v))} />
      <DemoStepper label={tx.target} valueText={`${fmt(pB, 2)}%`} min={pA + 0.1} max={pA + 5} step={0.1} value={pB}
        onChange={v => change(() => setDiff(Math.min(5, Math.max(0.1, Math.round((v - pA) * 10) / 10))))} />
      <div className={f.row} role="group" aria-label={tx.alpha}>
        <span className={f.readout} style={{ alignSelf: 'center' }}>{tx.alpha}</span>
        {([5, 1] as const).map(x => <button key={x} type="button" className={f.button} aria-pressed={alpha === x} onClick={() => change(() => setAlpha(x))}>{x}%</button>)}
      </div>
      <div className={f.row} role="group" aria-label={tx.power}>
        <span className={f.readout} style={{ alignSelf: 'center' }}>{tx.power}</span>
        {([80, 90] as const).map(x => <button key={x} type="button" className={f.button} aria-pressed={power === x} onClick={() => change(() => setPower(x))}>{x}%</button>)}
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontSize: '.92rem', flexWrap: 'wrap' }}>{tx.daily}
        <input type="number" min={0} step={100} inputMode="numeric" value={dailyText} onChange={e => setDailyText(e.target.value)}
          style={{ width: '7em', minHeight: 44, font: 'inherit', fontSize: '1rem', padding: '0 .4rem', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--bg)', color: 'var(--text)' }} />{tx.dailyUnit}
      </label>
      <p className={f.readout}>
        n = (z<sub>1−α/2</sub> {tx.plus} z<sub>1−β</sub>)² {'{'}p<sub>A</sub>(1−p<sub>A</sub>) {tx.plus} p<sub>B</sub>(1−p<sub>B</sub>){'}'} ÷ (p<sub>B</sub> − p<sub>A</sub>)²{tx.formulaSep}
        z<sub>1−α/2</sub> = {Z_ALPHA[alpha]}、z<sub>1−β</sub> = {Z_POWER[power]}{tx.formulaNote[0]}<sub>A</sub>{tx.formulaNote[1]}<sub>B</sub>{tx.formulaNote[2]}
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'simpson': () => <Simpson />,
  'ab-sample-size': () => <AbSampleSize />,
};
