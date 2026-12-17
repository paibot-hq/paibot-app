import { useId, useState, type ReactElement } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../ai-ds/demos/shared';
import { BEST, MEAN_RENT, ROOMS, errors, mean, mse, predict, total } from './rent-math';

// 課題1「家賃を予測する」's demos, one chart in six uses (the session's step names one by id):
//   predictor  the finished predictor: move the area, read the predicted rent (session 1)
//   data       the eight rooms as a table beside the chart (session 1)
//   line       y = ax + b with a and b on steppers (session 2)
//   errors     the same, with each room's error drawn and added up (session 3)
//   squares    errors added as they are and squared, with a "flat line" preset whose errors add up to 0 (session 4)
//   fit        find the a and b with the smallest mean squared error (session 5)

const X_MIN = 10, X_MAX = 60, Y_MIN = 0, Y_MAX = 16;
const A_MIN = -0.1, A_MAX = 0.4, B_MIN = 0, B_MAX = 10;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const man = (x: number, digits = 2) => `${fmt(x, digits)}万円`;

function Chart({ a, b, line = true, residuals = false, marker }: { a: number; b: number; line?: boolean; residuals?: boolean; marker?: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const clip = `rent-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const w = Math.max(280, width), h = Math.round(Math.min(340, w * 0.68));
  const g = { l: 40, r: 12, t: 14, b: 36 };
  const X = (x: number) => g.l + (x - X_MIN) / (X_MAX - X_MIN) * (w - g.l - g.r);
  const Y = (y: number) => h - g.b - (clamp(y, Y_MIN - 2, Y_MAX + 2) - Y_MIN) / (Y_MAX - Y_MIN) * (h - g.t - g.b);
  const e = errors(a, b);
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
      aria-label={`8部屋の広さと家賃の散布図${line ? `と、直線 y = ${fmt(a)}x + ${fmt(b)}` : ''}`}>
      <defs><clipPath id={clip}><rect x={g.l} y={g.t} width={w - g.l - g.r} height={h - g.t - g.b} /></clipPath></defs>
      {[0, 4, 8, 12, 16].map(y => <g key={y}>
        <line x1={g.l} x2={w - g.r} y1={Y(y)} y2={Y(y)} className={f.sLine} />
        <text x={g.l - 6} y={Y(y) + 4} textAnchor="end" className={f.tMuted}>{y}</text>
      </g>)}
      {[10, 20, 30, 40, 50, 60].map(x => <text key={x} x={X(x)} y={h - g.b + 16} textAnchor="middle" className={f.tMuted}>{x}</text>)}
      <text x={w - g.r} y={h - 4} textAnchor="end" className={f.tMuted}>広さ（m²）</text>
      <text x={4} y={g.t - 2} className={f.tMuted}>万円</text>
      <g clipPath={`url(#${clip})`}>
        {residuals && ROOMS.map((room, i) => <line key={i} x1={X(room.area)} x2={X(room.area)} y1={Y(room.rent)} y2={Y(predict(a, b, room.area))}
          className={e[i] >= 0 ? f.sOk : f.sError} strokeWidth={2.5} />)}
        {line && <line x1={X(X_MIN)} x2={X(X_MAX)} y1={Y(predict(a, b, X_MIN))} y2={Y(predict(a, b, X_MAX))} className={f.sAccent} strokeWidth={2.5} />}
        {marker !== undefined && <g>
          <line x1={X(marker)} x2={X(marker)} y1={Y(Y_MIN)} y2={Y(predict(a, b, marker))} className={`${f.sMuted} ${f.dash}`} />
          <line x1={g.l} x2={X(marker)} y1={Y(predict(a, b, marker))} y2={Y(predict(a, b, marker))} className={`${f.sMuted} ${f.dash}`} />
          <circle cx={X(marker)} cy={Y(predict(a, b, marker))} r={7} className={f.fAccent} />
        </g>}
      </g>
      {ROOMS.map((room, i) => <circle key={i} cx={X(room.area)} cy={Y(room.rent)} r={5} className={f.fText} />)}
    </svg>
  </div>;
}

function Predictor() {
  const [area, setArea] = useState(25);
  return <DemoCard title="完成形の予測器：広さを動かす">
    <Chart a={BEST.a} b={BEST.b} marker={area} />
    <p className={f.status} aria-live="polite">{area}m² の部屋の家賃の予測は {man(predict(BEST.a, BEST.b, area), 1)}</p>
    <DemoStepper label="広さ（m²）" valueText={`${area}`} min={15} max={60} step={1} bump={5} value={area} onChange={x => setArea(clamp(Math.round(x), 15, 60))} />
  </DemoCard>;
}

function Data() {
  return <DemoCard title="AIの先生になる8部屋">
    <table style={{ width: '100%', borderCollapse: 'collapse', fontVariantNumeric: 'tabular-nums' }}>
      <thead><tr><th style={{ textAlign: 'left' }}>部屋</th><th style={{ textAlign: 'right' }}>広さ（m²）</th><th style={{ textAlign: 'right' }}>家賃（万円）</th></tr></thead>
      <tbody>{ROOMS.map((room, i) => <tr key={i} style={{ borderTop: '1px solid var(--line)' }}>
        <td>{i + 1}</td><td style={{ textAlign: 'right' }}>{room.area}</td><td style={{ textAlign: 'right' }}>{fmt(room.rent, 1)}</td>
      </tr>)}</tbody>
    </table>
    <p className={f.readout}>この表は練習用に作った例で、実在の部屋ではありません。</p>
  </DemoCard>;
}

// a and b on steppers, shared by line, errors, squares and fit.
function useLine(start: { a: number; b: number }) {
  const [a, setA] = useState(start.a);
  const [b, setB] = useState(start.b);
  const controls = <>
    <DemoStepper label="a（傾き）" valueText={fmt(a)} min={A_MIN} max={A_MAX} step={0.01} value={a} onChange={x => setA(clamp(x, A_MIN, A_MAX))} />
    <DemoStepper label="b（切片）" valueText={fmt(b)} min={B_MIN} max={B_MAX} step={0.05} bump={0.1} value={b} onChange={x => setB(clamp(x, B_MIN, B_MAX))} />
  </>;
  const set = (next: { a: number; b: number }) => { setA(next.a); setB(next.b); };
  return { a, b, controls, set };
}

function Line() {
  const { a, b, controls, set } = useLine({ a: 0.2, b: 2 });
  return <DemoCard title="a と b を動かして、直線を変える">
    <Chart a={a} b={b} />
    <p className={f.status} aria-live="polite">y = {fmt(a)}x + {fmt(b)}　→　40m² なら {fmt(a)} × 40 + {fmt(b)} = {man(predict(a, b, 40))}</p>
    {controls}
    <div className={f.row}><button type="button" className={f.button} onClick={() => set({ a: 0.2, b: 2 })}>はじめの直線に戻す</button></div>
  </DemoCard>;
}

function Errors() {
  const { a, b, controls } = useLine({ a: 0.2, b: 2 });
  const e = errors(a, b);
  return <DemoCard title="点から直線までの縦の線が、外れ">
    <Chart a={a} b={b} residuals />
    <p className={f.readout}>緑は予測が安すぎ（外れがプラス）、赤は高すぎ（マイナス）。</p>
    <p className={f.readout} style={{ wordBreak: 'keep-all' }}>外れ：{e.map(x => fmt(x)).join('、')}</p>
    <p className={f.status} aria-live="polite">外れの合計 Σe = {fmt(total(e))}　外れの平均 = {fmt(mean(e))}</p>
    {controls}
  </DemoCard>;
}

const PRESETS = [['横一直線（y = 8.65）', { a: 0, b: MEAN_RENT }], ['前回の直線（y = 0.2x + 2）', BEST]] as const;

function Squares() {
  const { a, b, controls, set } = useLine({ a: 0.2, b: 2 });
  const e = errors(a, b);
  const sum = total(e), square = mse(a, b);
  return <DemoCard title="そのまま足すか、二乗して足すか">
    <Chart a={a} b={b} residuals />
    <div className={f.row}>
      {PRESETS.map(([label, value]) => <button key={label} type="button" className={f.button}
        aria-pressed={Math.abs(a - value.a) < 1e-9 && Math.abs(b - value.b) < 1e-9} onClick={() => set(value)}>{label}</button>)}
    </div>
    <p className={f.readout}>外れの合計 <b>{fmt(sum)}</b>　外れの平均 <b>{fmt(mean(e))}</b></p>
    <p className={f.status} aria-live="polite">二乗誤差の平均 {fmt(square, 3)}</p>
    {controls}
  </DemoCard>;
}

const BEST_MSE = mse(BEST.a, BEST.b);

function Fit() {
  const { a, b, controls, set } = useLine({ a: 0.05, b: 6 });
  const [shown, setShown] = useState(false);
  const value = mse(a, b);
  const close = value < BEST_MSE + 0.01;
  const status = close ? `平均二乗誤差 ${fmt(value, 3)}：いちばん小さいところに着きました。`
    : value < 0.2 ? `平均二乗誤差 ${fmt(value, 3)}：かなりいい線です。あと少し。`
      : `平均二乗誤差 ${fmt(value, 3)}`;
  return <DemoCard title="平均二乗誤差がいちばん小さい直線を探す">
    <Chart a={a} b={b} residuals />
    <p className={f.status} data-tone={close ? 'ok' : undefined} aria-live="polite">{status}</p>
    <div aria-hidden="true" style={{ height: 10, borderRadius: 5, background: 'var(--line)', overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${clamp(100 * Math.log10(1 + value) / Math.log10(1 + 20), 2, 100)}%`, background: close ? 'var(--success)' : 'var(--accent)' }} />
    </div>
    <p className={f.readout}>棒が短いほど、外れが小さい直線です。</p>
    {controls}
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => { set(BEST); setShown(true); }}>答えの直線を見る</button>
    </div>
    {shown && <p className={f.readout}>いちばん小さいのは a = 0.20、b = 2.00 のときで、平均二乗誤差は {fmt(BEST_MSE, 3)} です。</p>}
  </DemoCard>;
}

const DEMOS: Record<string, () => ReactElement> = {
  predictor: Predictor, data: Data, line: Line, errors: Errors, squares: Squares, fit: Fit,
};

export default function RentLab({ id }: { id: string }) {
  const Demo = DEMOS[id];
  return Demo ? <Demo /> : null;
}

// The finished predictor as a still picture, for the workshop's card and page.
export function RentPreview() {
  return <Chart a={BEST.a} b={BEST.b} />;
}
