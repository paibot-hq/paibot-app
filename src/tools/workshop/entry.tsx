import { useLocale } from 'use-intl';
import { Link } from '../../i18n/navigation';
import { WORKSHOPS, WORKSHOPS_PLANNED, workshopPath } from './catalog';
import { useWorkshopDone } from './progress';
import { RentPreview } from './rent-lab';
import hub from '../../components/learn-hub.module.css';
import styles from './workshop.module.css';

// The workshops on /learn, above the textbooks: small while only a few exist (試作中), a card per workshop with what it builds,
// its length and how far this browser has got, and the next workshops as "準備中".
export default function WorkshopEntry() {
  const locale = useLocale();
  const done = useWorkshopDone();
  return <section className={hub.section} aria-labelledby="learn-workshops-heading" lang="ja">
    <h2 id="learn-workshops-heading" className={hub.sectionHeading}>
      AIを作りながら学ぶ<span className={styles.trial}>試作中</span>
    </h2>
    <p className={hub.courseDesc}>数学に自信がなくても大丈夫です。小さなAIを1つ作りながら、要る数学をその場で学びます。{locale !== 'ja' && '（日本語のみ）'}</p>
    <div className={hub.courseGrid}>
      {WORKSHOPS.map(workshop => {
        const finished = workshop.sessions.filter(s => done.includes(`${workshop.id}/${s.n}`)).length;
        return <article key={workshop.id} className={hub.courseCard}>
          <div className={hub.courseTop}>
            <span className={hub.courseBadge}>課題{workshop.number}</span>
            <div className={hub.metaRow}>
              <span className={hub.metaChip}>全{workshop.sessions.length}回・1回10分</span>
              {finished > 0 && <span className={hub.metaChip}>{finished}/{workshop.sessions.length} 終了</span>}
            </div>
          </div>
          <h3 className={hub.courseTitle}><Link href={workshopPath(workshop.id)}>{workshop.title}</Link></h3>
          <RentPreview />
          <p className={hub.courseDesc}>{workshop.tagline}</p>
          <p className={hub.courseDesc}>{workshop.math.join('・')} → {workshop.ai}</p>
          <div className={hub.courseFooter}>
            <Link href={workshopPath(workshop.id)} className={hub.courseCta}>{finished > 0 ? 'つづきから →' : 'はじめる →'}</Link>
          </div>
        </article>;
      })}
      {WORKSHOPS_PLANNED.map(planned => <article key={planned.number} className={hub.courseCard} aria-disabled="true" style={{ opacity: .6 }}>
        <div className={hub.courseTop}><span className={hub.courseBadge}>課題{planned.number}</span></div>
        <h3 className={hub.courseTitle}>{planned.title}</h3>
        <p className={hub.courseDesc}>準備中です。</p>
      </article>)}
    </div>
  </section>;
}
