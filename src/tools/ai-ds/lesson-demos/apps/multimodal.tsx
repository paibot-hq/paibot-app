import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import { argmax, fitView, guide, guide1, softmaxT, type Vec } from './multimodal-math';

// apps/multimodal's demos. clip-zero-shot (steps[2]): an image's cosine similarities to three prompts, divided by the
// temperature τ and put through softmax. cfg-guidance (steps[5]): classifier-free guidance, ε̂ = ε(∅) + w (ε(c) − ε(∅)), on a
// plane where both predictions can be dragged.

// Up to `digits` decimals without trailing zeros: 1.1, 0.25; "−" for minus, never "−0".
const trim = (x: number, digits = 3) => {
  const s = fmt(x, digits);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
};
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
// A negative number in brackets, so that a formula never shows two minuses in a row: "0.5 − (−0.2)".
const paren = (s: string) => s.startsWith('−') ? `(${s})` : s;

// ---------- clip-zero-shot ----------

const PROMPTS: { text: string; name: Record<Lang, string> }[] = [
  { text: 'a photo of a dog.', name: { ja: '犬', en: 'dog', zh: '狗' } },
  { text: 'a photo of a cat.', name: { ja: '猫', en: 'cat', zh: '猫' } },
  { text: 'a photo of a bird.', name: { ja: '鳥', en: 'bird', zh: '鸟' } },
];
const SIM0 = [0.28, 0.24, 0.2], TAU0 = 0.02;
const TAU_PRESETS: { label: Record<Lang, string>; tau: number }[] = [
  { label: { ja: 'τ = 0.02', en: 'τ = 0.02', zh: 'τ = 0.02' }, tau: 0.02 },
  { label: { ja: 'τ = 0.1', en: 'τ = 0.1', zh: 'τ = 0.1' }, tau: 0.1 },
  { label: { ja: 'τ = 1（ほぼ平ら）', en: 'τ = 1 (almost flat)', zh: 'τ = 1（几乎平坦）' }, tau: 1 },
];

const CLIP_T = {
  ja: {
    dogAria: '犬の写真（模式図）',
    same: 'すべての類似度が同じなので、確率は 1/3 ずつです（類似度に差がなければ温度は効きません）。',
    topTie: '類似度が最大の文が2つあるので、その2クラスの確率は同じです。',
    answer: (text: string, name: string, p: string) => `答え：「${text}」（${name}）、確率 ${p}`,
    flat: (tau: string) => `τ = ${tau} では類似度の差がほとんど効かず、3クラスがほぼ 1/3 ずつです。`,
    sharp: (tau: string) => `τ = ${tau} で割ると類似度の差が大きく広がり、分布が鋭くなります。`,
    title: '類似度と温度 τ を動かして、クラスの確率を見る',
    explain: '画像の埋め込みと、3つの文の埋め込みのコサイン類似度 s を τ で割り、ソフトマックスで確率 p にします。',
    barsAria: '3つの文のクラスの確率の棒グラフ',
    presets: '温度のプリセット',
    sim: (name: string) => `s（${name}）`,
    temp: '温度 τ',
    swap: '犬と猫の類似度を入れ替える',
    reset: '初期値に戻す',
  },
  en: {
    dogAria: 'A photo of a dog (schematic)',
    same: "All the similarities are equal, so the probabilities are 1/3 each (if the similarities don't differ, the temperature has no effect).",
    topTie: 'Two sentences share the largest similarity, so those 2 classes have the same probability.',
    answer: (text: string, name: string, p: string) => `Answer: "${text}" (${name}), probability ${p}`,
    flat: (tau: string) => `At τ = ${tau}, the differences in similarity hardly matter, and the 3 classes get about 1/3 each.`,
    sharp: (tau: string) => `Dividing by τ = ${tau} widens the differences in similarity a lot, and the distribution becomes sharp.`,
    title: 'Move the similarities and the temperature τ, and see the class probabilities',
    explain: "The cosine similarities s between the image's embedding and the embeddings of the 3 sentences are divided by τ and turned into probabilities p with softmax.",
    barsAria: 'Bar chart of the class probabilities of the 3 sentences',
    presets: 'Temperature presets',
    sim: (name: string) => `s (${name})`,
    temp: 'Temperature τ',
    swap: 'Swap the dog and cat similarities',
    reset: 'Reset',
  },
  zh: {
    dogAria: '狗的照片（示意图）',
    same: '所有相似度都相同，所以概率各为 1/3（相似度没有差别时，温度不起作用）。',
    topTie: '相似度最大的句子有 2 个，所以这 2 个类别的概率相同。',
    answer: (text: string, name: string, p: string) => `答案：“${text}”（${name}），概率 ${p}`,
    flat: (tau: string) => `τ = ${tau} 时，相似度的差别几乎不起作用，3 个类别差不多各占 1/3。`,
    sharp: (tau: string) => `除以 τ = ${tau} 后，相似度的差别被大大拉开，分布变得尖锐。`,
    title: '调整相似度和温度 τ，看各类别的概率',
    explain: '把图像嵌入与 3 个句子嵌入的余弦相似度 s 除以 τ，再用 softmax 变成概率 p。',
    barsAria: '3 个句子对应类别概率的柱状图',
    presets: '温度的预设',
    sim: (name: string) => `s（${name}）`,
    temp: '温度 τ',
    swap: '交换狗和猫的相似度',
    reset: '恢复初始值',
  },
} satisfies Record<Lang, unknown>;

