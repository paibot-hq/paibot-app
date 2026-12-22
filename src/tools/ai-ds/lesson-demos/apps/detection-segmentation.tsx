import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import { IOU_SIDE, NMS_BOXES, intersection, iouShifted, nmsSteps, type Box } from './detection-segmentation-math';

// apps/detection-segmentation's demos. iou-overlap (step 1): the true box and a prediction moved by two sliders, their
// overlap, union and IoU. nms (step 4): five "person" boxes put through NMS one step at a time at a chosen threshold.

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
// 80 → "80", 66.5 → "66.5", 90.25 → "90.25".
const num = (x: number) => String(Number(x.toFixed(2)));

const IOU_VIEW = 22.5; // the boxes move within 0..22 (10 + 12)
const IOU_PRESETS = [
  [{ ja: 'ぴったり', en: 'Exact match', zh: '完全重合' }, 0, 0],
  [{ ja: '半分ずれ', en: 'Half off', zh: '错开一半' }, 5, 0],
  [{ ja: '重ならない', en: 'No overlap', zh: '不重叠' }, 12, 0],
] as const satisfies readonly (readonly [Record<Lang, string>, number, number])[];

const IOU_T = {
  ja: {
    good: (v: string) => `IoU = ${v} ≥ 0.5：しきい値 0.5 なら正しい検出です。`,
    almost: (v: string) => `IoU = ${v} で 0.5 にわずかに届かず、しきい値 0.5 では外れ扱いです。`,
    bad: (v: string) => `IoU = ${v} < 0.5：しきい値 0.5 では外れ扱いです。`,
    title: 'スライダーで予測の枠をずらして、IoU を見る',
    aria: (dx: number, dy: number, v: string) => `正解の枠と、右に ${dx}、下に ${dy} ずらした予測の枠。IoU ${v}`,
    truth: '正解（実線）',
    pred: '予測（破線）',
    overlap: '重なり',
    noOverlap: '0（ずれが 10 以上で重なりません）',
    union: '合わせた面積',
    dx: '横のずれ',
    dy: '縦のずれ',
  },
  en: {
    good: (v: string) => `IoU = ${v} ≥ 0.5: at a threshold of 0.5, this is a correct detection.`,
    almost: (v: string) => `IoU = ${v}, just short of 0.5: at a threshold of 0.5, it counts as a miss.`,
    bad: (v: string) => `IoU = ${v} < 0.5: at a threshold of 0.5, it counts as a miss.`,
    title: 'Move the predicted box with the sliders and see the IoU',
    aria: (dx: number, dy: number, v: string) => `The correct box, and the predicted box moved ${dx} right and ${dy} down. IoU ${v}`,
    truth: 'Correct (solid)',
    pred: 'Predicted (dashed)',
    overlap: 'Overlap',
    noOverlap: "0 (shifted by 10 or more, they don't overlap)",
    union: 'Combined area',
    dx: 'Horizontal shift',
    dy: 'Vertical shift',
  },
  zh: {
    good: (v: string) => `IoU = ${v} ≥ 0.5：阈值为 0.5 时，这是正确的检测。`,
    almost: (v: string) => `IoU = ${v}，差一点不到 0.5，阈值为 0.5 时算作错误。`,
    bad: (v: string) => `IoU = ${v} < 0.5：阈值为 0.5 时算作错误。`,
    title: '用滑块移动预测框，看 IoU',
    aria: (dx: number, dy: number, v: string) => `正确框，以及向右移动 ${dx}、向下移动 ${dy} 的预测框。IoU ${v}`,
    truth: '正确（实线）',
    pred: '预测（虚线）',
    overlap: '重叠部分',
    noOverlap: '0（偏移 10 以上就不重叠）',
    union: '合起来的面积',
    dx: '水平偏移',
    dy: '垂直偏移',
  },
} satisfies Record<Lang, unknown>;

