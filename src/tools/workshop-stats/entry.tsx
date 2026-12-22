import { useLocale } from 'use-intl';
import { Link } from '../../i18n/navigation';
import { WORKSHOPS_STATS_NAME } from '../workshop/catalog';
import { STATS_BASE, STATS_WORKSHOPS, statsPath } from './catalog';
import hub from '../../components/learn-hub.module.css';

// The statistics box of /learn's 作って学ぶ section (../workshop/entry.tsx), beside the AI one.
export default function StatsEntry() {
  const locale = useLocale();
  return <article className={hub.courseCard} data-course="math">
    <div className={hub.courseTop}>
      <span className={hub.courseBadge} data-course="math">統計</span>
      <div className={hub.metaRow}>
        <span className={hub.metaChip}>課題{STATS_WORKSHOPS.length}つ</span>
        <span className={hub.metaChip}>1回10分</span>
      </div>
    </div>
    <h3 className={hub.courseTitle}><Link href={STATS_BASE}>{WORKSHOPS_STATS_NAME}</Link></h3>
    <p className={hub.courseDesc}>身近な疑問を1つずつ、データを動かして確かめながら、統計の考え方を学びます。{locale !== 'ja' && '（日本語のみ）'}</p>
    <div className={hub.shortcutsBlock}>
      <span className={hub.shortcutsLabel}>課題から選ぶ</span>
      <div className={hub.shortcuts}>
        {STATS_WORKSHOPS.map(w => <Link key={w.id} href={statsPath(w.id)} className={hub.shortcutPill}>課題{w.number} {w.title}</Link>)}
      </div>
    </div>
    <div className={hub.courseFooter}>
      <Link href={STATS_BASE} className={hub.courseCta}>{WORKSHOPS_STATS_NAME}を見る →</Link>
    </div>
  </article>;
}
