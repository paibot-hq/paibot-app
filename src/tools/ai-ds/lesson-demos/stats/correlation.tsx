import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { PRESETS, RANGE, RATES, SCATTER, START, buyers, corrStats, snap, type Pt } from './correlation-math';

// stats/correlation's demos. scatter-drag (step 0): eight draggable points, the means' lines, and each point's rectangle of
// (xᵢ − x̄)(yᵢ − ȳ), blue when positive and red when negative; ":presets" (step 2) adds the U shape, the outlier (which can
// be left out) and a 1/100 unit for y. simpson (step 4): purchase rates by device and overall as the share shown on PC moves.

const BLUE = 'var(--accent)', RED = 'var(--error)';
const samePoints = (a: readonly Pt[], b: readonly Pt[]) => a.length === b.length && a.every((p, i) => Math.abs(p[0] - b[i][0]) < 1e-9 && Math.abs(p[1] - b[i][1]) < 1e-9);
const fmtR = (r: number | null) => (r === null ? '定義できません（標準偏差が 0）' : fmt(r));

function Scatter({ variant }: { variant: 'basic' | 'presets' }) {
  const [points, setPoints] = useState<Pt[]>(START);
  const [selected, setSelected] = useState<number | null>(null);
  const [excluded, setExcluded] = useState<number | null>(null);
  const [scaled, setScaled] = useState(false);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const size = Math.max(260, Math.min(width, 420));
  const g = { l: 36, r: 10, t: 10, b: 30 };
  const side = size - g.l - g.r, h = side + g.t + g.b;
  const X = (v: number) => g.l + (v / RANGE) * side, Y = (v: number) => g.t + side - (v / RANGE) * side;

  const s = corrStats(points);
  const now = useRef(points);
  now.current = points;

  // A point is grabbed where its 22px grip is (the one nearest the finger); it moves with the finger, and a tap only selects
  // it. The selection stays after the finger leaves, so that the rectangle hidden under it shows.
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ idx: number; id: number; x: number; y: number; start: Pt; moved: boolean } | null>(null);
  const toSvg = (event: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { px: (event.clientX - rect.left) * (size / rect.width), py: (event.clientY - rect.top) * (h / rect.height), k: size / rect.width };
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button || !(event.target as Element).closest?.('[data-grip]')) return;
    const { px, py } = toSvg(event);
    let best = -1, bestD = Infinity;
    now.current.forEach(([x, y], i) => { const d = Math.hypot(X(x) - px, Y(y) - py); if (d < bestD) { bestD = d; best = i; } });
    if (best < 0) return;
    setSelected(best);
    drag.current = { idx: best, id: event.pointerId, x: event.clientX, y: event.clientY, start: now.current[best], moved: false };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    event.preventDefault();
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    const dx = event.clientX - d.x, dy = event.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    event.preventDefault();
    const { k } = toSvg(event);
    const next: Pt = [snap(d.start[0] + (dx * k / side) * RANGE), snap(d.start[1] - (dy * k / side) * RANGE)];
    const cur = now.current[d.idx];
    if (next[0] !== cur[0] || next[1] !== cur[1]) setPoints(now.current.map((p, i) => (i === d.idx ? next : p)));
  };
  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!drag.current || event.pointerId !== drag.current.id) return;
    drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };
  // iOS starts scrolling on touchstart unless it is stopped there, which React's passive listener cannot do.
  const gripRef = useRef<SVGGElement>(null);
  useEffect(() => {
    const grip = gripRef.current;
    if (!grip) return;
    const stop = (event: TouchEvent) => event.preventDefault();
    grip.addEventListener('touchstart', stop, { passive: false });
    return () => grip.removeEventListener('touchstart', stop);
  }, []);

  // The outlier preset comes with its outlier (9.5, 9.5), the last point, already selected, so that "この点を除く" is there.
  const OUTLIER = SCATTER.length - 1;
  const load = (next: Pt[]) => { setPoints(next); setSelected(next === SCATTER ? OUTLIER : null); setExcluded(null); };
  const outlierHint = variant === 'presets' && samePoints(points, SCATTER) && excluded === null;
  const ticks = [0, 2, 4, 6, 8, 10];
  const k = scaled ? 0.01 : 1, dg = scaled ? 4 : 2; // y in 1/100 units: every area and the covariance are 1/100
  const sel = selected !== null && selected < points.length ? selected : null;
  const rest = excluded === null ? null : corrStats(points.filter((_, i) => i !== excluded));
  const tone = (p: number) => (p > 0 ? BLUE : p < 0 ? RED : 'none');

  const figure = <div ref={wrapRef} className={f.svgWrap}>
    <svg ref={svgRef} width={size} height={h} viewBox={`0 0 ${size} ${h}`} role="img" aria-label="8 個の点の散布図と、偏差の積の長方形"
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
      {/* the four quarters */}
      {([[s.mx, RANGE, s.my, RANGE, BLUE], [0, s.mx, 0, s.my, BLUE], [0, s.mx, s.my, RANGE, RED], [s.mx, RANGE, 0, s.my, RED]] as const).map(([x0, x1, y0, y1, c], i) =>
        <rect key={i} x={X(x0)} y={Y(y1)} width={Math.max(0, X(x1) - X(x0))} height={Math.max(0, Y(y0) - Y(y1))} style={{ fill: c, fillOpacity: 0.06 }} />)}
      {ticks.map(v => <g key={v}>
        <line x1={X(v)} x2={X(v)} y1={Y(0)} y2={Y(RANGE)} className={f.sLine} />
        <line x1={X(0)} x2={X(RANGE)} y1={Y(v)} y2={Y(v)} className={f.sLine} />
        <text x={X(v)} y={Y(0) + 17} textAnchor="middle" className={f.tMuted}>{v}</text>
        <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{scaled ? fmt(v / 100) : v}</text>
      </g>)}
      {/* each point's rectangle of its deviations' product: faint, the selected one strong */}
      {points.map(([x, y], i) => s.products[i] !== 0 && <rect key={i} x={Math.min(X(x), X(s.mx))} y={Math.min(Y(y), Y(s.my))}
        width={Math.abs(X(x) - X(s.mx))} height={Math.abs(Y(y) - Y(s.my))}
        style={{ fill: tone(s.products[i]), fillOpacity: i === sel ? 0.38 : 0.09, stroke: i === sel ? tone(s.products[i]) : 'none', strokeWidth: 1.5 }} />)}
      <line x1={X(s.mx)} x2={X(s.mx)} y1={Y(0)} y2={Y(RANGE)} className={`${f.sText} ${f.dash}`} strokeWidth={1.2} />
      <line x1={X(0)} x2={X(RANGE)} y1={Y(s.my)} y2={Y(s.my)} className={`${f.sText} ${f.dash}`} strokeWidth={1.2} />
      <text x={Math.min(X(s.mx) + 4, size - 30)} y={g.t + 12} className={f.tMuted}>x̄</text>
      <text x={size - g.r - 4} y={Y(s.my) - 5} textAnchor="end" className={f.tMuted}>ȳ</text>
      {points.map(([x, y], i) => i === excluded
        ? <circle key={i} cx={X(x)} cy={Y(y)} r={6} className={`${f.sMuted} ${f.dash}`} strokeWidth={2} />
        : <circle key={i} cx={X(x)} cy={Y(y)} r={i === sel ? 7 : 6} className={i === sel ? f.fAccent : f.fText} fillOpacity={0.9} />)}
      {sel !== null && <circle cx={X(points[sel][0])} cy={Y(points[sel][1])} r={11} className={f.sAccent} strokeWidth={2} />}
      <g ref={gripRef} data-grip="" className={f.grip}>
        {points.map(([x, y], i) => <circle key={i} cx={X(x)} cy={Y(y)} r={22} fill="transparent" />)}
      </g>
    </svg>
  </div>;

  const selLine = sel !== null && (() => {
    const [x, y] = points[sel], p = s.products[sel];
    return <div><b>選んだ点</b> ({fmt(x, 1)}, {fmt(scaled ? y / 100 : y, scaled ? 3 : 1)})：偏差の積 ({fmt(x - s.mx)}) × ({fmt((y - s.my) * k, dg)}) = {fmt(p * k, dg)}
      {p > 0 ? '（正：青）' : p < 0 ? '（負：赤）' : '（0）'}</div>;
  })();

  return (
    <DemoCard title={variant === 'basic' ? '点をドラッグして、偏差の積と共分散の変化を見る' : 'ボタンで点の並びを変えて、相関係数を見比べる'}>
      {variant === 'presets' && <div className={f.row}>
        {PRESETS.map(preset => <button key={preset.key} type="button" className={f.button} aria-pressed={samePoints(points, preset.points)}
          onClick={() => load(preset.points)}>{preset.label}</button>)}
      </div>}
      {figure}
      <div className={f.readout} aria-live="polite">
        <div><b>青の面積の合計</b> {fmt(s.blue * k, dg)} − <b>赤の面積の合計</b> {fmt(s.red * k, dg)} = <b>偏差の積の和</b> {fmt(s.sum * k, dg)}</div>
        {!scaled ? <>
          <div><b>共分散</b>（n で割る）= {fmt(s.sum)} ÷ {s.n} = {fmt(s.cov)}</div>
          <span className={f.big}>相関係数 r = {fmtR(s.r)}</span>
        </> : <>
          <div><b>元の単位</b>：共分散 {fmt(s.cov)}、相関係数 r = {fmtR(s.r)}</div>
          <div><b>y を 1/100 の単位に</b>：共分散 {fmt(s.cov / 100, 4)}（1/100 になる）、相関係数 r = {fmtR(s.r)}{s.r !== null && '（変わらない）'}</div>
        </>}
        {rest && <div><b>{s.n} 点すべて</b>：r = {fmtR(s.r)}　<b>この点を除いた {rest.n} 点</b>：r = {fmtR(rest.r)}</div>}
        {selLine || <div>点をタップすると、その点の長方形が濃くなります。</div>}
        {outlierHint && <div>{sel === OUTLIER ? '右上の離れた点を選んであります。' : '右上の離れた点を選んで、'}「この点を除く」を押すと、残り 7 点の r と比べられます。</div>}
      </div>
      {variant === 'presets' && <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={scaled} onClick={() => setScaled(!scaled)}>{scaled ? '単位を元に戻す' : '単位を 100 分の1 に'}</button>
        {sel !== null && <button type="button" className={f.button} aria-pressed={excluded === sel}
          onClick={() => setExcluded(excluded === sel ? null : sel)}>{excluded === sel ? 'この点を戻す' : 'この点を除く'}</button>}
      </div>}
    </DemoCard>
  );
}

