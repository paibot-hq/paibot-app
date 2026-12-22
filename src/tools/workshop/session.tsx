import { useState } from 'react';
import { useLoaderData, type LoaderFunctionArgs } from 'react-router';
import { useLocale } from 'use-intl';
import ToolLayout from '../../components/tool-layout';
import MathText from '../../components/math-text';
import { QuickCheck } from '../../components/practice/lesson';
import lessonStyles from '../../components/practice/lesson.module.css';
import { Link } from '../../i18n/navigation';
import { WORKSHOPS_NAME, WORKSHOPS_PLANNED, findWorkshop, nextWorkshop, workshopPath } from './catalog';
import { loadSession } from './content.server';
import WorkshopBreadcrumb from './breadcrumb';
import { markSessionDone, useWorkshopDone } from './progress';
import { WorkshopDemo } from './labs';
import styles from './workshop.module.css';

// /workshop/<id>/<n>: one session of about ten minutes. The question that starts it, then numbered steps (each: paragraphs,
// a guess to make before the demo, the demo, a quick check), the textbook pages to go further, a three-line summary, a button
// that marks the session finished in this browser, and the previous and next sessions.
export async function loader({ params }: LoaderFunctionArgs) {
  const workshop = findWorkshop(params.workshop);
  const session = workshop && /^\d+$/.test(params.session ?? '') ? await loadSession(workshop.id, Number(params.session)) : null;
  if (!workshop || !session) throw new Response('Not Found', { status: 404 });
  return { id: workshop.id, session };
}

export default function WorkshopSessionPage() {
  const { id, session } = useLoaderData<typeof loader>();
  const { n } = session;
  const workshop = findWorkshop(id)!;
  const locale = useLocale();
  const done = useWorkshopDone();
  const [justFinished, setJustFinished] = useState<number | null>(null);
  const finished = justFinished === n || done.includes(`${id}/${n}`);
  const previous = workshop.sessions.find(s => s.n === n - 1);
  const next = workshop.sessions.find(s => s.n === n + 1);
  const last = !next;
  const workshopTitle = `課題${workshop.number} ${workshop.title}`;
  const title = `第${n}回 ${session.title}`;
  const following = nextWorkshop(workshop.number);
  const planned = WORKSHOPS_PLANNED.find(p => p.number === workshop.number + 1);
  return <>
    <title>{`${title} | ${workshopTitle} | ${WORKSHOPS_NAME} | PAIBOT.app`}</title>
    <ToolLayout title={title} about={false} aboveTitle={<WorkshopBreadcrumb crumbs={[{ label: workshopTitle, href: workshopPath(id) }, { label: `第${n}回` }]} />}>
      <div className={lessonStyles.lesson} lang="ja">
        <p className={styles.meta}>{workshopTitle}・全{workshop.sessions.length}回の{n}回目・約{session.minutes}分<span className={styles.trial}>試作中</span></p>
        {locale !== 'ja' && <p className={styles.meta}>This workshop is in Japanese only for now.</p>}
        <section id="question" className={lessonStyles.hook}>
          <p className={lessonStyles.layer}>今回の問い</p>
          <h2 className={lessonStyles.hookTitle}><MathText text={session.question.title} /></h2>
          {session.question.lead.map((p, at) => <p key={at}><MathText text={p} /></p>)}
        </section>
        <ol className={lessonStyles.steps} key={n}>
          {session.steps.map((step, index) => <li key={index} id={`step-${index + 1}`} className={lessonStyles.step}>
            <h3 className={lessonStyles.stepHeading}>
              <span className={lessonStyles.stepNumber}>{index + 1}</span>
              <span><MathText text={step.heading} /></span>
            </h3>
            {step.paragraphs.map((p, at) => <div key={at} className={lessonStyles.paragraph}>
              <p><MathText text={p} /></p>
              {at === 0 && step.predict && <p className={styles.predict}><span className={styles.predictLabel}>予想してから動かす</span><MathText text={step.predict} /></p>}
              {at === 0 && step.demo && <div className={lessonStyles.demo}><WorkshopDemo workshop={id} demo={step.demo} /></div>}
            </div>)}
            <QuickCheck quick={step.quick} />
          </li>)}
        </ol>
        <aside className={styles.textbook} aria-labelledby="textbook-heading">
          <h2 id="textbook-heading">くわしくは教科書へ</h2>
          <ul>{session.textbook.map(link => <li key={link.href}>
            <Link href={link.href}>{link.label}</Link><small>{link.why}</small>
          </li>)}</ul>
        </aside>
        <section className={lessonStyles.summary}>
          <h2>今回のまとめ</h2>
          <ul>{session.summary.map((line, at) => <li key={at}><MathText text={line} /></li>)}</ul>
        </section>
        <div className={styles.finish}>
          {finished
            ? <p className={styles.finished} aria-live="polite">{last ? `${workshopTitle}、完成です。おつかれさまでした。` : `第${n}回は終わりです。`}</p>
            : <button type="button" className={styles.finishButton} onClick={() => { markSessionDone(id, n); setJustFinished(n); }}>
              第{n}回を終える
            </button>}
          <p><MathText text={session.next} /></p>
          {last && planned && <p className={styles.meta}>課題{planned.number}「{planned.title}」は準備中です。</p>}
        </div>
        <nav className={styles.nav} aria-label="前後の回">
          {previous ? <Link href={workshopPath(id, previous.n)} rel="prev"><small>← 前の回</small>第{previous.n}回 {previous.title}</Link> : <span />}
          {next ? <Link href={workshopPath(id, next.n)} rel="next"><small>次の回 →</small>第{next.n}回 {next.title}</Link>
            : following ? <Link href={workshopPath(following.id)} rel="next"><small>次の課題 →</small>課題{following.number} {following.title}</Link>
              : <Link href={workshopPath(id)} rel="up"><small>課題の一覧へ</small>{workshopTitle}</Link>}
        </nav>
      </div>
    </ToolLayout>
  </>;
}
