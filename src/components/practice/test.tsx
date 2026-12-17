import { useRevalidator } from 'react-router';
import { useTranslations } from 'use-intl';
import ToolLayout from '../tool-layout';
import { useBookT } from './use-book-t';
import type { PracticeBook, PracticeTestProblem } from '../../lib/practice';
import PracticeBreadcrumb from './breadcrumb';
import PracticeQuiz from './quiz';
import styles from './practice.module.css';

// <book>/test/<all|exam>: the drawn problems as one quiz (quiz.tsx), each listed with its item in the result; retrying draws new ones.
export default function PracticeTest({ book, test, exam, problems }: { book: PracticeBook; test: string; exam: string | null; problems: PracticeTestProblem[] }) {
  const tb = useBookT(book);
  const tp = useTranslations('App.practice');
  const revalidator = useRevalidator();
  const name = exam ? tb(`exams.${exam}`) : tp('test.all');
  const title = tp('test.testTitle', { name });
  const crumbs = [{ label: tp('test.title'), href: `${book.base}/test` }, { label: name }];
  const head = <title>{`${title} | ${tb('title')} | PAIBOT.app`}</title>;
  if (!problems.length) return <>
    {head}
    <ToolLayout title={title} aboveTitle={<PracticeBreadcrumb book={book} crumbs={crumbs} />}>
      <p className={styles.preparing}>{tp('preparing')}</p>
    </ToolLayout>
  </>;
  const questions = problems.map(({ unit, item, question }) => ({
    ...question, source: { label: tb(`units.${unit}.items.${item}.title`), href: `${book.base}/${unit}/${item}` },
  }));
  return <>
    {head}
    <PracticeQuiz key={`${test}:${questions.map(question => question.id).join()}`} book={book} title={title} setLabel={tp('test.count', { count: questions.length })}
      questions={questions} crumbs={crumbs} next={null} onRetry={() => revalidator.revalidate()} retryLabel={tp('test.retry')} />
  </>;
}
