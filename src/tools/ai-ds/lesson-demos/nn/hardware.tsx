import { useId, useState } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { A_CORES, B_CORES, CARDS, JOBS, UNIT, barWidth, cardOrder, coreStep, time, type Place, type Side, type Work } from './hardware-math';

// nn/hardware's demos. parallel-workers (step 2): a CPU-like device (few fast cores) and a GPU-like one (many slow cores) on
// 1000 independent multiplications or 1000 chained steps; which is faster turns round with the shape of the work.
// cpu-gpu-sort (step 5): eight jobs to sort into "CPU" and "GPU・TPU" (each card stays where it is and has its own two
// buttons), then checked with reasons.

const WORKS: { key: Work; label: string }[] = [
  { key: 'independent', label: '独立した掛け算 1000 個' },
  { key: 'chain', label: '前の結果を使う 1000 段の計算' },
];

// A step slider over the powers of two (the stepper's layout), whose − and ＋ halve and double the cores; the slider reads out
// the cores, not its index.
function CoresControl({ name, cores, index, onChange }: { name: string; cores: readonly number[]; index: number; onChange: (i: number) => void }) {
  const id = useId();
  return (
    <div className={f.stepper}>
      <label htmlFor={id}>{name} のコア数 <output htmlFor={id}>{cores[index]}</output></label>
      <button type="button" className={f.button} style={{ fontSize: '.95rem' }} aria-label={`${name} のコア数を半分にする`} disabled={index <= 0}
        onClick={() => onChange(coreStep(index, -1, cores.length))}>÷2</button>
      <input id={id} type="range" min={0} max={cores.length - 1} step={1} value={index} aria-valuetext={`${cores[index]} コア`}
        onChange={e => onChange(Number(e.target.value))} />
      <button type="button" className={f.button} style={{ fontSize: '.95rem' }} aria-label={`${name} のコア数を2倍にする`} disabled={index >= cores.length - 1}
        onClick={() => onChange(coreStep(index, 1, cores.length))}>×2</button>
    </div>
  );
}

