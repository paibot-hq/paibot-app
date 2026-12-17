import { useEffect, useState } from 'react';
import { useTranslations } from 'use-intl';
import { Link } from '../../i18n/navigation';
import { useBookT } from './use-book-t';
import type { PracticeBook } from '../../lib/practice';
import { readPracticeResume, type PracticeResume } from '../../lib/practice-progress';
import styles from '../math-home-header.module.css';

// The top of a book's page and of its tests page, as math's (components/math-home-header.tsx): back to the set last opened in this
// browser (lib/practice-progress.ts), then, for a book with tests, the two tabs: practice and tests.
export default function PracticeHeader({ book, mode }: { book: PracticeBook; mode: 'practice' | 'test' }) {
  const tb = useBookT(book);
  const tp = useTranslations('App.practice');
  const [resume, setResume] = useState<PracticeResume | null>(null);
  useEffect(() => {
    const saved = readPracticeResume(book.messages);
    const item = saved && book.catalog.find(unit => unit.id === saved.unit)?.items.find(entry => entry.id === saved.item);
    setResume(item && item.sets.some(set => set.id === saved.set) ? saved : null);
  }, [book]);
  return <>
    {resume && <Link href={`${book.base}/${resume.unit}/${resume.item}/${resume.set}`} className={styles.resume} data-practice-resume>
      <span className={styles.resumeLabel}>{tp('resume')}</span>
      <span className={styles.resumeName}>{tb(`units.${resume.unit}.items.${resume.item}.title`)} {tp('setLabel', { n: resume.set })}</span>
    </Link>}
    {book.tests && <nav className={styles.modes} aria-label={tp('modes.label')}>
      <Link href={book.base} className={styles.mode} aria-current={mode === 'practice' ? 'page' : undefined} data-practice-mode="practice">{tp('modes.practice')}</Link>
      <Link href={`${book.base}/test`} className={styles.mode} aria-current={mode === 'test' ? 'page' : undefined} data-practice-mode="test">{tp('modes.test')}</Link>
    </nav>}
  </>;
}
