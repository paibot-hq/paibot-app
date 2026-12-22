import { useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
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

const CELLS_JA = {
  map: { vertical: '縦線用', horizontal: '横線用' } as Record<Pattern, string>,
  bar: { vertical: '縦棒', horizontal: '横棒' } as Record<Pattern, string>,
  sMapChanged: (from: string, to: string) => `S 層：反応したマップが変わった（${from} → ${to}）`,
  sMoved: (from: number, to: number) => `S 層：反応した位置が変わった（列 ${from} → 列 ${to}）`,
  cChanged: (samePattern: boolean) => `C 層：反応した細胞が変わった（${samePattern ? 'ブロックの境目をまたいだ' : '別のマップに移った'}）`,
  cSame: 'C 層：反応した細胞は同じ（同じブロックの中で動いた）',
  responds: (on: boolean): string => (on ? '（反応あり）' : '（反応なし）'),
  sAria: (name: string) => `S 層の${name}マップ`, cAria: (name: string) => `C 層の${name}マップ（2×4）`,
  title: '入力の線を左右にずらして、S 層と C 層を見比べる', patternGroup: '入力のパターン',
  input: '入力', inputNote: '（6×12。太線は C 層のブロックの境目）', inputAria: (bar: string, col: number) => `入力の格子。${bar}の中心は列 ${col}`,
  sLayer: 'S 層', sNote: '：線がちょうど入る場所の中心だけが光る', cLayer: 'C 層', cNote: '：3×3 のブロックの中で S が光っていれば光る（最大値）',
  hint: '線の中心を動かして、S 層と C 層の反応を見てください。', stepper: '線の中心の列',
  footnote: 'C 層がずれに強いのは、同じブロックの中での少しのずれまでです。いまの CNN の最大プーリングに寄せて単純にした図です。',
};
const CELLS_T: Record<Lang, typeof CELLS_JA> = {
  ja: CELLS_JA,
  en: {
    map: { vertical: 'Vertical-line map', horizontal: 'Horizontal-line map' },
    bar: { vertical: 'vertical bar', horizontal: 'horizontal bar' },
    sMapChanged: (from, to) => `S layer: the responding map changed (${from} → ${to})`,
    sMoved: (from, to) => `S layer: the responding position moved (column ${from} → column ${to})`,
    cChanged: samePattern => `C layer: the responding cell changed (${samePattern ? 'it crossed a block boundary' : 'it moved to the other map'})`,
    cSame: 'C layer: the same cell responds (it moved within the same block)',
    responds: on => (on ? ' (responds)' : ' (no response)'),
    sAria: name => `S layer: ${name}`, cAria: name => `C layer: ${name} (2×4)`,
    title: 'Shift the input line left and right, and compare the S layer and the C layer', patternGroup: 'Input pattern',
    input: 'Input', inputNote: ' (6×12; thick lines are the boundaries of the C layer\'s blocks)', inputAria: (bar, col) => `Input grid. The center of the ${bar} is in column ${col}`,
    sLayer: 'S layer', sNote: ': only the center of a spot where a line fits exactly lights up', cLayer: 'C layer', cNote: ': lights up if S lights up anywhere in its 3×3 block (the maximum)',
    hint: 'Move the line\'s center and watch how the S layer and the C layer respond.', stepper: 'Column of the line\'s center',
    footnote: 'The C layer tolerates shifts only up to small ones within the same block. The diagram is simplified to resemble max pooling in today\'s CNNs.',
  },
  zh: {
    map: { vertical: '竖线图', horizontal: '横线图' },
    bar: { vertical: '竖条', horizontal: '横条' },
    sMapChanged: (from, to) => `S 层：作出反应的图变了（${from} → ${to}）`,
    sMoved: (from, to) => `S 层：作出反应的位置变了（第 ${from} 列 → 第 ${to} 列）`,
    cChanged: samePattern => `C 层：作出反应的细胞变了（${samePattern ? '跨过了块的边界' : '移到了另一张图'}）`,
    cSame: 'C 层：作出反应的细胞没变（在同一个块里移动）',
    responds: on => (on ? '（有反应）' : '（无反应）'),
    sAria: name => `S 层的${name}`, cAria: name => `C 层的${name}（2×4）`,
    title: '把输入的线左右移动，比较 S 层和 C 层', patternGroup: '输入的图案',
    input: '输入', inputNote: '（6×12。粗线是 C 层的块的边界）', inputAria: (bar, col) => `输入的网格。${bar}的中心在第 ${col} 列`,
    sLayer: 'S 层', sNote: '：只有线恰好放得下的位置的中心会亮', cLayer: 'C 层', cNote: '：3×3 的块中只要有 S 亮，它就亮（最大值）',
    hint: '移动线的中心，看看 S 层和 C 层的反应。', stepper: '线的中心所在的列',
    footnote: 'C 层对偏移的稳健性，只限于同一个块内的小幅偏移。这张图是参照当今 CNN 的最大池化简化而成的。',
  },
};

function SCCells() {
  const t = CELLS_T[useLang()];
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
      s: p !== pattern ? t.sMapChanged(t.map[pattern], t.map[p]) : t.sMoved(col, nc),
      c: d.c ? t.cChanged(p === pattern) : t.cSame,
      cChanged: d.c,
    });
    setPattern(p);
    setCol(nc);
  };
  const [lo, hi] = colRange(pattern);

  const sMap = (m: Pattern) => <div>
    <div className={f.readout}>{t.map[m]}{t.responds(!!r.s[m])}</div>
    <Grid rows={ROWS} cols={COLS} size={small} lit={r.s[m] ? [r.s[m]!] : []} block={BLOCK} hot={r.c[m]} label={t.sAria(t.map[m])} />
  </div>;
  const cMap = (m: Pattern) => <div>
    <div className={f.readout}>{t.map[m]}</div>
    <Grid rows={ROWS / BLOCK} cols={COLS / BLOCK} size={small * 1.6} lit={r.c[m] ? [r.c[m]!] : []} label={t.cAria(t.map[m])} />
  </div>;

  return (
    <DemoCard title={t.title}>
      <div className={f.row} role="group" aria-label={t.patternGroup}>
        <button type="button" className={f.button} aria-pressed={pattern === 'vertical'} onClick={() => change('vertical', col)}>{t.bar.vertical}</button>
        <button type="button" className={f.button} aria-pressed={pattern === 'horizontal'} onClick={() => change('horizontal', col)}>{t.bar.horizontal}</button>
      </div>
      <div ref={wrapRef} style={{ display: 'grid', gap: '.6rem' }}>
        <div>
          <div className={f.readout}><b>{t.input}</b>{t.inputNote}</div>
          <Grid rows={ROWS} cols={COLS} size={big} lit={barCells(pattern, col)} block={BLOCK} label={t.inputAria(t.bar[pattern], col)} />
        </div>
        <div>
          <div className={f.readout}><b>{t.sLayer}</b>{t.sNote}</div>
          <div className={f.row}>{sMap('vertical')}{sMap('horizontal')}</div>
        </div>
        <div>
          <div className={f.readout}><b>{t.cLayer}</b>{t.cNote}</div>
          <div className={f.row}>{cMap('vertical')}{cMap('horizontal')}</div>
        </div>
      </div>
      <p className={f.status} data-tone={news ? (news.cChanged ? 'warn' : 'ok') : undefined} aria-live="polite">
        {news ? <>{news.s}<br />{news.c}</> : t.hint}
      </p>
      <DemoStepper label={t.stepper} valueText={`${col}`} min={lo} max={hi} step={1} value={col} onChange={x => change(pattern, x)} />
      <p className={f.readout}>{t.footnote}</p>
    </DemoCard>
  );
}

