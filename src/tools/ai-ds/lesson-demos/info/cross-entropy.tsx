import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, demoStyles, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { LADDER, SCENES, TRAIN_HP, ce, ent, js, kl, natText, qText, setOne, termsText, trainKl, type SceneKey } from './cross-entropy-math';

// info/cross-entropy's demos, from the approved sample page. loss-curve (step 1): the penalty −ln q against the probability q
// given to the right answer; scrub the graph sideways, or tap forecaster A (0.02), B (0.30) or a perfect hit (1).

const Y_MAX = 7.2; // −ln 0.001 ≈ 6.91 fits
const Q_MIN = 0.001;
const MARKS = [['A', 0.02], ['B', 0.3]] as const;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function LossCurve() {
  const t = T[useLang()];
  const [q, setQ] = useState(0.3);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = Math.round(clamp(w * 0.62, 220, 320));
  const g = { l: 34, r: 14, t: 12, b: 42 };
  const X = (v: number) => g.l + v * (w - g.l - g.r);
  const Y = (v: number) => h - g.b - (v / Y_MAX) * (h - g.t - g.b);
  let curve = '';
  for (let i = 0; i <= 240; i++) {
    const x = 10 ** (-3 + 3 * i / 240);
    curve += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(-Math.log(x)).toFixed(1)}`;
  }
  const loss = -Math.log(q);

  // A tap changes nothing; q follows the finger only once it has moved 6px sideways (and more than up or down).
  const drag = useRef<{ x: number; y: number; id: number; on: boolean } | null>(null);
  const follow = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setQ(clamp(Math.round(((event.clientX - rect.left - g.l) / (w - g.l - g.r)) * 1000) / 1000, Q_MIN, 1));
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    follow(event);
  };
  const stop = () => { drag.current = null; };

  return (
    <DemoCard title={t.lossTitle}>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{t.penalty(q.toFixed(3), fmt(loss))}</span>
        <span className={f.line}>{t.base2(fmt(loss / Math.LN2))}</span>
        {q < 0.05 && <span className={f.warnLine}>{t.lowWarn}</span>}
        {q > 0.9 && <span className={f.line}>{t.nearHit}</span>}
      </p>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false }; }}
        onPointerMove={onPointerMove} onPointerUp={stop} onPointerCancel={stop}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.lossAria}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map(k => <g key={k}>
            <line x1={g.l} x2={w - g.r} y1={Y(k)} y2={Y(k)} className={f.sLine} />
            <text x={g.l - 6} y={Y(k) + 4} textAnchor="end" className={f.tMuted}>{k}</text>
          </g>)}
          {[0, 0.25, 0.5, 0.75, 1].map(v => <text key={v} x={X(v)} y={h - g.b + 17} textAnchor="middle" className={f.tMuted}>{v}</text>)}
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          <text x={(g.l + w - g.r) / 2} y={h - 6} textAnchor="middle" className={f.tText}>{t.xAxis}</text>
          <text x={w - g.r} y={g.t + 14} textAnchor="end" className={f.tText}>{t.yAxis}</text>
          <path d={curve} className={f.sAccent} strokeWidth={2.5} />
          {MARKS.map(([name, v]) => <g key={name}>
            <circle cx={X(v)} cy={Y(-Math.log(v))} r={5} className={f.sMuted} strokeWidth={1.5} />
            <text x={X(v) + 9} y={Y(-Math.log(v)) - 7} className={f.tMuted}>{name}</text>
          </g>)}
          <line x1={X(q)} x2={X(q)} y1={Y(0)} y2={Y(loss)} className={f.sError} strokeWidth={5} strokeLinecap="round" />
          <circle cx={X(q)} cy={Y(loss)} r={8} className={f.fAccent} />
        </svg>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setQ(0.02)}>{t.forecasterA}</button>
        <button type="button" className={f.button} onClick={() => setQ(0.3)}>{t.forecasterB}</button>
        <button type="button" className={f.button} onClick={() => setQ(1)}>{t.perfect}</button>
      </div>
      <details className={f.more}>
        <summary>{t.fineOne}</summary>
        <label className={f.slider}>{t.qLabel}<b>{q.toFixed(3)}</b>
          <input type="range" min={Q_MIN} max={1} step={0.001} value={q} onChange={event => setQ(clamp(Number(event.target.value), Q_MIN, 1))} />
        </label>
      </details>
    </DemoCard>
  );
}

// forecast-bars (steps 2-4): the true distribution p (dashed outline) and a forecast q (blue bars) over three outcomes, q
// dragged by the knob on each bar (the others shrink in proportion, so q sums to 1). "cross" shows H(p,q); "split" adds
// H(p) + KL as a band; "direction" shows KL(p‖q), KL(q‖p) and JS as bars. Two scenes: the weather (p = 0.5, 0.3, 0.2) and
// the next word (one-hot). The first one keeps its buttons out; the later ones fold them away with the sliders.

type Mode = 'cross' | 'split' | 'direction';
const T_JA = {
  lossTitle: '罰 −ln q のグラフ',
  penalty: (q: string, l: string) => `罰 = −ln ${q} = ${l} ナット`,
  base2: (b: string) => `底 2 で測ると ${b} ビット`,
  lowWarn: '正解にほとんど確率を付けなかった領域です。ここから先は、少し動かすだけで罰が大きく跳ね上がります。',
  nearHit: 'ほぼ当たりです。罰はほとんど 0 です。',
  lossAria: '正解に付けた確率 q と罰 −ln q のグラフ',
  xAxis: '正解に付けた確率 q', yAxis: '罰 −ln q（ナット）',
  forecasterA: '予報士 A（0.02）', forecasterB: '予報士 B（0.30）', perfect: '完全に当てた（1）',
  fineOne: 'スライダーで細かく動かす', fineMany: 'スライダーで細かく動かす',
  qLabel: '正解に付けた確率 q：',
  titles: {
    cross: '予報を動かして、平均の罰 H(p,q) を小さくする',
    split: '平均の罰 ＝ 消せない分 H(p) ＋ 腕の差 KL',
    direction: 'KL の向きと JS',
  } satisfies Record<Mode, string>,
  barsAria: (labels: readonly string[]) => `本当の分布 p と予報 q の棒グラフ（${labels.join('・')}）`,
  bandAria: (hp: string, k: string) => `H(p) ${hp} と KL ${k} の帯`,
  list: '、',
  jsCap: 'ln 2 ≈ 0.69（JS の上限）',
  avg: (h: string) => `平均の罰 H(p,q) = ${h} ナット`,
  infAvg: '本当は起きうる出来事に q = 0 を付けたので、平均の罰は無限大です。',
  reached: (hp: string, nonzero: boolean) => `最小値 H(p) ≈ ${hp} にほぼ届きました。青い棒が点線（本当の分布 p）とほぼ重なっています。${nonzero ? 'それでも 0 にはなりません。' : '正解が1つに決まっている場面なので、最小値は 0 です。'}`,
  avgCell: '平均の罰 H(p,q)', hpCell: '消せない分 H(p)', klCell: '腕の差 KL(p‖q)',
  sep: '　',
  bandNote: '（帯の目盛りはナット。3 を超えた分は省略。数字は四捨五入なので、足すと 0.01 ずれることがあります）',
  infKl: '本当は起きうる出来事に q = 0 を付けたので、KL も H(p,q) も無限大です。',
  jsNote: '緑の JS は、p と q を入れ替えても同じ値になる比べ方で、ln 2 を超えません（定義は後半で）。単位はナット。',
  klInf: 'KL(p‖q) が無限大：p > 0 の出来事に q = 0 を付けています。',
  klRevInf: 'KL(q‖p) が無限大：p = 0 の出来事に q が確率を置いています。逆向きは有限なのに、です。',
  confident: '自信満々（A）', unsure: '迷い気味（B）', equal: '均等', match: 'q を p に合わせる',
  qOf: (label: string) => `q（${label}）`,
  scene: '場面', truth: '本当の分布 p（点線）', forecast: '予報 q（丸をつかんで上下）',
  folded: 'ボタンとスライダー（q を p に合わせる など）',
  ladderAria: '正解に付けた確率を半分ずつにしたときの罰 −ln q の横棒',
  ladderCaption: '正解に付けた確率を 1、1/2、1/4、1/8、1/16 と半分ずつにしたときの罰 −ln q。1段ごとに ln 2 ≈ 0.69 ずつ長くなります。',
  trainAria: '学習の進みに対する損失 H(p,q) と KL の模式図',
  gap: '差はいつも H(p)', loss: '損失 H(p,q)', floor: 'H(p) ≈ 1.03（下限）', progress: '学習の進み具合 →',
  trainCaption: '学習が進むときの損失 H(p,q)（青）と KL（赤）のイメージ。2本の差はいつも H(p) で、損失は H(p) ≈ 1.03 の線より下には行きません。',
};

const T: Record<Lang, typeof T_JA> = {
  ja: T_JA,
  en: {
    lossTitle: 'Graph of the penalty −ln q',
    penalty: (q: string, l: string) => `Penalty = −ln ${q} = ${l} nats`,
    base2: (b: string) => `In base 2, that's ${b} bits`,
    lowWarn: 'Almost no probability was given to the right answer here. From here on, even a small move makes the penalty jump up sharply.',
    nearHit: 'Nearly a hit. The penalty is almost 0.',
    lossAria: 'Graph of the probability q given to the right answer and the penalty −ln q',
    xAxis: 'Probability q given to the right answer', yAxis: 'Penalty −ln q (nats)',
    forecasterA: 'Forecaster A (0.02)', forecasterB: 'Forecaster B (0.30)', perfect: 'Perfect hit (1)',
    fineOne: 'Fine-tune with a slider', fineMany: 'Fine-tune with sliders',
    qLabel: 'Probability q given to the right answer: ',
    titles: {
      cross: 'Move the forecast to make the average penalty H(p,q) smaller',
      split: 'Average penalty = unerasable part H(p) + skill gap KL',
      direction: 'The direction of KL, and JS',
    },
    barsAria: (labels: readonly string[]) => `Bar chart of the true distribution p and the forecast q (${labels.join(', ')})`,
    bandAria: (hp: string, k: string) => `A band of H(p) ${hp} and KL ${k}`,
    list: ', ',
    jsCap: 'ln 2 ≈ 0.69 (the upper limit of JS)',
    avg: (h: string) => `Average penalty H(p,q) = ${h} nats`,
    infAvg: 'You gave q = 0 to an event that can really happen, so the average penalty is infinite.',
    reached: (hp: string, nonzero: boolean) => `You've nearly reached the minimum H(p) ≈ ${hp}. The blue bars almost overlap the dotted lines (the true distribution p). ${nonzero ? "Even so, it doesn't become 0." : 'There is exactly one right answer here, so the minimum is 0.'}`,
    avgCell: 'Average penalty H(p,q)', hpCell: 'Unerasable part H(p)', klCell: 'Skill gap KL(p‖q)',
    sep: '\u2003',
    bandNote: "(the band's scale is in nats, cut off beyond 3; the numbers are rounded, so the sum may be off by 0.01)",
    infKl: 'You gave q = 0 to an event that can really happen, so both KL and H(p,q) are infinite.',
    jsNote: 'The green JS is a way of comparing that gives the same value when you swap p and q, and it never exceeds ln 2 (defined later on). The unit is nats.',
    klInf: 'KL(p‖q) is infinite: you gave q = 0 to an event with p > 0.',
    klRevInf: 'KL(q‖p) is infinite: q puts probability on an event with p = 0, even though the other direction is finite.',
    confident: 'Confident (A)', unsure: 'Unsure (B)', equal: 'Equal', match: 'Set q to p',
    qOf: (label: string) => `q (${label})`,
    scene: 'Scene', truth: 'True distribution p (dotted)', forecast: 'Forecast q (drag the dots up and down)',
    folded: 'Buttons and sliders (Set q to p, etc.)',
    ladderAria: 'Bars of the penalty −ln q as the probability given to the right answer is halved again and again',
    ladderCaption: 'The penalty −ln q as the probability given to the right answer is halved: 1, 1/2, 1/4, 1/8, 1/16. Each row is ln 2 ≈ 0.69 longer.',
    trainAria: 'Sketch of the loss H(p,q) and KL as training progresses',
    gap: 'The gap is always H(p)', loss: 'Loss H(p,q)', floor: 'H(p) ≈ 1.03 (floor)', progress: 'Training progress →',
    trainCaption: 'A picture of the loss H(p,q) (blue) and KL (red) as training progresses. The gap between the 2 is always H(p), and the loss never goes below the line H(p) ≈ 1.03.',
  },
  zh: {
    lossTitle: '惩罚 −ln q 的图形',
    penalty: (q: string, l: string) => `惩罚 = −ln ${q} = ${l} 奈特`,
    base2: (b: string) => `以 2 为底衡量是 ${b} 比特`,
    lowWarn: '这是几乎没给正确答案分配概率的区域。从这里往左，稍微移动一点，惩罚就会大幅跳升。',
    nearHit: '几乎猜中了，惩罚几乎为 0。',
    lossAria: '给正确答案的概率 q 与惩罚 −ln q 的图形',
    xAxis: '给正确答案的概率 q', yAxis: '惩罚 −ln q（奈特）',
    forecasterA: '预报员 A（0.02）', forecasterB: '预报员 B（0.30）', perfect: '完全猜中（1）',
    fineOne: '用滑块细调', fineMany: '用滑块细调',
    qLabel: '给正确答案的概率 q：',
    titles: {
      cross: '调整预报，让平均惩罚 H(p,q) 变小',
      split: '平均惩罚 ＝ 消除不了的部分 H(p) ＋ 水平差距 KL',
      direction: 'KL 的方向与 JS',
    },
    barsAria: (labels: readonly string[]) => `真实分布 p 与预报 q 的柱状图（${labels.join('、')}）`,
    bandAria: (hp: string, k: string) => `H(p) ${hp} 与 KL ${k} 的条带`,
    list: '，',
    jsCap: 'ln 2 ≈ 0.69（JS 的上限）',
    avg: (h: string) => `平均惩罚 H(p,q) = ${h} 奈特`,
    infAvg: '给实际可能发生的事件分配了 q = 0，所以平均惩罚是无穷大。',
    reached: (hp: string, nonzero: boolean) => `几乎达到了最小值 H(p) ≈ ${hp}。蓝色柱子与虚线（真实分布 p）几乎重合。${nonzero ? '即便如此，也不会变成 0。' : '这是正确答案唯一确定的情况，所以最小值是 0。'}`,
    avgCell: '平均惩罚 H(p,q)', hpCell: '消除不了的部分 H(p)', klCell: '水平差距 KL(p‖q)',
    sep: '　',
    bandNote: '（条带的刻度单位是奈特，超过 3 的部分省略。数字经过四舍五入，相加可能相差 0.01）',
    infKl: '给实际可能发生的事件分配了 q = 0，所以 KL 和 H(p,q) 都是无穷大。',
    jsNote: '绿色的 JS 是一种交换 p 与 q 后值不变的比较方式，不会超过 ln 2（定义见后半部分）。单位是奈特。',
    klInf: 'KL(p‖q) 为无穷大：给 p > 0 的事件分配了 q = 0。',
    klRevInf: 'KL(q‖p) 为无穷大：q 在 p = 0 的事件上分配了概率，而反方向却是有限的。',
    confident: '信心满满（A）', unsure: '有些犹豫（B）', equal: '均等', match: '让 q 与 p 一致',
    qOf: (label: string) => `q（${label}）`,
    scene: '场景', truth: '真实分布 p（虚线）', forecast: '预报 q（抓住圆点上下拖动）',
    folded: '按钮和滑块（让 q 与 p 一致 等）',
    ladderAria: '把给正确答案的概率逐次减半时，惩罚 −ln q 的横条',
    ladderCaption: '把给正确答案的概率按 1、1/2、1/4、1/8、1/16 逐次减半时的惩罚 −ln q。每往下一行就长 ln 2 ≈ 0.69。',
    trainAria: '损失 H(p,q) 与 KL 随学习进展变化的示意图',
    gap: '差总是 H(p)', loss: '损失 H(p,q)', floor: 'H(p) ≈ 1.03（下限）', progress: '学习进度 →',
    trainCaption: '学习进行时损失 H(p,q)（蓝）与 KL（红）的示意。两条线的差总是 H(p)，损失不会低于 H(p) ≈ 1.03 这条线。',
  },
};

