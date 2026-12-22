import type { KakomonFigureId } from './problems';
import styles from './kakomon.module.css';

// The figures of the past questions, drawn again as SVG after the printed ones (each problem says so in `changes`).

// 令和6年度 問19: the points of the scatter plot, read off the paper (x to the right, y up).
const POINTS: readonly [number, number][] = [
  [13, 57], [17, 52], [29, 55], [27, 48], [28, 42], [36, 53], [40, 45], [45, 48], [48, 56], [41, 37], [49, 33], [56, 43], [57, 52],
  [65, 54], [57, 26], [65, 38], [67, 31], [67, 23], [73, 16], [75, 41], [82, 49], [79, 35], [79, 26], [87, 37], [93, 39], [89, 21],
  [97, 30], [99, 25], [97, 15], [108, 28], [108, 21], [108, 10], [119, 11],
];
function Scatter() {
  const x = (value: number) => 40 + value * 1.9;
  const y = (value: number) => 190 - value * 1.9;
  return <svg viewBox="0 0 320 215" role="img" aria-label="横軸 x、縦軸 y の散布図。点は左上から右下へ、帯のように並んでいる。">
    <path className={styles.axis} d="M40 190 H300 M292 185 L300 190 L292 195 M40 190 V12 M35 20 L40 12 L45 20" />
    <text x="26" y="24" className={styles.italic}>y</text>
    <text x="290" y="210" className={styles.italic}>x</text>
    <text x="28" y="206">0</text>
    {POINTS.map(([px, py], at) => <circle key={at} cx={x(px)} cy={y(py)} r="3.4" className={styles.dot} />)}
  </svg>;
}

// 平成30年度 春期 問2: 5 by 4 blocks, P at the lower left, Q at the upper right, R two right and two up from P.
function Paths() {
  const x = (column: number) => 40 + column * 48;
  const y = (row: number) => 150 - row * 30;
  const dots: [string, number, number, number, number][] = [['P', 0, 0, -18, 14], ['R', 2, 2, -16, -8], ['Q', 5, 4, 9, -4]];
  return <svg viewBox="0 0 320 180" role="img" aria-label="横5区画、縦4区画の格子。左下がP、右上がQ。RはPから右に2、上に2の交点。">
    {[0, 1, 2, 3, 4, 5].map(column => <path key={`c${column}`} className={styles.axis} d={`M${x(column)} ${y(0)} V${y(4)}`} />)}
    {[0, 1, 2, 3, 4].map(row => <path key={`r${row}`} className={styles.axis} d={`M${x(0)} ${y(row)} H${x(5)}`} />)}
    {dots.map(([name, column, row, dx, dy]) => <g key={name}>
      <circle cx={x(column)} cy={y(row)} r="5" className={styles.dot} />
      <text x={x(column) + dx} y={y(row) + dy}>{name}</text>
    </g>)}
  </svg>;
}

// 令和元年度 秋期 問5: the four curves of the choices, side by side. A curve is given by its height (0 to 1) over the values shown.
const bell = (value: number, mean: number, sd: number) => Math.exp(-((value - mean) ** 2) / (2 * sd * sd));
interface Curve { label: string; from: number; to: number; height: (value: number) => number; marks: number[]; span?: [number, number] }
const CURVES: readonly Curve[] = [
  { label: 'ア', from: 28, to: 92, height: v => bell(v, 60, 10), marks: [60, 70], span: [60, 70] },
  { label: 'イ', from: 28, to: 92, height: v => bell(v, 60, 5), marks: [55, 60, 65], span: [55, 65] },
  { label: 'ウ', from: 0, to: 85, height: v => .4 * bell(v, 10, 5) + bell(v, 60, 9) + .14 * bell(v, 32, 14), marks: [10, 60] },
  { label: 'エ', from: 28, to: 92, height: v => v < 60 ? .38 + .62 * bell(v, 60, 11) : bell(v, 60, 7), marks: [50, 60], span: [50, 60] },
];
function Normal({ curve }: { curve: Curve }) {
  const x = (value: number) => 12 + (value - curve.from) / (curve.to - curve.from) * 176;
  const y = (height: number) => 112 - height * 88;
  const steps = Array.from({ length: 89 }, (_, at) => curve.from + (curve.to - curve.from) * at / 88);
  const line = steps.map((value, at) => `${at ? 'L' : 'M'}${x(value).toFixed(1)} ${y(curve.height(value)).toFixed(1)}`).join('');
  const described = `${curve.label}のグラフ。目盛りは${curve.marks.join('、')}${curve.span ? `、${curve.span[0]}から${curve.span[1]}までの幅が10` : ''}。`;
  // Marks close together are set at two heights so that their numbers do not run into each other on a phone.
  const crowded = curve.marks.length > 2;
  return <svg viewBox="0 0 200 150" role="img" aria-label={described}>
    <text x="6" y="16" className={styles.figureLabel}>{curve.label}</text>
    <path className={styles.axis} d="M8 112 H192" />
    <path className={styles.curve} d={line} />
    {curve.marks.map((mark, at) => <g key={mark}>
      <path className={styles.dotted} d={`M${x(mark)} 112 V${y(curve.height(mark))}`} />
      <text x={x(mark)} y={crowded && at === 1 ? 143 : 128} textAnchor="middle">{mark}</text>
    </g>)}
    {curve.span && <>
      <path className={styles.axis} d={`M${x(curve.span[0])} 104 H${x(curve.span[1])}`} />
      {/* Inside the bell, or clear of a narrow one, so that the curve does not run through it. */}
      <text x={crowded ? x(curve.span[1] + 9) : x(curve.span[0]) - 5} y="106" textAnchor={crowded ? 'start' : 'end'}>幅10</text>
    </>}
  </svg>;
}
const Normals = () => <div className={styles.panels}>{CURVES.map(curve => <Normal key={curve.label} curve={curve} />)}</div>;

const FIGURES: Record<KakomonFigureId, () => React.JSX.Element> = { scatter: Scatter, paths: Paths, normals: Normals };
export default function KakomonFigure({ id }: { id: KakomonFigureId }) {
  const Figure = FIGURES[id];
  return <div className={styles.figure}><Figure /></div>;
}
