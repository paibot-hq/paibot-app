import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { MI_PRESETS, entropies, independent, miDigits, miFormulaAddsUp, miText } from './entropy-math';
import { BitScale, JointPresets, JointSliders, JointTable, Segments, bitsMax, purple, swatch, useJoint } from './entropy';

// info/mutual-information's demos. venn-band (step 2): the same 2×2 table and controls as info/entropy's joint-table, shown
// as a Venn diagram drawn with exact lengths: H(X|Y), I(X;Y), H(Y|X) end to end (the whole is H(X, Y)), H(X) bracketed above
// and H(Y) below.

function VennBand() {
  const state = useJoint(MI_PRESETS, 2);
  const e = entropies(state.j);
  const indep = independent(state.j);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = width, pad = 10, X = (v: number) => pad + Math.min(v, bitsMax) / bitsMax * (w - 2 * pad);
  // The parts as drawn: when independent the overlap is exactly 0 (no purple).
  const i = indep ? 0 : e.i, hxGy = indep ? e.hx : e.hxGy, hyGx = indep ? e.hy : e.hyGx;
  const empty = e.hxy < 1e-9;
  const d = miDigits(state.j, e.i);
  // The preset 会員とクーポン（例題2）while still exact: I ≈ 0.1245, whose 3-decimal 0.125 reads as 0.13 beside the
  // worked answer 0.12.
  const coupon = state.preset !== null && MI_PRESETS[state.preset].label.startsWith('会員');
  const bracket = (from: number, to: number, y: number, up: boolean, label: string) => {
    if (to - from < 1e-9) return null;
    const x1 = X(from), x2 = X(to), tip = up ? y + 6 : y - 6;
    return <g>
      <path d={`M${x1},${tip} V${y} H${x2} V${tip}`} className={f.sText} strokeWidth={1.4} />
      <text x={(x1 + x2) / 2} y={up ? y - 5 : y + 15} textAnchor="middle" className={f.tText}>{label}</text>
    </g>;
  };
  let status: string, tone: 'ok' | undefined;
  if (indep) { status = 'I(X;Y) = 0：X と Y は独立です'; tone = 'ok'; }
  else if (e.i < 0.0005) status = '0 に近いですが 0 ではありません（独立ではない）';
  else status = `重なり I(X;Y) = ${miText(state.j, e.i)} ビット：片方を知ると、もう片方の迷いがこれだけ減ります。`;

  return (
    <DemoCard title="表の確率を変えて、帯の3つの部分の長さを確かめる">
      <JointPresets presets={MI_PRESETS} state={state} />
      <div style={{ overflowX: 'auto' }}><JointTable j={state.j} /></div>
      <div ref={ref} className={f.svgWrap}>
        {empty ? <p className={f.status}>X も Y も値が決まっていて、迷いは 0 ビットです</p>
          : <svg width={w} height={112} viewBox={`0 0 ${w} 112`} role="img"
            aria-label={`H(X|Y) ${fmt(hxGy, 3)}、I(X;Y) ${miText(state.j, e.i)}、H(Y|X) ${fmt(hyGx, 3)} を並べた帯`}>
            {bracket(0, e.hx, 18, true, 'H(X)')}
            <rect x={X(0)} y={30} width={X(bitsMax) - X(0)} height={24} rx={3} style={{ fill: 'var(--line)', opacity: 0.5 }} />
            <Segments parts={[{ key: 'x', v: hxGy, fill: 'var(--accent)' }, { key: 'i', v: i, fill: purple }, { key: 'y', v: hyGx, fill: 'var(--error)' }]} X={X} y={30} h={24} />
            {bracket(hxGy, hxGy + i + hyGx, 66, false, 'H(Y)')}
            <BitScale X={X} y={92} w={w} />
          </svg>}
      </div>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div className={f.readout}>
        <div><span style={swatch('var(--accent)')} /><b>H(X|Y)</b> = {fmt(hxGy, 3)}　<span style={swatch(purple)} /><b>I(X;Y)</b> = {miText(state.j, e.i)}　<span style={swatch('var(--error)')} /><b>H(Y|X)</b> = {fmt(hyGx, 3)}</div>
        <div><b>H(X)</b> = {fmt(e.hx, d)}　<b>H(Y)</b> = {fmt(e.hy, d)}　<b>H(X, Y)</b> = {fmt(e.hxy, d)}（単位はビット）</div>
        <div>I(X;Y) = H(X) + H(Y) − H(X, Y) = {fmt(e.hx, d)} + {fmt(e.hy, d)} − {fmt(e.hxy, d)} = {miText(state.j, e.i)}</div>
        {!miFormulaAddsUp(state.j, e) && <div style={{ fontSize: '.85rem', color: 'var(--muted)' }}>数字は四捨五入なので、{d === 5 ? '0.00001' : '0.001'} ずれることがあります。</div>}
        {coupon && <div>丸める前は I(X;Y) = {e.i.toFixed(4)}… で、小数第2位までなら例題2の答えと同じ 0.12 ビットです。</div>}
      </div>
      <JointSliders state={state} />
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'venn-band': () => <VennBand />,
};
