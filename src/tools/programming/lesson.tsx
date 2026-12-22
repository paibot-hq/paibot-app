import { useState } from 'react';
import { useLoaderData, type LoaderFunctionArgs } from 'react-router';
import { useLocale } from 'use-intl';
import ToolLayout from '../../components/tool-layout';
import lessonStyles from '../../components/practice/lesson.module.css';
import workshop from '../workshop/workshop.module.css';
import { Link } from '../../i18n/navigation';
import ProgrammingBreadcrumb from './breadcrumb';
import { PROGRAMMING_NAME, coursePath, findCourse, lessonsOf } from './catalog';
import CodeCell, { HEAVY } from './cell';
import Inline from './inline';
import { loadLesson } from './lessons.server';
import { useSolved } from './progress';
import { CodeSession } from './session';
import ShopTables from './tables';
import type { Block, Exercise, PracticeExercise } from './types';
import styles from './programming.module.css';

// /programming/<course>/<lesson>: what will be made, then steps (a few lines, code to run and change, and an exercise to write), more
// problems, a summary, and the previous and next lessons.
export async function loader({ params }: LoaderFunctionArgs) {
  const course = findCourse(params.course);
  const at = course ? lessonsOf(course).findIndex(entry => entry.id === params.lesson) : -1;
  const lesson = course && at >= 0 ? await loadLesson(course.id, params.lesson!) : null;
  if (!course || !lesson) throw new Response('Not Found', { status: 404 });
  return { courseId: course.id, at, lesson };
}

const LEVELS = { 1: '基本', 2: '標準', 3: '挑戦' } as const;

export default function ProgrammingLesson() {
  const { courseId, at, lesson } = useLoaderData<typeof loader>();
  const course = findCourse(courseId)!;
  const lessons = lessonsOf(course);
  const entry = lessons[at];
  const locale = useLocale();
  const stored = useSolved();
  const [now, setNow] = useState<string[]>([]);
  const base = `${course.id}/${entry.id}`;
  const isDone = (id: string) => stored.includes(`${base}/${id}`) || now.includes(`${base}/${id}`);
  const solved = (id: string) => setNow(list => [...list, `${base}/${id}`]);
  const exercises = [...lesson.steps.map(step => step.exercise), ...lesson.practice];
  const count = exercises.filter(exercise => isDone(exercise.id)).length;
  const previous = lessons[at - 1], next = lessons[at + 1];
  const title = `第${at + 1}回 ${entry.title}`;
  return <>
    <title>{`${entry.title} | ${course.name} | ${PROGRAMMING_NAME} | PAIBOT.app`}</title>
    <ToolLayout title={title} about={false} aboveTitle={<ProgrammingBreadcrumb crumbs={[{ label: course.name, href: coursePath(course.id) }, { label: `第${at + 1}回` }]} />}>
      <CodeSession key={base} course={course.id} setup={lesson.setup}>
        <div className={lessonStyles.lesson} lang="ja">
          <p className={workshop.meta}>{course.name}・全{lessons.length}回の{at + 1}回目・{count}/{exercises.length}問 正解<span className={workshop.trial}>試作中</span></p>
          {locale !== 'ja' && <p className={workshop.meta}>This lesson is in Japanese only for now.</p>}
          {lesson.lead.map((text, i) => <p key={i}><Inline text={text} /></p>)}
          <p className={styles.make}><span>今日作るもの</span><Inline text={lesson.make} /></p>
          {course.id === 'sql' && <ShopTables />}
          {HEAVY[course.id] && <p className={styles.tip}>{HEAVY[course.id]}</p>}
          <ol className={lessonStyles.steps}>
            {lesson.steps.map((step, index) => <li key={index} id={`step-${index + 1}`} className={lessonStyles.step}>
              <h2 className={lessonStyles.stepHeading}><span className={lessonStyles.stepNumber}>{index + 1}</span><span><Inline text={step.heading} /></span></h2>
              {step.blocks.map((block, i) => <LessonBlock key={i} block={block} id={`${base}/s${index + 1}-${i + 1}`} />)}
              <ExerciseCard exercise={step.exercise} id={`${base}/${step.exercise.id}`} label="書いてみる" done={isDone(step.exercise.id)} onSolved={() => solved(step.exercise.id)} />
            </li>)}
          </ol>
          <section className={styles.practice} id="practice">
            <h2>練習問題</h2>
            {lesson.practice.map((exercise, index) => <ExerciseCard key={exercise.id} exercise={exercise} id={`${base}/${exercise.id}`} label={`問${index + 1}`}
              level={LEVELS[(exercise as PracticeExercise).level]} done={isDone(exercise.id)} onSolved={() => solved(exercise.id)} />)}
          </section>
          <section className={lessonStyles.summary}>
            <h2>今回のまとめ</h2>
            <ul>{lesson.summary.map((line, i) => <li key={i}><Inline text={line} /></li>)}</ul>
          </section>
          {lesson.links && <aside className={workshop.textbook} aria-labelledby="related-heading">
            <h2 id="related-heading">つながるページ</h2>
            <ul>{lesson.links.map(link => <li key={link.href}><Link href={link.href}>{link.label}</Link><small>{link.why}</small></li>)}</ul>
          </aside>}
          <p><Inline text={lesson.next} /></p>
          <nav className={workshop.nav} aria-label="前後の回">
            {previous ? <Link href={coursePath(course.id, previous.id)} rel="prev"><small>← 前の回</small>{previous.title}</Link> : <span />}
            {next ? <Link href={coursePath(course.id, next.id)} rel="next"><small>次の回 →</small>{next.title}</Link>
              : <Link href={coursePath(course.id)} rel="up"><small>一覧へ</small>{course.name}</Link>}
          </nav>
        </div>
      </CodeSession>
    </ToolLayout>
  </>;
}