const errFill: CSSProperties = { fill: 'var(--error)', stroke: 'none' };
const errText: CSSProperties = { fill: 'var(--error)', fontSize: 13, fontWeight: 700, fontFamily: 'inherit' };
const swatch = (style: CSSProperties): CSSProperties => ({ display: 'inline-block', width: 12, height: 12, borderRadius: 2, verticalAlign: -1, margin: '0 4px 0 0', ...style });

function ForecastBars({ mode }: { mode: Mode }) {
  const lang = useLang(), t = T[lang];
  const [scene, setScene] = useState<SceneKey>('weather');
  const [q, setQ] = useState<number[]>(() => [...SCENES.weather.A]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const [meterRef, meterWidth] = useElementWidth<HTMLDivElement>();
  const sc = SCENES[scene], p = sc.p;
  const H = ce(p, q), Hp = ent(p), K = kl(p, q);

  // The bars.
  const w = width, h = Math.round(Math.min(240, Math.max(190, w * 0.5)));
  const g = { l: 8, r: 8, t: 24, b: 30 };
  const colW = (w - g.l - g.r) / 3, bw = Math.min(34, colW * 0.32);
  const Y = (v: number) => h - g.b - v * (h - g.t - g.b);

  // A knob is grabbed only on its 22px handle; the value follows how far the finger moved from where it pressed (so that
  // grabbing the knob's edge does not make the bar jump), once it has moved 6px.
  const now = useRef(q);
  now.current = q;
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ k: number; y: number; id: number; moved: boolean; off: number } | null>(null);
  const svgY = (event: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return (event.clientY - rect.top) * (h / (rect.height || h));
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    const handle = (event.target as Element).closest?.('[data-k]');
    if (!handle || event.button) return;
    event.preventDefault();
    const k = Number(handle.getAttribute('data-k'));
    drag.current = { k, y: event.clientY, id: event.pointerId, moved: false, off: svgY(event) - Y(now.current[k]) };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.moved) {
      if (Math.abs(event.clientY - d.y) < 6) return;
      d.moved = true;
    }
    const y = svgY(event) - d.off;
    const v = Math.min(1, Math.max(0, Math.round((h - g.b - y) / (h - g.t - g.b) * 100) / 100));
    setQ(setOne(now.current, d.k, v));
  };
  const onPointerEnd = () => { drag.current = null; };
  // iOS starts scrolling on touchstart unless it is stopped there (only on a knob's handle).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-k]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);

  const bars = <div ref={wrapRef} className={f.svgWrap}>
    <svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.barsAria(sc.labels[lang])}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
      <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
      <line x1={g.l} x2={w - g.r} y1={Y(1)} y2={Y(1)} className={f.sLine} />
      {[0, 1, 2].map(i => {
        const cx = g.l + colW * (i + 0.5), px = cx - bw - 2, qx = cx + 2, pv = p[i], qv = q[i];
        return <g key={i}>
          <rect x={px} y={Y(pv)} width={bw} height={Math.max(0.5, Y(0) - Y(pv))} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />
          <rect x={qx} y={Y(qv)} width={bw} height={Math.max(0, Y(0) - Y(qv))} rx={2} className={f.fAccent} />
          <text x={px + bw / 2} y={Y(pv) - 5} textAnchor="middle" className={f.tMuted}>{pv.toFixed(1)}</text>
          <text x={qx + bw / 2} y={Y(qv) - 11} textAnchor="middle" className={f.tAccent}>{qText(qv, lang)}</text>
          <text x={cx} y={h - 8} textAnchor="middle" className={f.tText} fontWeight={pv === 1 ? 700 : undefined}>{sc.labels[lang][i]}</text>
          <circle cx={qx + bw / 2} cy={Y(qv)} r={7} style={{ fill: 'var(--bg)', stroke: 'var(--accent)', strokeWidth: 2.5 }} />
          <circle cx={qx + bw / 2} cy={Y(qv)} r={22} fill="transparent" data-k={i} className={f.grip} style={{ cursor: 'ns-resize' }} />
        </g>;
      })}
    </svg>
  </div>;

  // The band (split) or the three bars (direction), right above the bar chart.
  const mw = meterWidth;
  let meter = null;
  if (mode === 'split') {
    const MAX = 3, l = 4, W = mw - 8;
    const X = (v: number) => l + Math.min(v, MAX) / MAX * W;
    const kEnd = K === Infinity ? X(MAX) : X(Hp + K);
    meter = <svg width={mw} height={50} viewBox={`0 0 ${mw} 50`} role="img" aria-label={t.bandAria(natText(Hp), natText(K))}>
      <rect x={l} y={4} width={W} height={20} rx={3} style={{ fill: 'var(--line)' }} />
      <rect x={l} y={4} width={Math.max(0, X(Hp) - l)} height={20} className={f.fMuted} fillOpacity={0.55} />
      <rect x={X(Hp)} y={4} width={Math.max(0, kEnd - X(Hp))} height={20} style={errFill} />
      {[0, 1, 2, 3].map(v => <text key={v} x={Math.min(Math.max(X(v), l + 6), mw - 10)} y={40} textAnchor="middle" className={f.tMuted}>{v}</text>)}
    </svg>;
  } else if (mode === 'direction') {
    const rows = [{ k: 'KL(p‖q)', v: K, js: false }, { k: 'KL(q‖p)', v: kl(q, p), js: false }, { k: 'JS', v: js(p, q), js: true }];
    const MAX = 2, rowH = 26, mh = rows.length * rowH + 22, lw = 66, vw = 46, W = Math.max(40, mw - lw - vw - 8);
    const X = (v: number) => lw + Math.min(v, MAX) / MAX * W;
    const xl = X(Math.LN2);
    meter = <svg width={mw} height={mh} viewBox={`0 0 ${mw} ${mh}`} role="img" aria-label={rows.map(r => `${r.k} ${natText(r.v)}`).join(t.list)}>
      {rows.map((row, i) => {
        const y = 2 + i * rowH, end = row.v === Infinity ? X(MAX) : X(row.v);
        return <g key={row.k}>
          <text x={0} y={y + 15} className={f.tText}>{row.k}</text>
          <rect x={lw} y={y + 2} width={W} height={18} rx={3} style={{ fill: 'var(--line)' }} />
          <rect x={lw} y={y + 2} width={Math.max(0, end - lw)} height={18} rx={3} className={row.js ? f.fOk : undefined} style={row.js ? undefined : errFill} />
          <text x={mw - 2} y={y + 15} textAnchor="end" className={row.js ? f.tText : undefined} fontWeight={700} style={row.js ? undefined : errText}>{natText(row.v)}</text>
        </g>;
      })}
      <line x1={xl} x2={xl} y1={2} y2={rows.length * rowH + 2} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />
      <text x={Math.min(xl, mw - 80)} y={mh - 4} textAnchor="middle" className={f.tMuted}>{t.jsCap}</text>
    </svg>;
  }

  let readout;
  if (mode === 'cross') {
    readout = <p className={f.readout} aria-live="polite">
      <span className={f.big}>{t.avg(natText(H))}</span>
      <span className={f.line} style={{ overflowWrap: 'anywhere' }}>{termsText(p, q, lang)}</span>
      {H === Infinity ? <span className={f.warnLine}>{t.infAvg}</span>
        : K < 0.005 && <span className={f.line} style={{ color: 'var(--success)' }}>{t.reached(fmt(Hp), Hp > 0.005)}</span>}
    </p>;
  } else if (mode === 'split') {
    const cell = (k: string, v: string, red?: boolean) => <div style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '4px 8px' }}>
      <span style={{ display: 'block', fontSize: '.8rem', lineHeight: 1.4 }}>{k}</span>
      <b style={{ fontSize: '1.05rem', fontWeight: 700, color: red ? 'var(--error)' : undefined }}>{v}</b>
    </div>;
    readout = <div className={f.readout} aria-live="polite">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
        {cell(t.avgCell, natText(H))}{cell(t.hpCell, natText(Hp))}{cell(t.klCell, natText(K), true)}
      </div>
      <span className={f.line}><span style={swatch({ background: 'var(--muted)', opacity: 0.55 })} />H(p){t.sep}<span style={swatch({ background: 'var(--error)' })} />KL{t.sep}{t.bandNote}</span>
      {K === Infinity && <span className={f.warnLine}>{t.infKl}</span>}
    </div>;
  } else {
    readout = <p className={f.readout} aria-live="polite">
      <span className={f.line}>{t.jsNote}</span>
      {K === Infinity ? <span className={f.warnLine}>{t.klInf}</span>
        : kl(q, p) === Infinity && <span className={f.warnLine}>{t.klRevInf}</span>}
    </p>;
  }

  const setScenePreset = (key: SceneKey) => { setScene(key); setQ([...SCENES[key].A]); };
  const matches = (x: readonly number[]) => x.every((v, i) => Math.abs(v - q[i]) < 1e-9);
  const buttons = <div className={f.row}>
    <button type="button" className={f.button} aria-pressed={matches(sc.A)} onClick={() => setQ([...sc.A])}>{t.confident}</button>
    <button type="button" className={f.button} aria-pressed={matches(sc.B)} onClick={() => setQ([...sc.B])}>{t.unsure}</button>
    <button type="button" className={f.button} aria-pressed={matches([1 / 3, 1 / 3, 1 / 3])} onClick={() => setQ([1 / 3, 1 / 3, 1 / 3])}>{t.equal}</button>
    {mode !== 'cross' && <button type="button" className={f.button} aria-pressed={matches(p)} onClick={() => setQ([...p])}>{t.match}</button>}
  </div>;
  const sliders = <div>
    {[0, 1, 2].map(i => <DemoStepper key={i} label={t.qOf(sc.labels[lang][i])} valueText={qText(q[i], lang)} min={0} max={1} step={0.01}
      value={Math.round(q[i] * 100) / 100} onChange={x => setQ(setOne(q, i, x))} />)}
  </div>;

  return (
    <DemoCard title={t.titles[mode]}>
      <div className={f.row} role="group" aria-label={t.scene}>
        {(['weather', 'word'] as const).map(key => <button key={key} type="button" className={f.button} aria-pressed={scene === key}
          onClick={() => setScenePreset(key)}>{SCENES[key].name[lang]}</button>)}
      </div>
      <p className={f.readout}>
        <span style={swatch({ border: '1.5px dashed var(--muted)' })} />{t.truth}{t.sep}<span style={swatch({ background: 'var(--accent)' })} />{t.forecast}{sc.note[lang] && `${t.sep}${sc.note[lang]}`}
      </p>
      {readout}
      {mode !== 'cross' && <div ref={meterRef} className={f.svgWrap}>{meter}</div>}
      {bars}
      {mode === 'cross' ? <>
        {buttons}
        <details className={f.more}><summary>{t.fineMany}</summary>{sliders}</details>
      </> : <details className={f.more}><summary>{t.folded}</summary>{buttons}{sliders}</details>}
    </DemoCard>
  );
}

