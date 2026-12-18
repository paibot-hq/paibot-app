import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import { entropy, softTargets } from './efficiency-math';

// apps/efficiency's demo. distill-temperature (steps[0]): the teacher's logits divided by the temperature T and put through
// softmax, beside the one-hot label (dog). Raising T hands probability to the other classes, so that "a cat is more like a
// dog than a car is" reaches the student; too high a T flattens everything towards 1/3.

const CLASSES: Record<Lang, string[]> = { ja: ['犬', '猫', '車'], en: ['dog', 'cat', 'car'], zh: ['狗', '猫', '车'] };
const N_CLASSES = 3;
const Z0 = [2, 1, 0], T0 = 1;
const LABEL = [1, 0, 0]; // the right answer, the class largest at the start (dog), whatever the logits become
const LN3 = Math.log(3);
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const half = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1)).replace('-', '−');

const T = {
  ja: {
    title: '温度 T を動かして、教師の確率の配り方を見る',
    sep: '、',
    colon: '：',
    entropy: 'エントロピー',
    entropyNote: (ln3: string) => `（自然対数。最大は ln 3 ≈ ${ln3}）`,
    aria: (t: string) => `教師の確率（T = ${t}）と正解ラベルの棒グラフ`,
    legendQ: '教師の確率 q',
    legendLabel: '正解ラベル（犬）',
    same: (ln3: string) => `3つのロジットが同じなので、どの温度でも 1/3 ずつです。エントロピーは最大の ln 3 ≈ ${ln3} です。`,
    notDog: 'いまは教師の1位が犬ではありません。正解ラベル（犬）と比べるには、犬のロジットを最大にしてください。',
    catOver: (cat: string, car: string) => `猫 ${cat} ＞ 車 ${car}：「猫は車より犬に似ている」という、正解ラベル（犬 = 1、ほか 0）にはない情報です。`,
    carOver: (car: string, cat: string) => `いまのロジットでは車 ${car} の方が猫 ${cat} より高く、教師は「車の方が犬に似ている」と見ています。`,
    flat: (t: string) => `T = ${t} では、どの確率も 1/3 に近づき、クラスの違いの情報が薄れています。`,
    raise: 'T を上げると、正解以外のクラスにも確率が配られます。',
    logit: (c: string) => `ロジット z（${c}）`,
    temp: '温度 T',
    reset: '初期値に戻す',
  },
  en: {
    title: 'Move the temperature T and see how the teacher hands out probability',
    sep: ', ',
    colon: ': ',
    entropy: 'Entropy',
    entropyNote: (ln3: string) => ` (natural log; the maximum is ln 3 ≈ ${ln3})`,
    aria: (t: string) => `Bar chart of the teacher's probabilities (T = ${t}) and the correct label`,
    legendQ: "Teacher's probability q",
    legendLabel: 'Correct label (dog)',
    same: (ln3: string) => `The 3 logits are equal, so every temperature gives 1/3 each. The entropy is at its maximum, ln 3 ≈ ${ln3}.`,
    notDog: "The teacher's top class isn't dog right now. To compare with the correct label (dog), make dog's logit the largest.",
    catOver: (cat: string, car: string) => `cat ${cat} > car ${car}: "a cat is more like a dog than a car is," information the correct label (dog = 1, others 0) doesn't have.`,
    carOver: (car: string, cat: string) => `With these logits, car ${car} is higher than cat ${cat}: the teacher sees "a car is more like a dog."`,
    flat: (t: string) => `At T = ${t}, every probability is close to 1/3, and the information about how the classes differ fades.`,
    raise: 'Raise T, and the classes other than the correct one get some probability too.',
    logit: (c: string) => `Logit z (${c})`,
    temp: 'Temperature T',
    reset: 'Reset',
  },
  zh: {
    title: '调整温度 T，看教师如何分配概率',
    sep: '，',
    colon: '：',
    entropy: '熵',
    entropyNote: (ln3: string) => `（自然对数。最大为 ln 3 ≈ ${ln3}）`,
    aria: (t: string) => `教师的概率（T = ${t}）与正确标签的柱状图`,
    legendQ: '教师的概率 q',
    legendLabel: '正确标签（狗）',
    same: (ln3: string) => `3 个 logit 相同，所以无论温度多少都是各 1/3。熵为最大值 ln 3 ≈ ${ln3}。`,
    notDog: '现在教师排第 1 的不是狗。要与正确标签（狗）比较，请把狗的 logit 调成最大。',
    catOver: (cat: string, car: string) => `猫 ${cat} ＞ 车 ${car}：“猫比车更像狗”，这是正确标签（狗 = 1，其余为 0）中没有的信息。`,
    carOver: (car: string, cat: string) => `按现在的 logit，车 ${car} 比猫 ${cat} 高，教师认为“车更像狗”。`,
    flat: (t: string) => `T = ${t} 时，所有概率都接近 1/3，类别之间差异的信息变淡了。`,
    raise: '调高 T，正确类别以外的类别也会分到概率。',
    logit: (c: string) => `logit z（${c}）`,
    temp: '温度 T',
    reset: '恢复初始值',
  },
} satisfies Record<Lang, unknown>;

