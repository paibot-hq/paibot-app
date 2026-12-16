import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { IOU_SIDE, NMS_BOXES, intersection, iouShifted, nmsSteps, type Box } from './detection-segmentation-math';

// apps/detection-segmentation's demos. iou-overlap (step 1): the true box and a prediction moved by two sliders, their
// overlap, union and IoU. nms (step 4): five "person" boxes put through NMS one step at a time at a chosen threshold.

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
// 80 → "80", 66.5 → "66.5", 90.25 → "90.25".
const num = (x: number) => String(Number(x.toFixed(2)));

const IOU_VIEW = 22.5; // the boxes move within 0..22 (10 + 12)
const IOU_PRESETS = [['ぴったり', 0, 0], ['半分ずれ', 5, 0], ['重ならない', 12, 0]] as const;

function IouOverlap() {
  const [dx, setDx] = useState(2);
  const [dy, setDy] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(220, Math.min(width, 320)), pad = 8, top = 20, sc = (w - 2 * pad) / IOU_VIEW, h = top + IOU_VIEW * sc + 22;
  const PX = (v: number) => pad + v * sc, PY = (v: number) => top + v * sc;
  const truth: Box = [0, 0, IOU_SIDE, IOU_SIDE], pred: Box = [dx, dy, dx + IOU_SIDE, dy + IOU_SIDE];
  const r = iouShifted(dx, dy), over = intersection(truth, pred);
  const shown = fmt(r.iou);
  const good = r.iou >= 0.5;
  const status = good ? `IoU = ${shown} ≥ 0.5：しきい値 0.5 なら正しい検出です。`
    : shown === '0.50' ? `IoU = ${r.iou.toFixed(3)} で 0.5 にわずかに届かず、しきい値 0.5 では外れ扱いです。`
      : `IoU = ${shown} < 0.5：しきい値 0.5 では外れ扱いです。`;
  const set = (x: number, y: number) => { setDx(x); setDy(y); };
  const rect = (b: Box) => ({ x: PX(b[0]), y: PY(b[1]), width: (b[2] - b[0]) * sc, height: (b[3] - b[1]) * sc });

  return (
    <DemoCard title="スライダーで予測の枠をずらして、IoU を見る">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`正解の枠と、右に ${dx}、下に ${dy} ずらした予測の枠。IoU ${shown}`}>
          {[2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22].map(k => <g key={k}>
            <line x1={PX(k)} y1={PY(0)} x2={PX(k)} y2={PY(IOU_VIEW)} className={f.sLine} strokeWidth={0.6} />
            <line x1={PX(0)} y1={PY(k)} x2={PX(IOU_VIEW)} y2={PY(k)} className={f.sLine} strokeWidth={0.6} />
          </g>)}
          {over && <rect {...rect(over)} className={f.fAccent} fillOpacity={0.35} />}
          <rect {...rect(truth)} className={f.sText} strokeWidth={2.5} />
          <rect {...rect(pred)} className={`${f.sAccent} ${f.dash}`} strokeWidth={2.5} />
          <text x={PX(0)} y={PY(0) - 6} className={f.tText}>正解（実線）</text>
          <text x={PX(pred[2])} y={PY(pred[3]) + 16} textAnchor="end" className={f.tAccent}>予測（破線）</text>
          {over && (over[2] - over[0]) * sc > 40 && (over[3] - over[1]) * sc > 22 &&
            <text x={PX((over[0] + over[2]) / 2)} y={PY((over[1] + over[3]) / 2) + 4} textAnchor="middle" className={f.tText}>重なり</text>}
        </svg>
      </div>
      <p className={f.status} data-tone={good ? 'ok' : undefined} aria-live="polite">{status}</p>
      <div className={f.readout}>
        <span className={f.line}><b>重なり</b> = {over ? `(${IOU_SIDE} − ${num(dx)}) × (${IOU_SIDE} − ${num(dy)}) = ${num(r.inter)}` : '0（ずれが 10 以上で重なりません）'}</span>
        <span className={f.line}><b>合わせた面積</b> = 100 + 100 − {num(r.inter)} = {num(r.union)}</span>
        <span className={f.line}><b>IoU</b> = {num(r.inter)} ÷ {num(r.union)} = {shown}</span>
      </div>
      <DemoStepper label="横のずれ" valueText={num(dx)} min={0} max={12} step={0.5} value={dx} onChange={x => setDx(clamp(x, 0, 12))} />
      <DemoStepper label="縦のずれ" valueText={num(dy)} min={0} max={12} step={0.5} value={dy} onChange={y => setDy(clamp(y, 0, 12))} />
      <div className={f.row}>
        {IOU_PRESETS.map(([label, x, y]) => <button key={label} type="button" className={f.button} aria-pressed={dx === x && dy === y}
          onClick={() => set(x, y)}>{label}</button>)}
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
  { name: '人1', x: 22, y: 13 },
  { name: '人2', x: 30, y: 13 },
  { name: '人3', x: 80, y: 18 },
] as const;
const PERSON_OF: Record<string, string> = { A: '人1', B: '人1', C: '人1', D: '人2', E: '人3' };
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
  if (step === 0) status = '「1手ずつ進める」で、スコアの高い枠から順に処理します。';
  else if (!done) {
    status = `${step} 手目：未処理で最もスコアが高い ${last.kept}（${scoreOf(last.kept).toFixed(2)}）を採用。`
      + (last.dropped.length ? `${last.dropped.map(d => d.name).join('・')} を捨てました。` : '重なりがしきい値以上の枠はありません。');
  } else {
    status = `残った枠：${finalKept.join('・')}`;
    tone = lostD || twice ? 'warn' : 'ok';
  }

  return (
    <DemoCard title="しきい値を決めて、NMS を1手ずつ進める">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`100×60 の画像に「人」の検出枠 5 つ。しきい値 ${thr.toFixed(2)}、${step === 0 ? '処理前' : done ? `残った枠 ${finalKept.join('、')}` : `${step} 手目`}`}>
          <rect x={0.5} y={0.5} width={w - 1} height={h - 1} className={f.sLine} />
          {PEOPLE.map(p => <Person key={p.name} x={p.x} y={p.y} sc={sc} />)}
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
          return <span key={name} className={f.line}><b>{name}</b>（{PERSON_OF[name]}、スコア {score.toFixed(2)}）：{k ? `採用（${k} 手目）`
            : d ? `捨てた（${d.at} 手目）— ${d.by} との IoU ${d.iou.toFixed(3)} ≥ しきい値 ${thr.toFixed(2)}` : '未処理'}</span>;
        })}
        {done && lostD && <span className={f.warnLine}>人2（D）まで A の重複として捨てられ、見落としています。</span>}
        {done && twice && <span className={f.warnLine}>同じ人に枠が2つ以上残っています。</span>}
        {done && !lostD && !twice && <span className={f.line}>重複が消え、それぞれの人に枠が1つずつ残りました。</span>}
        <span className={f.line}>灰色の人の形は左から人1・人2・人3 です。A・B・C は人1、D はその隣に立つ人2、E は人3 を囲んだ枠です。</span>
        <span className={f.line}>実線の枠は採用、細かい点線は捨てた枠、破線は未処理の枠です。</span>
      </div>
      <DemoStepper label="IoU しきい値" valueText={thr.toFixed(2)} min={0.1} max={0.9} step={0.05} value={thr} onChange={changeThr} />
      <div className={f.row}>
        <button type="button" className={f.button} disabled={done} onClick={() => setStep(Math.min(step + 1, steps.length))}>1手ずつ進める</button>
        <button type="button" className={f.button} disabled={step === 0} onClick={() => setStep(0)}>最初から</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'iou-overlap': () => <IouOverlap />,
  'nms': () => <Nms />,
};
