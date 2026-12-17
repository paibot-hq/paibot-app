import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, piText, snap } from '../linear-function/kit/format';
import { Arrow, C, Card, Choice, Clipped, Grip, Label, Plane, Stepper, curve, f, frame, range, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { BS, bText, crestX, openText, periodText, waveText } from './graph-math';

// trig/graph, steps 3 and 5 (wave): y = A sin B(x − p) + q (bold) over a thin dashed reference, its middle line y = q and
// one period shaded. A, p, q by the steppers, B by five buttons; scrub the figure sideways to move p, or drag the crest
// marked on the wave up and down to change A. "wave" compares with y = sin x; ":shift" starts on y = sin 2(x − π/6),
// compares with the same wave not moved (p = q = 0) and draws the move as arrows.

const W = {
  title: { ja: 'A を動かして、波の高さを見る', en: 'Move A and watch the height of the wave', zh: '改变 A，观察波的高度' },
  titleShift: { ja: 'p と q で、波を平行移動する', en: 'Translate the wave with p and q', zh: '用 p 和 q 平移波' },
  fig: { ja: '波のグラフ', en: 'Graph of the wave', zh: '波的图像' },
  B: { ja: 'B（x にかける数）', en: 'B (the number multiplying x)', zh: 'B（乘以 x 的数）' },
  flat: { ja: 'A = 0 では波になりません（振幅 0）', en: 'With A = 0 there is no wave (amplitude 0)', zh: 'A = 0 时不是波（振幅为 0）' },
  amp: { ja: '振幅', en: 'Amplitude', zh: '振幅' },
  period: { ja: '周期', en: 'Period', zh: '周期' },
  move: { ja: '平行移動：x 軸方向に {p}、y 軸方向に {q}', en: 'Translation: {p} along the x-axis, {q} along the y-axis', zh: '平移，沿 x 轴方向 {p}，沿 y 轴方向 {q}' },
  max: { ja: '最大値', en: 'Maximum', zh: '最大值' },
  min: { ja: '最小値', en: 'Minimum', zh: '最小值' },
  ref: { ja: '点線：', en: 'Dashed: ', zh: '虚线为 ' },
  band: { ja: '帯：1周期（x = p から p + 2π/B まで）', en: 'Band: one period (from x = p to p + 2π/B)', zh: '色带为一个周期（从 x = p 到 p + 2π/B）' },
  xdir: { ja: 'x 軸方向に p', en: 'p along x', zh: '沿 x 轴 p' },
  ydir: { ja: 'y 軸方向に q', en: 'q along y', zh: '沿 y 轴 q' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  more: { ja: 'p と q も動かす', en: 'Also move p and q', zh: '也改变 p 和 q' },
  grip: { ja: '波の山（上下に動かすと A が変わる）', en: 'A crest (move it up or down to change A)', zh: '波峰（上下移动改变 A）' },
} satisfies Record<string, T3>;
const TWO_PI = 2 * Math.PI;
type St = { A: number; B: number; k: number; q: number }; // p = k·π/12
const WAVE_PRESETS: St[] = [{ A: 3, B: 1, k: 0, q: 0 }, { A: 1, B: 3, k: 0, q: 0 }, { A: -0.5, B: 1, k: 0, q: 0 }];
const SHIFT_PRESETS: St[] = [{ A: 1, B: 2, k: 2, q: 0 }, { A: 1, B: 1, k: -3, q: 0 }, { A: 1, B: 1, k: -3, q: -1 }];

function Wave({ shift }: { shift?: boolean }) {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const presets = shift ? SHIFT_PRESETS : WAVE_PRESETS;
  const [st, setSt] = useState<St>(presets[0]);
  const { A, B, k, q } = st, p = k * Math.PI / 12;
  const put = (next: Partial<St>) => setSt(old => ({ ...old, ...next }));
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-TWO_PI, TWO_PI], y: [-6, 6] }, width, { h: Math.round(Math.min(width * 0.72, 340)) });
  const { X, Y } = fr;
  const svgRef = useRef<SVGSVGElement>(null);
  const from = useRef(k);
  const crest = p + (A >= 0 ? Math.PI / 2 : 3 * Math.PI / 2) / B; // a crest of the wave, moved into the window
  const period = TWO_PI / B;
  const cx = crest - Math.round(crest / period) * period;
  const handlers = useDrag(svgRef, fr, {
    onGrip: (_, __, y) => put({ A: (A < 0 ? -1 : 1) * clamp(snap(y - q, 0.5), 0.5, 3) }),
    onScrub: (dx, phase) => { if (phase === 'start') from.current = k; put({ k: clamp(Math.round(from.current + dx / (fr.sx * Math.PI / 12)), -12, 12) }); },
  });
  const ref = shift ? (x: number) => A * Math.sin(B * x) : (x: number) => Math.sin(x);
  const refText = shift ? waveText(A, B, 0, 0) : 'y = sin x';
  const open = shift ? openText(A, B, k, q) : null;
  const rx = shift ? crestX(A, B, p) : null;
  const top = Math.abs(A);
  const preset = presets.findIndex(o => o.A === A && o.B === B && o.k === k && o.q === q);
  const ticks = range(-4, 4).map(n => n * Math.PI / 2);
  const fill = (s: string, m: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, x) => m[x]);
  const steppers = <>
    <Stepper label="p" valueText={piText(k, 12)} value={k} min={-12} max={12} step={1} onChange={x => put({ k: x })} />
    <Stepper label="q" valueText={dec(q)} value={q} min={-2} max={2} step={0.5} onChange={x => put({ q: x })} />
  </>;
  return (
    <Card title={t(shift ? 'titleShift' : 'title')}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}>
        <Plane fr={fr} label={`${t('fig')} ${waveText(A, B, k, q)}`} svgRef={svgRef} handlers={handlers}
          grid={{ xTicks: ticks, xLabel: x => (Math.abs(x) > 1e-9 && Math.abs(x / Math.PI - Math.round(x / Math.PI)) < 1e-9 ? piText(Math.round(x / Math.PI), 1) : null), yLabel: 2 }}>
          <Clipped>
            <rect x={X(p)} y={fr.pad} width={Math.max(0, X(p + period) - X(p))} height={fr.h - 2 * fr.pad} className={f.fSoft} />
            <line x1={X(-TWO_PI)} x2={X(TWO_PI)} y1={Y(q)} y2={Y(q)} style={{ stroke: C.muted }} strokeWidth={1.2} strokeDasharray="6 4" />
            <path d={curve(fr, ref, -TWO_PI, TWO_PI, 400)} style={{ stroke: C.muted, fill: 'none' }} strokeWidth={1.5} strokeDasharray="2 4" />
            <path d={curve(fr, x => A * Math.sin(B * (x - p)) + q, -TWO_PI, TWO_PI, 500)} style={{ stroke: C.blue, fill: 'none' }} strokeWidth={3} />
          </Clipped>
          {rx !== null && (k !== 0 || q !== 0) && <>
            {k !== 0 && <Arrow x1={X(rx)} y1={Y(top)} x2={X(rx + p)} y2={Y(top)} color={C.orange} width={2} head={9} />}
            {q !== 0 && <Arrow x1={X(rx + p)} y1={Y(top)} x2={X(rx + p)} y2={Y(top + q)} color={C.orange} width={2} head={9} />}
            {k !== 0 && <Label x={(X(rx) + X(rx + p)) / 2} y={Y(top) - 7} anchor="middle" color={C.orange} size={11} weight={700}>{t('xdir')}</Label>}
            {q !== 0 && <Label x={X(rx + p) + 5} y={(Y(top) + Y(top + q)) / 2 + 4} color={C.orange} size={11} weight={700}>{t('ydir')}</Label>}
          </>}
          {A !== 0 && Math.abs(cx) <= TWO_PI && <>
            <circle cx={X(cx)} cy={Y(q + top)} r={5} style={{ fill: C.blue, stroke: C.bg }} strokeWidth={2} />
            <Grip id="A" cx={X(cx)} cy={Y(q + top)} r={18} label={t('grip')} onNudge={(_, dy) => put({ A: (A < 0 ? -1 : 1) * clamp(top + dy * 0.5, 0.5, 3) })} axis="y"
              value={{ now: A, min: -3, max: 3, text: `A = ${dec(A)}` }} />
          </>}
        </Plane>
      </div>
      <Choice label={t('presets')} value={preset} onChange={i => setSt(presets[i])} options={presets.map((o, i) => ({ key: i, label: waveText(o.A, o.B, o.k, o.q).replace('y = ', '') }))} />
      <div>
        <Stepper label="A" valueText={dec(A)} value={A} min={-3} max={3} step={0.5} onChange={x => put({ A: x })} />
        <Choice label={t('B')} value={B} onChange={x => put({ B: x })} options={BS.map(b => ({ key: b, label: `B = ${bText(b)}` }))} strip />
        {shift ? steppers : <details className={f.more}><summary>{t('more')}</summary>{steppers}</details>}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{open ? `${open} = ${waveText(A, B, k, q).replace('y = ', '')}` : waveText(A, B, k, q)}</span>
        {A === 0 ? <span className={f.warnLine}>{t('flat')}</span> : <>
          <span className={f.line}>{t('amp')} |A| = <b>{dec(top)}</b> · {t('period')} 2π/B = <b>{periodText(B)}</b></span>
          <span className={f.line}>{fill(t('move'), { p: piText(k, 12), q: dec(q) })}</span>
          <span className={f.line}>{t('max')} q + |A| = <b>{dec(q + top)}</b> · {t('min')} q − |A| = <b>{dec(q - top)}</b></span>
        </>}
        <span className={f.line}>{t('ref')}{refText} · {t('band')}</span>
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'wave': () => <Wave />,
  'wave:shift': () => <Wave shift />,
};
