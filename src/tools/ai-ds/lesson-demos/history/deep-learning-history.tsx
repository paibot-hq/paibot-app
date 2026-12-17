import { useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  BLOCK, COLS, ROWS, START_ORDER, barCells, changes, clampCol, colRange, eventById, grade, move, respond,
  type Pattern, type Response, type TimelineSet,
} from './deep-learning-history-math';

// history/deep-learning-history's demos. s-c-cells (step 0): a bar on a 6×12 input, the S layer's two maps (the cell
// where a line of their direction fits) and the C layer (max over 3×3 blocks); moving the bar moves the S response every
// time, the C response only across a block's edge. timeline-sort (step 6): put events of deep learning's history in order.

// A grid of cells, `lit` drawn filled; thicker lines every `block` cells (the C layer's blocks), `hot` block shaded.
function Grid({ rows, cols, size, lit, block, hot, label }: {
  rows: number; cols: number; size: number; lit: [number, number][]; block?: number; hot?: [number, number] | null; label: string;
}) {
  const w = cols * size + 2, h = rows * size + 2;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} style={{ display: 'block' }}>
      {hot && block && <rect x={1 + hot[1] * block * size} y={1 + hot[0] * block * size} width={block * size} height={block * size} className={f.fSoft} />}
      {Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
        const on = lit.some(([a, b]) => a === r && b === c);
        return <rect key={`${r}-${c}`} x={1 + c * size + 1} y={1 + r * size + 1} width={size - 2} height={size - 2} rx={2}
          className={on ? f.fAccent : undefined} style={on ? undefined : { fill: 'transparent' }} />;
      }))}
      {Array.from({ length: cols + 1 }, (_, c) => <line key={`v${c}`} x1={1 + c * size} x2={1 + c * size} y1={1} y2={1 + rows * size}
        className={block && c % block === 0 ? f.sMuted : f.sLine} strokeWidth={block && c % block === 0 ? 1.6 : 0.8} />)}
      {Array.from({ length: rows + 1 }, (_, r) => <line key={`h${r}`} y1={1 + r * size} y2={1 + r * size} x1={1} x2={1 + cols * size}
        className={block && r % block === 0 ? f.sMuted : f.sLine} strokeWidth={block && r % block === 0 ? 1.6 : 0.8} />)}
    </svg>
  );
}

const MAP_NAME: Record<Pattern, string> = { vertical: '縦線用', horizontal: '横線用' };

function SCCells() {
  const [pattern, setPattern] = useState<Pattern>('vertical');
  const [col, setCol] = useState(4);
  const [news, setNews] = useState<{ s: string; c: string; cChanged: boolean } | null>(null);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const big = Math.max(18, Math.min(32, Math.floor((width - 4) / COLS)));
  const small = Math.max(10, Math.min(20, Math.floor((width - 24) / (2 * COLS))));
  const r = respond(pattern, col);

  const change = (p: Pattern, c: number) => {
    const nc = clampCol(p, c);
    if (p === pattern && nc === col) return;
    const before: Response = r, after = respond(p, nc), d = changes(before, after);
    setNews({
      s: p !== pattern ? `S 層：反応したマップが変わった（${MAP_NAME[pattern]} → ${MAP_NAME[p]}）` : `S 層：反応した位置が変わった（列 ${col} → 列 ${nc}）`,
      c: d.c ? `C 層：反応した細胞が変わった（${p === pattern ? 'ブロックの境目をまたいだ' : '別のマップに移った'}）`
        : 'C 層：反応した細胞は同じ（同じブロックの中で動いた）',
      cChanged: d.c,
    });
    setPattern(p);
    setCol(nc);
  };
  const [lo, hi] = colRange(pattern);

  const sMap = (m: Pattern) => <div>
    <div className={f.readout}>{MAP_NAME[m]}{r.s[m] ? '（反応あり）' : '（反応なし）'}</div>
    <Grid rows={ROWS} cols={COLS} size={small} lit={r.s[m] ? [r.s[m]!] : []} block={BLOCK} hot={r.c[m]} label={`S 層の${MAP_NAME[m]}マップ`} />
  </div>;
  const cMap = (m: Pattern) => <div>
    <div className={f.readout}>{MAP_NAME[m]}</div>
    <Grid rows={ROWS / BLOCK} cols={COLS / BLOCK} size={small * 1.6} lit={r.c[m] ? [r.c[m]!] : []} label={`C 層の${MAP_NAME[m]}マップ（2×4）`} />
  </div>;

  return (
    <DemoCard title="入力の線を左右にずらして、S 層と C 層を見比べる">
      <div className={f.row} role="group" aria-label="入力のパターン">
        <button type="button" className={f.button} aria-pressed={pattern === 'vertical'} onClick={() => change('vertical', col)}>縦棒</button>
        <button type="button" className={f.button} aria-pressed={pattern === 'horizontal'} onClick={() => change('horizontal', col)}>横棒</button>
      </div>
      <div ref={wrapRef} style={{ display: 'grid', gap: '.6rem' }}>
        <div>
          <div className={f.readout}><b>入力</b>（6×12。太線は C 層のブロックの境目）</div>
          <Grid rows={ROWS} cols={COLS} size={big} lit={barCells(pattern, col)} block={BLOCK} label={`入力の格子。${pattern === 'vertical' ? '縦棒' : '横棒'}の中心は列 ${col}`} />
        </div>
        <div>
          <div className={f.readout}><b>S 層</b>：線がちょうど入る場所の中心だけが光る</div>
          <div className={f.row}>{sMap('vertical')}{sMap('horizontal')}</div>
        </div>
        <div>
          <div className={f.readout}><b>C 層</b>：3×3 のブロックの中で S が光っていれば光る（最大値）</div>
          <div className={f.row}>{cMap('vertical')}{cMap('horizontal')}</div>
        </div>
      </div>
      <p className={f.status} data-tone={news ? (news.cChanged ? 'warn' : 'ok') : undefined} aria-live="polite">
        {news ? <>{news.s}<br />{news.c}</> : '線の中心を動かして、S 層と C 層の反応を見てください。'}
      </p>
      <DemoStepper label="線の中心の列" valueText={`${col}`} min={lo} max={hi} step={1} value={col} onChange={x => change(pattern, x)} />
      <p className={f.readout}>C 層がずれに強いのは、同じブロックの中での少しのずれまでです。いまの CNN の最大プーリングに寄せて単純にした図です。</p>
    </DemoCard>
  );
}

