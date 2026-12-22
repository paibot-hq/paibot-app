import { useState, type CSSProperties } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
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
const JA = {
  title: '場面のカードを4つの学習に分ける', right: '○ 正解', wrong: '× ちがいます。', group: 'このカードを入れる箱',
  putIn: (box: string) => `${box} に入れる`, putHere: 'ここに入れる', boxOf: (box: string) => `${box}の箱`, empty: '（まだ空です）',
  unsorted: 'まだ分けていないカード', count: (n: number) => `（${n} 枚）`, reset: 'やり直す',
  done: '8 枚すべて正解', picked: 'カードを選びました。カードのすぐ下のボタンで、入れる箱を選んでください。',
  start: 'カードを1枚押して選ぶと、そのすぐ下に入れる箱のボタンが出ます。',
  progress: (placed: number, right: number) => `${placed} 枚を分けました（正解 ${right} 枚）。× のカードは押して選び直し、別の箱に入れられます。`,
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Sort the scenario cards into the 4 kinds of learning', right: '○ Correct', wrong: '× Not quite. ', group: 'Box to put this card in',
    putIn: (box: string) => `Put in ${box}`, putHere: 'Put it here', boxOf: (box: string) => `${box} box`, empty: '(empty for now)',
    unsorted: 'Cards not sorted yet', count: (n: number) => ` (${n})`, reset: 'Start over',
    done: 'All 8 cards correct', picked: 'Card picked. Choose a box with the buttons right under the card.',
    start: 'Press a card to pick it, and buttons for the boxes appear right under it.',
    progress: (placed: number, right: number) => `${placed} cards sorted (${right} correct). Press a × card to pick it again and put it in another box.`,
  },
  zh: {
    title: '把场景卡片分到 4 种学习中', right: '○ 正确', wrong: '× 不对。', group: '放入这张卡片的箱子',
    putIn: (box: string) => `放入${box}`, putHere: '放到这里', boxOf: (box: string) => `${box}的箱子`, empty: '（还是空的）',
    unsorted: '还没分类的卡片', count: (n: number) => `（${n} 张）`, reset: '重新开始',
    done: '8 张全部正确', picked: '已选中卡片。请用卡片正下方的按钮选择要放入的箱子。',
    start: '按一张卡片选中它，它的正下方就会出现各个箱子的按钮。',
    progress: (placed: number, right: number) => `已分类 ${placed} 张（正确 ${right} 张）。按一下 × 的卡片可以重新选中，放进别的箱子。`,
  },
};

const boxStyle: CSSProperties = { display: 'grid', gap: '.4rem', alignContent: 'start', padding: '.5rem', border: '1px dashed var(--line)', borderRadius: 10 };

function SortCards() {
  const lang = useLang(), t = T[lang];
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
        <span>{CARDS[card].text[lang]}</span>
        {tone === 'ok' && <span style={{ color: 'var(--success)', fontWeight: 700, fontSize: '.85rem' }}>{t.right}</span>}
        {tone === 'warn' && <span style={{ color: 'var(--error)', fontWeight: 700, fontSize: '.85rem' }}>{t.wrong}{hintFor(card, lang)}</span>}
      </button>
      {selected === card && <div role="group" aria-label={t.group} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '.35rem' }}>
        {BOXES.map(({ kind, label }) => <button key={kind} type="button" className={f.button} style={{ fontSize: '.85rem', padding: '.3rem .4rem' }}
          onClick={() => put(kind)}>{t.putIn(label[lang])}</button>)}
      </div>}
    </div>;
  };

  const unsorted = cardOrder(round).filter(i => placement[i] === null);
  const right = correctCount(placement), done = allCorrect(placement);
  const placed = CARDS.length - unsorted.length;
  let status: string;
  if (done) status = t.done;
  else if (selected !== null) status = t.picked;
  else if (placed === 0) status = t.start;
  else status = t.progress(placed, right);

  return (
    <DemoCard title={t.title}>
      <p className={f.status} data-tone={done ? 'ok' : undefined} aria-live="polite">{status}</p>
      <div ref={wrapRef} style={{ display: 'grid', gap: '.5rem' }}>
        {unsorted.length > 0 && <>
          <p className={f.readout}><b>{t.unsorted}</b>{t.count(unsorted.length)}</p>
          {unsorted.map(cardButton)}
        </>}
      </div>
      <div style={{ display: 'grid', gap: '.6rem', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {BOXES.map(({ kind, label }) => {
          const inside = CARDS.map((_, i) => i).filter(i => placement[i] === kind);
          return <div key={kind} style={boxStyle} role="group" aria-label={t.boxOf(label[lang])}>
            <b style={{ color: 'var(--text)' }}>{label[lang]}</b>
            {selected !== null && placement[selected] !== kind && <button type="button" className={f.button} onClick={() => put(kind)}>{t.putHere}</button>}
            {inside.length === 0 ? <p className={f.readout}>{t.empty}</p> : inside.map(cardButton)}
          </div>;
        })}
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={reset}>{t.reset}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'sort-cards': () => <SortCards />,
};
