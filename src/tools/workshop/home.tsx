import { useLocale } from 'use-intl';
import ToolLayout from '../../components/tool-layout';
import { Link } from '../../i18n/navigation';
import { WORKSHOPS, WORKSHOPS_NAME, WORKSHOPS_PLANNED, workshopPath } from './catalog';
import WorkshopBreadcrumb from './breadcrumb';
import { useWorkshopDone } from './progress';
import { WorkshopPreview } from './labs';
import hub from '../../components/learn-hub.module.css';
import styles from './workshop.module.css';

// /workshop: the AI workshops (作って学ぶAI), one card per workshop that exists, with what it builds, its length and how
// far this browser has got, then the ones planned, if any, as 準備中 with the math each uses and the AI it reaches.
export default function WorkshopHome() {
  const locale = useLocale();
  const done = useWorkshopDone();
  return <>
    <title>{`${WORKSHOPS_NAME} | PAIBOT.app`}</title>
    <ToolLayout title={WORKSHOPS_NAME} about={false} aboveTitle={<WorkshopBreadcrumb crumbs={[]} />}>
      <div lang="ja">
        <p className={styles.lead}>数学に自信がなくても大丈夫です。小さなAIを1つずつ作りながら、要る数学をその場で学びます。1つの課題は全5回ほど、1回10分です。<span className={styles.trial}>試作中</span></p>
        {locale !== 'ja' && <p className={styles.note}>The workshops are in Japanese only for now.</p>}
        <div className={`${hub.courseGrid} ${styles.cards}`}>
          {WORKSHOPS.map(workshop => {
            const finished = workshop.sessions.filter(s => done.includes(`${workshop.id}/${s.n}`)).length;
            return <article key={workshop.id} className={hub.courseCard} data-course="ai-ds">
              <div className={hub.courseTop}>
                <span className={hub.courseBadge} data-course="ai-ds">課題{workshop.number}</span>
                <div className={hub.metaRow}>
                  <span className={hub.metaChip}>全{workshop.sessions.length}回・1回10分</span>
                  {finished > 0 && <span className={hub.metaChip}>{finished}/{workshop.sessions.length} 終了</span>}
                </div>
              </div>
              <h2 className={hub.courseTitle}><Link href={workshopPath(workshop.id)}>{workshop.title}</Link></h2>
              <WorkshopPreview workshop={workshop.id} />
              <p className={hub.courseDesc}>{workshop.tagline}</p>
              <p className={hub.courseDesc}>{workshop.math.join('・')} → {workshop.ai}</p>
              <div className={hub.courseFooter}>
                <Link href={workshopPath(workshop.id)} className={hub.courseCta}>{finished > 0 ? 'つづきから →' : 'はじめる →'}</Link>
              </div>
            </article>;
          })}
        </div>
        {WORKSHOPS_PLANNED.length > 0 && <>
        <h2 className={styles.plannedHeading}>これから作る課題</h2>
        <ol className={styles.sessions}>
          {WORKSHOPS_PLANNED.map(planned => <li key={planned.number} className={styles.session} data-planned="">
            <span className={styles.sessionNumber}>{planned.number}</span>
            <span className={styles.sessionTitle}>{planned.title}<small className={styles.plannedWhat}>{planned.math} → {planned.ai}</small></span>
            <span className={styles.sessionMeta}>準備中</span>
          </li>)}
        </ol>
        </>}
        <p className={styles.note}>課題は順につながっています。課題1〜4で、小さなニューラルネットを自分で1回学習させるところまで進みます。</p>
      </div>
    </ToolLayout>
  </>;
}
