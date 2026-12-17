import { useEffect, useState } from 'react';
import { useTranslations } from 'use-intl';
import ToolLayout from '../tool-layout';
import { Link } from '../../i18n/navigation';
import { useBookT } from './use-book-t';
import type { PracticeBook } from '../../lib/practice';
import { readPracticeResume, usePracticeDone, type PracticeResume } from '../../lib/practice-progress';
import ExamTags from './exam-tags';
import header from '../math-home-header.module.css';
import styles from './practice.module.css';

// A book's top page: every learning item by unit, each linking to its page and tagged with the exams it belongs to. ?exam=x
// shows one exam's items only (links, so it works before the page's script has loaded). Items with published problems are
// highlighted. As on math's list, the set last opened is offered at the top ("Continue"), and the items and units whose playable sets
// are all finished in this browser are green (lib/practice-progress.ts). A book not yet in the app catalog is noindex, so there is no PublicHead.
export default function PracticeHome({ book, exam, playable }: { book: PracticeBook; exam: string | null; playable: string[] }) {
  const tb = useBookT(book);
  const tp = useTranslations('App.practice');
  const done = usePracticeDone(book.messages);
  const [resume, setResume] = useState<PracticeResume | null>(null);
  useEffect(() => {
    const saved = readPracticeResume(book.messages);
    const item = saved && book.catalog.find(unit => unit.id === saved.unit)?.items.find(entry => entry.id === saved.item);
    setResume(item && item.sets.some(set => set.id === saved.set) ? saved : null);
  }, [book]);
  const filters: { key: string | null; label: string; href: string }[] = [
    { key: null, label: tp('allExams'), href: book.base },
    ...book.exams.map(key => ({ key, label: tb(`exams.${key}`), href: `${book.base}?exam=${key}` })),
  ];
  return <>
    <title>{`${tb('title')} | PAIBOT.app`}</title>
    <ToolLayout title={tb('title')} compact>
      {resume && <Link href={`${book.base}/${resume.unit}/${resume.item}/${resume.set}`} className={header.resume} data-practice-resume>
        <span className={header.resumeLabel}>{tp('resume')}</span>
        <span className={header.resumeName}>{tb(`units.${resume.unit}.items.${resume.item}.title`)} {tp('setLabel', { n: resume.set })}</span>
      </Link>}
      <p className={styles.description}>{tb('description')}</p>
      <nav className={styles.filter} aria-label={tp('examFilter')}>
        <ul className={styles.chips}>
          {filters.map(filter => <li key={filter.key ?? 'all'}>
            <Link href={filter.href} className={styles.chip} aria-current={filter.key === exam ? 'page' : undefined}>{filter.label}</Link>
          </li>)}
        </ul>
      </nav>
      {book.catalog.map((unit, index) => {
        // An item is done once every set of it that can be played has been finished.
        const items = unit.items.filter(item => !exam || (item.exams as readonly string[]).includes(exam)).map(item => {
          const sets = item.sets.map(set => `${unit.id}/${item.id}/${set.id}`).filter(key => playable.includes(key));
          return { item, ready: sets.length > 0, done: sets.length > 0 && sets.every(key => done.includes(key)) };
        });
        const finished = items.filter(entry => entry.done).length;
        return items.length > 0 && <section key={unit.id} className={styles.unit} aria-labelledby={`unit-${unit.id}`}>
          <div className={styles.unitHead}>
            <span className={styles.unitIndex} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
            <h2 id={`unit-${unit.id}`} className={styles.unitTitle} data-done={(finished > 0 && finished === items.filter(entry => entry.ready).length) || undefined}>{tb(`units.${unit.id}.title`)}</h2>
            {finished > 0 && <span className={styles.unitDone}>{tp('doneCount', { done: finished, total: items.length })}</span>}
          </div>
          <ul className={styles.items}>
            {items.map(({ item, ready, done: itemDone }) => {
              return <li key={item.id}>
                <Link href={`${book.base}/${unit.id}/${item.id}`} className={styles.card} data-playable={ready || undefined} data-done={itemDone || undefined}>
                  <span className={styles.cardTitle}>
                    {tb(`units.${unit.id}.items.${item.id}.title`)}
                    {!ready && <span className={styles.badge}>{tp('comingSoon')}</span>}
                    {itemDone && <span className={styles.doneBadge}>{tp('done')}</span>}
                  </span>
                  <ExamTags book={book} exams={item.exams} />
                </Link>
              </li>;
            })}
          </ul>
        </section>;
      })}
      <p className={styles.note}>{tb('examNote')}</p>
    </ToolLayout>
  </>;
}
