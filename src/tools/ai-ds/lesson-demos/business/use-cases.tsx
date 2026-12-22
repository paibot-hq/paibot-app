import { useState, type CSSProperties, type ReactNode } from 'react';
import { DemoCard, figureStyles as f } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import {
  MODELS, MODEL_CARDS, MODEL_TEXT, TYPE_CARDS, TYPE_FIRST_ORDER, USE_TYPES, USE_TYPE_TEXT, modelNote, shuffled, typeScores, type Model, type UseType,
} from './use-cases-math';

// business/use-cases' demos, both a card at a time with one button per answer. type-sort (step 0): twelve cases to the six
// types of use, by what the AI outputs; model-sort (step 5): six descriptions to the six business models, with what the data
// is used for.

const cardBox: CSSProperties = { border: '1px solid var(--line)', borderRadius: 10, padding: '.6rem .7rem', background: 'var(--surface)', lineHeight: 1.6 };
const grid: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '.4rem' };

const QUIZ_JA = {
  score: (n: number, right: number) => `${n}問中 ${right}問正解`,
  again: 'もう一度',
  choices: '答えの候補',
  right: (answer: string) => `○ 正解：${answer}`,
  wrong: (answer: string) => `× 違います。正解は「${answer}」`,
  results: '結果を見る',
  next: '次へ',
  typeTitle: '事例を、活用の6つの型に仕分ける',
  type: '型',
  rightCount: '正解数',
  modelTitle: '説明を、ビジネスモデルの名前に結び付ける',
  dataUse: (note: string | null, data: string) => `${note ? `${note}。` : ''}データの使われ方：${data}`,
};
const T_QUIZ: Record<Lang, typeof QUIZ_JA> = {
  ja: QUIZ_JA,
  en: {
    score: (n: number, right: number) => `${right} of ${n} correct`,
    again: 'Try again',
    choices: 'Answer choices',
    right: (answer: string) => `○ Correct: ${answer}`,
    wrong: (answer: string) => `× Not quite. The answer is "${answer}"`,
    results: 'See the results',
    next: 'Next',
    typeTitle: 'Sort the examples into the 6 types of use',
    type: 'Type',
    rightCount: 'Correct',
    modelTitle: 'Match each description with the name of its business model',
    dataUse: (note: string | null, data: string) => `${note ? `${note}. ` : ''}How the data is used: ${data}`,
  },
  zh: {
    score: (n: number, right: number) => `${n} 题中答对 ${right} 题`,
    again: '再来一次',
    choices: '答案选项',
    right: (answer: string) => `○ 正确：${answer}`,
    wrong: (answer: string) => `× 不对。正确答案是“${answer}”`,
    results: '查看结果',
    next: '下一题',
    typeTitle: '把案例分到 6 种应用类型中',
    type: '类型',
    rightCount: '答对数',
    modelTitle: '把说明与商业模式的名称对应起来',
    dataUse: (note: string | null, data: string) => `${note ? `${note}。` : ''}数据的用途：${data}`,
  },
};

interface QuizProps<T extends string> {
  title: string; options: readonly T[]; optionText: (option: T) => string; cards: readonly { text: string; answer: T }[]; firstOrder: number[];
  feedback: (index: number, chosen: T) => string;
  result: (answers: Record<number, T>, right: number) => ReactNode;
}

function SortQuiz<T extends string>({ title, options, optionText, cards, firstOrder, feedback, result }: QuizProps<T>) {
  const t = T_QUIZ[useLang()];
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
      <p className={f.status} data-tone={right === cards.length ? 'ok' : undefined} aria-live="polite">{t.score(cards.length, right)}</p>
      {result(answers, right)}
      <div className={f.row}><button type="button" className={f.button} onClick={restart}>{t.again}</button></div>
    </DemoCard>
  );
  const ok = chosen === card.answer;
  return (
    <DemoCard title={title}>
      <p className={f.readout}>{pos + 1} / {order.length}</p>
      <div style={cardBox}>{card.text}</div>
      <div style={grid} role="group" aria-label={t.choices}>
        {options.map(option => <button key={option} type="button" className={f.button} aria-pressed={chosen === option}
          disabled={!!chosen && chosen !== option && option !== card.answer} onClick={() => { if (!chosen) setAnswers({ ...answers, [index]: option }); }}
          style={chosen && option === card.answer ? { borderColor: 'var(--success)', color: 'var(--success)' } : undefined}>{optionText(option)}</button>)}
      </div>
      <div aria-live="polite">
        {chosen && <>
          <p className={f.status} data-tone={ok ? 'ok' : 'warn'}>{ok ? t.right(optionText(card.answer)) : t.wrong(optionText(card.answer))}</p>
          <p className={f.readout}>{feedback(index, chosen)}</p>
        </>}
      </div>
      {chosen && <div className={f.row}><button type="button" className={f.button} onClick={() => setPos(pos + 1)}>{pos + 1 >= order.length ? t.results : t.next}</button></div>}
    </DemoCard>
  );
}

const cell: CSSProperties = { padding: '.3rem .5rem', borderBottom: '1px solid var(--line)', textAlign: 'left' };

function TypeSort() {
  const lang = useLang();
  const t = T_QUIZ[lang];
  return <SortQuiz<UseType> title={t.typeTitle} options={USE_TYPES} optionText={type => USE_TYPE_TEXT[type][lang]}
    cards={TYPE_CARDS.map(card => ({ text: card.text[lang], answer: card.answer }))} firstOrder={TYPE_FIRST_ORDER}
    feedback={i => TYPE_CARDS[i].output[lang]}
    result={answers => <table style={{ borderCollapse: 'collapse', fontSize: '.9rem' }}>
      <thead><tr><th style={cell}>{t.type}</th><th style={cell}>{t.rightCount}</th></tr></thead>
      <tbody>{typeScores(answers).map(row => <tr key={row.type}><td style={cell}>{USE_TYPE_TEXT[row.type][lang]}</td><td style={cell}>{row.right} / {row.total}</td></tr>)}</tbody>
    </table>} />;
}

function ModelSort() {
  const lang = useLang();
  const t = T_QUIZ[lang];
  return <SortQuiz<Model> title={t.modelTitle} options={MODELS} optionText={model => MODEL_TEXT[model][lang]}
    cards={MODEL_CARDS.map(card => ({ text: card.text[lang], answer: card.answer }))} firstOrder={MODEL_CARDS.map((_, i) => i)}
    feedback={(i, chosen) => t.dataUse(modelNote(MODEL_CARDS[i], chosen, lang), MODEL_CARDS[i].data[lang])}
    result={() => null} />;
}

export const demos: LessonDemos = {
  'type-sort': () => <TypeSort />,
  'model-sort': () => <ModelSort />,
};