// halving-ladder (step 1, a figure): the penalty −ln q for q = 1, 1/2, …, 1/16, ln 2 ≈ 0.69 longer each row.
function HalvingLadder() {
  const t = T[useLang()];
  const [wrapRef, w] = useElementWidth<HTMLDivElement>();
  const rowH = 30, h = LADDER.length * rowH + 8, lw = 70, vw = 44, W = Math.max(40, w - lw - vw), MAX = 3;
  return (
    <figure className={demoStyles.card} style={{ margin: '1.2rem auto 0' }}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.ladderAria}>
          {LADDER.map(([label, q], i) => {
            const y = 4 + i * rowH, L = -Math.log(q);
            return <g key={label}>
              <text x={0} y={y + 16} className={f.tText}>{label}</text>
              <rect x={lw} y={y + 4} width={W} height={16} rx={3} style={{ fill: 'var(--line)' }} />
              {L > 0 && <rect x={lw} y={y + 4} width={L / MAX * W} height={16} rx={3} style={errFill} />}
              <text x={w} y={y + 16} textAnchor="end" style={errText}>{L.toFixed(2)}</text>
            </g>;
          })}
        </svg>
      </div>
      <figcaption className={f.readout}>{t.ladderCaption}</figcaption>
    </figure>
  );
}

