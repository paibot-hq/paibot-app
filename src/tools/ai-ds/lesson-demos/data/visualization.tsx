import { useState, type CSSProperties, type ReactNode } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import {
  AXIS_PRESETS, CHART_KINDS, CHART_LABEL, SCENES, SCENE_FIRST_ORDER, axisRatios, boxStats, histogram, maxStart, type ChartData, type ChartKind,
} from './visualization-math';
import { shuffled } from './bias-math';

// data/visualization's demos. chart-picker (step 2): six scenes of a retail chain, one at a time; pick a chart and see it
// drawn with the scene's (made-up) data, beside the right one. axis-start (step 3): two bars drawn from a baseline that can
// be raised, with the visible ratio, the actual one and how much the first exaggerates the second.

const nice = (x: number) => {
  if (x <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(x)), r = x / p;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * p;
};
const num = (x: number) => Math.round(x).toLocaleString('ja-JP');

// What the demos say, in each language.
const JA = {
  months: (n: number) => `月（1〜${n}）`,
  legend: (dark: string, light: string) => `濃い：${dark}　薄い：${light}`,
  pickTitle: '場面に合うグラフを選ぶ',
  score: (n: number, k: number) => `${n}問中 ${k}問正解`,
  again: 'もう一度',
  progress: (i: number, n: number) => `${i} / ${n}（小売チェーンの場面。データは説明用の架空の値）`,
  kinds: 'グラフの種類',
  right: (chart: string) => `○ 正解：${chart}`,
  hard: (chart: string) => `× ${chart}では読み取りにくい`,
  unfit: (chart: string) => `× ${chart}は合いません`,
  cannot: 'このデータはこのグラフでは描けません。',
  answer: (chart: string) => `正解：${chart}`,
  fig: (scene: string, chart: string) => `${scene}を${chart}で描いた図`,
  result: '結果を見る',
  next: '次へ',
  company: (i: number): string => (i ? 'B社' : 'A社'),
  axisFig: (a: number, b: number, start: number) => `A社 ${a} と B社 ${b} の棒グラフ（縦軸は ${start} から）`,
  proportional: '棒の長さが値に比例しています',
  notProportional: '棒の長さが値に比例していません',
  noDiff: <><b>差がないので誇張されません</b>（3つとも 1.00）</>,
  visible: '見える高さの比（高い棒−始まり）/（低い棒−始まり）：',
  visibleParts: (top: number, low: number) => `（${top} / ${low}）`,
  actual: '実際の比 高い棒÷低い棒：',
  exaggeration: '誇張の倍率（見える比÷実際の比）：',
  axisTitle: '縦軸の始まりを動かして、見える高さの比を比べる',
  start: '縦軸の始まり',
  preset: (a: number, b: number) => `${a} と ${b}`,
  limits: '値は 2〜100。縦軸の始まりは、小さいほうの値より1小さい値までです。',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    months: (n: number) => `Month (1–${n})`,
    legend: (dark: string, light: string) => `Dark: ${dark}   Light: ${light}`,
    pickTitle: 'Pick the chart that fits the scene',
    score: (n: number, k: number) => `${k} of ${n} correct`,
    again: 'Try again',
    progress: (i: number, n: number) => `${i} / ${n} (scenes at a retail chain; the data are made-up values for illustration)`,
    kinds: 'Chart types',
    right: (chart: string) => `○ Correct: ${chart}`,
    hard: (chart: string) => `× Hard to read as a ${chart.toLowerCase()}`,
    unfit: (chart: string) => `× A ${chart.toLowerCase()} doesn't fit`,
    cannot: 'This data can\'t be drawn as this chart. ',
    answer: (chart: string) => `Answer: ${chart}`,
    fig: (scene: string, chart: string) => `${scene}, drawn as a ${chart.toLowerCase()}`,
    result: 'See the result',
    next: 'Next',
    company: (i: number) => (i ? 'Company B' : 'Company A'),
    axisFig: (a: number, b: number, start: number) => `Bar chart of Company A ${a} and Company B ${b} (vertical axis from ${start})`,
    proportional: 'The bar lengths are proportional to the values',
    notProportional: 'The bar lengths aren\'t proportional to the values',
    noDiff: <><b>No difference, so nothing is exaggerated</b> (all 3 are 1.00)</>,
    visible: 'Ratio of visible heights (taller bar − start) / (shorter bar − start): ',
    visibleParts: (top: number, low: number) => ` (${top} / ${low})`,
    actual: 'Actual ratio, taller bar ÷ shorter bar: ',
    exaggeration: 'Exaggeration factor (visible ratio ÷ actual ratio): ',
    axisTitle: 'Move the start of the vertical axis and compare the ratio of visible heights',
    start: 'Vertical axis starts at',
    preset: (a: number, b: number) => `${a} and ${b}`,
    limits: 'Values from 2 to 100. The vertical axis can start at most 1 below the smaller value.',
  },
  zh: {
    months: (n: number) => `月（1〜${n}）`,
    legend: (dark: string, light: string) => `深色：${dark}　浅色：${light}`,
    pickTitle: '选择适合场景的图表',
    score: (n: number, k: number) => `${n} 题中答对 ${k} 题`,
    again: '再来一次',
    progress: (i: number, n: number) => `${i} / ${n}（零售连锁店的场景。数据是用于说明的虚构数值）`,
    kinds: '图表的种类',
    right: (chart: string) => `○ 正确：${chart}`,
    hard: (chart: string) => `× 用${chart}很难看出来`,
    unfit: (chart: string) => `× ${chart}不合适`,
    cannot: '这些数据无法用这种图表画出来。',
    answer: (chart: string) => `正确答案：${chart}`,
    fig: (scene: string, chart: string) => `用${chart}画出的“${scene}”`,
    result: '查看结果',
    next: '下一题',
    company: (i: number) => (i ? 'B 公司' : 'A 公司'),
    axisFig: (a: number, b: number, start: number) => `A 公司 ${a} 和 B 公司 ${b} 的条形图（纵轴从 ${start} 开始）`,
    proportional: '条的长度与数值成正比',
    notProportional: '条的长度与数值不成正比',
    noDiff: <><b>没有差距，所以不会被夸大</b>（3 个都是 1.00）</>,
    visible: '看到的高度之比（高的条−起点）/（低的条−起点）：',
    visibleParts: (top: number, low: number) => `（${top} / ${low}）`,
    actual: '实际的比 高的条÷低的条：',
    exaggeration: '夸大的倍数（看到的比÷实际的比）：',
    axisTitle: '移动纵轴的起点，比较看到的高度之比',
    start: '纵轴的起点',
    preset: (a: number, b: number) => `${a} 和 ${b}`,
    limits: '数值为 2〜100。纵轴的起点最多为较小的值减 1。',
  },
};

