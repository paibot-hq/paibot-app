import { useId, useState } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { A_CORES, B_CORES, CARDS, JOBS, UNIT, barWidth, cardOrder, coreStep, time, type Place, type Side, type Work } from './hardware-math';

// nn/hardware's demos. parallel-workers (step 2): a CPU-like device (few fast cores) and a GPU-like one (many slow cores) on
// 1000 independent multiplications or 1000 chained steps; which is faster turns round with the shape of the work.
// cpu-gpu-sort (step 5): eight jobs to sort into "CPU" and "GPU・TPU" (each card stays where it is and has its own two
// buttons), then checked with reasons.

const WORKS: Work[] = ['independent', 'chain'];

interface Words {
  work: Record<Work, string>; cores: (name: string) => string; halve: (name: string) => string; double: (name: string) => string;
  coresText: (n: number) => string; devA: string; devB: string; nameA: string; nameB: string; note: (cores: number, unit: number) => string;
  enough: string; aFaster: string; chainNote: string; title: string; same: string; fasterA: string; fasterB: string; colon: string; sep: string;
  anyCores: string; aria: (a: number, b: number) => string; madeUp: string;
  sortTitle: string; sortHint: string; box: Record<Side, string>; side: Record<Side, string>; groupAria: (text: string) => string;
  right: string; shouldBe: (box: string) => string; counts: (cpu: number, gpu: number, left: number) => string; check: string; again: string;
  unsorted: (left: number) => string; allRight: string; some: (total: number, right: number) => string;
  divAria: string; load: string; control: string; matrix: string; conv: string; data: string; accel: string;
}
const T = {
  ja: {
    work: { independent: '独立した掛け算 1000 個', chain: '前の結果を使う 1000 段の計算' },
    cores: n => `${n} のコア数`, halve: n => `${n} のコア数を半分にする`, double: n => `${n} のコア数を2倍にする`, coresText: n => `${n} コア`,
    devA: '装置 A（CPU 型）', devB: '装置 B（GPU 型）', nameA: '装置 A', nameB: '装置 B', note: (c, u) => `${c} コア・1回 ${u}`,
    enough: '仕事の数よりコアが多いので、これ以上は速くなりません（装置 B）。',
    aFaster: 'GPU 型が速いのは、コアの数が十分に多いときです。',
    chainNote: '前の結果を待つので同時に計算できず、コアの数は時間に関係しません。1回の計算が速い CPU 型が有利です。',
    title: '仕事の種類とコア数を変えて、かかる時間を比べる',
    same: '同じ時間', fasterA: '装置 A（CPU 型）が速い', fasterB: '装置 B（GPU 型）が速い', colon: '：', sep: '、', anyCores: '（コア数によらない）',
    aria: (a, b) => `かかる時間：装置 A ${a}、装置 B ${b}（単位時間）`,
    madeUp: '時間の数値は、説明のための仮の値です（単位時間）。',
    sortTitle: '仕事を CPU と GPU・TPU に振り分ける',
    sortHint: 'カードごとに、向いているほうのボタンを押してください（あとから押し直せます）。',
    box: { cpu: 'CPU が向く', gpu: 'GPU・TPU が向く' }, side: { cpu: 'CPU', gpu: 'GPU・TPU' },
    groupAria: tx => `${tx}の振り分け先`, right: '正解', shouldBe: b => `正しくは「${b}」`,
    counts: (c, g, l) => `CPU が向く ${c} 枚、GPU・TPU が向く ${g} 枚${l > 0 ? `、未振り分け ${l} 枚` : ''}`,
    check: '答え合わせ', again: 'やり直す',
    unsorted: l => `未振り分けが ${l} 枚あります。全部振り分けると答え合わせできます。`,
    allRight: '全部正解です。CPU がデータを準備し、GPU・TPU が重い計算を受け持ちます。',
    some: (n, r) => `${n} 枚中 ${r} 枚が正解です。× のカードの理由を読んで、振り分け直してみてください。`,
    divAria: 'CPU がデータを準備し、GPU・TPU が重い計算を受け持つ分担の図',
    load: '読み込み・前処理', control: '全体の制御', matrix: '重い行列演算', conv: '畳み込み', data: 'データ', accel: 'GPU・TPU',
  },
  en: {
    work: { independent: '1000 independent multiplications', chain: '1000 chained steps that use the previous result' },
    cores: n => `Cores of ${n}`, halve: n => `Halve the cores of ${n}`, double: n => `Double the cores of ${n}`, coresText: n => `${n} cores`,
    devA: 'Device A (CPU-like)', devB: 'Device B (GPU-like)', nameA: 'device A', nameB: 'device B', note: (c, u) => `${c} cores · ${u}/step`,
    enough: 'There are more cores than jobs, so it gets no faster than this (device B).',
    aFaster: 'The GPU-like device is faster only when it has enough cores.',
    chainNote: 'Each step waits for the previous result, so nothing can be computed at the same time, and the number of cores makes no difference. The CPU-like device, with its faster single calculation, has the edge.',
    title: 'Change the kind of job and the number of cores, and compare the time it takes',
    same: 'Same time', fasterA: 'Device A (CPU-like) is faster', fasterB: 'Device B (GPU-like) is faster', colon: ': ', sep: ', ', anyCores: ' (whatever the cores)',
    aria: (a, b) => `Time taken: device A ${a}, device B ${b} (time units)`,
    madeUp: 'The times are made-up values for the explanation (in time units).',
    sortTitle: 'Sort the jobs between the CPU and the GPU/TPU',
    sortHint: 'For each card, press the button for the side it suits (you can change it later).',
    box: { cpu: 'Suits the CPU', gpu: 'Suits the GPU/TPU' }, side: { cpu: 'CPU', gpu: 'GPU/TPU' },
    groupAria: tx => `Where "${tx}" goes`, right: 'Correct', shouldBe: b => `It should be "${b}"`,
    counts: (c, g, l) => `Suits the CPU: ${c}, suits the GPU/TPU: ${g}${l > 0 ? `, not sorted: ${l}` : ''}`,
    check: 'Check answers', again: 'Start over',
    unsorted: l => `${l} cards are not sorted yet. Sort them all to check the answers.`,
    allRight: 'All correct. The CPU prepares the data, and the GPU/TPU takes on the heavy calculations.',
    some: (n, r) => `${r} of ${n} cards are correct. Read the reasons on the × cards and try sorting them again.`,
    divAria: 'Diagram of the division of work: the CPU prepares the data, and the GPU/TPU takes on the heavy calculations',
    load: 'Load, preprocess', control: 'Overall control', matrix: 'Heavy matrix ops', conv: 'Convolutions', data: 'Data', accel: 'GPU/TPU',
  },
  zh: {
    work: { independent: '1000 个独立的乘法', chain: '使用前一步结果的 1000 步计算' },
    cores: n => `${n} 的核心数`, halve: n => `把 ${n} 的核心数减半`, double: n => `把 ${n} 的核心数加倍`, coresText: n => `${n} 个核心`,
    devA: '设备 A（CPU 型）', devB: '设备 B（GPU 型）', nameA: '设备 A', nameB: '设备 B', note: (c, u) => `${c} 个核心 · 每次 ${u}`,
    enough: '核心比工作还多，所以不会再变快了（设备 B）。',
    aFaster: 'GPU 型只有在核心数足够多时才更快。',
    chainNote: '因为要等待前一步的结果，无法同时计算，核心数与时间无关。单次计算更快的 CPU 型更有利。',
    title: '改变工作类型和核心数，比较所需的时间',
    same: '时间相同', fasterA: '设备 A（CPU 型）更快', fasterB: '设备 B（GPU 型）更快', colon: '：', sep: '，', anyCores: '（与核心数无关）',
    aria: (a, b) => `所需时间：设备 A ${a}，设备 B ${b}（单位时间）`,
    madeUp: '时间的数值是为了说明而设的假设值（单位时间）。',
    sortTitle: '把工作分配给 CPU 和 GPU/TPU',
    sortHint: '请为每张卡片按下更适合的一方的按钮（之后可以重新按）。',
    box: { cpu: '适合 CPU', gpu: '适合 GPU/TPU' }, side: { cpu: 'CPU', gpu: 'GPU/TPU' },
    groupAria: tx => `“${tx}”的分配去向`, right: '正确', shouldBe: b => `正确答案是“${b}”`,
    counts: (c, g, l) => `适合 CPU ${c} 张，适合 GPU/TPU ${g} 张${l > 0 ? `，未分配 ${l} 张` : ''}`,
    check: '核对答案', again: '重新开始',
    unsorted: l => `还有 ${l} 张未分配。全部分配后即可核对答案。`,
    allRight: '全部正确。CPU 负责准备数据，GPU/TPU 承担繁重的计算。',
    some: (n, r) => `${n} 张中有 ${r} 张正确。请读一读 × 卡片的理由，再重新分配看看。`,
    divAria: '分工图：CPU 准备数据，GPU/TPU 承担繁重的计算',
    load: '读取、预处理', control: '整体控制', matrix: '繁重的矩阵运算', conv: '卷积', data: '数据', accel: 'GPU/TPU',
  },
} satisfies Record<Lang, Words>;

