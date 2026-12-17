import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, vec } from '../linear-function/kit/format';
import { Arrow, C, Card, Choice, Grip, Label, Plane, Stepper, f, frame, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';

// vector/components, step 3 (add-scale): a (blue) and b (orange) from the origin, their tips dragged on the integer grid
// (−3…3); a + b or a − b (green, b or −b joined to a's tip) and k a (purple), each worked out component by component.

const W = {
  title: { ja: '成分ごとに、足す・引く・実数倍する', en: 'Add, subtract and scale, component by component', zh: '按坐标相加、相减、数乘' },
  fig: { ja: 'ベクトル a、b と和・差・実数倍', en: 'Vectors a and b, their sum or difference, and k a', zh: '向量 a、b 及其和、差与数乘' },
  op: { ja: '計算', en: 'Operation', zh: '运算' },
  zero: { ja: '零ベクトル（大きさ 0、向きはない）', en: 'the zero vector (length 0, no direction)', zh: '零向量（长度 0，没有方向）' },
  zeroShort: { ja: '零ベクトル', en: 'zero vector', zh: '零向量' },
  k0: { ja: '0a は零ベクトル', en: '0a is the zero vector', zh: '0a 是零向量' },
  grip: { ja: '{v} の先（ドラッグか矢印キーで動かす）', en: 'Tip of {v} (drag it or use the arrow keys)', zh: '{v} 的终点（拖动或用方向键移动）' },
} satisfies Record<string, T3>;
type V = readonly [number, number];
const paren = (x: number) => (x < 0 ? `(${dec(x)})` : dec(x));
const isZero = (v: V) => v[0] === 0 && v[1] === 0;

function AddScale() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [[a, b], setAB] = useState<readonly [V, V]>([[2, 1], [-1, 3]]);
  const [mode, setMode] = useState<'plus' | 'minus'>('plus');
  const minus = mode === 'minus';
  const [k, setK] = useState(1.5);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-6, 6], y: [-6, 6] }, Math.min(width, 420), { equal: true });
  const { X, Y } = fr;
  const put = (key: string, x: number, y: number) => {
    const p: V = [clamp(Math.round(x), -3, 3), clamp(Math.round(y), -3, 3)];
    setAB(([aa, bb]) => (key === 'a' ? [p, bb] : [aa, p]));
  };
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: put });
  const s = minus ? -1 : 1;
  const r: V = [a[0] + s * b[0], a[1] + s * b[1]];
  const ka: V = [k * a[0], k * a[1]];
  const same = a[0] === b[0] && a[1] === b[1];
  const op = minus ? 'a − b' : 'a + b';
  const len2 = a[0] ** 2 + a[1] ** 2, len = Math.sqrt(len2);
  // Labels at the tips, each kept 24px below one that is too close, and turned inwards at the frame.
  const placed: { x: number; y: number }[] = [];
  const tipLabel = (key: string, v: V, text: string, color: string) => {
    let x = X(v[0]) + (v[0] >= 0 ? 8 : -8), y = Y(v[1]) + (v[1] >= 0 ? -8 : 16);
    while (placed.some(p => Math.abs(p.x - x) < 40 && Math.abs(p.y - y) < 24)) y += 24;
    placed.push({ x, y });
    return <Label key={key} x={x} y={y} anchor={v[0] >= 0 ? 'start' : 'end'} color={color} weight={700} px={X(v[0])} py={Y(v[1])}>{text}</Label>;
  };
  const vecArrow = (v: V, color: string, w = 2.8, from: V = [0, 0], dash?: boolean) =>
    isZero(v) && from[0] === 0 && from[1] === 0 ? <circle cx={X(0)} cy={Y(0)} r={5} style={{ fill: color }} />
      : <Arrow x1={X(from[0])} y1={Y(from[1])} x2={X(from[0] + v[0])} y2={Y(from[1] + v[1])} color={color} width={w} dash={dash} />;
  const bOff = same ? 14 : 0;
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: a ${vec(a)}, b ${vec(b)}`} svgRef={svgRef} handlers={handlers} grid={{ label: 2 }}>
          {!minus && !isZero(a) && !isZero(b) && <>
            <line x1={X(b[0])} y1={Y(b[1])} x2={X(r[0])} y2={Y(r[1])} style={{ stroke: C.muted }} strokeWidth={1.2} strokeDasharray="2 4" />
          </>}
          {!isZero(b) && vecArrow([s * b[0], s * b[1]], C.orange, 2, a, true)}
          {vecArrow(r, C.green, 4.5)}
          {vecArrow(b, C.orange)}
          {vecArrow(a, C.blue)}
          {!isZero(a) && k !== 0 && <Arrow x1={X(0)} y1={Y(0)} x2={X(ka[0])} y2={Y(ka[1])} color={C.purple} width={1.6} head={8} />}
          {tipLabel('a', a, isZero(a) ? (same ? 'a = b = 0' : 'a = 0') : isZero(b) ? `a = ${op}` : same ? 'a = b' : 'a', C.blue)}
          {!same && tipLabel('b', b, isZero(b) ? 'b = 0' : 'b', C.orange)}
          {isZero(r) ? tipLabel('r', r, `${op} = ${t('zeroShort')}`, C.green) : !isZero(b) && tipLabel('r', r, op, C.green)}
          {!isZero(a) && k !== 0 && tipLabel('ka', ka, `${dec(k)}a`, C.purple)}
          <Grip id="a" cx={X(a[0])} cy={Y(a[1])} r={16} label={t('grip').replace('{v}', 'a')} onNudge={(dx, dy) => put('a', a[0] + dx, a[1] + dy)}
            value={{ now: a[0], min: -3, max: 3, text: `a = ${vec(a)}` }} />
          <Grip id="b" cx={X(b[0]) + bOff} cy={Y(b[1]) + bOff} r={16} label={t('grip').replace('{v}', 'b')} onNudge={(dx, dy) => put('b', b[0] + dx, b[1] + dy)}
            value={{ now: b[0], min: -3, max: 3, text: `b = ${vec(b)}` }} />
          {same && <circle cx={X(b[0]) + bOff} cy={Y(b[1]) + bOff} r={6} style={{ fill: C.bg, stroke: C.orange }} strokeWidth={2.5} />}
        </Plane>
      </div>
      <Choice label={t('op')} value={mode} onChange={setMode} options={[{ key: 'plus', label: 'a + b' }, { key: 'minus', label: 'a − b' }]} />
      <Stepper label="k" valueText={dec(k)} value={k} min={-2} max={2} step={0.5} onChange={setK} />
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>a = {vec(a)}{isZero(a) ? ` — ${t('zero')}` : ''}</span>
        <span className={f.line}>b = {vec(b)}</span>
        <span className={f.big}>{op} = ({dec(a[0])} {minus ? '−' : '+'} {paren(b[0])}, {dec(a[1])} {minus ? '−' : '+'} {paren(b[1])}) = {vec(r)}{isZero(r) ? ` (${t('zeroShort')})` : ''}</span>
        <span className={f.line}>|a| = √({paren(a[0])}² + {paren(a[1])}²) = {Number.isInteger(len) ? dec(len) : `√${len2} ≈ ${dec(len)}`}</span>
        <span className={f.line}>{dec(k)}a = {vec(ka)}{k === 0 ? ` — ${t('k0')}` : ''}</span>
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'add-scale': () => <AddScale />,
};