// A small chart of a scene's data, `w` wide.
function MiniChart({ data, w, title }: { data: ChartData; w: number; title: string }) {
  const lang = useLang(), words = T[lang];
  const h = 150, l = 44, r = 10, t = 10, b = 26;
  const W = w - l - r, H = h - t - b;
  const svg = (children: ReactNode) => <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={title}>{children}</svg>;
  // A vertical axis lo..hi with three labelled ticks.
  const yAxis = (lo: number, hi: number, Y: (v: number) => number) => {
    const step = nice((hi - lo) / 3), out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(v);
    return <>{out.map(v => <g key={v}>
      <line x1={l} x2={w - r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
      <text x={l - 4} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{num(v)}</text>
    </g>)}<line x1={l} x2={l} y1={t} y2={t + H} className={f.sMuted} /></>;
  };

  if (data.type === 'bar') {
    const series = data.second ? [data.values, data.second.values] : [data.values];
    const top = nice(Math.max(...series.flat()) / 4) * 4 || 1;
    const Y = (v: number) => t + H - (v / top) * H;
    const n = data.values.length, slot = W / n, bw = Math.max(1, slot * 0.7 / series.length);
    const showLabels = n <= 12;
    return svg(<>
      {yAxis(0, top, Y)}
      {series.map((vals, k) => vals.map((v, i) => <rect key={`${k}-${i}`} x={l + i * slot + slot * 0.15 + k * bw} y={Y(v)} width={bw} height={Math.max(0, Y(0) - Y(v))}
        className={k ? f.fMuted : f.fAccent} fillOpacity={k ? 0.8 : 0.85} />))}
      {showLabels && data.labels.map((label, i) => <text key={label.ja} x={l + (i + 0.5) * slot} y={h - 8} textAnchor="middle" className={f.tMuted}>{n > 5 && data.short ? data.short[i] : label[lang]}</text>)}
      {!showLabels && <text x={l + W / 2} y={h - 8} textAnchor="middle" className={f.tMuted}>{words.months(n)}</text>}
      {data.second && <text x={w - r} y={t + 12} textAnchor="end" className={f.tMuted}>{words.legend(data.second.first[lang], data.second.name[lang])}</text>}
    </>);
  }
  if (data.type === 'line' || data.type === 'scatter') {
    const xs = data.xs, ys = data.type === 'line' ? data.values : data.ys;
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const yMin = Math.min(...ys), yMax = Math.max(...ys), pad = (yMax - yMin) * 0.1 || 1;
    const lo = data.type === 'line' && yMin < (yMax - yMin) ? 0 : yMin - pad, hi = yMax + pad;
    const X = (v: number) => l + 6 + ((v - x0) / (x1 - x0 || 1)) * (W - 12);
    const Y = (v: number) => t + H - ((v - lo) / (hi - lo)) * H;
    const xName = data.xName[lang];
    return svg(<>
      {yAxis(lo, hi, Y)}
      <line x1={l} x2={w - r} y1={t + H} y2={t + H} className={f.sMuted} />
      {data.type === 'line' && <polyline points={xs.map((x, i) => `${X(x).toFixed(1)},${Y(ys[i]).toFixed(1)}`).join(' ')} className={f.sAccent} strokeWidth={2} />}
      {xs.map((x, i) => <circle key={i} cx={X(x)} cy={Y(ys[i])} r={data.type === 'line' ? 2.5 : 4} className={f.fAccent} />)}
      <text x={l + W / 2} y={h - 8} textAnchor="middle" className={f.tMuted}>{xName}</text>
    </>);
  }
  if (data.type === 'pie') {
    const total = data.values.reduce((s, v) => s + v, 0) || 1, R = Math.min(H / 2 + 6, 62), cx = R + 12, cy = h / 2;
    let a0 = -Math.PI / 2;
    const opacities = [0.95, 0.7, 0.5, 0.32, 0.18];
    return svg(<>
      {data.values.map((v, i) => {
        const a1 = a0 + (v / total) * 2 * Math.PI, large = a1 - a0 > Math.PI ? 1 : 0;
        const d = `M${cx} ${cy} L${(cx + R * Math.cos(a0)).toFixed(1)} ${(cy + R * Math.sin(a0)).toFixed(1)} A${R} ${R} 0 ${large} 1 ${(cx + R * Math.cos(a1)).toFixed(1)} ${(cy + R * Math.sin(a1)).toFixed(1)}Z`;
        a0 = a1;
        return <path key={i} d={d} className={f.fAccent} fillOpacity={opacities[i % 5]} stroke="var(--surface)" strokeWidth={1.5} />;
      })}
      {data.labels.map((label, i) => <g key={label.ja}>
        <rect x={2 * R + 30} y={18 + i * 22} width={12} height={12} className={f.fAccent} fillOpacity={opacities[i % 5]} />
        <text x={2 * R + 48} y={29 + i * 22} className={f.tMuted}>{label[lang]} {Math.round(100 * data.values[i] / total)}%</text>
      </g>)}
    </>);
  }
  if (data.type === 'hist') {
    const counts = histogram(data.values, data.start, data.width, data.bins);
    const top = nice(Math.max(...counts) / 3) * 3 || 1;
    const Y = (v: number) => t + H - (v / top) * H, bw = W / data.bins;
    const every = data.bins > 8 ? 2 : 1;
    return svg(<>
      {yAxis(0, top, Y)}
      {counts.map((c, i) => <rect key={i} x={l + i * bw} y={Y(c)} width={bw} height={Math.max(0, Y(0) - Y(c))} className={f.fAccent} fillOpacity={0.8} stroke="var(--surface)" strokeWidth={1} />)}
      {Array.from({ length: data.bins + 1 }, (_, i) => i).filter(i => i % every === 0).map(i =>
        <text key={i} x={l + i * bw} y={h - 8} textAnchor="middle" className={f.tMuted}>{num(data.start + i * data.width)}</text>)}
    </>);
  }
  // box
  const stats = data.groups.map(g => boxStats(g.values)!);
  const all = data.groups.flatMap(g => g.values), yMin = Math.min(...all), yMax = Math.max(...all), pad = (yMax - yMin) * 0.08 || 1;
  const lo = Math.max(0, yMin - pad), hi = yMax + pad;
  const Y = (v: number) => t + H - ((v - lo) / (hi - lo)) * H;
  const slot = W / data.groups.length, bw = Math.min(46, slot * 0.5);
  return svg(<>
    {yAxis(lo, hi, Y)}
    {stats.map((s, i) => {
      const cx = l + (i + 0.5) * slot;
      return <g key={i}>
        <line x1={cx} x2={cx} y1={Y(s.high)} y2={Y(s.q3)} className={f.sText} />
        <line x1={cx} x2={cx} y1={Y(s.q1)} y2={Y(s.low)} className={f.sText} />
        <line x1={cx - bw / 4} x2={cx + bw / 4} y1={Y(s.high)} y2={Y(s.high)} className={f.sText} />
        <line x1={cx - bw / 4} x2={cx + bw / 4} y1={Y(s.low)} y2={Y(s.low)} className={f.sText} />
        <rect x={cx - bw / 2} y={Y(s.q3)} width={bw} height={Math.max(1, Y(s.q1) - Y(s.q3))} className={f.fSoft} />
        <rect x={cx - bw / 2} y={Y(s.q3)} width={bw} height={Math.max(1, Y(s.q1) - Y(s.q3))} className={f.sAccent} strokeWidth={1.5} />
        <line x1={cx - bw / 2} x2={cx + bw / 2} y1={Y(s.median)} y2={Y(s.median)} className={f.sAccent} strokeWidth={2.5} />
        {s.outliers.map((v, k) => <circle key={k} cx={cx} cy={Y(v)} r={3} className={f.sText} />)}
        <text x={cx} y={h - 8} textAnchor="middle" className={f.tMuted}>{data.groups[i].label[lang]}</text>
      </g>;
    })}
  </>);
}

const sceneBox: CSSProperties = { border: '1px solid var(--line)', borderRadius: 10, padding: '.6rem .7rem', background: 'var(--surface)', lineHeight: 1.6 };
const grid3: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '.4rem' };

