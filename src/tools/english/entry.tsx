import { useLocale } from 'use-intl';
import { Link } from '../../i18n/navigation';
import hub from '../../components/learn-hub.module.css';
import { ENGLISH_BASE, ENGLISH_NAME, ENGLISH_STEPS, englishPath } from './catalog';
import own from './english.module.css';

// /learn: the box of the English lessons, in the textbooks' card style.
export default function EnglishEntry() {
  const locale = useLocale();
  return <section className={hub.section} aria-labelledby="learn-english-heading" lang="ja">
    <h2 id="learn-english-heading" className={hub.sectionHeading}>ことば<span className={own.trial}>試作中</span></h2>
    <div className={hub.courseGrid}>
      <article className={hub.courseCard}>
        <div className={hub.courseTop}>
          <span className={hub.courseBadge}>英語</span>
          <div className={hub.metaRow}><span className={hub.metaChip}>1回10分</span></div>
        </div>
        <h3 className={hub.courseTitle}><Link href={ENGLISH_BASE}>{ENGLISH_NAME}</Link></h3>
        <p className={hub.courseDesc}>「こう言うと、こう伝わる」を比べながら、はじめから。日本語を見てすぐ英語で言う練習つきです。{locale !== 'ja' && '（日本語のみ）'}</p>
        <div className={hub.shortcutsBlock}>
          <span className={hub.shortcutsLabel}>ステップ</span>
          <div className={hub.shortcuts}>{ENGLISH_STEPS.map(step => <Link key={step.id} href={englishPath(step.id)} className={hub.shortcutPill}>{step.n} {step.title}</Link>)}</div>
        </div>
        <div className={hub.courseFooter}><Link href={ENGLISH_BASE} className={hub.courseCta}>{ENGLISH_NAME}を見る →</Link></div>
      </article>
    </div>
  </section>;
}