function ParallelWorkers() {
  const [work, setWork] = useState<Work>('independent');
  const [ai, setAi] = useState(3); // 8 cores
  const [bi, setBi] = useState(4); // 1024 cores
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, Math.min(width, 560));
  const a = A_CORES[ai], b = B_CORES[bi];
  const ta = time(work, a, UNIT.a), tb = time(work, b, UNIT.b);
  const longest = Math.max(ta, tb), full = w - 70;
  const bars = [
    { name: '装置 A（CPU 型）', note: `${a} コア・1回 ${UNIT.a}`, t: ta },
    { name: '装置 B（GPU 型）', note: `${b} コア・1回 ${UNIT.b}`, t: tb },
  ];
  const notes: string[] = [];
  if (work === 'independent' && b >= JOBS) notes.push('仕事の数よりコアが多いので、これ以上は速くなりません（装置 B）。');
  if (work === 'independent' && ta < tb) notes.push('GPU 型が速いのは、コアの数が十分に多いときです。');
  if (work === 'chain') notes.push('前の結果を待つので同時に計算できず、コアの数は時間に関係しません。1回の計算が速い CPU 型が有利です。');

  return (
    <DemoCard title="仕事の種類とコア数を変えて、かかる時間を比べる">
      <div className={f.row}>
        {WORKS.map(x => <button key={x.key} type="button" className={f.button} aria-pressed={work === x.key} onClick={() => setWork(x.key)}>{x.label}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{ta === tb ? '同じ時間' : ta < tb ? '装置 A（CPU 型）が速い' : '装置 B（GPU 型）が速い'}</span>
        <span className={f.line}>{work === 'independent'
          ? `A：⌈${JOBS} ÷ ${a}⌉ × ${UNIT.a} = ${ta}、B：⌈${JOBS} ÷ ${b}⌉ × ${UNIT.b} = ${tb}`
          : `A：${JOBS} × ${UNIT.a} = ${ta}、B：${JOBS} × ${UNIT.b} = ${tb}（コア数によらない）`}</span>
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={112} viewBox={`0 0 ${w} 112`} role="img" aria-label={`かかる時間：装置 A ${ta}、装置 B ${tb}（単位時間）`}>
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
      <CoresControl name="装置 A" cores={A_CORES} index={ai} onChange={setAi} />
      <CoresControl name="装置 B" cores={B_CORES} index={bi} onChange={setBi} />
      <p className={f.readout}>時間の数値は、説明のための仮の値です（単位時間）。</p>
    </DemoCard>
  );
}

const BOX: Record<Side, string> = { cpu: 'CPU が向く', gpu: 'GPU・TPU が向く' };
const SIDES: { key: Side; label: string }[] = [{ key: 'cpu', label: 'CPU' }, { key: 'gpu', label: 'GPU・TPU' }];

function CpuGpuSort() {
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
    <DemoCard title="仕事を CPU と GPU・TPU に振り分ける">
      <p className={f.readout}>カードごとに、向いているほうのボタンを押してください（あとから押し直せます）。</p>
      <div style={{ display: 'grid', gap: '.5rem' }}>
        {order.map(i => {
          const card = CARDS[i], place = places[i], ok = place === card.answer;
          return <div key={i} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '.5rem .6rem', display: 'grid', gap: '.35rem' }}>
            <p style={{ margin: 0, fontSize: '.95rem', lineHeight: 1.5 }}>
              {checked && <b style={{ color: ok ? 'var(--success)' : 'var(--error)' }}>{ok ? '○ ' : '× '}</b>}
              {card.text}
            </p>
            <div className={f.row} role="group" aria-label={`${card.text}の振り分け先`}>
              {SIDES.map(sd => <button key={sd.key} type="button" className={f.button} aria-pressed={place === sd.key}
                onClick={() => put(i, sd.key)}>{sd.label}</button>)}
            </div>
            {checked && <p className={f.readout}>{ok ? '正解' : `正しくは「${BOX[card.answer]}」`}：{card.why}</p>}
          </div>;
        })}
      </div>
      <p className={f.readout} aria-live="polite">
        CPU が向く {count('cpu')} 枚、GPU・TPU が向く {count('gpu')} 枚{left > 0 ? `、未振り分け ${left} 枚` : ''}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={left > 0} onClick={() => setChecked(true)}>答え合わせ</button>
        <button type="button" className={f.button} onClick={() => { setPlaces(CARDS.map(() => 'none')); setChecked(false); setRound(r => r + 1); }}>やり直す</button>
      </div>
      <p className={f.status} data-tone={checked ? (allRight ? 'ok' : 'warn') : undefined} aria-live="polite">
        {!checked ? (left > 0 ? `未振り分けが ${left} 枚あります。全部振り分けると答え合わせできます。` : '')
          : allRight ? '全部正解です。CPU がデータを準備し、GPU・TPU が重い計算を受け持ちます。' : `${CARDS.length} 枚中 ${right} 枚が正解です。× のカードの理由を読んで、振り分け直してみてください。`}
      </p>
      {allRight && <Division />}
    </DemoCard>
  );
}

// The division of work, shown once every card is right.
function Division() {
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, Math.min(width, 520)), bw = (w - 60) / 2;
  return <div ref={wrapRef} className={f.svgWrap}>
    <svg width={w} height={100} viewBox={`0 0 ${w} 100`} role="img" aria-label="CPU がデータを準備し、GPU・TPU が重い計算を受け持つ分担の図">
      <rect x={1} y={10} width={bw} height={80} rx={8} className={f.sMuted} strokeWidth={1.5} />
      <rect x={w - bw - 1} y={10} width={bw} height={80} rx={8} className={f.sAccent} strokeWidth={2} />
      <text x={bw / 2} y={32} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>CPU</text>
      <text x={bw / 2} y={54} textAnchor="middle" className={f.tMuted}>読み込み・前処理</text>
      <text x={bw / 2} y={72} textAnchor="middle" className={f.tMuted}>全体の制御</text>
      <text x={w - bw / 2} y={32} textAnchor="middle" className={f.tAccent}>GPU・TPU</text>
      <text x={w - bw / 2} y={54} textAnchor="middle" className={f.tMuted}>重い行列演算</text>
      <text x={w - bw / 2} y={72} textAnchor="middle" className={f.tMuted}>畳み込み</text>
      <text x={w / 2} y={42} textAnchor="middle" className={f.tMuted} style={{ fontSize: 10 }}>データ</text>
      <line x1={bw + 6} x2={w - bw - 12} y1={50} y2={50} className={f.sText} strokeWidth={2} />
      <polygon points={`${w - bw - 4},50 ${w - bw - 13},45 ${w - bw - 13},55`} className={f.fText} />
    </svg>
  </div>;
}

export const demos: LessonDemos = {
  'parallel-workers': () => <ParallelWorkers />,
  'cpu-gpu-sort': () => <CpuGpuSort />,
};
