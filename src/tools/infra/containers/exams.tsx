import { useTranslations } from 'use-intl';
import styles from '../cloud/exam/exam.module.css';
import { CONTAINERS_CATALOG } from './catalog';

// What the book covers, exam by exam, at the top of its page. The exams are named as what the pages are about, never as this site's own
// (docs/plans/containers-practice.md, 名前). The multiple-choice one's full-length test comes when its items are written.
const EXAMS = [
  { id: 'kcna', code: 'KCNA', certification: 'Kubernetes and Cloud Native Associate', part: 'k' },
  { id: 'cka', code: 'CKA', certification: 'Certified Kubernetes Administrator', part: 'a' },
] as const;
export default function ContainersExams({ ready }: { ready: number }) {
  const t = useTranslations('App.infraContainers');
  return <section className={styles.exams} aria-labelledby="containers-exams">
    <h2 id="containers-exams">{t('exam.heading')}</h2>
    <ul>{EXAMS.map(exam => <li key={exam.id}>
      <p className={styles.examName}><strong>{exam.code}</strong> <span lang="en">{exam.certification}</span></p>
      <p className={styles.examScope}>{t(`exam.scope.${exam.id}`, { items: CONTAINERS_CATALOG.flatMap(unit => unit.items).filter(item => item.exams.some(area => area[0] === exam.part)).length })}</p>
      <p className={styles.examScope}>{t(`exam.format.${exam.id}`)}</p>
    </li>)}</ul>
    <p className={styles.examScope}>{t('exam.ready', { ready })}</p>
    <p className={styles.examScope}>{t('exam.unofficial')}</p>
  </section>;
}