function LessonBlock({ block, id }: { block: Block; id: string }) {
  if (typeof block === 'string') return <p><Inline text={block} /></p>;
  if ('guess' in block) return <Guess block={block} />;
  if ('code' in block) return <><CodeCell id={id} start={block.code} page={block.page} />{block.note && <p className={styles.small}><Inline text={block.note} /></p>}</>;
  if ('tip' in block) return <p className={styles.tip}><Inline text={block.tip} /></p>;
  if ('trap' in block) return <p className={styles.trap}><span className={styles.tipLabel}>まちがえやすいところ</span><Inline text={block.trap} /></p>;
  if ('steps' in block) return <ol className={styles.list}>{block.steps.map((step, i) => <li key={i}><Inline text={step} /></li>)}</ol>;
  return <div className={styles.scroll}><table className={styles.table}>
    <thead><tr>{block.table.head.map((cell, i) => <th key={i} scope="col"><Inline text={cell} /></th>)}</tr></thead>
    <tbody>{block.table.rows.map((row, r) => <tr key={r}>{row.map((cell, i) => <td key={i}><Inline text={cell} /></td>)}</tr>)}</tbody>
  </table></div>;
}

// A guess to make before running anything: tap a choice, then see the answer and why.
function Guess({ block }: { block: Extract<Block, { guess: string }> }) {
  const [picked, setPicked] = useState<number | null>(null);
  return <div className={styles.guess} role="group">
    <p><span className={styles.guessLabel}>予想してみる</span><Inline text={block.guess} /></p>
    {block.page && <><p className={styles.small}>ページのHTML</p><pre>{block.page}</pre></>}
    {block.code && <pre>{block.code}</pre>}
    <div className={lessonStyles.choices}>
      {block.choices.map((choice, index) => <button key={index} type="button" className={lessonStyles.choice} aria-pressed={picked === index}
        data-state={picked === null ? undefined : choice === block.answer ? 'right' : picked === index ? 'wrong' : undefined}
        onClick={() => setPicked(index)}><Inline text={choice} /></button>)}
    </div>
    <div aria-live="polite">{picked !== null && <p>{block.choices[picked] === block.answer ? '正解です。' : ''}<Inline text={block.why} /></p>}</div>
  </div>;
}

function ExerciseCard({ exercise, id, label, level, done, onSolved }: { exercise: Exercise; id: string; label: string; level?: string; done: boolean; onSolved: () => void }) {
  return <section className={styles.exercise} data-done={done || undefined} data-exercise={exercise.id}>
    <div className={styles.exerciseHead}>
      <span className={styles.exerciseLabel}>{label}</span>
      <h3>{exercise.title}</h3>
      {level && <span className={styles.level}>{level}</span>}
      {done && <span className={styles.done}>✓ 正解</span>}
    </div>
    {exercise.task.map((text, i) => <p key={i}><Inline text={text} /></p>)}
    <CodeCell id={id} start={exercise.start} exercise={exercise} page={exercise.page} onSolved={onSolved} />
  </section>;
}
