import { useState, type CSSProperties, type ReactNode } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  MODELS, MODEL_CARDS, TYPE_CARDS, TYPE_FIRST_ORDER, USE_TYPES, modelNote, shuffled, typeScores, type Model, type UseType,
} from './use-cases-math';

// business/use-cases' demos, both a card at a time with one button per answer. type-sort (step 0): twelve cases to the six
// types of use, by what the AI outputs; model-sort (step 5): six descriptions to the six business models, with what the data
// is used for.

const cardBox: CSSProperties = { border: '1px solid var(--line)', borderRadius: 10, padding: '.6rem .7rem', background: 'var(--surface)', lineHeight: 1.6 };
const grid: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '.4rem' };

interface QuizProps<T extends string> {
  title: string; options: readonly T[]; cards: readonly { text: string; answer: T }[]; firstOrder: number[];
  feedback: (index: number, chosen: T) => string;
  result: (answers: Record<number, T>, right: number) => ReactNode;
}

function SortQuiz<T extends string>({ title, options, cards, firstOrder, feedback, result }: QuizProps<T>) {
  const [order, setOrder] = useState(firstOrder);
  const [pos, setPos] = useState(0);
  const [answers, setAnswers] = useState<Record<number, T>>({});
  const done = pos >= order.length;
  const index = order[Math.min(pos, order.length - 1)];
  const card = cards[index];
  const chosen = answers[index] as T | undefined;
  const right = Object.entries(answers).filter(([i, a]) => cards[Number(i)].answer === a).length;
  const restart = () => { setOrder(shuffled(cards.length, Math.random)); setPos(0); setAnswers({}); };

  if (done) return (
    <DemoCard title={title}>
      <p className={f.status} data-tone={right === cards.length ? 'ok' : undefined} aria-live="polite">{cards.length}問中 {right}問正解</p>
      {result(answers, right)}
      <div className={f.row}><button type="button" className={f.button} onClick={restart}>もう一度</button></div>
    </DemoCard>
  );
  const ok = chosen === card.answer;
  return (
    <DemoCard title={title}>
      <p className={f.readout}>{pos + 1} / {order.length}</p>
      <div style={cardBox}>{card.text}</div>
      <div style={grid} role="group" aria-label="答えの候補">
        {options.map(option => <button key={option} type="button" className={f.button} aria-pressed={chosen === option}
          disabled={!!chosen && chosen !== option && option !== card.answer} onClick={() => { if (!chosen) setAnswers({ ...answers, [index]: option }); }}
          style={chosen && option === card.answer ? { borderColor: 'var(--success)', color: 'var(--success)' } : undefined}>{option}</button>)}
      </div>
      <div aria-live="polite">
        {chosen && <>
          <p className={f.status} data-tone={ok ? 'ok' : 'warn'}>{ok ? `○ 正解：${card.answer}` : `× 違います。正解は「${card.answer}」`}</p>
          <p className={f.readout}>{feedback(index, chosen)}</p>
        </>}
      </div>
      {chosen && <div className={f.row}><button type="button" className={f.button} onClick={() => setPos(pos + 1)}>{pos + 1 >= order.length ? '結果を見る' : '次へ'}</button></div>}
    </DemoCard>
  );
}

const cell: CSSProperties = { padding: '.3rem .5rem', borderBottom: '1px solid var(--line)', textAlign: 'left' };

function TypeSort() {
  return <SortQuiz<UseType> title="事例を、活用の6つの型に仕分ける" options={USE_TYPES} cards={TYPE_CARDS} firstOrder={TYPE_FIRST_ORDER}
    feedback={i => TYPE_CARDS[i].output}
    result={answers => <table style={{ borderCollapse: 'collapse', fontSize: '.9rem' }}>
      <thead><tr><th style={cell}>型</th><th style={cell}>正解数</th></tr></thead>
      <tbody>{typeScores(answers).map(row => <tr key={row.type}><td style={cell}>{row.type}</td><td style={cell}>{row.right} / {row.total}</td></tr>)}</tbody>
    </table>} />;
}

function ModelSort() {
  return <SortQuiz<Model> title="説明を、ビジネスモデルの名前に結び付ける" options={MODELS} cards={MODEL_CARDS} firstOrder={MODEL_CARDS.map((_, i) => i)}
    feedback={(i, chosen) => { const note = modelNote(MODEL_CARDS[i], chosen); return `${note ? `${note}。` : ''}データの使われ方：${MODEL_CARDS[i].data}`; }}
    result={() => null} />;
}

export const demos: LessonDemos = {
  'type-sort': () => <TypeSort />,
  'model-sort': () => <ModelSort />,
};
