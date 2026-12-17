import { Link } from '../../i18n/navigation';
import { workshopPath, workshopsUsing } from './catalog';
import styles from './workshop.module.css';

// On a textbook page (/math/<unit>/<item>, /ai-ds/<unit>/<item>): the workshop sessions that send learners here, so they can
// go back to building. Nothing when none does.
export default function WorkshopLinks({ href }: { href: string }) {
  const using = workshopsUsing(href);
  if (using.length === 0) return null;
  return <aside className={styles.backlinks} lang="ja" aria-labelledby="workshop-links-heading">
    <h2 id="workshop-links-heading">この単元を使う「作って学ぶAI」の課題</h2>
    <ul>{using.map(({ workshop, session }) => <li key={`${workshop.id}/${session.n}`}>
      <Link href={workshopPath(workshop.id, session.n)}>課題{workshop.number}「{workshop.title}」第{session.n}回 {session.title}</Link>
    </li>)}</ul>
  </aside>;
}