function IouOverlap() {
  const lang = useLang(), t = IOU_T[lang];
  const [dx, setDx] = useState(2);
  const [dy, setDy] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(220, Math.min(width, 320)), pad = 8, top = 20, sc = (w - 2 * pad) / IOU_VIEW, h = top + IOU_VIEW * sc + 22;
  const PX = (v: number) => pad + v * sc, PY = (v: number) => top + v * sc;
  const truth: Box = [0, 0, IOU_SIDE, IOU_SIDE], pred: Box = [dx, dy, dx + IOU_SIDE, dy + IOU_SIDE];
  const r = iouShifted(dx, dy), over = intersection(truth, pred);
  const shown = fmt(r.iou);
  const good = r.iou >= 0.5;
  const status = good ? t.good(shown)
    : shown === '0.50' ? t.almost(r.iou.toFixed(3))
      : t.bad(shown);
  const set = (x: number, y: number) => { setDx(x); setDy(y); };
  const rect = (b: Box) => ({ x: PX(b[0]), y: PY(b[1]), width: (b[2] - b[0]) * sc, height: (b[3] - b[1]) * sc });

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.aria(dx, dy, shown)}>
          {[2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22].map(k => <g key={k}>
            <line x1={PX(k)} y1={PY(0)} x2={PX(k)} y2={PY(IOU_VIEW)} className={f.sLine} strokeWidth={0.6} />
            <line x1={PX(0)} y1={PY(k)} x2={PX(IOU_VIEW)} y2={PY(k)} className={f.sLine} strokeWidth={0.6} />
          </g>)}
          {over && <rect {...rect(over)} className={f.fAccent} fillOpacity={0.35} />}
          <rect {...rect(truth)} className={f.sText} strokeWidth={2.5} />
          <rect {...rect(pred)} className={`${f.sAccent} ${f.dash}`} strokeWidth={2.5} />
          <text x={PX(0)} y={PY(0) - 6} className={f.tText}>{t.truth}</text>
          <text x={PX(pred[2])} y={PY(pred[3]) + 16} textAnchor="end" className={f.tAccent}>{t.pred}</text>
          {over && (over[2] - over[0]) * sc > 40 && (over[3] - over[1]) * sc > 22 &&
            <text x={PX((over[0] + over[2]) / 2)} y={PY((over[1] + over[3]) / 2) + 4} textAnchor="middle" className={f.tText}>{t.overlap}</text>}
        </svg>
      </div>
      <p className={f.status} data-tone={good ? 'ok' : undefined} aria-live="polite">{status}</p>
      <div className={f.readout}>
        <span className={f.line}><b>{t.overlap}</b> = {over ? `(${IOU_SIDE} − ${num(dx)}) × (${IOU_SIDE} − ${num(dy)}) = ${num(r.inter)}` : t.noOverlap}</span>
        <span className={f.line}><b>{t.union}</b> = 100 + 100 − {num(r.inter)} = {num(r.union)}</span>
        <span className={f.line}><b>IoU</b> = {num(r.inter)} ÷ {num(r.union)} = {shown}</span>
      </div>
      <DemoStepper label={t.dx} valueText={num(dx)} min={0} max={12} step={0.5} value={dx} onChange={x => setDx(clamp(x, 0, 12))} />
      <DemoStepper label={t.dy} valueText={num(dy)} min={0} max={12} step={0.5} value={dy} onChange={y => setDy(clamp(y, 0, 12))} />
      <div className={f.row}>
        {IOU_PRESETS.map(([label, x, y]) => <button key={label.ja} type="button" className={f.button} aria-pressed={dx === x && dy === y}
          onClick={() => set(x, y)}>{label[lang]}</button>)}
      </div>
    </DemoCard>
  );
}

// Where each box's letter goes (image units), so that the five do not cover each other.
const NMS_LABEL: Record<string, { x: number; y: number; anchor: 'start' | 'end' }> = {
  A: { x: 9, y: 18, anchor: 'end' },
  B: { x: 12.5, y: 58, anchor: 'start' },
  C: { x: 14, y: 6.5, anchor: 'start' },
  D: { x: 41, y: 18, anchor: 'start' },
  E: { x: 71, y: 22, anchor: 'start' },
};
// The people the boxes are drawn round (image units): person 1 in A, B and C, person 2 (standing next to them) in D,
// person 3 in E. Drawn faintly under the boxes so that one can see which boxes are the same person.
const PEOPLE = [
  { n: 1, x: 22, y: 13 },
  { n: 2, x: 30, y: 13 },
  { n: 3, x: 80, y: 18 },
] as const;
const PERSON_OF: Record<string, number> = { A: 1, B: 1, C: 1, D: 2, E: 3 };