// The picture: a dog's face, drawn plainly (the "photo" the prompts are compared with).
function DogPicture() {
  const t = CLIP_T[useLang()];
  return <svg width={76} height={76} viewBox="0 0 76 76" role="img" aria-label={t.dogAria} style={{ flex: '0 0 auto' }}>
    <rect x={1} y={1} width={74} height={74} rx={8} className={f.sLine} strokeWidth={2} />
    <ellipse cx={20} cy={30} rx={8} ry={16} transform="rotate(20 20 30)" className={f.fMuted} />
    <ellipse cx={56} cy={30} rx={8} ry={16} transform="rotate(-20 56 30)" className={f.fMuted} />
    <circle cx={38} cy={40} r={22} className={f.sText} strokeWidth={2.5} />
    <circle cx={30} cy={36} r={3} className={f.fText} />
    <circle cx={46} cy={36} r={3} className={f.fText} />
    <ellipse cx={38} cy={47} rx={5} ry={3.5} className={f.fText} />
    <path d="M32 53 Q38 58 44 53" className={f.sText} strokeWidth={2} />
  </svg>;
}

function ClipZeroShot() {
  const lang = useLang(), t = CLIP_T[lang];
  const [sims, setSims] = useState(SIM0);
  const [tau, setTau] = useState(TAU0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const probs = softmaxT(sims, tau);
  const best = argmax(probs);
  const same = sims.every(s => Math.abs(s - sims[0]) < 1e-9);
  const topTie = sims.filter(s => Math.abs(s - sims[best]) < 1e-9).length > 1;
  const flat = Math.max(...probs) - Math.min(...probs) < 0.05;

  const w = Math.max(260, width), rowH = 46, h = rowH * PROMPTS.length + 4;
  const valueW = 50, barW = w - valueW - 8;

  let status: string;
  if (same) status = t.same;
  else if (topTie) status = t.topTie;
  else status = t.answer(PROMPTS[best].text, PROMPTS[best].name[lang], probs[best].toFixed(3));
  const note = same ? '' : flat
    ? t.flat(tau.toFixed(2))
    : tau <= 0.05 ? t.sharp(tau.toFixed(2)) : '';
  const swap = () => setSims(prev => [prev[1], prev[0], prev[2]]);

  return (
    <DemoCard title={t.title}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <DogPicture />
        <p className={f.readout} style={{ margin: 0 }}>{t.explain}</p>
      </div>
      <p className={f.status} data-tone={same || topTie ? undefined : 'ok'} aria-live="polite">{status}</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.barsAria}>
          {PROMPTS.map((prompt, i) => {
            const y0 = i * rowH;
            return <g key={prompt.text}>
              <text x={0} y={y0 + 15} className={i === best && !same && !topTie ? f.tAccent : f.tText}>{prompt.text}</text>
              <text x={w} y={y0 + 15} textAnchor="end" className={f.tMuted}>s/τ = {trim(sims[i] / tau, 1)}</text>
              <rect x={0} y={y0 + 22} width={barW} height={16} rx={3} className={f.sLine} />
              <rect x={0} y={y0 + 22} width={Math.max(0, probs[i] * barW)} height={16} rx={3} className={f.fAccent}
                fillOpacity={i === best && !same ? 0.9 : 0.45} />
              <text x={w} y={y0 + 35} textAnchor="end" className={f.tText}>{probs[i].toFixed(3)}</text>
            </g>;
          })}
        </svg>
      </div>
      {note && <p className={f.readout}>{note}</p>}
      <div className={`${f.row} ${f.strip}`} role="group" aria-label={t.presets}>
        {TAU_PRESETS.map(x => <button key={x.tau} type="button" className={f.button} aria-pressed={Math.abs(tau - x.tau) < 1e-9}
          onClick={() => setTau(x.tau)}>{x.label[lang]}</button>)}
      </div>
      {PROMPTS.map((prompt, i) => <DemoStepper key={prompt.text} label={t.sim(prompt.name[lang])} valueText={sims[i].toFixed(2).replace('-', '−')}
        min={-0.2} max={0.5} step={0.01} value={sims[i]}
        onChange={x => setSims(prev => prev.map((v, k) => k === i ? clamp(Math.round(x * 100) / 100, -0.2, 0.5) : v))} />)}
      <DemoStepper label={t.temp} valueText={tau.toFixed(2)} min={0.01} max={1} step={0.01} value={tau}
        onChange={x => setTau(clamp(Math.round(x * 100) / 100, 0.01, 1))} />
      <div className={f.row}>
        <button type="button" className={f.button} onClick={swap}>{t.swap}</button>
        <button type="button" className={f.button} onClick={() => { setSims(SIM0); setTau(TAU0); }}>{t.reset}</button>
      </div>
    </DemoCard>
  );
}