// A step slider over the powers of two (the stepper's layout), whose − and ＋ halve and double the cores; the slider reads out
// the cores, not its index.
function CoresControl({ name, cores, index, onChange }: { name: string; cores: readonly number[]; index: number; onChange: (i: number) => void }) {
  const t: Words = T[useLang()];
  const id = useId();
  return (
    <div className={f.stepper}>
      <label htmlFor={id}>{t.cores(name)} <output htmlFor={id}>{cores[index]}</output></label>
      <button type="button" className={f.button} style={{ fontSize: '.95rem' }} aria-label={t.halve(name)} disabled={index <= 0}
        onClick={() => onChange(coreStep(index, -1, cores.length))}>÷2</button>
      <input id={id} type="range" min={0} max={cores.length - 1} step={1} value={index} aria-valuetext={t.coresText(cores[index])}
        onChange={e => onChange(Number(e.target.value))} />
      <button type="button" className={f.button} style={{ fontSize: '.95rem' }} aria-label={t.double(name)} disabled={index >= cores.length - 1}
        onClick={() => onChange(coreStep(index, 1, cores.length))}>×2</button>
    </div>
  );
}

function ParallelWorkers() {
  const t: Words = T[useLang()];
  const [work, setWork] = useState<Work>('independent');
  const [ai, setAi] = useState(3); // 8 cores
  const [bi, setBi] = useState(4); // 1024 cores
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, Math.min(width, 560));
  const a = A_CORES[ai], b = B_CORES[bi];
  const ta = time(work, a, UNIT.a), tb = time(work, b, UNIT.b);
  const longest = Math.max(ta, tb), full = w - 70;
  const bars = [
    { name: t.devA, note: t.note(a, UNIT.a), t: ta },
    { name: t.devB, note: t.note(b, UNIT.b), t: tb },
  ];
  const notes: string[] = [];
  if (work === 'independent' && b >= JOBS) notes.push(t.enough);
  if (work === 'independent' && ta < tb) notes.push(t.aFaster);
  if (work === 'chain') notes.push(t.chainNote);

  return (
    <DemoCard title={t.title}>
      <div className={f.row}>
        {WORKS.map(x => <button key={x} type="button" className={f.button} aria-pressed={work === x} onClick={() => setWork(x)}>{t.work[x]}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{ta === tb ? t.same : ta < tb ? t.fasterA : t.fasterB}</span>
        <span className={f.line}>{work === 'independent'
          ? `A${t.colon}⌈${JOBS} ÷ ${a}⌉ × ${UNIT.a} = ${ta}${t.sep}B${t.colon}⌈${JOBS} ÷ ${b}⌉ × ${UNIT.b} = ${tb}`
          : `A${t.colon}${JOBS} × ${UNIT.a} = ${ta}${t.sep}B${t.colon}${JOBS} × ${UNIT.b} = ${tb}${t.anyCores}`}</span>
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={112} viewBox={`0 0 ${w} 112`} role="img" aria-label={t.aria(ta, tb)}>
          {bars.map((x, i) => {
            const y = 6 + i * 54, bw = barWidth(x.t, longest, full);
            return <g key={x.name}>
              <text x={0} y={y + 12} className={f.tText}>{x.name}</text>
              <text x={w} y={y + 12} textAnchor="end" className={f.tMuted}>{x.note}</text>
              <rect x={0} y={y + 20} width={bw} height={18} className={i === 0 ? f.fMuted : f.fAccent} />
              <text x={bw + 6} y={y + 34} className={f.tText} style={{ fontWeight: 700 }}>{x.t}</text>
            </g>;
          })}
        </svg>
      </div>
      {notes.map(n => <p key={n} className={f.status}>{n}</p>)}
      <CoresControl name={t.nameA} cores={A_CORES} index={ai} onChange={setAi} />
      <CoresControl name={t.nameB} cores={B_CORES} index={bi} onChange={setBi} />
      <p className={f.readout}>{t.madeUp}</p>
    </DemoCard>
  );
}

const SIDES: Side[] = ['cpu', 'gpu'];

function CpuGpuSort() {
  const lang = useLang(), t: Words = T[lang];
  const [places, setPlaces] = useState<Place[]>(CARDS.map(() => 'none'));
  const [checked, setChecked] = useState(false);
  const [round, setRound] = useState(0);
  const order = cardOrder(round);
  const left = places.filter(p => p === 'none').length;
  const right = places.filter((p, i) => p === CARDS[i].answer).length;
  const allRight = checked && right === CARDS.length;
  const put = (i: number, side: Side) => { setPlaces(ps => ps.map((p, j) => j === i ? side : p)); setChecked(false); };
  const count = (side: Side) => places.filter(p => p === side).length;

  return (
    <DemoCard title={t.sortTitle}>
      <p className={f.readout}>{t.sortHint}</p>
      <div style={{ display: 'grid', gap: '.5rem' }}>
        {order.map(i => {
          const card = CARDS[i], place = places[i], ok = place === card.answer;
          return <div key={i} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '.5rem .6rem', display: 'grid', gap: '.35rem' }}>
            <p style={{ margin: 0, fontSize: '.95rem', lineHeight: 1.5 }}>
              {checked && <b style={{ color: ok ? 'var(--success)' : 'var(--error)' }}>{ok ? '○ ' : '× '}</b>}
              {card.text[lang]}
            </p>
            <div className={f.row} role="group" aria-label={t.groupAria(card.text[lang])}>
              {SIDES.map(sd => <button key={sd} type="button" className={f.button} aria-pressed={place === sd}
                onClick={() => put(i, sd)}>{t.side[sd]}</button>)}
            </div>
            {checked && <p className={f.readout}>{ok ? t.right : t.shouldBe(t.box[card.answer])}{t.colon}{card.why[lang]}</p>}
          </div>;
        })}
      </div>
      <p className={f.readout} aria-live="polite">
        {t.counts(count('cpu'), count('gpu'), left)}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={left > 0} onClick={() => setChecked(true)}>{t.check}</button>
        <button type="button" className={f.button} onClick={() => { setPlaces(CARDS.map(() => 'none')); setChecked(false); setRound(r => r + 1); }}>{t.again}</button>
      </div>
      <p className={f.status} data-tone={checked ? (allRight ? 'ok' : 'warn') : undefined} aria-live="polite">
        {!checked ? (left > 0 ? t.unsorted(left) : '')
          : allRight ? t.allRight : t.some(CARDS.length, right)}
      </p>
      {allRight && <Division />}
    </DemoCard>
  );
}

