import { useRef, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clamp, dec, eqText, exact, vec } from '../linear-function/kit/format';
import { Arrow, C, Card, Choice, Clipped, Grip, Label, Plane, f, frame, useDrag, useLoc, type T3 } from '../linear-function/kit/plane';
import { split } from './gram-schmidt-math';

// inner-product/gram-schmidt, step 1 (subtract): u (blue) and v (black), their tips dragged on the integer grid (−4…4);
// the projection proj_u v (green) and the remainder v − proj_u v (red, from the green tip to v's, and faintly from the
// origin), with a right-angle mark at the green tip.

const W = {
  title: { ja: '正射影を引いた残りは、u と直角', en: 'What is left after the projection is perpendicular to u', zh: '减去正射影后剩下的部分与 u 垂直' },
  fig: { ja: 'u、v と正射影、引いた残り', en: 'u, v, the projection and the remainder', zh: 'u、v、正射影与剩余部分' },
  presets: { ja: '例', en: 'Examples', zh: '示例' },
  first: { ja: '最初の向き', en: 'Start', zh: '最初的方向' },
  orth: { ja: '直交', en: 'Orthogonal', zh: '正交' },
  par: { ja: '平行', en: 'Parallel', zh: '平行' },
  coef: { ja: '係数', en: 'coefficient', zh: '系数' },
  isOrth: { ja: 'v はもともと u と直交しています', en: 'v is already orthogonal to u', zh: 'v 本来就与 u 正交' },
  isPar: { ja: 'v は u の向きの成分だけです（1次従属）', en: 'v has only a component along u (linearly dependent)', zh: 'v 只有沿 u 方向的分量（线性相关）' },
  v0: { ja: 'v = 0 なので、正射影も残りも 0 です', en: 'v = 0, so the projection and the remainder are both 0', zh: 'v = 0，所以正射影和剩余部分都是 0' },
  u0: { ja: 'u = 0 では正射影を定められません', en: 'With u = 0 the projection is not defined', zh: 'u = 0 时无法定义正射影' },
  grip: { ja: '{v} の先（ドラッグか矢印キーで動かす）', en: 'Tip of {v} (drag it or use the arrow keys)', zh: '{v} 的终点（拖动或用方向键移动）' },
} satisfies Record<string, T3>;
type V = readonly [number, number];
const PRESETS: readonly (readonly [V, V])[] = [[[3, 1], [1, 3]], [[2, 1], [-1, 2]], [[2, 1], [4, 2]]];
const isZero = (v: V) => Math.abs(v[0]) < 1e-12 && Math.abs(v[1]) < 1e-12;
// "(9/5, 3/5) = (1.8, 0.6)", or "≈ (…)" when the decimals are rounded; fractions that are whole numbers alone.
const both = (text: readonly string[], v: V) => {
  const t = `(${text.join(', ')})`;
  if (text.every(s => !s.includes('/'))) return t;
  return `${t} ${v.every(x => exact(x, 2)) ? '=' : '≈'} ${vec(v)}`;
};

