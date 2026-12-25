import { useTranslations } from 'use-intl';
import { Link } from '../../../i18n/navigation';
import styles from '../exam/exam.module.css';
import { examPath, examSize } from '../exam/exams';
import { CONTAINERS_CATALOG } from './catalog';
import { CONTAINERS_EXAM_BOOK } from './exam/exams';
import { TASK_EXAM, TASK_EXAM_PATH } from './exam/tasks';

// What the book covers, exam by exam, at the top of its page and of its tests page. The exams are named as what the pages are about, never as
// this site's own (docs/plans/containers-practice.md, 名前). Each has a full-length test (./exam/), of problems or of tasks at a terminal, linked once
// there is enough published for it (`open`); `ready` counts the items that can be studied.
const EXAMS = [
  { id: 'kcna', code: 'KCNA', certification: 'Kubernetes and Cloud Native Associate', part: 'k' },
  { id: 'cka', code: 'CKA', certification: 'Certified Kubernetes Administrator', part: 'a' },
] as const;
const ITEMS = CONTAINERS_CATALOG.flatMap(unit => unit.items);
export default function ContainersExams({ ready, open }: { ready: number; open: readonly string[] }) {
  const t = useTranslations('App.infraContainers');
  return <section className={styles.exams} aria-labelledby="containers-exams">
    <h2 id="containers-exams">{t('exam.heading')}</h2>
    <ul>{EXAMS.map(exam => {
      const quiz = CONTAINERS_EXAM_BOOK.exams.find(entry => entry.id === exam.id);
      const test = quiz ? { count: examSize(quiz), minutes: quiz.minutes, path: examPath(CONTAINERS_EXAM_BOOK, quiz.id) } : { count: TASK_EXAM.size, minutes: TASK_EXAM.minutes, path: TASK_EXAM_PATH };
      return <li key={exam.id}>
        <p className={styles.examName}><strong>{exam.code}</strong> <span lang="en">{exam.certification}</span></p>
        <p className={styles.examScope}>{t(`exam.scope.${exam.id}`, { items: ITEMS.filter(item => item.exams.some(area => area[0] === exam.part)).length })}</p>
        <p className={styles.examScope}>{t(`exam.format.${exam.id}`)}</p>
        {open.includes(exam.id) ? <>
          <p className={styles.examScope}>{t(quiz ? 'exam.count' : 'exam.tasks', { count: test.count })}</p>
          <Link href={test.path} className={styles.examLink} data-containers-exam={exam.id}>
            {t(quiz ? 'exam.take' : 'exam.takeTasks', { count: test.count, minutes: test.minutes })}
          </Link>
        </> : <p className={styles.examScope}>{t(quiz ? 'exam.preparing' : 'exam.preparingTasks')}</p>}
      </li>;
    })}</ul>
    {ready < ITEMS.length && <p className={styles.examScope}>{t('exam.ready', { ready })}</p>}
    <p className={styles.examScope}>{t('exam.unofficial')}</p>
  </section>;
}
