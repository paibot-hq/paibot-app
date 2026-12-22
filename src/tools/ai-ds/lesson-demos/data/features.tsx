import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth, useReducedMotion } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { CLOCK_PRESETS, FEATURES, angleDiff, circleDistance, clockPoint, leakScore, rawDiff } from './features-math';

// data/features' demos. clock-encoding (step 2): two hours on a 24-hour clock (0 at the top, clockwise) and on the number line
// 0-23 (A a filled dot labelled above the line, B a hollow ring labelled below it, so that neighbouring hours stay readable),
// with the raw difference, the angle and the distance between the (sin, cos) points. leak-check (step 3): seven
// candidate features of a churn model switched on and off, with the validation and production accuracies (made up).

// What the demos say, in each language.
const JA = {
  clockTitle: '2つの時刻を選んで、円の上と数直線の上の離れ方を比べる',
  fig: '24時間の時計の円と、0から23の数直線に置いた2つの時刻',
  hour: (h: number) => `${h}時`,
  same: '同じ時刻です（距離 0）',
  apart: (a: number, b: number, raw: number, angle: number) => `${a}時と${b}時：数のままでは ${raw} 離れ、円の上では ${angle}° 離れています`,
  raw: '数のままの差 |A−B|：',
  angle: '角度の差（円の上で短い側）：',
  distance: 'sin・cos の2列での距離 2|sin(π(A−B)/24)|：',
  points: (a: string, b: string) => `A（塗りの点）= (sin, cos) = ${a}　B（白抜きの輪）= ${b}`,
  hourA: '時刻 A',
  hourB: '時刻 B',
  leakTitle: '特徴量を1枚ずつ「使う／使わない」に切り替える',
  leakNote: '来月解約する会員を予測するモデルの、特徴量の候補です。文字を押すと理由が出ます。',
  use: '使う',
  dontUse: '使わない',
  sep: '：',
  valid: '検証の正解率',
  prod: '本番で期待できる正解率',
  leak: '予測時点で手に入らない情報が入っている（リーク）',
  noLeak: 'リークなし',
  none: '特徴量が1つもありません',
  madeUp: '正解率は説明用の架空の値です。',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    clockTitle: 'Pick 2 hours and compare how far apart they are on the circle and on the number line',
    fig: 'Two hours placed on a 24-hour clock circle and on a number line from 0 to 23',
    hour: (h: number) => `${h}:00`,
    same: 'The same hour (distance 0)',
    apart: (a: number, b: number, raw: number, angle: number) => `${a}:00 and ${b}:00: ${raw} apart as plain numbers, ${angle}° apart on the circle`,
    raw: 'Difference as plain numbers |A−B|: ',
    angle: 'Difference in angle (the short way round the circle): ',
    distance: 'Distance with the 2 columns sin and cos, 2|sin(π(A−B)/24)|: ',
    points: (a: string, b: string) => `A (filled dot) = (sin, cos) = ${a}   B (hollow ring) = ${b}`,
    hourA: 'Hour A',
    hourB: 'Hour B',
    leakTitle: 'Switch each feature between "use" and "don\'t use"',
    leakNote: 'These are candidate features for a model that predicts which members will cancel next month. Tap a feature\'s text to see why.',
    use: 'Use',
    dontUse: 'Don\'t use',
    sep: ': ',
    valid: 'Validation accuracy',
    prod: 'Accuracy to expect in production',
    leak: 'Includes information not available at prediction time (leakage)',
    noLeak: 'No leakage',
    none: 'No features in use',
    madeUp: 'The accuracies are made-up values for illustration.',
  },
  zh: {
    clockTitle: '选择 2 个时刻，比较它们在圆周上和数轴上相隔多远',
    fig: '放在 24 小时时钟圆周上和 0 到 23 数轴上的 2 个时刻',
    hour: (h: number) => `${h}点`,
    same: '是同一时刻（距离 0）',
    apart: (a: number, b: number, raw: number, angle: number) => `${a} 点和 ${b} 点：按数计算相差 ${raw}，在圆周上相差 ${angle}°`,
    raw: '按数计算的差 |A−B|：',
    angle: '角度之差（圆周上较短的一侧）：',
    distance: '用 sin、cos 两列表示时的距离 2|sin(π(A−B)/24)|：',
    points: (a: string, b: string) => `A（实心点）= (sin, cos) = ${a}　B（空心圆环）= ${b}`,
    hourA: '时刻 A',
    hourB: '时刻 B',
    leakTitle: '把特征逐张切换为“使用／不使用”',
    leakNote: '这些是预测下个月哪些会员会流失的模型的候选特征。点击文字会显示理由。',
    use: '使用',
    dontUse: '不使用',
    sep: '：',
    valid: '验证的准确率',
    prod: '实际使用中可期待的准确率',
    leak: '含有在预测时点拿不到的信息（数据泄漏）',
    noLeak: '没有数据泄漏',
    none: '一个特征也没有',
    madeUp: '准确率是用于说明的虚构数值。',
  },
};

