import { useLocale } from 'use-intl';
import { Link } from '../../i18n/navigation';
import { WORKSHOPS, WORKSHOPS_NAME, WORKSHOP_BASE } from './catalog';
import hub from '../../components/learn-hub.module.css';
import styles from './workshop.module.css';

// The way into the AI workshops from /learn, above the textbooks: one small banner to /workshop while they are a trial.
export default function WorkshopEntry() {
  const locale = useLocale();
  const open = WORKSHOPS.map(w => `課題${w.number}「${w.title}」`).join('、');
  return <section className={hub.section} aria-labelledby="learn-workshops-heading" lang="ja">
    <Link href={WORKSHOP_BASE} className={styles.banner}>
      <span id="learn-workshops-heading" className={styles.bannerTitle}>{WORKSHOPS_NAME}<span className={styles.trial}>試作中</span></span>
      <span>数学に自信がなくても、小さなAIを作りながら要る数学をその場で学べます。{open}を公開中。{locale !== 'ja' && '（日本語のみ）'}</span>
      <span className={styles.bannerCta}>AIワークショップへ →</span>
    </Link>
  </section>;
}
