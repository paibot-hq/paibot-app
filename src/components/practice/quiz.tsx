import { useEffect, useState } from 'react';
import { useTranslations } from 'use-intl';
import ToolLayout from '../tool-layout';
import MathText from '../math-text';
import PracticeBlocks from './blocks';
import { Link } from '../../i18n/navigation';
import type { PracticeBook, PracticeQuestion } from '../../lib/practice';
import { markPracticeDone, savePracticeResume, type PracticeResume } from '../../lib/practice-progress';
import PracticeBreadcrumb, { type PracticeCrumb } from './breadcrumb';
import styles from '../math-set-quiz.module.css';
import own from './practice.module.css';

// A five-problem, four-choice set, as math's quiz (components/math-set-quiz.tsx): a tap on a choice is the answer (keys 1-4 on a
// keyboard), the verdict and the explanation follow, then the score. This browser remembers the set as the one to go back to, and
// once finished, marks it done (lib/practice-progress.ts) and makes the next set the one to go back to. A test (test.tsx) has no
// progress: its questions carry the item they come from, listed with the result as on math's tests, and retrying draws new ones.
export default function PracticeQuiz({ book, title, setLabel, questions, crumbs, next, progress, onRetry, retryLabel }: {
  book: PracticeBook; title: string; setLabel: string; questions: (PracticeQuestion & { source?: { label: string; href: string } })[]; crumbs: PracticeCrumb[];
  next: { href: string; label: string; set: string } | null;
  progress?: PracticeResume;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  const t = useTranslations('App.practice');
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [finished, setFinished] = useState(false);
  const question = questions[index];
  const total = questions.length;
  const revealed = selected !== null;
  const correctCount = answers.filter((answer, at) => answer === questions[at].answerIndex).length;
  const backLink = <PracticeBreadcrumb book={book} crumbs={crumbs} />;

  function answer(choiceIndex: number) {
    if (revealed || finished) return;
    setSelected(choiceIndex);
    setAnswers(previous => [...previous, choiceIndex]);
  }
  useEffect(() => { if (progress) savePracticeResume(book.messages, progress); }, [book.messages, progress?.unit, progress?.item, progress?.set]);
  function advance() {
    if (index + 1 >= total) {
      setFinished(true);
      if (progress) {
        markPracticeDone(book.messages, `${progress.unit}/${progress.item}/${progress.set}`);
        if (next) savePracticeResume(book.messages, { ...progress, set: next.set });
      }
      return;
    }
    setIndex(index + 1);
    setSelected(null);
  }
  function restart() {
    setIndex(0);
    setSelected(null);
    setAnswers([]);
    setFinished(false);
  }
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const choice = Number(event.key) - 1;
      if (!finished && !revealed && choice >= 0 && choice < 4) answer(choice);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (finished) {
    const perfect = correctCount === total;
    const retryButton = <button type="button" className={perfect && next ? styles.secondary : styles.primary} onClick={onRetry ?? restart}>{retryLabel ?? t('quiz.retry')}</button>;
    const nextLink = next && <Link href={next.href} className={perfect ? styles.primary : styles.secondary}>
      <span>{t('quiz.nextSet')}</span><span className={styles.nextLabel}>{next.label}</span>
    </Link>;
    return <ToolLayout title={title} compact aboveTitle={backLink}>
      <div className={styles.quiz}>
        <p className={styles.setName}>{setLabel}</p>
        <p className={styles.score} aria-live="polite" data-perfect={perfect || undefined}>{t('quiz.resultCorrect', { correct: correctCount, total })}</p>
        {questions.some(q => q.source) ? <ol className={styles.review} data-practice-review>
          {questions.map((q, at) => {
            const right = answers[at] === q.answerIndex;
            return <li key={q.id} data-correct={right || undefined}>
              <span className={styles.reviewMark} aria-hidden="true">{right ? '○' : '×'}</span>
              <span className={styles.srOnly}>{t('quiz.questionNumber', { number: at + 1 })} {right ? t('quiz.correct') : t('quiz.incorrect')}</span>
              {q.source && <Link href={q.source.href}>{q.source.label}</Link>}
            </li>;
          })}
        </ol> : <ol className={styles.marks}>
          {questions.map((q, at) => {
            const right = answers[at] === q.answerIndex;
            return <li key={q.id} data-correct={right || undefined}>
              <span aria-hidden="true">{right ? '○' : '×'}</span>
              <span className={styles.srOnly}>{t('quiz.questionNumber', { number: at + 1 })} {right ? t('quiz.correct') : t('quiz.incorrect')}</span>
            </li>;
          })}
        </ol>}
        <div className={styles.resultActions}>{perfect ? <>{nextLink}{retryButton}</> : <>{retryButton}{nextLink}</>}</div>
      </div>
    </ToolLayout>;
  }

  return <ToolLayout title={title} compact aboveTitle={backLink}>
    <div className={styles.quiz}>
      <p className={styles.setName}>{setLabel}</p>
      <ol className={styles.track}>
        {questions.map((q, at) => <li key={q.id} data-state={at < answers.length ? (answers[at] === q.answerIndex ? 'correct' : 'incorrect') : at === index ? 'current' : undefined} />)}
      </ol>
      <p className={styles.progress} aria-live="polite">{t('quiz.progress', { current: index + 1, total })}</p>
      <div className={styles.question}>
        <p className={own.question}><MathText text={question.question} /></p>
        <PracticeBlocks blocks={question.blocks} />
      </div>
      <div className={styles.choices} role="group" aria-label={t('quiz.choices')}>
        {question.choices.map((choice, choiceIndex) => {
          const state = !revealed ? undefined : choiceIndex === question.answerIndex ? 'correct' : choiceIndex === selected ? 'incorrect' : undefined;
          return <button key={choiceIndex} type="button" className={`${styles.choice} ${own.choice}`} data-state={state} aria-pressed={choiceIndex === selected} disabled={revealed} onClick={() => answer(choiceIndex)}>
            <span className={styles.number} aria-hidden="true">{choiceIndex + 1}</span>
            <span><MathText text={choice} /></span>
          </button>;
        })}
      </div>
      <div className={styles.action}>
        <p className={styles.verdict} data-correct={(revealed && selected === question.answerIndex) || undefined} aria-live="polite">
          {revealed ? (selected === question.answerIndex ? t('quiz.correct') : t('quiz.incorrect')) : ''}
        </p>
        {revealed && <button type="button" className={styles.primary} onClick={advance} autoFocus>{index + 1 >= total ? t('quiz.seeResult') : t('quiz.next')}</button>}
      </div>
      {revealed && <div className={`${styles.feedback} ${own.feedback}`}>
        <p className={own.explanationLabel}>{t('quiz.explanation')}</p>
        <p className={styles.explanation}><MathText text={question.explanation} /></p>
      </div>}
    </div>
  </ToolLayout>;
}