function Simpson() {
  const [a, setA] = useState(2); // tenths of A's 1000 people shown on PC
  const [b, setB] = useState(8);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(280, width), h = 220;
  const g = { t: 22, b: 44 }, top = 30; // the bars' scale: 0-30%
  const Y = (pct: number) => h - g.b - (pct / top) * (h - g.t - g.b);
  const buyA = buyers(RATES.A, a), buyB = buyers(RATES.B, b);
  const left = 34, split = left + (w - left) * 0.6;
  const bw = Math.min(30, (split - left) / 6);
  const groups = [
    { name: 'PC', a: RATES.A.pc, b: RATES.B.pc, cx: left + (split - left) * 0.25 },
    { name: 'スマホ', a: RATES.A.phone, b: RATES.B.phone, cx: left + (split - left) * 0.75 },
  ];
  const overall = { a: buyA / 10, b: buyB / 10, cx: split + (w - split) / 2 };
  const pct = (x: number, digits: number) => `${fmt(x, digits)}%`;
  const bar = (x: number, value: number, digits: number, cls: string, label: string, bold: boolean, key: string) => <g key={key}>
    <rect x={x - bw / 2} y={Y(value)} width={bw} height={Y(0) - Y(value)} className={cls} />
    <text x={x} y={Y(value) - 5} textAnchor="middle" className={bold ? f.tText : f.tMuted} fontWeight={bold ? 700 : 400}>{pct(value, digits)}</text>
    <text x={x} y={Y(0) + 15} textAnchor="middle" className={f.tText}>{label}</text>
  </g>;
  const aWinsInEach = groups.every(gr => gr.a > gr.b);
  let status: string, tone: 'ok' | 'warn' | undefined;
  if (aWinsInEach && buyB > buyA) { status = 'シンプソンのパラドックス：全体では B が上に見えます'; tone = 'warn'; }
  else if (buyA > buyB) { status = '全体でも A が上です（端末別と同じ結論）。'; tone = 'ok'; }
  else { status = '全体では A と B の購入率が同じです。'; tone = undefined; }

  return (
    <DemoCard title="PC に表示した割合を動かして、全体の購入率を見る">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label="端末別と全体の、A と B の購入率の棒グラフ">
          {[0, 10, 20, 30].map(v => <g key={v}>
            <line x1={4} x2={w - 4} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={4} y={Y(v) - 3} className={f.tMuted}>{v}%</text>
          </g>)}
          <line x1={split} x2={split} y1={g.t - 8} y2={h - 6} className={`${f.sMuted} ${f.dash}`} />
          {groups.map(gr => <g key={gr.name}>
            {bar(gr.cx - bw * 0.75, gr.a, 0, f.fAccent, 'A', gr.a > gr.b, 'a')}
            {bar(gr.cx + bw * 0.75, gr.b, 0, f.fMuted, 'B', gr.b > gr.a, 'b')}
            <text x={gr.cx} y={h - 8} textAnchor="middle" className={f.tText}>{gr.name}</text>
          </g>)}
          {bar(overall.cx - bw * 0.9, overall.a, 1, f.fAccent, 'A', buyA > buyB, 'oa')}
          {bar(overall.cx + bw * 0.9, overall.b, 1, f.fMuted, 'B', buyB > buyA, 'ob')}
          <text x={overall.cx} y={h - 8} textAnchor="middle" className={f.tText} fontWeight={700}>全体</text>
        </svg>
      </div>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div className={f.readout}>
        <div><b>A</b>：PC {a * 100} 人・スマホ {1000 - a * 100} 人 → 購入 {fmt(buyA, 0)} 人（{pct(buyA / 10, 1)}）</div>
        <div><b>B</b>：PC {b * 100} 人・スマホ {1000 - b * 100} 人 → 購入 {fmt(buyB, 0)} 人（{pct(buyB / 10, 1)}）</div>
        <div>全体の購入率 = 購入率(PC) × 割合 + 購入率(スマホ) × (1 − 割合)</div>
      </div>
      <p className={f.readout}>A・B を PC に表示した割合（各 1000 人）</p>
      <DemoStepper label="A" valueText={`${a * 10}%`} min={0} max={100} step={10} value={a * 10} onChange={v => setA(Math.round(v / 10))} />
      <DemoStepper label="B" valueText={`${b * 10}%`} min={0} max={100} step={10} value={b * 10} onChange={v => setB(Math.round(v / 10))} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={a === 5 && b === 5} onClick={() => { setA(5); setB(5); }}>端末の構成をそろえる</button>
        <button type="button" className={f.button} aria-pressed={a === 2 && b === 8} onClick={() => { setA(2); setB(8); }}>最初に戻す</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'scatter-drag': () => <Scatter variant="basic" />,
  'scatter-drag:presets': () => <Scatter variant="presets" />,
  'simpson': () => <Simpson />,
};
