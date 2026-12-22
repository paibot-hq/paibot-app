import { useLocale } from 'use-intl';
import hub from '../../components/learn-hub.module.css';
import workshop from '../workshop/workshop.module.css';
import { Link } from '../../i18n/navigation';
import { COURSES, COURSES_PLANNED, PROGRAMMING_BASE, PROGRAMMING_NAME, coursePath, lessonsOf } from './catalog';

// /learn: the programming lessons, one card per language.
export default function ProgrammingEntry() {
  const locale = useLocale();
  return <section className={hub.section} aria-labelledby="learn-programming-heading" lang="ja">
    <div className={hub.sectionHeadRow}>
      <h2 id="learn-programming-heading" className={hub.sectionHeading}>{PROGRAMMING_NAME}<span className={workshop.trial}>試作中</span></h2>
      <Link href={PROGRAMMING_BASE} className={hub.sectionMore}>一覧を見る →</Link>
    </div>
    <div className={hub.courseGrid}>
      {COURSES.map(course => {
        const lessons = lessonsOf(course);
        return <article key={course.id} className={hub.courseCard} data-course="programming">
          <div className={hub.courseTop}>
            <span className={hub.courseBadge}>{course.name}</span>
            <div className={hub.metaRow}><span className={hub.metaChip}>全{lessons.length}回</span><span className={hub.metaChip}>書いて動かす</span></div>
          </div>
          <h3 className={hub.courseTitle}><Link href={coursePath(course.id)}>{course.name}</Link></h3>
          <p className={hub.courseDesc}>{course.about}{locale !== 'ja' && '（日本語のみ）'}</p>
          <div className={hub.shortcutsBlock}>
            <span className={hub.shortcutsLabel}>最初の回</span>
            <div className={hub.shortcuts}>{lessons.slice(0, 3).map(lesson => <Link key={lesson.id} href={coursePath(course.id, lesson.id)} className={hub.shortcutPill}>{lesson.title}</Link>)}</div>
          </div>
          <div className={hub.courseFooter}><Link href={coursePath(course.id)} className={hub.courseCta}>{course.name}をはじめる →</Link></div>
        </article>;
      })}
    </div>
    <p className={hub.courseDesc}>{COURSES_PLANNED.map(planned => planned.name).join('、')}は準備中です。</p>
  </section>;
}
