import { Link } from '../../i18n/navigation';
import { statsPath, statsWorkshopsUsing } from './catalog';
import styles from '../workshop/workshop.module.css';

// On a textbook page (/math/<unit>/<item>, /ai-ds/<unit>/<item>): the statistics sessions that send learners here. Nothing
// when none does.
export default function StatsWorkshopLinks({ href }: { href: string }) {
  const using = statsWorkshopsUsing(href);
  if (using.length === 0) return null;
  return <aside className={styles.backlinks} lang="ja" aria-labelledby="stats-workshop-links-heading">
    <h2 id="stats-workshop-links-heading">この単元を使う「作って学ぶ統計」の課題</h2>
    <ul>{using.map(({ workshop, session }) => <li key={`${workshop.id}/${session.n}`}>
      <Link href={statsPath(workshop.id, session.n)}>課題{workshop.number}「{workshop.title}」第{session.n}回 {session.title}</Link>
    </li>)}</ul>
  </aside>;
}
