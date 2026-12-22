import { useEffect, useState, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'use-intl';
import ToolLayout from '../tool-layout';
import PublicHead from '../public-head';
import { isPublicPage } from '../../lib/seo';
import { Link } from '../../i18n/navigation';
import { useBookT } from './use-book-t';
import type { PracticeBook } from '../../lib/practice';
import { usePracticeDone } from '../../lib/practice-progress';
import ExamTags from './exam-tags';
import PracticeHeader from './header';
import styles from './practice.module.css';

// A book's top page: every learning item by unit, each linking to its page and tagged with the exams it belongs to. ?exam=x
// shows one exam's items only (links, so it works before the page's script has loaded). Items with published problems are
// highlighted. As on math's list, the set last opened is offered at the top ("Continue", header.tsx), the units are folded at first
// (the ones opened are remembered in this browser; with an exam chosen, all are open), and the items and units whose playable sets
// are all finished in this browser are green (lib/practice-progress.ts). A book in the app catalog gets PublicHead in the locales it is indexed in; elsewhere it is noindex, with a bare title.
// `children`: what a book adds of its own under its description.
export default function PracticeHome({ book, exam, playable, children }: { book: PracticeBook; exam: string | null; playable: string[]; children?: ReactNode }) {
  const tb = useBookT(book);
  const tp = useTranslations('App.practice');
  const locale = useLocale();
  const done = usePracticeDone(book.messages);
  const openedKey = `practice-list-open:v1:${book.messages}`;
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    try { setOpened(new Set(JSON.parse(window.localStorage.getItem(openedKey) ?? '[]'))); } catch { /* storage blocked */ }
  }, [openedKey]);
  const toggle = (unit: string, open: boolean) => {
    if (exam) return;
    const next = new Set(opened);
    if (open) next.add(unit); else next.delete(unit);
    setOpened(next);
    try { window.localStorage.setItem(openedKey, JSON.stringify([...next])); } catch { /* storage blocked */ }
  };
  const filters: { key: string | null; label: string; href: string }[] = [
    { key: null, label: tp('allExams'), href: book.base },
    ...book.exams.map(key => ({ key, label: tb(`exams.${key}`), href: `${book.base}?exam=${key}` })),
  ];
  return <>
    {isPublicPage(locale, book.base)
      ? <PublicHead locale={locale} path={book.base} title={`${tb('title')} | PAIBOT.app`} description={tb('description')} />
      : <title>{`${tb('title')} | PAIBOT.app`}</title>}
    <ToolLayout title={tb('title')} compact>
      <PracticeHeader book={book} mode="practice" />
      <p className={styles.description}>{tb('description')}</p>
      {children}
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
        const open = Boolean(exam) || opened.has(unit.id);
        return items.length > 0 && <section key={unit.id} className={styles.unit} aria-labelledby={`unit-${unit.id}`} data-practice-unit={unit.id} data-open={open || undefined}>
          {/* As math's areas: a heading with a button in it, and the items below, hidden while folded but in the page as it is sent. */}
          <h2 id={`unit-${unit.id}`} className={styles.unitHeading}>
            <button type="button" className={styles.unitHead} aria-expanded={open} aria-controls={`unit-items-${unit.id}`} onClick={() => toggle(unit.id, !open)}>
              <span className={styles.unitIndex} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              <span className={styles.unitTitle} data-done={(finished > 0 && finished === items.filter(entry => entry.ready).length) || undefined}>{tb(`units.${unit.id}.title`)}</span>
              <span className={styles.unitCount}>
                {tp('itemCount', { count: items.length })}
                {finished > 0 && <> · <span className={styles.unitDone}>{tp('doneCount', { done: finished, total: items.length })}</span></>}
              </span>
            </button>
          </h2>
          <ul className={styles.items} id={`unit-items-${unit.id}`} hidden={!open}>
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