const SETS: { key: TimelineSet; label: Record<Lang, string> }[] = [
  { key: 'image', label: { ja: '画像の流れ', en: 'Images', zh: '图像的脉络' } },
  { key: 'language', label: { ja: '言語の流れ', en: 'Language', zh: '语言的脉络' } },
  { key: 'all', label: { ja: '全部', en: 'All', zh: '全部' } },
];
const SORT_JA = {
  title: '出来事を古い順に並べる', setGroup: '並べる出来事',
  howTo: '上がいちばん古い出来事です。↑↓ で動かします（パソコンではドラッグでも動かせます）。',
  year: (year: number, ok: boolean) => `${year}年${ok ? '（正しい位置）' : '（違う位置）'}`, whatNew: '何が新しかったか',
  up: (label: string) => `${label}を上へ`, down: (label: string) => `${label}を下へ`,
  result: (n: number, right: number) => `${n} 枚中 ${right} 枚が正しい位置です。${right === n ? 'すべて合っています。' : ''}`,
  check: '答え合わせ', reset: '最初の並びに戻す', note: '同じ年の出来事は順番が決まらないので入れていません。',
};
const SORT_T: Record<Lang, typeof SORT_JA> = {
  ja: SORT_JA,
  en: {
    title: 'Put the events in order, oldest first', setGroup: 'Events to sort',
    howTo: 'The top is the oldest event. Move cards with ↑↓ (on a computer you can also drag them).',
    year: (year, ok) => `${year}${ok ? ' (right place)' : ' (wrong place)'}`, whatNew: 'What was new',
    up: label => `Move "${label}" up`, down: label => `Move "${label}" down`,
    result: (n, right) => `${right} of ${n} cards are in the right place.${right === n ? ' All correct.' : ''}`,
    check: 'Check answers', reset: 'Back to the starting order', note: 'Events from the same year are left out, since their order can\'t be decided.',
  },
  zh: {
    title: '把事件按时间从早到晚排列', setGroup: '要排列的事件',
    howTo: '最上面是最早的事件。用 ↑↓ 移动（在电脑上也可以拖动）。',
    year: (year, ok) => `${year}年${ok ? '（位置正确）' : '（位置不对）'}`, whatNew: '新在哪里',
    up: label => `把“${label}”上移`, down: label => `把“${label}”下移`,
    result: (n, right) => `${n} 张中有 ${right} 张位置正确。${right === n ? '全部正确。' : ''}`,
    check: '核对答案', reset: '恢复最初的顺序', note: '同一年的事件无法确定先后，所以没有放进来。',
  },
};
const cardStyle: CSSProperties = { borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, padding: '.35rem .5rem', background: 'var(--surface)',
  display: 'grid', gridTemplateColumns: '1fr auto auto', alignItems: 'center', gap: '.3rem' };