function Subtract() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [[u, v], setUV] = useState<readonly [V, V]>(PRESETS[0]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const fr = frame({ x: [-6, 6], y: [-6, 6] }, Math.min(width, 420), { equal: true });
  const { X, Y } = fr;
  const put = (key: string, x: number, y: number) => {
    const p: V = [clamp(Math.round(x), -4, 4), clamp(Math.round(y), -4, 4)];
    setUV(([a, b]) => (key === 'u' ? [p, b] : [a, p]));
  };
  const svgRef = useRef<SVGSVGElement>(null);
  const handlers = useDrag(svgRef, fr, { onGrip: put });
  const s = split(u, v);
  const same = u[0] === v[0] && u[1] === v[1];
  const vz = isZero(v);
  const draw = s && !vz;
  const projZ = !s || isZero(s.proj), resZ = !s || isZero(s.res);
  const note = !s ? t('u0') : vz ? t('v0') : s.dot === 0 ? t('isOrth') : resZ ? t('isPar') : null;
  const preset = PRESETS.findIndex(([a, b]) => a[0] === u[0] && a[1] === u[1] && b[0] === v[0] && b[1] === v[1]);
  // The right-angle mark at the green tip: 10px along the remainder and 10px back along u towards the origin.
  let mark = '';
  if (draw && !projZ && !resZ) {
    const nu = Math.hypot(u[0], u[1]), nr = Math.hypot(s.res[0], s.res[1]), k = 10, sg = Math.sign(s.coef);
    const ux = -sg * u[0] / nu * k, uy = sg * u[1] / nu * k, rx = s.res[0] / nr * k, ry = -s.res[1] / nr * k;
    const px = X(s.proj[0]), py = Y(s.proj[1]);
    mark = `M${px + rx},${py + ry}L${px + rx + ux},${py + ry + uy}L${px + ux},${py + uy}`;
  }
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: u ${vec(u)}, v ${vec(v)}`} svgRef={svgRef} handlers={handlers} grid={{ label: 2 }}>
          {!isZero(u) && <Clipped><line x1={X(-10 * u[0])} y1={Y(-10 * u[1])} x2={X(10 * u[0])} y2={Y(10 * u[1])} style={{ stroke: C.blue }} strokeWidth={1} strokeDasharray="3 4" opacity={0.7} /></Clipped>}
          {draw && !resZ && <Arrow x1={X(0)} y1={Y(0)} x2={X(s.res[0])} y2={Y(s.res[1])} color={C.red} width={2} opacity={0.3} />}
          {vz ? <circle cx={X(0)} cy={Y(0)} r={5} style={{ fill: C.text }} /> : <Arrow x1={X(0)} y1={Y(0)} x2={X(v[0])} y2={Y(v[1])} color={C.text} width={2.6} />}
          {isZero(u) ? <circle cx={X(0)} cy={Y(0)} r={5} style={{ fill: C.blue }} /> : <Arrow x1={X(0)} y1={Y(0)} x2={X(u[0])} y2={Y(u[1])} color={C.blue} width={2.6} />}
          {draw && !projZ && <Arrow x1={X(0)} y1={Y(0)} x2={X(s.proj[0])} y2={Y(s.proj[1])} color={C.green} width={4} />}
          {draw && !resZ && <Arrow x1={X(s.proj[0])} y1={Y(s.proj[1])} x2={X(v[0])} y2={Y(v[1])} color={C.red} width={3} />}
          {mark && <path d={mark} style={{ fill: 'none', stroke: C.text }} strokeWidth={1.4} />}
          <Label x={X(u[0]) + 8} y={Y(u[1]) + (u[1] >= 0 ? -8 : 16)} color={C.blue} weight={700} px={X(u[0])} py={Y(u[1])}>{same ? 'u = v' : 'u'}</Label>
          {!same && <Label x={X(v[0]) + (v[0] < 0 ? -8 : 8)} anchor={v[0] < 0 ? 'end' : 'start'} y={Y(v[1]) + (v[1] >= 0 ? -8 : 16)} weight={700} px={X(v[0])} py={Y(v[1])}>v</Label>}
          <Grip id="u" cx={X(u[0])} cy={Y(u[1])} r={16} label={t('grip').replace('{v}', 'u')} onNudge={(dx, dy) => put('u', u[0] + dx, u[1] + dy)}
            value={{ now: u[0], min: -4, max: 4, text: `u = ${vec(u)}` }} />
          <Grip id="v" cx={X(v[0]) + (same ? 14 : 0)} cy={Y(v[1]) + (same ? 14 : 0)} r={16} label={t('grip').replace('{v}', 'v')} onNudge={(dx, dy) => put('v', v[0] + dx, v[1] + dy)}
            value={{ now: v[0], min: -4, max: 4, text: `v = ${vec(v)}` }} />
          {same && <circle cx={X(v[0]) + 14} cy={Y(v[1]) + 14} r={6} style={{ fill: C.bg, stroke: C.text }} strokeWidth={2.5} />}
        </Plane>
      </div>
      <Choice label={t('presets')} value={preset} onChange={i => setUV(PRESETS[i])} options={[{ key: 0, label: t('first') }, { key: 1, label: t('orth') }, { key: 2, label: t('par') }]} />
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>u = {vec(u)}, v = {vec(v)}</span>
        {s && <>
          <span className={f.line}>v·u = {dec(s.dot)}, ‖u‖² = {dec(s.uu)}</span>
          <span className={f.line}>{t('coef')} v·u/‖u‖² = {s.coefRaw}{s.coefRaw !== s.coefText ? ` = ${s.coefText}` : ''}{s.coefText.includes('/') ? ` ${eqText(s.coef, 2, '≈')}` : ''}</span>
          <span className={f.line} style={{ color: C.green }}>proj<sub>u</sub> v = {both(s.projText, s.proj)}</span>
          <span className={f.line} style={{ color: C.red }}>v − proj<sub>u</sub> v = {both(s.resText, s.res)}</span>
          <span className={f.line}>(v − proj<sub>u</sub> v)·u = <b>0</b></span>
        </>}
        {note && <span className={f.big}>{note}</span>}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'subtract': () => <Subtract />,
};
