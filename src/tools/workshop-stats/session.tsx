import { useState } from 'react';
import { useLoaderData, type LoaderFunctionArgs } from 'react-router';
import { useLocale } from 'use-intl';
import ToolLayout from '../../components/tool-layout';
import MathText from '../../components/math-text';
import { QuickCheck } from '../../components/practice/lesson';
import lessonStyles from '../../components/practice/lesson.module.css';
import { Link } from '../../i18n/navigation';
import { WORKSHOPS_STATS_NAME } from '../workshop/catalog';
import { findStatsWorkshop, nextStatsWorkshop, statsPath } from './catalog';
import { loadStatsSession } from './content.server';
import StatsBreadcrumb from './breadcrumb';
import { markStatsDone, useStatsDone } from './progress';
import { StatsDemo } from './labs';
import styles from '../workshop/workshop.module.css';

// /workshop/stats/<id>/<n>: one session, laid out as the AI workshops' (../workshop/session.tsx), with the sources of any
// real data it shows under the textbook links.
export async function loader({ params }: LoaderFunctionArgs) {
  const workshop = findStatsWorkshop(params.workshop);
  const session = workshop && /^\d+$/.test(params.session ?? '') ? await loadStatsSession(workshop.id, Number(params.session)) : null;
  if (!workshop || !session) throw new Response('Not Found', { status: 404 });
  return { id: workshop.id, session };
}

export default function StatsSessionPage() {
  const { id, session } = useLoaderData<typeof loader>();
  const { n } = session;
  const workshop = findStatsWorkshop(id)!;
  const locale = useLocale();
  const done = useStatsDone();
  const [justFinished, setJustFinished] = useState<string | null>(null);
  const key = `${id}/${n}`;
  const finished = justFinished === key || done.includes(key);
  const previous = workshop.sessions.find(s => s.n === n - 1);
  const next = workshop.sessions.find(s => s.n === n + 1);
  const workshopTitle = `課題${workshop.number} ${workshop.title}`;
  const title = `第${n}回 ${session.title}`;
  const following = nextStatsWorkshop(workshop.number);
  return <>
    <title>{`${title} | ${workshopTitle} | ${WORKSHOPS_STATS_NAME} | PAIBOT.app`}</title>
    <ToolLayout title={title} about={false} aboveTitle={<StatsBreadcrumb crumbs={[{ label: workshopTitle, href: statsPath(id) }, { label: `第${n}回` }]} />}>
      <div className={lessonStyles.lesson} lang="ja">
        <p className={styles.meta}>{workshopTitle}・全{workshop.sessions.length}回の{n}回目・約{session.minutes}分<span className={styles.trial}>試作中</span></p>
        {locale !== 'ja' && <p className={styles.meta}>This workshop is in Japanese only for now.</p>}
        <section id="question" className={lessonStyles.hook}>
          <p className={lessonStyles.layer}>今回の問い</p>
          <h2 className={lessonStyles.hookTitle}><MathText text={session.question.title} /></h2>
          {session.question.lead.map((p, at) => <p key={at}><MathText text={p} /></p>)}
        </section>
        <ol className={lessonStyles.steps} key={key}>
          {session.steps.map((step, index) => <li key={index} id={`step-${index + 1}`} className={lessonStyles.step}>
            <h3 className={lessonStyles.stepHeading}>
              <span className={lessonStyles.stepNumber}>{index + 1}</span>
              <span><MathText text={step.heading} /></span>
            </h3>
            {step.paragraphs.map((p, at) => <div key={at} className={lessonStyles.paragraph}>
              <p><MathText text={p} /></p>
              {at === 0 && step.predict && <p className={styles.predict}><span className={styles.predictLabel}>予想してから動かす</span><MathText text={step.predict} /></p>}
              {at === 0 && step.demo && <div className={lessonStyles.demo}><StatsDemo workshop={id} demo={step.demo} /></div>}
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
        {session.sources && <aside className={styles.textbook} aria-labelledby="sources-heading">
          <h2 id="sources-heading">データの出典</h2>
          <ul>{session.sources.map(source => <li key={source.href}>
            <a href={source.href} target="_blank" rel="noopener noreferrer">{source.label}</a>
          </li>)}</ul>
        </aside>}
        <section className={lessonStyles.summary}>
          <h2>今回のまとめ</h2>
          <ul>{session.summary.map((line, at) => <li key={at}><MathText text={line} /></li>)}</ul>
        </section>
        <div className={styles.finish}>
          {finished
            ? <p className={styles.finished} aria-live="polite">{next ? `第${n}回は終わりです。` : `${workshopTitle}、完成です。おつかれさまでした。`}</p>
            : <button type="button" className={styles.finishButton} onClick={() => { markStatsDone(id, n); setJustFinished(key); }}>
              第{n}回を終える
            </button>}
          <p><MathText text={session.next} /></p>
        </div>
        <nav className={styles.nav} aria-label="前後の回">
          {previous ? <Link href={statsPath(id, previous.n)} rel="prev"><small>← 前の回</small>第{previous.n}回 {previous.title}</Link> : <span />}
          {next ? <Link href={statsPath(id, next.n)} rel="next"><small>次の回 →</small>第{next.n}回 {next.title}</Link>
            : following ? <Link href={statsPath(following.id)} rel="next"><small>次の課題 →</small>課題{following.number} {following.title}</Link>
              : <Link href={statsPath(id)} rel="up"><small>課題の一覧へ</small>{workshopTitle}</Link>}
        </nav>
      </div>
    </ToolLayout>
  </>;
}
