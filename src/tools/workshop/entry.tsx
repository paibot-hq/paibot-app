import { useLocale } from 'use-intl';
import { Link } from '../../i18n/navigation';
import { WORKSHOPS, WORKSHOPS_NAME, WORKSHOPS_PLANNED, WORKSHOPS_SECTION, WORKSHOPS_STATS_NAME, WORKSHOP_BASE, workshopPath } from './catalog';
import hub from '../../components/learn-hub.module.css';
import styles from './workshop.module.css';

// /learn, above the textbooks: the 作って学ぶ section, laid out like the textbooks with one box per subject. AI is open;
// statistics is planned (準備中); computer science gets a box here later. While it is a trial the section says 試作中.
export default function WorkshopEntry() {
  const locale = useLocale();
  const total = WORKSHOPS.length + WORKSHOPS_PLANNED.length;
  const jaOnly = locale !== 'ja' && '（日本語のみ）';
  return <section className={hub.section} aria-labelledby="learn-workshops-heading" lang="ja">
    <h2 id="learn-workshops-heading" className={hub.sectionHeading}>{WORKSHOPS_SECTION}<span className={styles.trial}>試作中</span></h2>
    <div className={hub.courseGrid}>
      <article className={hub.courseCard} data-course="ai-ds">
        <div className={hub.courseTop}>
          <span className={hub.courseBadge} data-course="ai-ds">AI</span>
          <div className={hub.metaRow}>
            <span className={hub.metaChip}>課題{total}つ{total > WORKSHOPS.length && `・${WORKSHOPS.length}つ公開中`}</span>
            <span className={hub.metaChip}>1回10分</span>
          </div>
        </div>
        <h3 className={hub.courseTitle}><Link href={WORKSHOP_BASE}>{WORKSHOPS_NAME}</Link></h3>
        <p className={hub.courseDesc}>数学に自信がなくても大丈夫。小さなAIを1つずつ作りながら、要る数学をその場で学びます。{jaOnly}</p>
        <div className={hub.shortcutsBlock}>
          <span className={hub.shortcutsLabel}>課題から選ぶ</span>
          <div className={hub.shortcuts}>
            {WORKSHOPS.map(w => <Link key={w.id} href={workshopPath(w.id)} className={hub.shortcutPill}>課題{w.number} {w.title}</Link>)}
          </div>
        </div>
        <div className={hub.courseFooter}>
          <Link href={WORKSHOP_BASE} className={hub.courseCta}>{WORKSHOPS_NAME}を見る →</Link>
        </div>
      </article>
      <article className={`${hub.courseCard} ${styles.plannedCard}`} data-course="math">
        <div className={hub.courseTop}>
          <span className={hub.courseBadge} data-course="math">統計</span>
          <div className={hub.metaRow}><span className={hub.metaChip}>準備中</span></div>
        </div>
        <h3 className={hub.courseTitle}>{WORKSHOPS_STATS_NAME}</h3>
        <p className={hub.courseDesc}>身近な疑問を1つずつ、データで確かめながら統計の考え方を学びます。{jaOnly}</p>
      </article>
    </div>
  </section>;
}