// ---------- cfg-guidance ----------

const U0: Vec = [0.2, 0.1], C0: Vec = [0.5, 0.4], W0 = 1;
const onGrid = ([x, y]: Vec): [number, number] => [Math.round(clamp(x, -1, 1) * 100) / 100, Math.round(clamp(y, -1, 1) * 100) / 100];
const niceStep = (span: number) => [0.1, 0.2, 0.5, 1, 2].find(s => span / s <= 6) ?? 5;

const CFG_T = {
  ja: {
    eSame: 'ε̂（= ε(∅) = ε(c)）',
    eW0: 'ε̂ = ε(∅)（文を無視）',
    eW: (w: string) => `ε̂（w = ${w}）`,
    title: 'w を動かして、合成した予測 ε̂ がどこへ押し出されるかを見る',
    xOnly: 'x 座標だけで見ると：',
    same: 'ε(∅) と ε(c) が重なっているので、ε̂ も同じ点です（条件の方向がないので w は効きません）。',
    w0: 'w = 0：ε̂ = ε(∅)。文の条件を無視した予測です。',
    w1: 'w = 1：ε̂ = ε(c)。条件ありの予測そのものです。',
    beyond: (w: string) => `w = ${w}：ε(c) を越えて、条件の方向へ ${w} 倍に延ばした位置です。`,
    between: (w: string) => `w = ${w}：ε(∅) と ε(c) の間の点です。`,
    aria: '条件なしの予測 ε(∅)、条件ありの予測 ε(c)、合成した予測 ε̂ の平面図',
    uncond: 'ε(∅) 条件なし',
    cond: 'ε(c) 条件あり',
    note: 'w を上げると文に忠実になりやすいが、多様性は下がる傾向があります（ここでは画像は作らず、予測の位置だけを見ます）。表示の範囲は3点が収まるように自動で変わります。',
    strength: 'ガイダンスの強さ w',
    more: '座標を数字で動かす・初期位置に戻す',
    coord: (point: string, axis: string) => `${point} の ${axis}`,
    reset: '初期位置に戻す',
  },
  en: {
    eSame: 'ε̂ (= ε(∅) = ε(c))',
    eW0: 'ε̂ = ε(∅) (sentence ignored)',
    eW: (w: string) => `ε̂ (w = ${w})`,
    title: 'Move w and see where the combined prediction ε̂ gets pushed',
    xOnly: 'Looking only at the x coordinate: ',
    same: "ε(∅) and ε(c) are on top of each other, so ε̂ is the same point too (there's no direction for the condition, so w has no effect).",
    w0: 'w = 0: ε̂ = ε(∅). This is the prediction that ignores the sentence condition.',
    w1: 'w = 1: ε̂ = ε(c). This is exactly the conditional prediction.',
    beyond: (w: string) => `w = ${w}: past ε(c), stretched ${w} times in the direction of the condition.`,
    between: (w: string) => `w = ${w}: a point between ε(∅) and ε(c).`,
    aria: 'A plane with the unconditional prediction ε(∅), the conditional prediction ε(c) and the combined prediction ε̂',
    uncond: 'ε(∅) unconditional',
    cond: 'ε(c) conditional',
    note: "Raising w tends to make the result more faithful to the sentence, but diversity tends to go down (no image is made here; we only look at where the prediction is). The view range changes automatically so the 3 points fit.",
    strength: 'Guidance strength w',
    more: 'Move the coordinates by number or reset',
    coord: (point: string, axis: string) => `${axis} of ${point}`,
    reset: 'Reset',
  },
  zh: {
    eSame: 'ε̂（= ε(∅) = ε(c)）',
    eW0: 'ε̂ = ε(∅)（忽略句子）',
    eW: (w: string) => `ε̂（w = ${w}）`,
    title: '调整 w，看组合后的预测 ε̂ 被推向哪里',
    xOnly: '只看 x 坐标：',
    same: 'ε(∅) 与 ε(c) 重合，所以 ε̂ 也是同一个点（没有条件的方向，w 不起作用）。',
    w0: 'w = 0：ε̂ = ε(∅)。这是忽略句子条件的预测。',
    w1: 'w = 1：ε̂ = ε(c)。就是有条件的预测本身。',
    beyond: (w: string) => `w = ${w}：越过 ε(c)，沿条件的方向延长到 ${w} 倍的位置。`,
    between: (w: string) => `w = ${w}：ε(∅) 与 ε(c) 之间的点。`,
    aria: '无条件预测 ε(∅)、有条件预测 ε(c) 与组合后的预测 ε̂ 的平面图',
    uncond: 'ε(∅) 无条件',
    cond: 'ε(c) 有条件',
    note: '调高 w，往往更忠实于句子，但多样性往往会下降（这里不生成图像，只看预测的位置）。显示范围会自动变化，让 3 个点都能放下。',
    strength: '引导强度 w',
    more: '用数字移动坐标或恢复初始位置',
    coord: (point: string, axis: string) => `${point} 的 ${axis}`,
    reset: '恢复初始位置',
  },
} satisfies Record<Lang, unknown>;

