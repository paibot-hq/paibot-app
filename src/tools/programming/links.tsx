import workshop from '../workshop/workshop.module.css';
import { Link } from '../../i18n/navigation';
import { TEXTBOOK_LESSONS, coursePath, findCourse, lessonsOf } from './catalog';

// On a textbook page: the lesson where the same thing is written in code. Nothing when there is none.
export default function ProgrammingLinks({ href }: { href: string }) {
  const lessons = TEXTBOOK_LESSONS[href];
  if (!lessons) return null;
  return <aside className={workshop.backlinks} lang="ja" aria-labelledby="programming-links-heading">
    <h2 id="programming-links-heading">この単元を、書いて動かす</h2>
    <ul>{lessons.map(([courseId, id]) => {
      const course = findCourse(courseId)!;
      return <li key={id}><Link href={coursePath(courseId, id)}>{course.name}「{lessonsOf(course).find(entry => entry.id === id)!.title}」</Link></li>;
    })}</ul>
  </aside>;
}
