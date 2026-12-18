import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { MI_PRESETS, entropies, independent, miDigits, miFormulaAddsUp, miText } from './entropy-math';
import { BitScale, JointPresets, JointSliders, JointTable, Segments, bitsMax, purple, swatch, useJoint } from './entropy';

// info/mutual-information's demos. venn-band (step 2): the same 2×2 table and controls as info/entropy's joint-table, shown
// as a Venn diagram drawn with exact lengths: H(X|Y), I(X;Y), H(Y|X) end to end (the whole is H(X, Y)), H(X) bracketed above
// and H(Y) below.

const T_JA = {
  independent: 'I(X;Y) = 0：X と Y は独立です',
  nearZero: '0 に近いですが 0 ではありません（独立ではない）',
  overlap: (v: string) => `重なり I(X;Y) = ${v} ビット：片方を知ると、もう片方の迷いがこれだけ減ります。`,
  title: '表の確率を変えて、帯の3つの部分の長さを確かめる',
  empty: 'X も Y も値が決まっていて、迷いは 0 ビットです',
  aria: (a: string, b: string, c: string) => `H(X|Y) ${a}、I(X;Y) ${b}、H(Y|X) ${c} を並べた帯`,
  sep: '　', unit: '（単位はビット）',
  rounding: (x: string) => `数字は四捨五入なので、${x} ずれることがあります。`,
  coupon: (v: string) => `丸める前は I(X;Y) = ${v}… で、小数第2位までなら例題2の答えと同じ 0.12 ビットです。`,
};

const T: Record<Lang, typeof T_JA> = {
  ja: T_JA,
  en: {
    independent: 'I(X;Y) = 0: X and Y are independent',
    nearZero: 'Close to 0, but not 0 (not independent)',
    overlap: (v: string) => `Overlap I(X;Y) = ${v} bits: knowing one reduces the uncertainty about the other by this much.`,
    title: "Change the probabilities in the table and check the lengths of the bar's 3 parts",
    empty: 'The values of X and Y are both certain: the uncertainty is 0 bits',
    aria: (a: string, b: string, c: string) => `A bar of H(X|Y) ${a}, I(X;Y) ${b} and H(Y|X) ${c} laid end to end`,
    sep: '\u2003', unit: ' (in bits)',
    rounding: (x: string) => `The numbers are rounded, so they may be off by ${x}.`,
    coupon: (v: string) => `Before rounding, I(X;Y) = ${v}…; to 2 decimal places that's 0.12 bits, the same as the answer to Example 2.`,
  },
  zh: {
    independent: 'I(X;Y) = 0：X 与 Y 相互独立',
    nearZero: '接近 0，但不是 0（不独立）',
    overlap: (v: string) => `重叠部分 I(X;Y) = ${v} 比特：知道其中一个，另一个的不确定性就减少这么多。`,
    title: '改变表中的概率，确认条带 3 个部分的长度',
    empty: 'X 和 Y 的值都已确定，不确定性为 0 比特',
    aria: (a: string, b: string, c: string) => `由 H(X|Y) ${a}、I(X;Y) ${b}、H(Y|X) ${c} 依次排成的条带`,
    sep: '　', unit: '（单位：比特）',
    rounding: (x: string) => `数字经过四舍五入，可能相差 ${x}。`,
    coupon: (v: string) => `四舍五入前 I(X;Y) = ${v}…，保留到小数点后第 2 位就是 0.12 比特，与例题 2 的答案相同。`,
  },
};

function VennBand() {
  const lang = useLang(), t = T[lang];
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
  const coupon = state.preset !== null && MI_PRESETS[state.preset].label.ja.startsWith('会員');
  const bracket = (from: number, to: number, y: number, up: boolean, label: string) => {
    if (to - from < 1e-9) return null;
    const x1 = X(from), x2 = X(to), tip = up ? y + 6 : y - 6;
    return <g>
      <path d={`M${x1},${tip} V${y} H${x2} V${tip}`} className={f.sText} strokeWidth={1.4} />
      <text x={(x1 + x2) / 2} y={up ? y - 5 : y + 15} textAnchor="middle" className={f.tText}>{label}</text>
    </g>;
  };
  let status: string, tone: 'ok' | undefined;
  if (indep) { status = t.independent; tone = 'ok'; }
  else if (e.i < 0.0005) status = t.nearZero;
  else status = t.overlap(miText(state.j, e.i, lang));

  return (
    <DemoCard title={t.title}>
      <JointPresets presets={MI_PRESETS} state={state} />
      <div style={{ overflowX: 'auto' }}><JointTable j={state.j} /></div>
      <div ref={ref} className={f.svgWrap}>
        {empty ? <p className={f.status}>{t.empty}</p>
          : <svg width={w} height={112} viewBox={`0 0 ${w} 112`} role="img"
            aria-label={t.aria(fmt(hxGy, 3), miText(state.j, e.i, lang), fmt(hyGx, 3))}>
            {bracket(0, e.hx, 18, true, 'H(X)')}
            <rect x={X(0)} y={30} width={X(bitsMax) - X(0)} height={24} rx={3} style={{ fill: 'var(--line)', opacity: 0.5 }} />
            <Segments parts={[{ key: 'x', v: hxGy, fill: 'var(--accent)' }, { key: 'i', v: i, fill: purple }, { key: 'y', v: hyGx, fill: 'var(--error)' }]} X={X} y={30} h={24} />
            {bracket(hxGy, hxGy + i + hyGx, 66, false, 'H(Y)')}
            <BitScale X={X} y={92} w={w} />
          </svg>}
      </div>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div className={f.readout}>
        <div><span style={swatch('var(--accent)')} /><b>H(X|Y)</b> = {fmt(hxGy, 3)}{t.sep}<span style={swatch(purple)} /><b>I(X;Y)</b> = {miText(state.j, e.i, lang)}{t.sep}<span style={swatch('var(--error)')} /><b>H(Y|X)</b> = {fmt(hyGx, 3)}</div>
        <div><b>H(X)</b> = {fmt(e.hx, d)}{t.sep}<b>H(Y)</b> = {fmt(e.hy, d)}{t.sep}<b>H(X, Y)</b> = {fmt(e.hxy, d)}{t.unit}</div>
        <div>I(X;Y) = H(X) + H(Y) − H(X, Y) = {fmt(e.hx, d)} + {fmt(e.hy, d)} − {fmt(e.hxy, d)} = {miText(state.j, e.i, lang)}</div>
        {!miFormulaAddsUp(state.j, e) && <div style={{ fontSize: '.85rem', color: 'var(--muted)' }}>{t.rounding(d === 5 ? '0.00001' : '0.001')}</div>}
        {coupon && <div>{t.coupon(e.i.toFixed(4))}</div>}
      </div>
      <JointSliders state={state} />
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'venn-band': () => <VennBand />,
};