function Arrow({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  const dx = x2 - x1, dy = y2 - y1, length = Math.hypot(dx, dy);
  if (length < 1) return null;
  const ux = dx / length, uy = dy / length, hl = Math.min(12, length * 0.45), hw = hl * 0.5;
  const bx = x2 - ux * hl, by = y2 - uy * hl;
  return <>
    <line x1={x1} y1={y1} x2={bx} y2={by} className={f.sAccent} strokeWidth={3} strokeLinecap="round" />
    <polygon points={`${x2},${y2} ${bx - uy * hw},${by + ux * hw} ${bx + uy * hw},${by - ux * hw}`} className={f.fAccent} />
  </>;
}

function CfgGuidance() {
  const t = CFG_T[useLang()];
  const [u, setU] = useState<Vec>(U0);
  const [c, setC] = useState<Vec>(C0);
  const [w, setW] = useState(W0);
  const [frozen, setFrozen] = useState<ReturnType<typeof fitView> | null>(null); // the view kept still while a point is dragged
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const size = Math.max(240, Math.min(width, 420));
  const e = guide(u, c, w);
  const same = Math.hypot(c[0] - u[0], c[1] - u[1]) < 1e-9;
  const view = frozen ?? fitView([u, c, e]);
  const pad = 10, sc = (size - 2 * pad) / view.span;
  const X = (x: number) => pad + (x - view.x0) * sc, Y = (y: number) => size - pad - (y - view.y0) * sc;

  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ which: 'u' | 'c'; id: number; view: ReturnType<typeof fitView> } | null>(null);
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button) return;
    const grip = (event.target as Element).closest?.('[data-grip]')?.getAttribute('data-grip');
    if (grip !== 'u' && grip !== 'c') return;
    drag.current = { which: grip, id: event.pointerId, view };
    setFrozen(view);
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    event.preventDefault();
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    event.preventDefault();
    const rect = svgRef.current!.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (size / rect.width), py = (event.clientY - rect.top) * (size / rect.height);
    const s = (size - 2 * pad) / d.view.span;
    const q = onGrid([d.view.x0 + (px - pad) / s, d.view.y0 + (size - pad - py) / s]);
    (d.which === 'u' ? setU : setC)(q);
  };
  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setFrozen(null);
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };
  const gripsRef = useRef<SVGGElement>(null);
  useEffect(() => {
    const grips = gripsRef.current;
    if (!grips) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    grips.addEventListener('touchstart', stop, { passive: false });
    return () => grips.removeEventListener('touchstart', stop);
  }, []);

  // The grid: a round step, lines across the view.
  const step = niceStep(view.span);
  const lines = (lo: number, hi: number) => {
    const out: number[] = [];
    for (let k = Math.ceil(lo / step); k * step <= hi + 1e-9; k++) out.push(Math.round(k * step * 1e6) / 1e6);
    return out;
  };
  // The line from ε(∅) through ε(c), drawn across the whole view (dotted).
  const dir = [c[0] - u[0], c[1] - u[1]], dl = Math.hypot(dir[0], dir[1]);
  const far = 3 * view.span;
  const through = dl > 1e-9
    ? [[u[0] - dir[0] / dl * far, u[1] - dir[1] / dl * far], [u[0] + dir[0] / dl * far, u[1] + dir[1] / dl * far]] : null;

  const eLabel = same ? t.eSame : w === 0 ? t.eW0 : w === 1 ? 'ε̂ = ε(c)' : t.eW(trim(w, 1));
  const place = (q: Vec, text: string, cls: string, below: boolean) => {
    const right = X(q[0]) < size * 0.6;
    return <text x={X(q[0]) + (right ? 12 : -12)} y={Y(q[1]) + (below ? 22 : -12)} textAnchor={right ? 'start' : 'end'} className={cls}>{text}</text>;
  };
  const grip = (q: Vec, which: 'u' | 'c') => <g data-grip={which} className={f.grip}>
    <circle cx={X(q[0])} cy={Y(q[1])} r={24} fill="transparent" />
    <circle cx={X(q[0])} cy={Y(q[1])} r={8} className={which === 'u' ? f.fMuted : f.fText} />
  </g>;
  const setCoord = (which: 'u' | 'c', k: 0 | 1, x: number) => {
    const set = which === 'u' ? setU : setC;
    set(prev => onGrid(k === 0 ? [x, prev[1]] : [prev[0], x]));
  };

  return (
    <DemoCard title={t.title}>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>ε̂ = ε(∅) + w (ε(c) − ε(∅)) = ({fmt(e[0])}, {fmt(e[1])})</span>
        <span className={f.line}>{t.xOnly}{paren(trim(u[0]))} + {trim(w, 1)} × ({trim(c[0])} − {paren(trim(u[0]))}) = <b>{trim(guide1(u[0], c[0], w))}</b></span>
      </p>
      <p className={f.status} data-tone={same ? 'warn' : undefined}>
        {same ? t.same
          : w === 0 ? t.w0
            : w === 1 ? t.w1
              : w > 1 ? t.beyond(trim(w, 1))
                : t.between(trim(w, 1))}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
          aria-label={t.aria}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          {lines(view.x0, view.x1).map(v => <g key={`x${v}`}>
            <line x1={X(v)} y1={0} x2={X(v)} y2={size} className={Math.abs(v) < 1e-9 ? f.sMuted : f.sLine} strokeWidth={Math.abs(v) < 1e-9 ? 1 : 0.8} />
            <text x={X(v) + 3} y={size - 4} className={f.tMuted}>{trim(v, 1)}</text>
          </g>)}
          {lines(view.y0, view.y1).map(v => <g key={`y${v}`}>
            <line x1={0} y1={Y(v)} x2={size} y2={Y(v)} className={Math.abs(v) < 1e-9 ? f.sMuted : f.sLine} strokeWidth={Math.abs(v) < 1e-9 ? 1 : 0.8} />
            {Math.abs(v) > 1e-9 && <text x={4} y={Y(v) - 3} className={f.tMuted}>{trim(v, 1)}</text>}
          </g>)}
          {through && <line x1={X(through[0][0])} y1={Y(through[0][1])} x2={X(through[1][0])} y2={Y(through[1][1])}
            className={`${f.sMuted} ${f.dash}`} strokeWidth={1.2} />}
          <Arrow x1={X(u[0])} y1={Y(u[1])} x2={X(e[0])} y2={Y(e[1])} />
          {place(e, eLabel, f.tAccent, true)}
          {!same && place(u, t.uncond, f.tMuted, false)}
          {!same && place(c, t.cond, f.tText, false)}
          <g ref={gripsRef}>
            {grip(u, 'u')}
            {grip(c, 'c')}
          </g>
          {/* ε̂ as a ring drawn over the grips, so that it shows even where it sits on ε(c) (w = 1) or ε(∅) (w = 0). */}
          <circle cx={X(e[0])} cy={Y(e[1])} r={12} className={f.sAccent} fill="none" strokeWidth={3} pointerEvents="none" />
        </svg>
      </div>
      <p className={f.readout}>{t.note}</p>
      <DemoStepper label={t.strength} valueText={trim(w, 1)} min={0} max={10} step={0.5} value={w} onChange={x => setW(clamp(x, 0, 10))} />
      <details className={f.more}>
        <summary>{t.more}</summary>
        {/* Two columns only where each stepper keeps a usable slider (the stepper puts its label on a row of its own). */}
        <div className={width >= 480 ? f.pair : undefined}>
          {(['u', 'c'] as const).flatMap(which => ([0, 1] as const).map(k => {
            const q = which === 'u' ? u : c;
            return <DemoStepper key={`${which}${k}`} label={t.coord(which === 'u' ? 'ε(∅)' : 'ε(c)', k ? 'y' : 'x')} valueText={fmt(q[k])}
              min={-1} max={1} step={0.01} bump={0.05} value={q[k]} onChange={x => setCoord(which, k, x)} />;
          }))}
        </div>
        <div className={f.row}>
          <button type="button" className={f.button} onClick={() => { setU(U0); setC(C0); setW(W0); }}>{t.reset}</button>
        </div>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'clip-zero-shot': () => <ClipZeroShot />,
  'cfg-guidance': () => <CfgGuidance />,
};
