import { useLocale } from 'use-intl';
import ToolLayout from '../../components/tool-layout';
import { Link } from '../../i18n/navigation';
import { WORKSHOPS_STATS_NAME } from '../workshop/catalog';
import { STATS_WORKSHOPS, statsPath } from './catalog';
import StatsBreadcrumb from './breadcrumb';
import { useStatsDone } from './progress';
import { StatsPreview } from './labs';
import hub from '../../components/learn-hub.module.css';
import styles from '../workshop/workshop.module.css';

// /workshop/stats: the statistics workshops, one card each, with what it asks, what it teaches and how far this browser has got.
export default function StatsHome() {
  const locale = useLocale();
  const done = useStatsDone();
  return <>
    <title>{`${WORKSHOPS_STATS_NAME} | PAIBOT.app`}</title>
    <ToolLayout title={WORKSHOPS_STATS_NAME} about={false} aboveTitle={<StatsBreadcrumb crumbs={[]} />}>
      <div lang="ja">
        <p className={styles.lead}>数学に自信がなくても大丈夫です。身近な疑問を1つずつ、データを動かして確かめながら、統計の考え方を学びます。1つの課題は全5回、1回10分です。<span className={styles.trial}>試作中</span></p>
        {locale !== 'ja' && <p className={styles.note}>The workshops are in Japanese only for now.</p>}
        <div className={`${hub.courseGrid} ${styles.cards}`}>
          {STATS_WORKSHOPS.map(workshop => {
            const finished = workshop.sessions.filter(s => done.includes(`${workshop.id}/${s.n}`)).length;
            return <article key={workshop.id} className={hub.courseCard} data-course="math">
              <div className={hub.courseTop}>
                <span className={hub.courseBadge} data-course="math">課題{workshop.number}</span>
                <div className={hub.metaRow}>
                  <span className={hub.metaChip}>全{workshop.sessions.length}回・1回10分</span>
                  {finished > 0 && <span className={hub.metaChip}>{finished}/{workshop.sessions.length} 終了</span>}
                </div>
              </div>
              <h2 className={hub.courseTitle}><Link href={statsPath(workshop.id)}>{workshop.title}</Link></h2>
              <StatsPreview workshop={workshop.id} />
              <p className={hub.courseDesc}>{workshop.tagline}</p>
              <p className={hub.courseDesc}>{workshop.learns.join('・')} → {workshop.makes}</p>
              <div className={hub.courseFooter}>
                <Link href={statsPath(workshop.id)} className={hub.courseCta}>{finished > 0 ? 'つづきから →' : 'はじめる →'}</Link>
              </div>
            </article>;
          })}
        </div>
        <p className={styles.note}>気になる課題から始められます。順に進むなら、課題1〜3でデータの読み方を、課題4〜6で「偶然かどうか」の考え方を学びます。</p>
      </div>
    </ToolLayout>
  </>;
}
