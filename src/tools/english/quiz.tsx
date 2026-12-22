import { useMemo, useState } from 'react';
import { useLoaderData, useRevalidator, type LoaderFunctionArgs } from 'react-router';
import ToolLayout from '../../components/tool-layout';
import quizStyles from '../../components/math-set-quiz.module.css';
import { Link } from '../../i18n/navigation';
import { markPracticeDone } from '../../lib/practice-progress';
import { ENGLISH_NAME, ENGLISH_PROGRESS, englishPath, findItem, findStep } from './catalog';
import { getEnglishItem, mixedQuiz, readyItems } from './content.server';
import { EnglishBreadcrumb, Marked, Passage } from './parts';
import { SpeakButton, useSpeech, type Speech } from './speech';
import { BLANK, isRightOrder, shuffledTokens, solvedLines } from './text';
import type { EnglishPassage, EnglishQuestion } from './types';
import own from './english.module.css';

// /english/<step>/<item>/quiz: choices, words to put in order, things to hear and questions on the item's text. An answer other
// than the key is met with what it would say to a listener, then the sentence that says what was meant. <item> "mix" draws from
// the whole step.
export function loader({ params }: LoaderFunctionArgs) {
  const step = findStep(params.step);
  const content = step && params.item !== 'mix' ? getEnglishItem(step.id, params.item ?? '') : null;
  const questions: EnglishQuestion[] | undefined = step && params.item === 'mix' ? mixedQuiz(step.id) : content?.quiz;
  if (!step || !questions?.length) throw new Response('Not Found', { status: 404 });
  const open = readyItems(step.id).map(entry => entry.id);
  return { step: step.id, item: params.item!, questions, passage: content?.passage ?? null, next: content ? open[open.indexOf(params.item!) + 1] ?? null : null };
}

export default function EnglishQuizPage() {
  const { step: stepId, item: itemId, questions, passage, next } = useLoaderData<typeof loader>();
  const step = findStep(stepId)!;
  const item = findItem(stepId, itemId);
  const name = item?.title ?? `ステップ${step.n} まぜこぜ`;
  const again = useRevalidator();
  const [round, setRound] = useState(0);
  return <>
    <title>{`クイズ：${name} | ${ENGLISH_NAME} | PAIBOT.app`}</title>
    <ToolLayout title="クイズ" about={false} compact aboveTitle={<EnglishBreadcrumb crumbs={[
      { label: `ステップ${step.n}`, href: englishPath(stepId) }, ...(item ? [{ label: item.title, href: englishPath(stepId, itemId) }] : []), { label: item ? 'クイズ' : 'まぜこぜ' }]} />}>
      <Quiz key={`${stepId}/${itemId}/${round}/${questions[0].why}`} name={name} questions={questions} passage={passage}
        onFinish={() => { if (item) markPracticeDone(ENGLISH_PROGRESS, `${stepId}/${itemId}/quiz`); }}
        onAgain={() => { if (!item) void again.revalidate(); setRound(round + 1); }}
        next={next ? { href: englishPath(stepId, next), label: `次の授業：${findItem(stepId, next)!.title}` } : { href: englishPath(stepId), label: `ステップ${step.n}へ戻る` }} />
    </ToolLayout>
  </>;
}

function Quiz({ name, questions, passage, next, onFinish, onAgain }: {
  name: string; questions: EnglishQuestion[]; passage: EnglishPassage | null; next: { href: string; label: string }; onFinish: () => void; onAgain: () => void;
}) {
  const speech = useSpeech();
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const answered = results.length > index;
  const finished = index >= questions.length;
  const question = questions[index];
  const answer = (right: boolean) => { if (!answered) setResults([...results, right]); };
  function advance() { if (index + 1 >= questions.length) onFinish(); setIndex(index + 1); }

  if (finished) {
    const right = results.filter(Boolean).length;
    return <div className={own.board} lang="ja">
      <p className={own.setName}>{name}</p>
      <p className={own.result} aria-live="polite">{questions.length}問のうち、{right}問がぴったり</p>
      <p className={own.center}>{right === questions.length ? '言いたいことが、そのまま伝わりました。' : 'ほかの答えだとどう聞こえるかも、わかりました。それも英語の力です。'}</p>
      <Link href={next.href} className={own.primary}>{next.label}</Link>
      <button type="button" className={own.secondary} onClick={onAgain}>もう一度</button>
    </div>;
  }
  return <div className={own.board} lang="ja">
    <p className={own.setName}>{name}</p>
    <ol className={`${quizStyles.track} ${own.track}`} aria-hidden="true">{questions.map((_, at) => <li key={at} data-state={at < results.length ? (results[at] ? 'correct' : 'other') : at === index ? 'current' : undefined} />)}</ol>
    <p className={own.count} aria-live="polite">{index + 1} / {questions.length}</p>
    {/* The text is open for the first question; after that it is folded, a tap away, so that the question is in sight. */}
    {question.type === 'read' && passage && <details key={`text-${index}`} className={own.text} open={index === 0}><summary>文章を{index === 0 ? '読む' : 'もう一度読む'}</summary><Passage passage={passage} speech={speech} /></details>}
    {question.type === 'order'
      ? <Order key={index} question={question} answered={answered} onAnswer={answer} />
      : <Pick key={index} question={question} answered={answered} onAnswer={answer} speech={speech} />}
    {answered && <>
      <Solved question={question} speech={speech} />
      <button type="button" className={own.primary} onClick={advance} autoFocus>{index + 1 >= questions.length ? '結果を見る' : '次へ'}</button>
    </>}
  </div>;
}

type Choosing = Exclude<EnglishQuestion, { type: 'order' }>;