function ChartPicker() {
  const lang = useLang(), t = T[lang];
  const [order, setOrder] = useState<number[]>(() => [...SCENE_FIRST_ORDER]);
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<ChartKind | null>(null);
  const [correct, setCorrect] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, Math.min(width, 520));
  const done = index >= SCENES.length;
  const scene = SCENES[order[Math.min(index, SCENES.length - 1)]];

  const choose = (kind: ChartKind) => {
    if (chosen) return;
    setChosen(kind);
    if (kind === scene.answer) setCorrect(correct + 1);
  };
  const next = () => { setIndex(index + 1); setChosen(null); };
  const restart = () => { setOrder(shuffled(SCENES.length, Math.random)); setIndex(0); setChosen(null); setCorrect(0); };
  const right = chosen === scene.answer;
  const wrong = chosen && !right ? scene.charts[chosen] : null;
  const answerData = scene.charts[scene.answer].data!;
  const label = (kind: ChartKind) => CHART_LABEL[kind][lang];

  return (
    <DemoCard title={t.pickTitle}>
      <div ref={wrapRef} style={{ display: 'grid', gap: '.6rem' }}>
        {done ? <>
          <p className={f.status} data-tone={correct === SCENES.length ? 'ok' : undefined} aria-live="polite">{t.score(SCENES.length, correct)}</p>
          <div className={f.row}><button type="button" className={f.button} onClick={restart}>{t.again}</button></div>
        </> : <>
          <p className={f.readout}>{t.progress(index + 1, SCENES.length)}</p>
          <div style={sceneBox}>{scene.text[lang]}</div>
          <div style={grid3} role="group" aria-label={t.kinds}>
            {CHART_KINDS.map(kind => <button key={kind} type="button" className={f.button} aria-pressed={chosen === kind}
              disabled={!!chosen && chosen !== kind && kind !== scene.answer} onClick={() => choose(kind)}
              style={chosen && kind === scene.answer ? { borderColor: 'var(--success)', color: 'var(--success)' } : undefined}>{label(kind)}</button>)}
          </div>
          <div aria-live="polite" style={{ display: 'grid', gap: '.5rem' }}>
            {chosen && right && <>
              <p className={f.status} data-tone="ok">{t.right(label(scene.answer))}</p>
              <p className={f.readout}>{scene.why[lang]}</p>
            </>}
            {wrong && <>
              <p className={f.status} data-tone="warn">{wrong.data ? t.hard(label(chosen!)) : t.unfit(label(chosen!))}</p>
              {wrong.data
                ? <><p className={f.readout} style={{ color: 'var(--error)' }}>{wrong.why[lang]}</p>
                  <div className={f.svgWrap}><MiniChart data={wrong.data} w={w} title={t.fig(scene.text[lang], label(chosen!))} /></div></>
                : <p className={f.readout} style={{ color: 'var(--error)' }}>{t.cannot}{wrong.why[lang]}</p>}
              <p className={f.status} data-tone="ok">{t.answer(label(scene.answer))}</p>
              <p className={f.readout}>{scene.why[lang]}</p>
            </>}
            {chosen && <div className={f.svgWrap}><MiniChart data={answerData} w={w} title={t.fig(scene.text[lang], label(scene.answer))} /></div>}
          </div>
          {chosen && <div className={f.row}><button type="button" className={f.button} onClick={next}>{index + 1 >= SCENES.length ? t.result : t.next}</button></div>}
        </>}
      </div>
    </DemoCard>
  );
}

