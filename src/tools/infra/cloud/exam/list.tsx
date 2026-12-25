import { useTranslations } from 'use-intl';
import { Link } from '../../../../i18n/navigation';
import styles from '../../exam/exam.module.css';
import { examItems, examPath, examSize } from '../../exam/exams';
import { CLOUD_EXAM_BOOK } from './exams';

// What the book covers, exam by exam, each with its full-length test: at the top of the book's page and of its tests page. The exams are
// named as what the pages are about, never as this site's own (docs/plans/cloud-practice.md, 名前).
export default function CloudExams() {
  const t = useTranslations('App.infraCloud');
  return <section className={styles.exams} aria-labelledby="cloud-exams">
    <h2 id="cloud-exams">{t('exam.heading')}</h2>
    <ul>{CLOUD_EXAM_BOOK.exams.map(exam => <li key={exam.id}>
      <p className={styles.examName}><strong>{exam.code}</strong> <span lang="en">{exam.certification}</span></p>
      <p className={styles.examScope}>{t(`exam.scope.${exam.id}`, { items: examItems(CLOUD_EXAM_BOOK, exam).length })}</p>
      <Link href={examPath(CLOUD_EXAM_BOOK, exam.id)} className={styles.examLink} data-cloud-exam={exam.id}>
        {t('exam.take', { count: examSize(exam), minutes: exam.minutes })}
      </Link>
    </li>)}</ul>
    <p className={styles.examScope}>{t('exam.unofficial')}</p>
  </section>;
}