function TimelineSort() {
  const lang = useLang(), t = SORT_T[lang];
  const [set, setSet] = useState<TimelineSet>('image');
  const [order, setOrder] = useState<string[]>([...START_ORDER.image]);
  const [checked, setChecked] = useState(false);
  const dragFrom = useRef<number | null>(null);
  const marks = grade(order), right = marks.filter(Boolean).length;

  const load = (key: TimelineSet) => { setSet(key); setOrder([...START_ORDER[key]]); setChecked(false); };
  const shift = (from: number, to: number) => { setOrder(move(order, from, to)); setChecked(false); };
  const onDrop = (to: number) => (event: DragEvent) => { event.preventDefault(); if (dragFrom.current !== null) shift(dragFrom.current, to); dragFrom.current = null; };

  return (
    <DemoCard title={t.title}>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label={t.setGroup}>
        {SETS.map(s => <button key={s.key} type="button" className={f.button} aria-pressed={set === s.key} onClick={() => load(s.key)}>{s.label[lang]}</button>)}
      </div>
      <p className={f.readout}>{t.howTo}</p>
      <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.35rem' }}>
        {order.map((id, i) => {
          const e = eventById(id), ok = marks[i];
          const tone = checked ? (ok ? 'var(--success)' : 'var(--error)') : 'var(--line)';
          return <li key={id} draggable onDragStart={() => { dragFrom.current = i; }} onDragOver={event => event.preventDefault()} onDrop={onDrop(i)}
            style={{ ...cardStyle, borderColor: tone, borderWidth: checked ? 2 : 1 }}>
            <div>
              <div style={{ fontWeight: 600 }}>{i + 1}. {e.label[lang]}</div>
              {checked && <div style={{ fontSize: '.88rem', color: ok ? 'var(--success)' : 'var(--error)' }}>{t.year(e.year, ok)}</div>}
              {checked && <details>
                <summary style={{ cursor: 'pointer', color: 'var(--accent)', fontSize: '.88rem', minHeight: 32, display: 'flex', alignItems: 'center' }}>{t.whatNew}</summary>
                <div style={{ fontSize: '.88rem' }}>{e.novelty[lang]}</div>
              </details>}
            </div>
            <button type="button" className={f.button} aria-label={t.up(e.label[lang])} disabled={i === 0} onClick={() => shift(i, i - 1)}>↑</button>
            <button type="button" className={f.button} aria-label={t.down(e.label[lang])} disabled={i === order.length - 1} onClick={() => shift(i, i + 1)}>↓</button>
          </li>;
        })}
      </ol>
      <p className={f.status} data-tone={checked ? (right === order.length ? 'ok' : 'warn') : undefined} aria-live="polite">
        {checked ? t.result(order.length, right) : ''}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={checked} onClick={() => setChecked(true)}>{t.check}</button>
        <button type="button" className={f.button} onClick={() => load(set)}>{t.reset}</button>
      </div>
      <p className={f.readout}>{t.note}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  's-c-cells': () => <SCCells />,
  'timeline-sort': () => <TimelineSort />,
};