function DistillTemperature() {
  const lang = useLang(), t = T[lang], classes = CLASSES[lang];
  const [z, setZ] = useState(Z0);
  const [temp, setTemp] = useState(T0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const q = softTargets(z, temp);
  const H = entropy(q);
  const same = z.every(x => x === z[0]);
  const spread = Math.max(...q) - Math.min(...q);

  const w = Math.max(260, width), h = 200, g = { l: 30, r: 8, t: 22, b: 40 };
  const plotH = h - g.t - g.b, groupW = (w - g.l - g.r) / N_CLASSES;
  const barW = Math.min(44, groupW * 0.34);
  const Y = (v: number) => g.t + (1 - v) * plotH;

  const notes: string[] = [];
  if (same) notes.push(t.same(fmt(LN3, 3)));
  else {
    if (q[0] < Math.max(...q) - 1e-9) notes.push(t.notDog);
    else if (q[1] > q[2] + 1e-9) notes.push(t.catOver(q[1].toFixed(3), q[2].toFixed(3)));
    else if (q[2] > q[1] + 1e-9) notes.push(t.carOver(q[2].toFixed(3), q[1].toFixed(3)));
    if (spread < 0.1) notes.push(t.flat(half(temp)));
    else if (temp === 1) notes.push(t.raise);
  }

  return (
    <DemoCard title={t.title}>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>T = {half(temp)}{t.colon}{classes.map((c, i) => `${c} ${q[i].toFixed(3)}`).join(t.sep)}</span>
        <span className={f.line}><b>{t.entropy}</b> = {fmt(H, 3)}{t.entropyNote(fmt(LN3, 3))}</span>
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={t.aria(half(temp))}>
          {[0, 0.5, 1].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          <line x1={g.l} x2={w - g.r} y1={Y(1 / 3)} y2={Y(1 / 3)} className={`${f.sMuted} ${f.dash}`} />
          <text x={w - g.r} y={Y(1 / 3) - 4} textAnchor="end" className={f.tMuted}>1/3</text>
          {classes.map((c, i) => {
            const cx = g.l + groupW * (i + 0.5), tx = cx - barW - 2, lx = cx + 2;
            return <g key={c}>
              <rect x={tx} y={Y(q[i])} width={barW} height={Math.max(0, Y(0) - Y(q[i]))} className={f.fAccent} />
              <text x={tx + barW / 2} y={Y(q[i]) - 5} textAnchor="middle" className={f.tText}>{q[i].toFixed(3)}</text>
              {LABEL[i] > 0
                ? <rect x={lx} y={Y(LABEL[i])} width={barW} height={Y(0) - Y(LABEL[i])} className={f.fSoft} />
                : null}
              <rect x={lx} y={Y(LABEL[i]) - (LABEL[i] ? 0 : 1)} width={barW} height={Math.max(1, Y(0) - Y(LABEL[i]))}
                className={`${f.sMuted} ${f.dash}`} strokeWidth={1} />
              <text x={lx + barW / 2} y={Y(LABEL[i]) - 5} textAnchor="middle" className={f.tMuted}>{LABEL[i]}</text>
              <text x={cx} y={h - g.b + 17} textAnchor="middle" className={f.tText}>{c}</text>
            </g>;
          })}
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          <rect x={g.l} y={h - 15} width={12} height={10} className={f.fAccent} />
          <text x={g.l + 16} y={h - 6} className={f.tMuted}>{t.legendQ}</text>
          <rect x={g.l + 110} y={h - 15} width={12} height={10} className={`${f.fSoft}`} />
          <rect x={g.l + 110} y={h - 15} width={12} height={10} className={`${f.sMuted} ${f.dash}`} strokeWidth={1} />
          <text x={g.l + 126} y={h - 6} className={f.tMuted}>{t.legendLabel}</text>
        </svg>
      </div>
      {notes.length > 0 && <p className={f.readout}>{notes.map(note => <span key={note} className={f.line}>{note}</span>)}</p>}
      {classes.map((c, i) => <DemoStepper key={i} label={t.logit(c)} valueText={half(z[i])} min={-3} max={5} step={0.5} value={z[i]}
        onChange={x => setZ(prev => prev.map((v, k) => k === i ? clamp(Math.round(x * 2) / 2, -3, 5) : v))} />)}
      <DemoStepper label={t.temp} valueText={half(temp)} min={1} max={10} step={0.5} value={temp}
        onChange={x => setTemp(clamp(Math.round(x * 2) / 2, 1, 10))} />
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => { setZ(Z0); setTemp(T0); }}>{t.reset}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'distill-temperature': () => <DistillTemperature />,
};
