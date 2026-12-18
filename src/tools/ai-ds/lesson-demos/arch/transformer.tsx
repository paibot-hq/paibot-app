import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, fmt } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { SCORES, SCORE_MAX, SCORE_MIN, WORDS, bump, maskRow, masked, weights } from './transformer-math';

// arch/transformer's demos. causal-mask (step 2): the 5×5 attention table of 「猫が魚を食べた」 (row = query, column = key),
// each cell's Softmax weight as a number and as the depth of its colour, the row's sum under the table (not as a column, so that the cells are wide enough to tap). A row label picks the
// row (its scores, masked scores and weights are spelt out under the table); a cell in that row picks the score that − / ＋
// move by 0.5. "因果マスク" sets the keys after each query to −∞ (grey), so that they weigh 0.

const T = {
  ja: {
    title: '因果マスクをオンにして、各行の重みを見る', mask: '因果マスク：', on: 'オン', off: 'オフ', table: 'Attention の重みの表（行が Query、列が Key）',
    cell: (a: string, b: string, x: string) => `${a} が ${b} を見る重み ${x}`, rowHead: (n: number, w: string) => `${n} 行目「${w}」`,
    rowRest: 'が見る重み（行ラベルをタップすると行を選べます）', score: 'スコア', masked: 'マスク後', weight: '重み',
    sum: '重みの合計 = ', sumNote: '（Softmax なので、どの行も合計 1 です）',
    first: '1 行目は、マスクがオンだと自分自身しか見られないので、自分に重み 1 が乗ります。',
    middle: (col: number, n: number) => `自分より後ろの語（${col} 列目から右）は −∞ になり、重みが 0 です。自分までの ${n} 語で合計 1 になります。`,
    last: '最後の語なので、マスクで消える語はありません。', less: '選んだマスのスコアを 0.5 減らす', more: '選んだマスのスコアを 0.5 増やす',
    tapCell: '選んだ行のマスをタップすると、スコアを変えられます', pair: (a: string, b: string) => `「${a}」→「${b}」のスコア `, plus: '＋', corner: 'Q＼K',
  },
  en: {
    title: 'Turn on the causal mask and see each row\'s weights', mask: 'Causal mask: ', on: 'on', off: 'off', table: 'Table of Attention weights (rows: Query, columns: Key)',
    cell: (a: string, b: string, x: string) => `Weight of "${a}" looking at "${b}": ${x}`, rowHead: (n: number, w: string) => `Row ${n} "${w}"`,
    rowRest: ': the weights it puts on each word (tap a row label to pick another row)', score: 'Score', masked: 'Masked', weight: 'Weight',
    sum: 'Sum of the weights = ', sumNote: ' (Softmax, so every row sums to 1)',
    first: 'With the mask on, row 1 can see only itself, so it puts weight 1 on itself.',
    middle: (col: number, n: number) => `The words after it (column ${col} and to the right) become −∞ and get weight 0. The ${n} words up to itself sum to 1.`,
    last: 'It\'s the last word, so the mask hides no words.', less: 'Decrease the chosen cell\'s score by 0.5', more: 'Increase the chosen cell\'s score by 0.5',
    tapCell: 'Tap a cell in the chosen row to change its score', pair: (a: string, b: string) => `Score of "${a}" → "${b}": `, plus: '+', corner: 'Q\\K',
  },
  zh: {
    title: '打开因果掩码，看看每一行的权重', mask: '因果掩码：', on: '开', off: '关', table: 'Attention 权重表（行是 Query，列是 Key）',
    cell: (a: string, b: string, x: string) => `“${a}”看“${b}”的权重 ${x}`, rowHead: (n: number, w: string) => `第 ${n} 行“${w}”`,
    rowRest: '看各词的权重（点击行标签可以选择行）', score: '分数', masked: '掩码后', weight: '权重',
    sum: '权重之和 = ', sumNote: '（因为是 Softmax，每一行的和都是 1）',
    first: '打开掩码时，第 1 行只能看到自己，所以权重 1 全落在自己身上。',
    middle: (col: number, n: number) => `它后面的词（第 ${col} 列及右侧）变为 −∞，权重为 0。到它自己为止的 ${n} 个词合计为 1。`,
    last: '这是最后一个词，所以没有被掩码遮住的词。', less: '将选中格子的分数减少 0.5', more: '将选中格子的分数增加 0.5',
    tapCell: '点击所选行中的格子，就能改变分数', pair: (a: string, b: string) => `“${a}”→“${b}”的分数 `, plus: '+', corner: 'Q＼K',
  },
} satisfies Record<Lang, {
  title: string; mask: string; on: string; off: string; table: string; cell: (a: string, b: string, x: string) => string;
  rowHead: (n: number, w: string) => string; rowRest: string; score: string; masked: string; weight: string; sum: string; sumNote: string;
  first: string; middle: (col: number, n: number) => string; last: string; less: string; more: string; tapCell: string;
  pair: (a: string, b: string) => string; plus: string; corner: string;
}>;

