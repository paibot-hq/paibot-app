import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { A_CORES, B_CORES, CARDS, JOBS, UNIT, barWidth, nextPlace, time, type Place, type Work } from './hardware-math';

// nn/hardware's demos. parallel-workers (step 2): a CPU-like device (few fast cores) and a GPU-like one (many slow cores) on
// 1000 independent multiplications or 1000 chained steps; which is faster turns round with the shape of the work.
// cpu-gpu-sort (step 5): eight jobs to sort into "CPU" and "GPU・TPU" (a tap moves a card on), then checked with reasons.

const WORKS: { key: Work; label: string }[] = [
  { key: 'independent', label: '独立した掛け算 1000 個' },
  { key: 'chain', label: '前の結果を使う 1000 段の計算' },
];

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
      <DemoStepper label="装置 A のコア数" valueText={`${a}`} min={0} max={A_CORES.length - 1} step={1} value={ai} onChange={setAi} />
      <DemoStepper label="装置 B のコア数" valueText={`${b}`} min={0} max={B_CORES.length - 1} step={1} value={bi} onChange={setBi} />
      <p className={f.readout}>時間の数値は、説明のための仮の値です（単位時間）。</p>
    </DemoCard>
  );
}

const BOX: Record<Place, string> = { none: '未振り分け', cpu: 'CPU が向く', gpu: 'GPU・TPU が向く' };

function CpuGpuSort() {
  const [places, setPlaces] = useState<Place[]>(CARDS.map(() => 'none'));
  const [checked, setChecked] = useState(false);
  const left = places.filter(p => p === 'none').length;
  const right = places.filter((p, i) => p === CARDS[i].answer).length;
  const allRight = checked && right === CARDS.length;
  const tap = (i: number) => { setPlaces(ps => ps.map((p, j) => j === i ? nextPlace(p) : p)); setChecked(false); };

  const box = (place: Place) => <div key={place} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '.5rem', margin: '.4rem 0',
    background: place === 'none' ? undefined : 'var(--surface)' }}>
    <p className={f.readout}><b>{BOX[place]}</b>（{places.filter(p => p === place).length} 枚）</p>
    <div style={{ display: 'grid', gap: '.35rem', marginTop: '.3rem' }}>
      {CARDS.map((card, i) => places[i] !== place ? null : <div key={i}>
        <button type="button" className={f.button} style={{ width: '100%', textAlign: 'left' }}
          aria-label={`${card.text}：いまは「${BOX[place]}」。タップで「${BOX[nextPlace(place)]}」へ`} onClick={() => tap(i)}>
          {checked && <b style={{ color: place === card.answer ? 'var(--success)' : 'var(--error)' }}>{place === card.answer ? '○ ' : '× '}</b>}
          {card.text}
        </button>
        {checked && <p className={f.readout} style={{ margin: '.2rem .2rem 0' }}>
          {place === card.answer ? '正解' : `正しくは「${BOX[card.answer]}」`}：{card.why}</p>}
      </div>)}
    </div>
  </div>;

  return (
    <DemoCard title="仕事を CPU と GPU・TPU に振り分ける">
      <p className={f.readout}>カードをタップするたびに「未振り分け → CPU が向く → GPU・TPU が向く」と移ります。</p>
      {left > 0 && box('none')}
      {box('cpu')}
      {box('gpu')}
      <div className={f.row}>
        <button type="button" className={f.button} disabled={left > 0} onClick={() => setChecked(true)}>答え合わせ</button>
        <button type="button" className={f.button} onClick={() => { setPlaces(CARDS.map(() => 'none')); setChecked(false); }}>やり直す</button>
      </div>
      <p className={f.status} data-tone={checked ? (allRight ? 'ok' : 'warn') : undefined} aria-live="polite">
        {!checked ? (left > 0 ? `未振り分けが ${left} 枚あります。全部振り分けると答え合わせできます。` : '')
          : allRight ? '全部正解です。CPU がデータを準備し、GPU・TPU が重い計算を受け持つ' : `${CARDS.length} 枚中 ${right} 枚が正解です。× のカードの理由を読んで、振り分け直してみてください。`}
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
