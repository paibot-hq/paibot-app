import { useLoaderData, type LoaderFunctionArgs } from 'react-router';
import { useLocale } from 'use-intl';
import ToolLayout from '../../components/tool-layout';
import workshop from '../workshop/workshop.module.css';
import { Link } from '../../i18n/navigation';
import ProgrammingBreadcrumb from './breadcrumb';
import { PROGRAMMING_NAME, coursePath, findCourse, lessonsOf } from './catalog';
import { solvedIn, useSolved } from './progress';
import styles from './programming.module.css';

// /programming/<course>: its lessons by chapter, the ones worked on in this browser marked, and a button to the next.
export function loader({ params }: LoaderFunctionArgs) {
  const course = findCourse(params.course);
  if (!course) throw new Response('Not Found', { status: 404 });
  return { id: course.id };
}

export default function ProgrammingCourse() {
  const { id } = useLoaderData<typeof loader>();
  const course = findCourse(id)!;
  const locale = useLocale();
  const solved = useSolved();
  const lessons = lessonsOf(course);
  const count = (lesson: string) => solvedIn(solved, course.id, lesson);
  const started = lessons.some(entry => count(entry.id) > 0);
  const next = lessons.find(entry => count(entry.id) === 0) ?? lessons[0];
  const number = (lesson: string) => lessons.findIndex(entry => entry.id === lesson) + 1;
  return <>
    <title>{`${course.name} | ${PROGRAMMING_NAME} | PAIBOT.app`}</title>
    <ToolLayout title={course.name} about={false} aboveTitle={<ProgrammingBreadcrumb crumbs={[{ label: course.name }]} />}>
      <div lang="ja">
        <p className={workshop.lead}>{course.about}<span className={workshop.trial}>試作中</span></p>
        {locale !== 'ja' && <p className={workshop.note}>This course is in Japanese only for now.</p>}
        <Link href={coursePath(course.id, next.id)} className={workshop.start}>{started ? `第${number(next.id)}回「${next.title}」へ` : '第1回からはじめる'}</Link>
        {course.chapters.map(chapter => <section key={chapter.title} className={styles.chapter}>
          <h2>{chapter.title}</h2>
          <ol className={workshop.sessions} start={number(chapter.lessons[0].id)}>
            {chapter.lessons.map(entry => <li key={entry.id}>
              <Link href={coursePath(course.id, entry.id)} className={workshop.session} data-done={count(entry.id) > 0 || undefined}>
                <span className={workshop.sessionNumber}>{number(entry.id)}</span>
                <span className={workshop.sessionTitle}>{entry.title}<small className={styles.lessonAbout}>{entry.about}</small></span>
                {count(entry.id) > 0 && <span className={workshop.sessionMeta}>{count(entry.id)}問正解</span>}
              </Link>
            </li>)}
          </ol>
        </section>)}
        {course.playground && <p className={workshop.note}>自由に書いて試したいときは、<Link href={course.playground.href}>{course.playground.label}</Link>のページもあります。</p>}
      </div>
    </ToolLayout>
  </>;
}
