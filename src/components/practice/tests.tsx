import type { ReactNode } from 'react';
import { useTranslations } from 'use-intl';
import ToolLayout from '../tool-layout';
import { Link } from '../../i18n/navigation';
import { useBookT } from './use-book-t';
import { TEST_SIZE, type PracticeBook } from '../../lib/practice';
import PracticeHeader from './header';
import styles from '../../routes/math-tests.module.css';

// <book>/test: the tests side of a book, as math's (routes/math-tests.tsx): the whole book, then one per exam.
// `first`: what a book puts above them (the cloud book: its full-length tests).
export default function PracticeTests({ book, first }: { book: PracticeBook; first?: ReactNode }) {
  const tb = useBookT(book);
  const tp = useTranslations('App.practice');
  const tests = [{ key: 'all', name: tp('test.all') }, ...book.exams.map(key => ({ key, name: tb(`exams.${key}`) }))];
  return <>
    <title>{`${tp('test.title')} | ${tb('title')} | PAIBOT.app`}</title>
    <ToolLayout title={tb('title')} compact>
      <PracticeHeader book={book} mode="test" />
      {first}
      <p className={styles.intro}>{tp('test.intro')}</p>
      <section className={styles.group} aria-labelledby="practice-tests">
        <h2 id="practice-tests" className={styles.groupName}>{tp('test.byExam')}</h2>
        <ul className={styles.cards}>{tests.map(test => <li key={test.key}>
          <Link href={`${book.base}/test/${test.key}`} className={styles.card} data-practice-test={test.key}>
            <span className={styles.cardName}>{test.name}</span>
            <span className={styles.cardNote}>{tp('test.count', { count: TEST_SIZE })}</span>
          </Link>
        </li>)}</ul>
      </section>
    </ToolLayout>
  </>;
}