// train-curves (step 5, a figure): a sketch of the loss H(p,q) (blue) and KL (red) as training goes on; their gap is always
// H(p) ≈ 1.03, the floor the loss does not go under.
function TrainCurves() {
  const tx = T[useLang()];
  const [wrapRef, w] = useElementWidth<HTMLDivElement>();
  const h = Math.round(Math.min(280, Math.max(200, w * 0.55)));
  const g = { l: 30, r: 10, t: 12, b: 30 }, YMAX = 2.6;
  const X = (t: number) => g.l + t * (w - g.l - g.r);
  const Y = (v: number) => h - g.b - v / YMAX * (h - g.t - g.b);
  let d1 = '', d2 = '';
  for (let i = 0; i <= 100; i++) {
    const t = i / 100;
    d1 += `${i ? 'L' : 'M'}${X(t).toFixed(1)},${Y(TRAIN_HP + trainKl(t)).toFixed(1)}`;
    d2 += `${i ? 'L' : 'M'}${X(t).toFixed(1)},${Y(trainKl(t)).toFixed(1)}`;
  }
  const tb = 0.42;
  return (
    <figure className={demoStyles.card} style={{ margin: '1.2rem auto 0' }}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={tx.trainAria}>
          {[0, 1, 2].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 6} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          <line x1={g.l} x2={w - g.r} y1={Y(TRAIN_HP)} y2={Y(TRAIN_HP)} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />
          <path d={d1} className={f.sAccent} strokeWidth={2.5} />
          <path d={d2} style={{ fill: 'none', stroke: 'var(--error)', strokeWidth: 2.5 }} />
          <line x1={X(tb)} x2={X(tb)} y1={Y(TRAIN_HP + trainKl(tb)) + 4} y2={Y(trainKl(tb)) - 4} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />
          <text x={X(tb) + 6} y={(Y(TRAIN_HP + trainKl(tb)) + Y(trainKl(tb))) / 2 + 4} className={f.tMuted}>{tx.gap}</text>
          <text x={X(0.03)} y={Y(TRAIN_HP + trainKl(0)) + 18} className={f.tAccent}>{tx.loss}</text>
          <text x={X(0.03)} y={Y(trainKl(0)) + 20} style={errText}>KL</text>
          <text x={w - g.r} y={Y(TRAIN_HP) + 15} textAnchor="end" className={f.tMuted}>{tx.floor}</text>
          <text x={(g.l + w - g.r) / 2} y={h - 8} textAnchor="middle" className={f.tText}>{tx.progress}</text>
        </svg>
      </div>
      <figcaption className={f.readout}>{tx.trainCaption}</figcaption>
    </figure>
  );
}

export const demos: LessonDemos = {
  'loss-curve': () => <LossCurve />,
  'halving-ladder': () => <HalvingLadder />,
  'forecast-bars': () => <ForecastBars mode="cross" />,
  'forecast-bars-split': () => <ForecastBars mode="split" />,
  'forecast-bars-direction': () => <ForecastBars mode="direction" />,
  'train-curves': () => <TrainCurves />,
};