function ClockEncoding() {
  const lang = useLang(), t = T[lang];
  const [a, setA] = useState(23);
  const [b, setB] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, width);
  const size = Math.min(w, 300), R = size / 2 - 34, cx = w / 2, cy = size / 2;
  const lineY = size + 34, padX = 18, bottom = lineY + 58;
  const LX = (h: number) => padX + (h / 23) * (w - 2 * padX);
  const P = (h: number) => { const [s, c] = clockPoint(h); return [cx + R * s, cy - R * c] as const; };
  const [ax, ay] = P(a), [bx, by] = P(b);
  const same = a === b;
  // The short arc from a to b.
  const ccw = (((b - a) % 24) + 24) % 24 > 12;
  const arc = same ? '' : `M${ax.toFixed(1)} ${ay.toFixed(1)} A${R} ${R} 0 0 ${ccw ? 0 : 1} ${bx.toFixed(1)} ${by.toFixed(1)}`;
  const [sa, ca] = clockPoint(a), [sb, cb] = clockPoint(b);
  const label = (h: number, x: number, y: number, name: string) => {
    const [s, c] = clockPoint(h);
    return <text x={x + s * 16} y={y - c * 16 + 4} textAnchor="middle" className={f.tAccent}>{name}</text>;
  };

  return (
    <DemoCard title={t.clockTitle}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={bottom} viewBox={`0 0 ${w} ${bottom}`} role="img" aria-label={t.fig}>
          <circle cx={cx} cy={cy} r={R} className={f.sMuted} strokeWidth={1.2} />
          {Array.from({ length: 24 }, (_, h) => {
            const [s, c] = clockPoint(h), major = h % 6 === 0;
            return <g key={h}>
              <line x1={cx + (R - (major ? 8 : 4)) * s} y1={cy - (R - (major ? 8 : 4)) * c} x2={cx + R * s} y2={cy - R * c} className={f.sMuted} />
              {major && <text x={cx + (R - 22) * s} y={cy - (R - 22) * c + 4} textAnchor="middle" className={f.tMuted}>{t.hour(h)}</text>}
            </g>;
          })}
          {!same && <path d={arc} className={f.sAccent} strokeWidth={4} strokeOpacity={0.45} />}
          {!same && <line x1={ax} y1={ay} x2={bx} y2={by} className={f.sAccent} strokeWidth={2} />}
          <circle cx={ax} cy={ay} r={7} className={f.fAccent} />
          <circle cx={bx} cy={by} r={same ? 4 : 6} fill="var(--surface)" stroke="var(--text)" strokeWidth={2} />
          {label(a, ax, ay, 'A')}
          {!same && <text x={bx + clockPoint(b)[0] * 16} y={by - clockPoint(b)[1] * 16 + 4} textAnchor="middle" className={f.tText}>B</text>}
          <line x1={padX} x2={w - padX} y1={lineY} y2={lineY} className={f.sMuted} />
          {Array.from({ length: 24 }, (_, h) => <line key={`t${h}`} x1={LX(h)} x2={LX(h)} y1={lineY - (h % 6 === 0 ? 6 : 3)} y2={lineY + (h % 6 === 0 ? 6 : 3)} className={f.sMuted} />)}
          {[0, 6, 12, 18, 23].map(h => <text key={`n${h}`} x={LX(h)} y={lineY + 44} textAnchor="middle" className={f.tMuted}>{h}</text>)}
          {!same && <line x1={LX(a)} x2={LX(b)} y1={lineY} y2={lineY} className={f.sAccent} strokeWidth={4} strokeOpacity={0.45} />}
          <circle cx={LX(a)} cy={lineY} r={7} className={f.fAccent} />
          <circle cx={LX(b)} cy={lineY} r={same ? 4 : 6} fill="var(--surface)" stroke="var(--text)" strokeWidth={2} />
          <text x={LX(a)} y={lineY - 12} textAnchor="middle" className={f.tAccent}>A</text>
          {!same && <text x={LX(b)} y={lineY + 24} textAnchor="middle" className={f.tText}>B</text>}
        </svg>
      </div>
      <p className={f.status} data-tone={same ? 'ok' : undefined} aria-live="polite">
        {same ? t.same : t.apart(a, b, rawDiff(a, b), angleDiff(a, b))}
      </p>
      <div className={f.readout}>
        <div>{t.raw}<b>{rawDiff(a, b)}</b></div>
        <div>{t.angle}<b>{angleDiff(a, b)}°</b></div>
        <div>{t.distance}<b>{fmt(circleDistance(a, b), 3)}</b></div>
        <div>{t.points(`(${fmt(sa)}, ${fmt(ca)})`, `(${fmt(sb)}, ${fmt(cb)})`)}</div>
      </div>
      <div className={f.row}>
        {CLOCK_PRESETS.map(p => <button key={p.label.ja} type="button" className={f.button} aria-pressed={a === p.a && b === p.b}
          onClick={() => { setA(p.a); setB(p.b); }}>{p.label[lang]}</button>)}
      </div>
      <DemoStepper label={t.hourA} valueText={t.hour(a)} min={0} max={23} step={1} value={a} onChange={setA} />
      <DemoStepper label={t.hourB} valueText={t.hour(b)} min={0} max={23} step={1} value={b} onChange={setB} />
    </DemoCard>
  );
}