const NMS_T = {
  ja: {
    person: (n: number) => `人${n}`,
    start: '「1手ずつ進める」で、スコアの高い枠から順に処理します。',
    stepKept: (k: number, name: string, score: string) => `${k} 手目：未処理で最もスコアが高い ${name}（${score}）を採用。`,
    stepDropped: (names: string[]) => `${names.join('・')} を捨てました。`,
    stepNone: '重なりがしきい値以上の枠はありません。',
    left: (names: string[]) => `残った枠：${names.join('・')}`,
    title: 'しきい値を決めて、NMS を1手ずつ進める',
    aria: (thr: string, state: string) => `100×60 の画像に「人」の検出枠 5 つ。しきい値 ${thr}、${state}`,
    before: '処理前',
    leftAria: (names: string[]) => `残った枠 ${names.join('、')}`,
    nth: (k: number) => `${k} 手目`,
    row: (person: string, score: string) => `（${person}、スコア ${score}）：`,
    kept: (k: number) => `採用（${k} 手目）`,
    dropped: (k: number, by: string, v: string, thr: string) => `捨てた（${k} 手目）— ${by} との IoU ${v} ≥ しきい値 ${thr}`,
    pending: '未処理',
    lostD: '人2（D）まで A の重複として捨てられ、見落としています。',
    twice: '同じ人に枠が2つ以上残っています。',
    clean: '重複が消え、それぞれの人に枠が1つずつ残りました。',
    people: '灰色の人の形は左から人1・人2・人3 です。A・B・C は人1、D はその隣に立つ人2、E は人3 を囲んだ枠です。',
    lines: '実線の枠は採用、細かい点線は捨てた枠、破線は未処理の枠です。',
    thr: 'IoU しきい値',
    next: '1手ずつ進める',
    restart: '最初から',
  },
  en: {
    person: (n: number) => `person ${n}`,
    start: 'Press "One step at a time" to handle the boxes in order, highest score first.',
    stepKept: (k: number, name: string, score: string) => `Step ${k}: keep ${name} (${score}), the highest-scoring box not yet handled. `,
    stepDropped: (names: string[]) => `Discarded ${names.join(', ')}.`,
    stepNone: 'No box overlaps it at or above the threshold.',
    left: (names: string[]) => `Boxes left: ${names.join(', ')}`,
    title: 'Set the threshold and run NMS one step at a time',
    aria: (thr: string, state: string) => `5 "person" detection boxes in a 100×60 image. Threshold ${thr}, ${state}`,
    before: 'before processing',
    leftAria: (names: string[]) => `boxes left: ${names.join(', ')}`,
    nth: (k: number) => `step ${k}`,
    row: (person: string, score: string) => ` (${person}, score ${score}): `,
    kept: (k: number) => `kept (step ${k})`,
    dropped: (k: number, by: string, v: string, thr: string) => `discarded (step ${k}): IoU with ${by} ${v} ≥ threshold ${thr}`,
    pending: 'not handled yet',
    lostD: 'Even person 2 (D) was discarded as a duplicate of A and is missed.',
    twice: 'One person still has 2 or more boxes.',
    clean: 'The duplicates are gone, and each person has 1 box left.',
    people: 'The gray figures are, from the left, person 1, person 2 and person 3. A, B and C are boxes around person 1, D around person 2 standing next to them, and E around person 3.',
    lines: 'Solid boxes are kept, finely dotted boxes are discarded, and dashed boxes are not handled yet.',
    thr: 'IoU threshold',
    next: 'One step at a time',
    restart: 'Start over',
  },
  zh: {
    person: (n: number) => `人${n}`,
    start: '按“一步一步前进”，从得分高的框开始依次处理。',
    stepKept: (k: number, name: string, score: string) => `第 ${k} 步：采用未处理中得分最高的 ${name}（${score}）。`,
    stepDropped: (names: string[]) => `丢弃了 ${names.join('、')}。`,
    stepNone: '没有重叠达到阈值以上的框。',
    left: (names: string[]) => `留下的框：${names.join('、')}`,
    title: '设定阈值，一步一步执行 NMS',
    aria: (thr: string, state: string) => `100×60 的图像中有 5 个“人”的检测框。阈值 ${thr}，${state}`,
    before: '处理前',
    leftAria: (names: string[]) => `留下的框 ${names.join('、')}`,
    nth: (k: number) => `第 ${k} 步`,
    row: (person: string, score: string) => `（${person}，得分 ${score}）：`,
    kept: (k: number) => `采用（第 ${k} 步）`,
    dropped: (k: number, by: string, v: string, thr: string) => `丢弃（第 ${k} 步）— 与 ${by} 的 IoU ${v} ≥ 阈值 ${thr}`,
    pending: '未处理',
    lostD: '连人2（D）也被当作 A 的重复框丢弃，造成了漏检。',
    twice: '同一个人身上留下了 2 个以上的框。',
    clean: '重复消失了，每个人各留下 1 个框。',
    people: '灰色人形从左到右是人1、人2、人3。A、B、C 是框住人1 的框，D 是框住站在旁边的人2 的框，E 是框住人3 的框。',
    lines: '实线框是采用的框，细点线是丢弃的框，虚线是未处理的框。',
    thr: 'IoU 阈值',
    next: '一步一步前进',
    restart: '从头开始',
  },
} satisfies Record<Lang, unknown>;
function Person({ x, y, sc }: { x: number; y: number; sc: number }) {
  const P = (dx: number, dy: number) => `${((x + dx) * sc).toFixed(1)},${((y + dy) * sc).toFixed(1)}`;
  return <g className={f.sMuted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" opacity={0.55}>
    <circle cx={x * sc} cy={(y + 3.5) * sc} r={3 * sc} />
    <polyline points={`${P(0, 6.5)} ${P(0, 21)}`} />
    <polyline points={`${P(-3.5, 16)} ${P(0, 9.5)} ${P(3.5, 16)}`} />
    <polyline points={`${P(-3, 34)} ${P(0, 21)} ${P(3, 34)}`} />
  </g>;
}
const scoreOf = (name: string) => NMS_BOXES.find(b => b.name === name)!.score;

function Nms() {
  const t = NMS_T[useLang()];
  const [thr, setThr] = useState(0.5);
  const [step, setStep] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(240, Math.min(width, 440)), sc = w / 100, h = 60 * sc;
  const steps = nmsSteps(NMS_BOXES, thr);
  const done = step >= steps.length;
  const shown = steps.slice(0, Math.min(step, steps.length));
  const kept = new Map(shown.map((s, i) => [s.kept, i + 1]));
  const dropped = new Map(shown.flatMap((s, i) => s.dropped.map(d => [d.name, { ...d, at: i + 1 }] as const)));
  const last = shown[shown.length - 1];

  const changeThr = (x: number) => {
    const next = clamp(Math.round(x * 20) / 20, 0.1, 0.9);
    if (done) setStep(99); // stay at the end: the result follows the threshold
    setThr(next);
  };

  const finalKept = steps.map(s => s.kept);
  const lostD = !finalKept.includes('D');
  const twice = finalKept.includes('B') || finalKept.includes('C');
  let status: string, tone: 'ok' | 'warn' | undefined;
  if (step === 0) status = t.start;
  else if (!done) {
    status = t.stepKept(step, last.kept, scoreOf(last.kept).toFixed(2))
      + (last.dropped.length ? t.stepDropped(last.dropped.map(d => d.name)) : t.stepNone);
  } else {
    status = t.left(finalKept);
    tone = lostD || twice ? 'warn' : 'ok';
  }

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.aria(thr.toFixed(2), step === 0 ? t.before : done ? t.leftAria(finalKept) : t.nth(step))}>
          <rect x={0.5} y={0.5} width={w - 1} height={h - 1} className={f.sLine} />
          {PEOPLE.map(p => <Person key={p.n} x={p.x} y={p.y} sc={sc} />)}
          {NMS_BOXES.map(({ name, box }) => {
            const isKept = kept.has(name), isDropped = dropped.has(name), isNew = last?.kept === name && !done;
            const cls = isKept ? f.sAccent : isDropped ? f.sMuted : f.sText;
            return <g key={name} opacity={isDropped ? 0.45 : 1}>
              <rect x={box[0] * sc} y={box[1] * sc} width={(box[2] - box[0]) * sc} height={(box[3] - box[1]) * sc} className={cls}
                strokeWidth={isKept ? (isNew ? 3.5 : 2.5) : 1.5} strokeDasharray={isDropped ? '2 4' : isKept ? undefined : '6 3'} />
              <text x={NMS_LABEL[name].x * sc} y={NMS_LABEL[name].y * sc} textAnchor={NMS_LABEL[name].anchor}
                className={isKept ? f.tAccent : isDropped ? f.tMuted : f.tText}>{name}</text>
            </g>;
          })}
        </svg>
      </div>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div className={f.readout}>
        {[...NMS_BOXES].sort((a, b) => b.score - a.score).map(({ name, score }) => {
          const k = kept.get(name), d = dropped.get(name);
          return <span key={name} className={f.line}><b>{name}</b>{t.row(t.person(PERSON_OF[name]), score.toFixed(2))}{k ? t.kept(k)
            : d ? t.dropped(d.at, d.by, d.iou.toFixed(3), thr.toFixed(2)) : t.pending}</span>;
        })}
        {done && lostD && <span className={f.warnLine}>{t.lostD}</span>}
        {done && twice && <span className={f.warnLine}>{t.twice}</span>}
        {done && !lostD && !twice && <span className={f.line}>{t.clean}</span>}
        <span className={f.line}>{t.people}</span>
        <span className={f.line}>{t.lines}</span>
      </div>
      <DemoStepper label={t.thr} valueText={thr.toFixed(2)} min={0.1} max={0.9} step={0.05} value={thr} onChange={changeThr} />
      <div className={f.row}>
        <button type="button" className={f.button} disabled={done} onClick={() => setStep(Math.min(step + 1, steps.length))}>{t.next}</button>
        <button type="button" className={f.button} disabled={step === 0} onClick={() => setStep(0)}>{t.restart}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'iou-overlap': () => <IouOverlap />,
  'nms': () => <Nms />,
};
