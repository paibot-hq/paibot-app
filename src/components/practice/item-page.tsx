import { useLocale, useTranslations } from 'use-intl';
import type { ReactNode } from 'react';
import ToolLayout from '../tool-layout';
import PublicHead from '../public-head';
import { isPublicPage } from '../../lib/seo';
import { Link } from '../../i18n/navigation';
import { useBookT } from './use-book-t';
import type { PracticeBook, PracticeLesson } from '../../lib/practice';
import PracticeBreadcrumb from './breadcrumb';
import { usePracticeDone } from '../../lib/practice-progress';
import ExamTags from './exam-tags';
import PracticeLessonView from './lesson';
import page from '../../routes/math-item.module.css';
import styles from './practice.module.css';

// <book>/<unit>/<item>: as math's item page (routes/math-item.tsx), top to bottom: what you learn (the topics), links within
// the page, the lesson (./lesson.tsx: つかむ, きっちり, worked examples, summary) if it has passed review, the practice sets
// (練習1, 2, ...) and the previous and next items of the unit. The lesson, problems and explanations are in Japanese, or in
// lessonLang where the book has translated them (AI・DS: tools/ai-ds/i18n.server.ts). A book
// with demos draws them in the lesson's steps through renderDemo.
export default function PracticeItemPage({ book, unit, item, exams, lesson, lessonLang = 'ja', neighbors, sets, related, connections, renderDemo, drill }: {
  book: PracticeBook; unit: string; item: string; exams: readonly string[]; lesson: PracticeLesson | null; lessonLang?: string;
  neighbors: { previous: string | null; next: string | null }; sets: { id: string; ready: boolean }[];
  related?: ReactNode;
  connections?: ReactNode;
  renderDemo?: (id: string) => ReactNode;
  // Work with one's own hands, between the lesson and the practice sets (the Linux book's terminal), and its name in the links.
  drill?: { label: string; node: ReactNode };
}) {
  const t = useBookT(book);
  const tp = useTranslations('App.practice');
  const ti = useTranslations('App.practice.itemPage');
  const tl = useTranslations('App.practice.lesson');
  const locale = useLocale();
  const title = t(`units.${unit}.items.${item}.title`);
  const path = `${book.base}/${unit}/${item}`;
  // Sets finished in this browser are green, as on math's item page; "Start practice" opens the first ready one not yet finished.
  const done = usePracticeDone(book.messages);
  const isDone = (id: string) => done.includes(`${unit}/${item}/${id}`);
  const start = sets.find(set => set.ready && !isDone(set.id)) ?? sets.find(set => set.ready);
  return <>
    {isPublicPage(locale, path)
      ? <PublicHead locale={locale} path={path} title={`${title} | ${t('title')} | PAIBOT.app`} description={t(`units.${unit}.items.${item}.topics`)} />
      : <title>{`${title} | ${t('title')} | PAIBOT.app`}</title>}
    <ToolLayout title={title} aboveTitle={<PracticeBreadcrumb book={book} crumbs={[{ label: title }]} />}>
      <p className={page.unit}><Link href={`${book.base}#unit-${unit}`}>{t(`units.${unit}.title`)}</Link></p>
      <p className={styles.metaTags}><ExamTags book={book} exams={exams} /></p>
      <h2 className={page.about}>{ti('about')}</h2>
      <p className={page.description}>{t(`units.${unit}.items.${item}.topics`)}</p>
      {lesson && <nav className={page.lessonNav} aria-label={ti('pageNavigation')}>
        <a href="#explanation">{tl('grasp')}</a>
        <a href="#formal">{tl('formal')}</a>
        {lesson.examples.length > 0 && <a href="#examples">{ti('examples')}</a>}
        {drill && <a href="#drill">{drill.label}</a>}
        <a href="#practice">{ti('practice')}</a>
        {related}
      </nav>}
      {start && <Link href={`${book.base}/${unit}/${item}/${start.id}`} className={page.start}>
        {ti('start')}{sets.length > 1 && <span className={page.startSet}>{tp('setLabel', { n: start.id })}</span>}
      </Link>}
      {connections}
      {locale !== lessonLang && <p className={page.description}><small>{t('problemsInJapanese')}</small></p>}
      {lesson && <PracticeLessonView lesson={lesson} lang={lessonLang} renderDemo={renderDemo} />}
      {drill && <section id="drill" className={styles.drill} lang={lessonLang}><h2>{drill.label}</h2>{drill.node}</section>}
      <h2 id="practice" className={page.choose}>{tp('chooseSet')}</h2>
      <ul className={page.sets}>
        {sets.map(set => <li key={set.id}>
          <Link href={`${book.base}/${unit}/${item}/${set.id}`} className={page.card} data-playable={set.ready || undefined} data-done={isDone(set.id) || undefined}>
            <span className={page.cardTitle}>
              {tp('setLabel', { n: set.id })}
              {!set.ready && <span className={page.badge}>{tp('comingSoon')}</span>}
              {isDone(set.id) && <span className={page.done}>{tp('done')}</span>}
            </span>
          </Link>
        </li>)}
      </ul>
      {(neighbors.previous || neighbors.next) && <nav className={page.neighbors} aria-label={ti('neighbors')}>
        {neighbors.previous ? <Link href={`${book.base}/${unit}/${neighbors.previous}`} rel="prev" className={page.neighbor}>
          <span className={page.neighborLabel}>← {ti('previous')}</span>
          <span>{t(`units.${unit}.items.${neighbors.previous}.title`)}</span>
        </Link> : <span />}
        {neighbors.next ? <Link href={`${book.base}/${unit}/${neighbors.next}`} rel="next" className={`${page.neighbor} ${page.next}`}>
          <span className={page.neighborLabel}>{ti('next')} →</span>
          <span>{t(`units.${unit}.items.${neighbors.next}.title`)}</span>
        </Link> : <span />}
      </nav>}
    </ToolLayout>
  </>;
}
