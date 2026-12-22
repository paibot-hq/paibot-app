import { useLocale } from 'use-intl';
import ToolLayout from '../../components/tool-layout';
import hub from '../../components/learn-hub.module.css';
import workshop from '../workshop/workshop.module.css';
import { Link } from '../../i18n/navigation';
import ProgrammingBreadcrumb from './breadcrumb';
import { COURSES, COURSES_PLANNED, PROGRAMMING_NAME, coursePath, lessonsOf } from './catalog';
import { solvedIn, useSolved } from './progress';

// /programming: the courses, one card each, then the languages to come.
export default function ProgrammingHome() {
  const locale = useLocale();
  const solved = useSolved();
  return <>
    <title>{`${PROGRAMMING_NAME} | PAIBOT.app`}</title>
    <ToolLayout title={PROGRAMMING_NAME} about={false} aboveTitle={<ProgrammingBreadcrumb crumbs={[]} />}>
      <div lang="ja">
        <p className={workshop.lead}>読むより先に、書いて動かします。インストールはいりません。書いたコードは、このページの中（あなたのブラウザ）で動きます。<span className={workshop.trial}>試作中</span></p>
        {locale !== 'ja' && <p className={workshop.note}>The programming lessons are in Japanese only for now.</p>}
        <div className={`${hub.courseGrid} ${workshop.cards}`}>
          {COURSES.map(course => {
            const lessons = lessonsOf(course);
            const started = lessons.filter(entry => solvedIn(solved, course.id, entry.id) > 0).length;
            return <article key={course.id} className={hub.courseCard}>
              <div className={hub.courseTop}>
                <span className={hub.courseBadge}>{course.name}</span>
                <div className={hub.metaRow}>
                  <span className={hub.metaChip}>全{lessons.length}回・1回15分ほど</span>
                  {started > 0 && <span className={hub.metaChip}>{started}回に取り組みました</span>}
                </div>
              </div>
              <h2 className={hub.courseTitle}><Link href={coursePath(course.id)}>{course.tagline}</Link></h2>
              <p className={hub.courseDesc}>{course.about}</p>
              <p className={hub.courseDesc}>たどり着くところ：{course.reaches}</p>
              <div className={hub.courseFooter}>
                <Link href={coursePath(course.id)} className={hub.courseCta}>{started > 0 ? 'つづきから →' : 'はじめる →'}</Link>
              </div>
            </article>;
          })}
        </div>
        <h2 className={workshop.plannedHeading}>これから作る言語</h2>
        <ul className={workshop.sessions}>
          {COURSES_PLANNED.map(planned => <li key={planned.name} className={workshop.session} data-planned="">
            <span className={workshop.sessionTitle}>{planned.name}<small className={workshop.plannedWhat}>{planned.about}</small></span>
            <span className={workshop.sessionMeta}>準備中</span>
          </li>)}
        </ul>
      </div>
    </ToolLayout>
  </>;
}
