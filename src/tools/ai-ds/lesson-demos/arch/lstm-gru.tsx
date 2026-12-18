import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { angle, angleBetween, clipByNorm, clipByValue, norm, type V2 } from './lstm-gru-math';

// arch/lstm-gru's demos. clip (step 5): a 2-D gradient g (two sliders, −15…15) on the plane, the circle of radius θ, the
// original arrow (grey) and the clipped one (coloured). By the norm, g longer than θ is scaled by θ/‖g‖ (the direction
// kept); element by element, each component is cut to [−θ, θ] (the square), which can turn the arrow.

const LIM = 15;

const T = {
  ja: {
    title: '矢印を円の外に出して、クリッピング後の向きを見る', how: 'クリッピングのやり方', byNorm: 'ノルムで縮める', byValue: '要素ごとに切る',
    scale: '倍率', after: 'クリッピング後', so: ' なので', unchanged: 'そのまま', colon: '：', cut: (th: number) => `各成分を [−${th}, ${th}] に切る`,
    inside: (th: number) => `どの成分も [−${th}, ${th}] の中なので`, direction: '向き：', original: '元', turned: (d: string) => `（向きが ${d}° 変わりました）`,
    same: '（同じ向き）', arrows: '矢印：', gray: '灰色', grayIs: 'は元の g、', is: 'は', blue: '青', green: '緑',
    normG: 'ノルムで縮めた g', valueG: '要素ごとに切った g',
    figure: (g1: number, g2: number, x: string, y: string, th: number) => `勾配 (${g1}, ${g2}) とクリッピング後 (${x}, ${y})、半径 ${th} の円`,
    normDone: '円の外なので、向きはそのままで長さを θ に縮めました。', valueDone: '要素ごとに切ったので、四角の中に収まりましたが向きが変わることがあります。',
    kept: 'しきい値以下なので、そのまま使います（2本の矢印が重なります）。', theta: 'しきい値 θ を変える',
  },
  en: {
    title: 'Move the arrow outside the circle and see its direction after clipping', how: 'How to clip', byNorm: 'Scale by the norm', byValue: 'Cut each element',
    scale: 'Scale', after: 'after clipping', so: ', so ', unchanged: 'unchanged', colon: ': ', cut: (th: number) => `Cut each component to [−${th}, ${th}]`,
    inside: (th: number) => `Every component is within [−${th}, ${th}], so `, direction: 'Direction: ', original: 'original', turned: (d: string) => ` (the direction changed by ${d}°)`,
    same: ' (same direction)', arrows: 'Arrows: ', gray: 'gray', grayIs: ' is the original g, ', is: ' is ', blue: 'blue', green: 'green',
    normG: 'g scaled by the norm', valueG: 'g cut element by element',
    figure: (g1: number, g2: number, x: string, y: string, th: number) => `The gradient (${g1}, ${g2}), after clipping (${x}, ${y}), and the circle of radius ${th}`,
    normDone: 'It was outside the circle, so its length was shrunk to θ with the direction kept.',
    valueDone: 'Cut element by element, it fits inside the square, but its direction can change.',
    kept: 'It\'s at or below the threshold, so it\'s used as is (the 2 arrows overlap).', theta: 'Change the threshold θ',
  },
  zh: {
    title: '把箭头移到圆外，看看裁剪后的方向', how: '裁剪方式', byNorm: '按范数缩小', byValue: '逐元素截断',
    scale: '倍率', after: '裁剪后', so: '，所以', unchanged: '保持不变', colon: '：', cut: (th: number) => `把各分量截断到 [−${th}, ${th}]`,
    inside: (th: number) => `各分量都在 [−${th}, ${th}] 内，所以`, direction: '方向：', original: '原来', turned: (d: string) => `（方向改变了 ${d}°）`,
    same: '（方向相同）', arrows: '箭头：', gray: '灰色', grayIs: '是原来的 g，', is: '是', blue: '蓝色', green: '绿色',
    normG: '按范数缩小后的 g', valueG: '逐元素截断后的 g',
    figure: (g1: number, g2: number, x: string, y: string, th: number) => `梯度 (${g1}, ${g2})、裁剪后 (${x}, ${y}) 和半径为 ${th} 的圆`,
    normDone: '箭头在圆外，所以保持方向不变，把长度缩小到了 θ。', valueDone: '逐元素截断后，箭头落在方框内，但方向可能会改变。',
    kept: '不超过阈值，所以直接使用（2 支箭头重合）。', theta: '改变阈值 θ',
  },
} satisfies Record<Lang, {
  title: string; how: string; byNorm: string; byValue: string; scale: string; after: string; so: string; unchanged: string; colon: string;
  cut: (th: number) => string; inside: (th: number) => string; direction: string; original: string; turned: (d: string) => string;
  same: string; arrows: string; gray: string; grayIs: string; is: string; blue: string; green: string; normG: string; valueG: string;
  figure: (g1: number, g2: number, x: string, y: string, th: number) => string; normDone: string; valueDone: string; kept: string; theta: string;
}>;