// A wavy break across x0..x1 at y (the axis does not start at 0).
const wave = (x0: number, x1: number, y: number) => {
  let d = `M${x0} ${y}`;
  const n = Math.max(2, Math.round((x1 - x0) / 8));
  for (let i = 1; i <= n; i++) d += ` L${(x0 + (i / n) * (x1 - x0)).toFixed(1)} ${y + (i % 2 ? -4 : 4)}`;
  return d;
};

function AxisStart() {
  const words = T[useLang()];
  const [a, setA] = useState(52);
  const [b, setB] = useState(48);
  const [aText, setAText] = useState('52');
  const [bText, setBText] = useState('48');
  const [startRaw, setStart] = useState(46);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const top = maxStart(a, b), start = Math.min(startRaw, top);
  const ratios = axisRatios(a, b, start);

  const w = Math.max(260, Math.min(width, 480)), h = 230, l = 40, r = 12, t = 24, bot = 34;
  const hi = Math.max(a, b), axisTop = Math.max(start + 1, Math.ceil((hi + (hi - start) * 0.12) / 2) * 2);
  const Y = (v: number) => t + (h - t - bot) * (1 - (v - start) / (axisTop - start));
  const bw = Math.min(70, (w - l - r) / 4);
  const xs = [l + (w - l - r) * 0.3 - bw / 2, l + (w - l - r) * 0.7 - bw / 2];
  const tickStep = nice((axisTop - start) / 4);
  const yTicks: number[] = [];
  for (let v = Math.ceil(start / tickStep) * tickStep; v <= axisTop + 1e-9; v += tickStep) yTicks.push(v);
  if (yTicks[0] !== start) yTicks.unshift(start);

  const setValue = (which: 'a' | 'b', text: string) => {
    (which === 'a' ? setAText : setBText)(text);
    const v = Number(text);
    if (text.trim() !== '' && Number.isFinite(v) && v >= 2 && v <= 100) (which === 'a' ? setA : setB)(Math.round(v));
  };
  const load = ([x, y]: readonly [number, number]) => { setA(x); setB(y); setAText(String(x)); setBText(String(y)); };
  const inputStyle: CSSProperties = { width: '5em', minHeight: 44, font: 'inherit', fontSize: '1rem', padding: '0 .4rem', borderRadius: 8, border: '1px solid var(--line)', background: 'var(--bg)', color: 'var(--text)' };

  return (
    <DemoCard title={words.axisTitle}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={words.axisFig(a, b, start)}>
          {yTicks.map(v => <g key={v}>
            <line x1={l} x2={w - r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={l - 6} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, Number.isInteger(v) ? 0 : 1)}</text>
          </g>)}
          <line x1={l} x2={l} y1={t} y2={Y(start)} className={f.sMuted} />
          {[a, b].map((v, i) => <g key={i}>
            <rect x={xs[i]} y={Y(v)} width={bw} height={Math.max(0, Y(start) - Y(v))} className={f.fAccent} fillOpacity={i ? 0.55 : 0.9} />
            <text x={xs[i] + bw / 2} y={Y(v) - 6} textAnchor="middle" className={f.tText}>{v}</text>
            <text x={xs[i] + bw / 2} y={h - 10} textAnchor="middle" className={f.tText}>{words.company(i)}</text>
          </g>)}
          {start > 0 && <>
            {xs.map((x, i) => <path key={i} d={wave(x - 4, x + bw + 4, Y(start) - 5)} stroke="var(--surface)" strokeWidth={5} fill="none" />)}
            {xs.map((x, i) => <path key={`w${i}`} d={wave(x - 4, x + bw + 4, Y(start) - 5)} className={f.sText} strokeWidth={1.5} />)}
            <path d={wave(l - 8, l + 8, Y(start) - 12)} className={f.sText} strokeWidth={1.5} />
          </>}
        </svg>
      </div>
      <p className={f.status} data-tone={start === 0 ? 'ok' : 'warn'} aria-live="polite">
        {start === 0 ? words.proportional : words.notProportional}
      </p>
      <div className={f.readout}>
        {ratios.equal ? <div>{words.noDiff}</div> : null}
        <div>{words.visible}<b>{fmt(ratios.visible)}</b>{ratios.equal ? '' : words.visibleParts(hi - start, Math.min(a, b) - start)}</div>
        <div>{words.actual}<b>{fmt(ratios.actual)}</b></div>
        <div>{words.exaggeration}<b>{fmt(ratios.exaggeration)}</b></div>
      </div>
      <DemoStepper label={words.start} valueText={String(start)} min={0} max={top} step={1} value={start} onChange={setStart} />
      <div className={f.row}>
        {AXIS_PRESETS.map(p => <button key={p.join()} type="button" className={f.button} aria-pressed={a === p[0] && b === p[1]} onClick={() => load(p)}>{words.preset(p[0], p[1])}</button>)}
      </div>
      <div className={f.row} style={{ alignItems: 'center' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '.3rem' }}>{words.company(0)}
          <input type="number" min={2} max={100} step={1} inputMode="numeric" value={aText} style={inputStyle}
            onChange={e => setValue('a', e.target.value)} onBlur={() => setAText(String(a))} /></label>
        <label style={{ display: 'flex', alignItems: 'center', gap: '.3rem' }}>{words.company(1)}
          <input type="number" min={2} max={100} step={1} inputMode="numeric" value={bText} style={inputStyle}
            onChange={e => setValue('b', e.target.value)} onBlur={() => setBText(String(b))} /></label>
      </div>
      <p className={f.readout}>{words.limits}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'chart-picker': () => <ChartPicker />,
  'axis-start': () => <AxisStart />,
};