const featureCard = (on: boolean): CSSProperties => ({
  border: `1px solid ${on ? 'var(--accent)' : 'var(--line)'}`, borderRadius: 8, padding: '.35rem .5rem', display: 'grid', gap: '.2rem',
  background: 'var(--surface)', opacity: on ? 1 : 0.75,
});
const textButton: CSSProperties = {
  flex: '1 1 auto', minHeight: 44, textAlign: 'left', background: 'none', border: 'none', color: 'var(--text)', font: 'inherit',
  fontSize: '.9rem', cursor: 'pointer', padding: 0,
};

function LeakCheck() {
  const lang = useLang(), t = T[lang];
  const [used, setUsed] = useState<Record<string, boolean>>(() => Object.fromEntries(FEATURES.map(x => [x.id, true])));
  const [open, setOpen] = useState<string | null>(null);
  const reduced = useReducedMotion();
  const score = leakScore(used);
  const bar = (label: string, value: number) => <div style={{ display: 'grid', gap: '.15rem' }}>
    <span className={f.readout}>{label}{t.sep}<b>{value}%</b></span>
    <div style={{ height: 18, borderRadius: 4, background: 'var(--line)', overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${value}%`, background: 'var(--accent)', transition: reduced ? undefined : 'width .8s ease' }} />
    </div>
  </div>;

  return (
    <DemoCard title={t.leakTitle}>
      <p className={f.readout}>{t.leakNote}</p>
      <div style={{ display: 'grid', gap: '.4rem' }}>
        {FEATURES.map(x => <div key={x.id} style={featureCard(used[x.id])}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
            <button type="button" style={textButton} aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id)}>{x.label[lang]}</button>
            <button type="button" className={f.button} aria-pressed={used[x.id]} style={{ flex: '0 0 auto' }}
              aria-label={`${x.label[lang]}${t.sep}${used[x.id] ? t.use : t.dontUse}`} onClick={() => setUsed({ ...used, [x.id]: !used[x.id] })}>
              {used[x.id] ? t.use : t.dontUse}
            </button>
          </div>
          {open === x.id && <span className={f.readout}>{x.why[lang]}</span>}
        </div>)}
      </div>
      <div aria-live="polite" style={{ display: 'grid', gap: '.5rem' }}>
        {score ? <>
          {bar(t.valid, score.valid)}
          {bar(t.prod, score.prod)}
          <p className={f.status} data-tone={score.leak ? 'warn' : 'ok'}>{score.leak ? t.leak : t.noLeak}</p>
        </> : <p className={f.status}>{t.none}</p>}
      </div>
      <p className={f.readout} style={{ fontSize: '.8rem' }}>{t.madeUp}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'clock-encoding': () => <ClockEncoding />,
  'leak-check': () => <LeakCheck />,
};