function Pick({ question, answered, onAnswer, speech }: { question: Choosing; answered: boolean; onAnswer: (right: boolean) => void; speech: Speech }) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = question.choices.find(choice => choice.text === picked);
  const right = picked === question.answer;
  const others = question.choices.filter(choice => choice.note && choice.text !== picked);
  // The choices of a question to hear are Japanese, or English replies.
  const english = question.type !== 'listen' || /^[\x20-\x7e]+$/.test(question.answer);
  return <>
    <Asked question={question} speech={speech} />
    <div className={quizStyles.choices} role="group" aria-label="答え">
      {question.choices.map(choice => <button key={choice.text} type="button" className={`${quizStyles.choice} ${own.choice}`} lang={english ? 'en' : undefined} disabled={answered}
        aria-pressed={choice.text === picked} data-state={!answered ? undefined : choice.text === question.answer ? 'correct' : choice.text === picked ? 'other' : undefined}
        onClick={() => { setPicked(choice.text); onAnswer(choice.text === question.answer); }}>{choice.text}</button>)}
    </div>
    {answered && <div aria-live="polite">
      <p className={own.verdict} data-right={right || undefined}>{right ? 'ぴったり' : 'それだと、こうなります'}</p>
      {!right && chosen?.note && <p className={own.landed}><b lang={english ? 'en' : undefined}>{chosen.text}</b><Marked text={chosen.note} /></p>}
      <p className={own.why}><Marked text={question.why} /></p>
      {others.length > 0 && <details className={own.others}><summary>ほかの答えだと、どう聞こえる？</summary>
        <ul>{others.map(choice => <li key={choice.text}><b lang={english ? 'en' : undefined}>{choice.text}</b><Marked text={choice.note!} /></li>)}</ul>
      </details>}
    </div>}
  </>;
}

const withBlank = (text: string) => { const [before, after] = text.split(BLANK); return after === undefined ? text : <>{before}<span className={own.blank} role="img" aria-label="空欄" />{after}</>; };

function Asked({ question, speech }: { question: Choosing; speech: Speech }) {
  if (question.type === 'fill') return <div className={own.asked}>
    <p className={own.meant}>{question.ja}</p>
    <p className={own.stem} lang="en">{withBlank(question.en)}</p>
  </div>;
  if (question.type === 'reply') return <ul className={own.talk}>
    {question.lines.map((line, at) => <li key={at}><b lang="en">{line.who}</b><span lang="en">{withBlank(line.en)}</span><small>{line.ja}</small></li>)}
  </ul>;
  if (question.type === 'read') return <div className={own.asked}><p className={own.stem} lang="en">{question.q}</p><p className={own.meant}>{question.qJa}</p></div>;
  return <div className={own.asked}>
    {speech.ready ? <p className={own.row}><SpeakButton speech={speech} text={question.say} label="聞く" /><SpeakButton speech={speech} text={question.say} slow label="ゆっくり" /></p>
      : <><p className={own.meant}>この端末には英語の声がないので、文字で出します。</p>{question.say.map((line, at) => <p key={at} className={own.stem} lang="en">{line}</p>)}</>}
    <p className={own.listenQ}>{question.q}</p>
  </div>;
}

// Words to tap into order; a tap on one already placed puts it back.
function Order({ question, answered, onAnswer }: { question: Extract<EnglishQuestion, { type: 'order' }>; answered: boolean; onAnswer: (right: boolean) => void }) {
  const tokens = useMemo(() => shuffledTokens(question.tokens, question.answers), [question]);
  const [placed, setPlaced] = useState<number[]>([]);
  const right = isRightOrder(placed.map(at => tokens[at]), question.answers);
  return <>
    <div className={own.asked}><p className={own.meant}>{question.ja}</p><p className={own.small}>ことばを順にタップして、文にします。</p></div>
    <div className={own.slots} data-state={!answered ? undefined : right ? 'right' : 'other'} lang="en" role="group" aria-label="並べた文">
      {placed.map(at => <button key={at} type="button" className={own.token} disabled={answered} onClick={() => setPlaced(placed.filter(entry => entry !== at))}>{tokens[at]}</button>)}
      {placed.length > 0 && <span aria-hidden="true">{question.end}</span>}
    </div>
    <div className={own.tokens} lang="en" role="group" aria-label="残りのことば">
      {tokens.map((token, at) => !placed.includes(at) && <button key={at} type="button" className={own.token} onClick={() => setPlaced([...placed, at])}>{token}</button>)}
    </div>
    {!answered && placed.length === tokens.length && <button type="button" className={own.primary} onClick={() => onAnswer(right)}>これで言う</button>}
    {answered && <div aria-live="polite">
      <p className={own.verdict} data-right={right || undefined}>{right ? 'ぴったり' : 'こう並べると、伝わります'}</p>
      <p className={own.why}><Marked text={question.why} /></p>
      {question.answers.length > 1 && <p className={own.why}>この並びでも大丈夫です：<span lang="en">{question.answers.slice(1).map(answer => answer + question.end).join(' / ')}</span></p>}
    </div>}
  </>;
}

function Solved({ question, speech }: { question: EnglishQuestion; speech: Speech }) {
  const lines = solvedLines(question);
  if (!lines.length) return null;
  return <div className={own.solved}>
    <ul className={own.pairs}>{lines.map((line, at) => <li key={at}><span lang="en">{line.who && <b>{line.who}: </b>}{line.en}</span><small>{line.ja}</small></li>)}</ul>
    <SpeakButton speech={speech} text={question.type === 'listen' ? question.say : lines.map(line => line.en)} />
  </div>;
}