const SETS: { key: TimelineSet; label: string }[] = [
  { key: 'image', label: '画像の流れ' }, { key: 'language', label: '言語の流れ' }, { key: 'all', label: '全部' },
];
const cardStyle: CSSProperties = { borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, padding: '.35rem .5rem', background: 'var(--surface)',
  display: 'grid', gridTemplateColumns: '1fr auto auto', alignItems: 'center', gap: '.3rem' };

function TimelineSort() {
  const [set, setSet] = useState<TimelineSet>('image');
  const [order, setOrder] = useState<string[]>([...START_ORDER.image]);
  const [checked, setChecked] = useState(false);
  const dragFrom = useRef<number | null>(null);
  const marks = grade(order), right = marks.filter(Boolean).length;

  const load = (key: TimelineSet) => { setSet(key); setOrder([...START_ORDER[key]]); setChecked(false); };
  const shift = (from: number, to: number) => { setOrder(move(order, from, to)); setChecked(false); };
  const onDrop = (to: number) => (event: DragEvent) => { event.preventDefault(); if (dragFrom.current !== null) shift(dragFrom.current, to); dragFrom.current = null; };

  return (
    <DemoCard title="出来事を古い順に並べる">
      <div className={`${f.row} ${f.strip}`} role="group" aria-label="並べる出来事">
        {SETS.map(s => <button key={s.key} type="button" className={f.button} aria-pressed={set === s.key} onClick={() => load(s.key)}>{s.label}</button>)}
      </div>
      <p className={f.readout}>上がいちばん古い出来事です。↑↓ で動かします（パソコンではドラッグでも動かせます）。</p>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.35rem' }}>
        {order.map((id, i) => {
          const e = eventById(id), ok = marks[i];
          const tone = checked ? (ok ? 'var(--success)' : 'var(--error)') : 'var(--line)';
          return <li key={id} draggable onDragStart={() => { dragFrom.current = i; }} onDragOver={event => event.preventDefault()} onDrop={onDrop(i)}
            style={{ ...cardStyle, borderColor: tone, borderWidth: checked ? 2 : 1 }}>
            <div>
              <div style={{ fontWeight: 600 }}>{i + 1}. {e.label}</div>
              {checked && <div style={{ fontSize: '.88rem', color: ok ? 'var(--success)' : 'var(--error)' }}>{e.year}年{ok ? '（正しい位置）' : '（違う位置）'}</div>}
              {checked && <details>
                <summary style={{ cursor: 'pointer', color: 'var(--accent)', fontSize: '.88rem', minHeight: 32, display: 'flex', alignItems: 'center' }}>何が新しかったか</summary>
                <div style={{ fontSize: '.88rem' }}>{e.novelty}</div>
              </details>}
            </div>
            <button type="button" className={f.button} aria-label={`${e.label}を上へ`} disabled={i === 0} onClick={() => shift(i, i - 1)}>↑</button>
            <button type="button" className={f.button} aria-label={`${e.label}を下へ`} disabled={i === order.length - 1} onClick={() => shift(i, i + 1)}>↓</button>
          </li>;
        })}
      </ol>
      <p className={f.status} data-tone={checked ? (right === order.length ? 'ok' : 'warn') : undefined} aria-live="polite">
        {checked ? `${order.length} 枚中 ${right} 枚が正しい位置です。${right === order.length ? 'すべて合っています。' : ''}` : ''}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={checked} onClick={() => setChecked(true)}>答え合わせ</button>
        <button type="button" className={f.button} onClick={() => load(set)}>最初の並びに戻す</button>
      </div>
      <p className={f.readout}>同じ年の出来事は順番が決まらないので入れていません。</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  's-c-cells': () => <SCCells />,
  'timeline-sort': () => <TimelineSort />,
};