function Arrow({ from, to, className, fillClass, width }: { from: [number, number]; to: [number, number]; className: string; fillClass: string; width: number }) {
  const dx = to[0] - from[0], dy = to[1] - from[1], L = Math.hypot(dx, dy);
  if (L < 1) return null;
  const ux = dx / L, uy = dy / L, hl = Math.min(13, L * 0.45), hw = hl * 0.5, bx = to[0] - ux * hl, by = to[1] - uy * hl;
  return <g>
    <line x1={from[0]} y1={from[1]} x2={bx} y2={by} className={className} strokeWidth={width} strokeLinecap="round" />
    <polygon points={`${to[0]},${to[1]} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} className={fillClass} />
  </g>;
}

function Clip() {
  const [g1, setG1] = useState(9);
  const [g2, setG2] = useState(12);
  const [theta, setTheta] = useState(5);
  const [mode, setMode] = useState<'norm' | 'value'>('norm');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const t = T[useLang()];
  const size = Math.max(200, Math.min(width, 400)), sc = (size / 2 - 6) / LIM, c = size / 2;
  const P = (v: V2): [number, number] => [c + v[0] * sc, c - v[1] * sc];
  const g: V2 = [g1, g2], n = norm(g);
  const byNorm = clipByNorm(g, theta), byValue = clipByValue(g, theta);
  const out = mode === 'norm' ? byNorm.g : byValue.g;
  const clipped = mode === 'norm' ? byNorm.clipped : byValue.clipped;
  const a0 = angle(g), a1 = angle(out), turn = angleBetween(g, out);
  const int = (v: number) => (Math.abs(v - Math.round(v)) < 1e-9 ? fmt(Math.round(v), 0) : fmt(v));

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.how}>
        <button type="button" className={f.button} aria-pressed={mode === 'norm'} onClick={() => setMode('norm')}>{t.byNorm}</button>
        <button type="button" className={f.button} aria-pressed={mode === 'value'} onClick={() => setMode('value')}>{t.byValue}</button>
      </div>
      <div className={f.readout} aria-live="polite">
        <div><b>g</b> = ({int(g1)}, {int(g2)})　<b>‖g‖</b> = {fmt(n)}　<b>θ</b> = {theta}</div>
        {mode === 'norm'
          ? <div>{clipped ? <>{t.scale} θ/‖g‖ = {theta}/{fmt(n)} = <b>{fmt(byNorm.scale)}</b>　→ {t.after} <b>({int(out[0])}, {int(out[1])})</b></>
            : <>‖g‖ ≤ θ{t.so}<b>{t.unchanged}</b>{t.colon}({int(out[0])}, {int(out[1])})</>}</div>
          : <div>{clipped ? <>{t.cut(theta)} → <b>({int(out[0])}, {int(out[1])})</b></> : <>{t.inside(theta)}<b>{t.unchanged}</b></>}</div>}
        <div>{t.direction}{t.original} {a0 === null ? '—' : `${fmt(a0, 1)}°`}　{t.after} {a1 === null ? '—' : `${fmt(a1, 1)}°`}
          {mode === 'value' && clipped && turn > 0.05 && <span style={{ color: 'var(--error)' }}>{t.turned(fmt(turn, 1))}</span>}
          {mode === 'norm' && clipped && t.same}</div>
        <div>{t.arrows}<b>{t.gray}</b>{t.grayIs}<b style={{ color: mode === 'norm' ? 'var(--accent)' : 'var(--success)' }}>{mode === 'norm' ? t.blue : t.green}</b>{t.is}{mode === 'norm' ? t.normG : t.valueG}</div>
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
          aria-label={t.figure(g1, g2, fmt(out[0]), fmt(out[1]), theta)}>
          {[-10, -5, 5, 10].map(v => <g key={v}>
            <line x1={P([v, 0])[0]} y1={0} x2={P([v, 0])[0]} y2={size} className={f.sLine} />
            <line x1={0} y1={P([0, v])[1]} x2={size} y2={P([0, v])[1]} className={f.sLine} />
            <text x={P([v, 0])[0] + 2} y={c + 13} className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          <line x1={0} y1={c} x2={size} y2={c} className={f.sMuted} strokeWidth={0.8} />
          <line x1={c} y1={0} x2={c} y2={size} className={f.sMuted} strokeWidth={0.8} />
          <circle cx={c} cy={c} r={theta * sc} className={`${f.sAccent} ${f.fSoft}`} strokeWidth={1.5} />
          {mode === 'value' && <rect x={c - theta * sc} y={c - theta * sc} width={2 * theta * sc} height={2 * theta * sc} className={`${f.sOk} ${f.dash}`} strokeWidth={1.5} />}
          <Arrow from={[c, c]} to={P(g)} className={f.sMuted} fillClass={f.fMuted} width={clipped ? 3 : 6} />
          <Arrow from={[c, c]} to={P(out)} className={mode === 'norm' ? f.sAccent : f.sOk} fillClass={mode === 'norm' ? f.fAccent : f.fOk} width={3} />
        </svg>
      </div>
      <p className={f.status} data-tone={clipped ? undefined : 'ok'}>{clipped ? (mode === 'norm' ? t.normDone : t.valueDone) : t.kept}</p>
      <DemoStepper label="g₁" valueText={int(g1)} min={-LIM} max={LIM} step={1} value={g1} onChange={x => setG1(Math.round(x))} />
      <DemoStepper label="g₂" valueText={int(g2)} min={-LIM} max={LIM} step={1} value={g2} onChange={x => setG2(Math.round(x))} />
      <details className={f.more}>
        <summary>{t.theta}</summary>
        <DemoStepper label="θ" valueText={String(theta)} min={1} max={10} step={1} value={theta} onChange={x => setTheta(Math.min(10, Math.max(1, Math.round(x))))} />
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'clip': () => <Clip />,
};
