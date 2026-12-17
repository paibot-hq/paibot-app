import { useLocale } from 'use-intl';
import { Link } from '../../i18n/navigation';
import { WORKSHOPS, WORKSHOPS_NAME, WORKSHOPS_PLANNED, WORKSHOP_BASE, workshopPath } from './catalog';
import hub from '../../components/learn-hub.module.css';
import styles from './workshop.module.css';

// /learn, above the textbooks: a ワークショップ section laid out like the textbooks, one box per subject. Only AI exists;
// computer science gets its own box here later. While the workshops are a trial the section says 試作中.
export default function WorkshopEntry() {
  const locale = useLocale();
  const total = WORKSHOPS.length + WORKSHOPS_PLANNED.length;
  return <section className={hub.section} aria-labelledby="learn-workshops-heading" lang="ja">
    <h2 id="learn-workshops-heading" className={hub.sectionHeading}>ワークショップ<span className={styles.trial}>試作中</span></h2>
    <div className={hub.courseGrid}>
      <article className={hub.courseCard} data-course="ai-ds">
        <div className={hub.courseTop}>
          <span className={hub.courseBadge} data-course="ai-ds">AI</span>
          <div className={hub.metaRow}>
            <span className={hub.metaChip}>課題{total}つ・{WORKSHOPS.length}つ公開中</span>
            <span className={hub.metaChip}>1回10分</span>
          </div>
        </div>
        <h3 className={hub.courseTitle}><Link href={WORKSHOP_BASE}>{WORKSHOPS_NAME}</Link></h3>
        <p className={hub.courseDesc}>数学に自信がなくても大丈夫。小さなAIを1つずつ作りながら、要る数学をその場で学びます。{locale !== 'ja' && '（日本語のみ）'}</p>
        <div className={hub.shortcutsBlock}>
          <span className={hub.shortcutsLabel}>公開中の課題</span>
          <div className={hub.shortcuts}>
            {WORKSHOPS.map(w => <Link key={w.id} href={workshopPath(w.id)} className={hub.shortcutPill}>課題{w.number} {w.title}</Link>)}
          </div>
        </div>
        <div className={hub.courseFooter}>
          <Link href={WORKSHOP_BASE} className={hub.courseCta}>AIワークショップを見る →</Link>
        </div>
      </article>
    </div>
  </section>;
}