const scoreText = (x: number) => (x === -Infinity ? '−∞' : fmt(x, 1));
const cell: CSSProperties = {
  minWidth: 0, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--line)', borderRadius: 4,
  fontSize: '.8rem', fontVariantNumeric: 'tabular-nums', padding: 0, color: 'var(--text)', fontFamily: 'inherit',
};

function CausalMask() {
  const [scores, setScores] = useState<number[][]>(SCORES);
  const [mask, setMask] = useState(false);
  const [row, setRow] = useState(2);
  const [col, setCol] = useState<number | null>(null);
  const lang = useLang(), t = T[lang], words: readonly string[] = WORDS[lang];
  const w = weights(scores, mask);
  const pickable = (j: number) => !masked(row, j, mask);
  const toggleMask = () => { const on = !mask; setMask(on); if (col !== null && masked(row, col, on)) setCol(null); };
  const pickRow = (i: number) => { setRow(i); setCol(null); };
  const move = (dir: 1 | -1) => {
    if (col === null) return;
    setScores(old => old.map((r, i) => (i === row ? r.map((s, j) => (j === col ? bump(s, dir) : s)) : r)));
  };
  const columns = '3.4em repeat(5, minmax(0, 1fr))';

  return (
    <DemoCard title={t.title}>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={mask} onClick={toggleMask}>{t.mask}{mask ? t.on : t.off}</button>
      </div>
      <div role="group" aria-label={t.table} style={{ display: 'grid', gridTemplateColumns: columns, gap: 3, alignItems: 'center' }}>
        <span className={f.readout} style={{ fontSize: '.72rem' }}>{t.corner}</span>
        {words.map((word, j) => <span key={j} className={f.readout} style={{ textAlign: 'center', fontSize: '.78rem' }}>{word}</span>)}
        {w.map((r, i) => <div key={i} style={{ display: 'contents' }}>
          <button type="button" className={f.button} aria-pressed={row === i} onClick={() => pickRow(i)}
            style={{ minWidth: 0, minHeight: 44, padding: 0, fontSize: '.8rem' }}>{words[i]}</button>
          {r.map((v, j) => {
            const gone = masked(i, j, mask), inRow = i === row, chosen = inRow && col === j;
            const style: CSSProperties = {
              ...cell,
              background: gone ? 'color-mix(in srgb, var(--muted) 28%, transparent)' : `color-mix(in srgb, var(--accent) ${Math.round(v * 60)}%, transparent)`,
              color: gone ? 'var(--muted)' : 'var(--text)',
              ...(inRow ? { borderColor: 'var(--accent)' } : null),
              ...(chosen ? { borderWidth: 3, borderColor: 'var(--text)' } : null),
            };
            const text = gone ? '−∞' : v.toFixed(2);
            return inRow && !gone
              ? <button key={j} type="button" style={{ ...style, cursor: 'pointer' }} aria-pressed={chosen}
                aria-label={t.cell(words[i], words[j], text)} onClick={() => setCol(j)}>{text}</button>
              : <span key={j} style={style}>{text}</span>;
          })}
        </div>)}
      </div>
      <div className={f.readout} aria-live="polite">
        <div><b>{t.rowHead(row + 1, words[row])}</b>{t.rowRest}</div>
        <div style={{ display: 'grid', gridTemplateColumns: '4.6em repeat(5, minmax(0, 1fr))', gap: '2px 4px', textAlign: 'center', fontSize: '.82rem' }}>
          <span />{words.map((word, j) => <span key={j}>{word}</span>)}
          <span style={{ textAlign: 'left' }}>{t.score}</span>{scores[row].map((s, j) => <span key={j} style={j === col ? { fontWeight: 700, color: 'var(--text)' } : undefined}>{scoreText(s)}</span>)}
          <span style={{ textAlign: 'left' }}>{t.masked}</span>{maskRow(scores[row], row, mask).map((s, j) => <span key={j}>{scoreText(s)}</span>)}
          <span style={{ textAlign: 'left' }}>{t.weight}</span>{w[row].map((v, j) => <b key={j}>{v.toFixed(2)}</b>)}
        </div>
        <div>{t.sum}<b>{w[row].reduce((a, b) => a + b, 0).toFixed(2)}</b>{t.sumNote}</div>
        {mask && row === 0 && <div>{t.first}</div>}
        {mask && row > 0 && row < 4 && <div>{t.middle(row + 2, row + 1)}</div>}
        {mask && row === 4 && <div>{t.last}</div>}
      </div>
      <div className={f.row} style={{ alignItems: 'center' }}>
        <button type="button" className={f.button} disabled={col === null || scores[row][col] <= SCORE_MIN} aria-label={t.less} onClick={() => move(-1)}>−</button>
        <span className={f.readout}>{col === null ? t.tapCell : <>{t.pair(words[row], words[col])}<b>{scoreText(scores[row][col])}</b></>}</span>
        <button type="button" className={f.button} disabled={col === null || scores[row][col] >= SCORE_MAX} aria-label={t.more} onClick={() => move(1)}>{t.plus}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'causal-mask': () => <CausalMask />,
};
