import { Link } from '../../i18n/navigation';
import type { KakomonView } from './problems';
import KakomonQuestion from './question';
import styles from './kakomon.module.css';

// On a lesson page, between the lesson and its practice sets: the past questions that check it. Nothing when it has none.
export default function KakomonCheck({ views }: { views: KakomonView[] }) {
  if (views.length === 0) return null;
  return <section className={styles.check} lang="ja" aria-labelledby="kakomon-heading">
    <h2 id="kakomon-heading">過去問で確かめる<span className={styles.trial}>試作中</span></h2>
    <p className={styles.note}>ここまでの内容で、基本情報技術者試験に実際に出た問題が解けます。解説は PAIBOT.app が書いたものです。</p>
    {views.map(view => <KakomonQuestion key={view.problem.id} view={view} />)}
    <p className={styles.more}><Link href="/kakomon">過去問の一覧を見る →</Link></p>
  </section>;
}