// The division of work, shown once every card is right.
function Division() {
  const t: Words = T[useLang()];
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, Math.min(width, 520)), bw = (w - 60) / 2;
  return <div ref={wrapRef} className={f.svgWrap}>
    <svg width={w} height={100} viewBox={`0 0 ${w} 100`} role="img" aria-label={t.divAria}>
      <rect x={1} y={10} width={bw} height={80} rx={8} className={f.sMuted} strokeWidth={1.5} />
      <rect x={w - bw - 1} y={10} width={bw} height={80} rx={8} className={f.sAccent} strokeWidth={2} />
      <text x={bw / 2} y={32} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>CPU</text>
      <text x={bw / 2} y={54} textAnchor="middle" className={f.tMuted}>{t.load}</text>
      <text x={bw / 2} y={72} textAnchor="middle" className={f.tMuted}>{t.control}</text>
      <text x={w - bw / 2} y={32} textAnchor="middle" className={f.tAccent}>{t.accel}</text>
      <text x={w - bw / 2} y={54} textAnchor="middle" className={f.tMuted}>{t.matrix}</text>
      <text x={w - bw / 2} y={72} textAnchor="middle" className={f.tMuted}>{t.conv}</text>
      <text x={w / 2} y={42} textAnchor="middle" className={f.tMuted} style={{ fontSize: 10 }}>{t.data}</text>
      <line x1={bw + 6} x2={w - bw - 12} y1={50} y2={50} className={f.sText} strokeWidth={2} />
      <polygon points={`${w - bw - 4},50 ${w - bw - 13},45 ${w - bw - 13},55`} className={f.fText} />
    </svg>
  </div>;
}

export const demos: LessonDemos = {
  'parallel-workers': () => <ParallelWorkers />,
  'cpu-gpu-sort': () => <CpuGpuSort />,
};
