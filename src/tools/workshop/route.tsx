import { useLoaderData, type LoaderFunctionArgs } from 'react-router';
import { useLocale } from 'use-intl';
import ToolLayout from '../../components/tool-layout';
import MathText from '../../components/math-text';
import { Link } from '../../i18n/navigation';
import { WORKSHOPS_NAME, findWorkshop, workshopPath } from './catalog';
import WorkshopBreadcrumb from './breadcrumb';
import { useWorkshopDone } from './progress';
import { WorkshopPreview } from './labs';
import styles from './workshop.module.css';

// /workshop/<id>: a workshop's page. What it builds (its finished form, still), the math it uses and the AI it reaches,
// then its sessions with the ones finished in this browser in green, and a button to the first one not finished.
export function loader({ params }: LoaderFunctionArgs) {
  const workshop = findWorkshop(params.workshop);
  if (!workshop) throw new Response('Not Found', { status: 404 });
  return { id: workshop.id };
}

export default function WorkshopPage() {
  const { id } = useLoaderData<typeof loader>();
  const workshop = findWorkshop(id)!;
  const locale = useLocale();
  const done = useWorkshopDone();
  const isDone = (n: number) => done.includes(`${workshop.id}/${n}`);
  const next = workshop.sessions.find(s => !isDone(s.n)) ?? workshop.sessions[0];
  const finished = workshop.sessions.filter(s => isDone(s.n)).length;
  const title = `課題${workshop.number} ${workshop.title}`;
  return <>
    <title>{`${title} | ${WORKSHOPS_NAME} | PAIBOT.app`}</title>
    <ToolLayout title={title} about={false} aboveTitle={<WorkshopBreadcrumb crumbs={[{ label: title }]} />}>
      <div lang="ja">
        <p className={styles.lead}>{workshop.tagline}{workshop.goal}<span className={styles.trial}>試作中</span></p>
        {locale !== 'ja' && <p className={styles.note}>This workshop is in Japanese only for now.</p>}
        <div className={styles.preview}><WorkshopPreview workshop={workshop.id} /></div>
        <dl className={styles.facts}>
          <dt>回数</dt><dd>全{workshop.sessions.length}回・1回10分ほど{finished > 0 ? `（${finished}回終了）` : ''}</dd>
          <dt>使う数学</dt><dd>{workshop.math.join('、')}</dd>
          <dt>たどり着くAI</dt><dd>{workshop.ai}</dd>
        </dl>
        <Link href={workshopPath(workshop.id, next.n)} className={styles.start}>
          {finished === 0 ? '第1回からはじめる' : finished === workshop.sessions.length ? 'もう一度第1回から' : `第${next.n}回のつづきから`}
        </Link>
        <ol className={styles.sessions}>
          {workshop.sessions.map(session => <li key={session.n}>
            <Link href={workshopPath(workshop.id, session.n)} className={styles.session} data-done={isDone(session.n) || undefined}>
              <span className={styles.sessionNumber}>{isDone(session.n) ? '✓' : session.n}</span>
              <span className={styles.sessionTitle}><MathText text={session.title} /></span>
              <span className={styles.sessionMeta}>約{session.minutes}分</span>
            </Link>
          </li>)}
        </ol>
        <p className={styles.note}>式や定義をきっちり確かめたいときは、各回の「くわしくは教科書へ」から教科書のページに進めます。</p>
      </div>
    </ToolLayout>
  </>;
}
