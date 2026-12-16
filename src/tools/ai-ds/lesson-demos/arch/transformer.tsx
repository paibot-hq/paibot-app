import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, fmt } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { SCORES, SCORE_MAX, SCORE_MIN, WORDS, bump, maskRow, masked, weights } from './transformer-math';

// arch/transformer's demos. causal-mask (step 2): the 5×5 attention table of 「猫が魚を食べた」 (row = query, column = key),
// each cell's Softmax weight as a number and as the depth of its colour, the row's sum on the right. A row label picks the
// row (its scores, masked scores and weights are spelt out under the table); a cell in that row picks the score that − / ＋
// move by 0.5. "因果マスク" sets the keys after each query to −∞ (grey), so that they weigh 0.

const scoreText = (x: number) => (x === -Infinity ? '−∞' : fmt(x, 1));
const cell: CSSProperties = {
  minWidth: 0, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid var(--line)', borderRadius: 4,
  fontSize: '.8rem', fontVariantNumeric: 'tabular-nums', padding: 0, color: 'var(--text)', fontFamily: 'inherit',
};

function CausalMask() {
  const [scores, setScores] = useState<number[][]>(SCORES);
  const [mask, setMask] = useState(false);
  const [row, setRow] = useState(2);
  const [col, setCol] = useState<number | null>(null);
  const w = weights(scores, mask);
  const pickable = (j: number) => !masked(row, j, mask);
  const toggleMask = () => { const on = !mask; setMask(on); if (col !== null && masked(row, col, on)) setCol(null); };
  const pickRow = (i: number) => { setRow(i); setCol(null); };
  const move = (dir: 1 | -1) => {
    if (col === null) return;
    setScores(old => old.map((r, i) => (i === row ? r.map((s, j) => (j === col ? bump(s, dir) : s)) : r)));
  };
  const columns = '3.4em repeat(5, minmax(0, 1fr)) 2.6em';

  return (
    <DemoCard title="因果マスクをオンにして、各行の重みを見る">
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={mask} onClick={toggleMask}>因果マスク：{mask ? 'オン' : 'オフ'}</button>
      </div>
      <div role="group" aria-label="Attention の重みの表（行が Query、列が Key）" style={{ display: 'grid', gridTemplateColumns: columns, gap: 3, alignItems: 'center' }}>
        <span className={f.readout} style={{ fontSize: '.72rem' }}>Q＼K</span>
        {WORDS.map(word => <span key={word} className={f.readout} style={{ textAlign: 'center', fontSize: '.78rem' }}>{word}</span>)}
        <span className={f.readout} style={{ textAlign: 'center', fontSize: '.72rem' }}>合計</span>
        {w.map((r, i) => <div key={i} style={{ display: 'contents' }}>
          <button type="button" className={f.button} aria-pressed={row === i} onClick={() => pickRow(i)}
            style={{ minWidth: 0, minHeight: 40, padding: 0, fontSize: '.8rem' }}>{WORDS[i]}</button>
          {r.map((v, j) => {
            const gone = masked(i, j, mask), inRow = i === row, chosen = inRow && col === j;
            const style: CSSProperties = {
              ...cell,
              background: gone ? 'color-mix(in srgb, var(--muted) 28%, transparent)' : `color-mix(in srgb, var(--accent) ${Math.round(v * 85)}%, transparent)`,
              color: gone ? 'var(--muted)' : v > 0.55 ? 'var(--bg)' : 'var(--text)',
              ...(inRow ? { borderColor: 'var(--accent)' } : null),
              ...(chosen ? { borderWidth: 3, borderColor: 'var(--text)' } : null),
            };
            const text = gone ? '−∞' : v.toFixed(2);
            return inRow && !gone
              ? <button key={j} type="button" style={{ ...style, cursor: 'pointer' }} aria-pressed={chosen}
                aria-label={`${WORDS[i]} が ${WORDS[j]} を見る重み ${text}`} onClick={() => setCol(j)}>{text}</button>
              : <span key={j} style={style}>{text}</span>;
          })}
          <span className={f.readout} style={{ textAlign: 'center', fontSize: '.8rem' }}>{r.reduce((a, b) => a + b, 0).toFixed(2)}</span>
        </div>)}
      </div>
      <div className={f.readout} aria-live="polite">
        <div><b>{row + 1} 行目「{WORDS[row]}」</b>が見る重み（行ラベルをタップすると行を選べます）</div>
        <div style={{ display: 'grid', gridTemplateColumns: '4.6em repeat(5, minmax(0, 1fr))', gap: '2px 4px', textAlign: 'center', fontSize: '.82rem' }}>
          <span />{WORDS.map(word => <span key={word}>{word}</span>)}
          <span style={{ textAlign: 'left' }}>スコア</span>{scores[row].map((s, j) => <span key={j} style={j === col ? { fontWeight: 700, color: 'var(--text)' } : undefined}>{scoreText(s)}</span>)}
          <span style={{ textAlign: 'left' }}>マスク後</span>{maskRow(scores[row], row, mask).map((s, j) => <span key={j}>{scoreText(s)}</span>)}
          <span style={{ textAlign: 'left' }}>重み</span>{w[row].map((v, j) => <b key={j}>{v.toFixed(2)}</b>)}
        </div>
        {mask && row === 0 && <div>1 行目は、マスクがオンだと自分自身しか見られないので、自分に重み 1 が乗ります。</div>}
        {mask && row > 0 && row < 4 && <div>自分より後ろの語（{row + 2} 列目から右）は −∞ になり、重みが 0 です。自分までの {row + 1} 語で合計 1 になります。</div>}
        {mask && row === 4 && <div>最後の語なので、マスクで消える語はありません。</div>}
      </div>
      <div className={f.row} style={{ alignItems: 'center' }}>
        <button type="button" className={f.button} disabled={col === null || scores[row][col] <= SCORE_MIN} aria-label="選んだマスのスコアを 0.5 減らす" onClick={() => move(-1)}>−</button>
        <span className={f.readout}>{col === null ? '選んだ行のマスをタップすると、スコアを変えられます' : <>「{WORDS[row]}」→「{WORDS[col]}」のスコア <b>{scoreText(scores[row][col])}</b></>}</span>
        <button type="button" className={f.button} disabled={col === null || scores[row][col] >= SCORE_MAX} aria-label="選んだマスのスコアを 0.5 増やす" onClick={() => move(1)}>＋</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'causal-mask': () => <CausalMask />,
};
