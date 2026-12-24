import { useTranslations } from 'use-intl';
import { Link } from '../../../i18n/navigation';
import styles from '../exam/exam.module.css';
import { examPath, examSize } from '../exam/exams';
import { CONTAINERS_CATALOG } from './catalog';
import { CONTAINERS_EXAM_BOOK } from './exam/exams';

// What the book covers, exam by exam, at the top of its page and of its tests page. The exams are named as what the pages are about, never as
// this site's own (docs/plans/containers-practice.md, 名前). The multiple-choice one has a full-length test (./exam/), linked once there are
// problems enough for it (`open`); `ready` counts the items that can be studied.
const EXAMS = [
  { id: 'kcna', code: 'KCNA', certification: 'Kubernetes and Cloud Native Associate', part: 'k' },
  { id: 'cka', code: 'CKA', certification: 'Certified Kubernetes Administrator', part: 'a' },
] as const;
export default function ContainersExams({ ready, open }: { ready: number; open: readonly string[] }) {
  const t = useTranslations('App.infraContainers');
  return <section className={styles.exams} aria-labelledby="containers-exams">
    <h2 id="containers-exams">{t('exam.heading')}</h2>
    <ul>{EXAMS.map(exam => {
      const test = CONTAINERS_EXAM_BOOK.exams.find(entry => entry.id === exam.id);
      return <li key={exam.id}>
        <p className={styles.examName}><strong>{exam.code}</strong> <span lang="en">{exam.certification}</span></p>
        <p className={styles.examScope}>{t(`exam.scope.${exam.id}`, { items: CONTAINERS_CATALOG.flatMap(unit => unit.items).filter(item => item.exams.some(area => area[0] === exam.part)).length })}</p>
        <p className={styles.examScope}>{t(`exam.format.${exam.id}`)}</p>
        {test && open.includes(test.id) && <p className={styles.examScope}>{t('exam.count', { count: examSize(test) })}</p>}
        {test && (open.includes(test.id)
          ? <Link href={examPath(CONTAINERS_EXAM_BOOK, test.id)} className={styles.examLink} data-containers-exam={test.id}>
            {t('exam.take', { count: examSize(test), minutes: test.minutes })}
          </Link>
          : <p className={styles.examScope}>{t('exam.preparing')}</p>)}
      </li>;
    })}</ul>
    <p className={styles.examScope}>{t('exam.ready', { ready })}</p>
    <p className={styles.examScope}>{t('exam.unofficial')}</p>
  </section>;
}
