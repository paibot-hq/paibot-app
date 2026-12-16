import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { BOXES, CARDS, allCorrect, cardOrder, correctCount, hintFor, initialPlacement, isCorrect, place, type Kind, type Placement } from './learning-types-math';

// ml/learning-types's demo. sort-cards (step 4): eight scene cards into the four kinds of learning. Tap (or Tab and Enter) a
// card to pick it, then one of the four "…に入れる" buttons that open right under it (or a box's "ここに入れる"); a card in a
// box shows at once whether it is right, with a hint when it is not. The unsorted cards come in a seeded shuffle
// (cardOrder), a new one for each "やり直す".

const cardStyle = (selected: boolean, tone: 'ok' | 'warn' | null): CSSProperties => ({
  width: '100%', textAlign: 'left', lineHeight: 1.5, display: 'grid', gap: '.15rem',
  borderWidth: selected ? 2 : 1,
  borderColor: selected ? 'var(--accent)' : tone === 'ok' ? 'var(--success)' : tone === 'warn' ? 'var(--error)' : undefined,
});
const boxStyle: CSSProperties = { display: 'grid', gap: '.4rem', alignContent: 'start', padding: '.5rem', border: '1px dashed var(--line)', borderRadius: 10 };

function SortCards() {
  const [placement, setPlacement] = useState<Placement>(initialPlacement);
  const [selected, setSelected] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const columns = width >= 520 ? 2 : 1;

  const put = (box: Kind) => {
    if (selected === null) return;
    setPlacement(place(placement, selected, box));
    setSelected(null);
  };
  const reset = () => { setPlacement(initialPlacement()); setSelected(null); setRound(round + 1); };
  const pick = (card: number) => setSelected(selected === card ? null : card);

  const cardButton = (card: number) => {
    const box = placement[card];
    const tone = box === null ? null : isCorrect(card, box) ? 'ok' : 'warn';
    return <div key={card} style={{ display: 'grid', gap: '.35rem' }}>
      <button type="button" className={f.button} aria-pressed={selected === card} style={cardStyle(selected === card, tone)}
        onClick={() => pick(card)}>
        <span>{CARDS[card].text}</span>
        {tone === 'ok' && <span style={{ color: 'var(--success)', fontWeight: 700, fontSize: '.85rem' }}>○ 正解</span>}
        {tone === 'warn' && <span style={{ color: 'var(--error)', fontWeight: 700, fontSize: '.85rem' }}>× ちがいます。{hintFor(card)}</span>}
      </button>
      {selected === card && <div role="group" aria-label="このカードを入れる箱" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '.35rem' }}>
        {BOXES.map(({ kind, label }) => <button key={kind} type="button" className={f.button} style={{ fontSize: '.85rem', padding: '.3rem .4rem' }}
          onClick={() => put(kind)}>{label} に入れる</button>)}
      </div>}
    </div>;
  };

  const unsorted = cardOrder(round).filter(i => placement[i] === null);
  const right = correctCount(placement), done = allCorrect(placement);
  const placed = CARDS.length - unsorted.length;
  let status: string;
  if (done) status = '8 枚すべて正解';
  else if (selected !== null) status = 'カードを選びました。カードのすぐ下のボタンで、入れる箱を選んでください。';
  else if (placed === 0) status = 'カードを1枚押して選ぶと、そのすぐ下に入れる箱のボタンが出ます。';
  else status = `${placed} 枚を分けました（正解 ${right} 枚）。× のカードは押して選び直し、別の箱に入れられます。`;

  return (
    <DemoCard title="場面のカードを4つの学習に分ける">
      <p className={f.status} data-tone={done ? 'ok' : undefined} aria-live="polite">{status}</p>
      <div ref={wrapRef} style={{ display: 'grid', gap: '.5rem' }}>
        {unsorted.length > 0 && <>
          <p className={f.readout}><b>まだ分けていないカード</b>（{unsorted.length} 枚）</p>
          {unsorted.map(cardButton)}
        </>}
      </div>
      <div style={{ display: 'grid', gap: '.6rem', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {BOXES.map(({ kind, label }) => {
          const inside = CARDS.map((_, i) => i).filter(i => placement[i] === kind);
          return <div key={kind} style={boxStyle} role="group" aria-label={`${label}の箱`}>
            <b style={{ color: 'var(--text)' }}>{label}</b>
            {selected !== null && placement[selected] !== kind && <button type="button" className={f.button} onClick={() => put(kind)}>ここに入れる</button>}
            {inside.length === 0 ? <p className={f.readout}>（まだ空です）</p> : inside.map(cardButton)}
          </div>;
        })}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={reset}>やり直す</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'sort-cards': () => <SortCards />,
};
