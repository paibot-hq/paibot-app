import { useLoaderData, type LoaderFunctionArgs } from 'react-router';
import ToolLayout from '../../components/tool-layout';
import { Link } from '../../i18n/navigation';
import { usePracticeDone } from '../../lib/practice-progress';
import { ENGLISH_NAME, ENGLISH_PROGRESS, KIND_LABELS, englishPath, findStep, type EnglishItemKind } from './catalog';
import { readyItems } from './content.server';
import { EnglishBreadcrumb } from './parts';
import own from './english.module.css';

// /english/<step>: its lessons in order, by kind, the ones finished in this browser in green; the next one on a button; and
// まぜこぜ, cards or questions from the whole step.
export function loader({ params }: LoaderFunctionArgs) {
  const step = findStep(params.step);
  if (!step) throw new Response('Not Found', { status: 404 });
  return { id: step.id, ready: readyItems(step.id) };
}

const KINDS: EnglishItemKind[] = ['grammar', 'words', 'talk', 'read', 'write'];

export default function EnglishStepPage() {
  const { id, ready } = useLoaderData<typeof loader>();
  const step = findStep(id)!;
  const done = usePracticeDone(ENGLISH_PROGRESS);
  const isDone = (item: string) => done.includes(`${id}/${item}/quiz`);
  const open = step.items.filter(item => ready.some(entry => entry.id === item.id));
  const next = open.find(item => !isDone(item.id));
  const started = open.some(item => isDone(item.id));
  const title = `ステップ${step.n} ${step.title}`;
  return <>
    <title>{`${title} | ${ENGLISH_NAME} | PAIBOT.app`}</title>
    <ToolLayout title={title} about={false} aboveTitle={<EnglishBreadcrumb crumbs={[{ label: `ステップ${step.n}` }]} />}>
      <div className={own.page} lang="ja">
        <p className={own.lead}>{step.description}</p>
        {next && <Link href={englishPath(id, next.id)} className={own.primary}>{started ? 'つづき' : 'はじめる'}：{next.title}</Link>}
        {open.length > 3 && <div className={own.mix}>
          <p><b>まぜこぜ</b>　このステップ全体から10問。毎回ちがいます。</p>
          <div className={own.row}>
            <Link href={englishPath(id, 'mix', 'drill')} className={own.secondary}>すぐ英語で言う</Link>
            <Link href={englishPath(id, 'mix', 'quiz')} className={own.secondary}>クイズ</Link>
          </div>
        </div>}
        {KINDS.map(kind => {
          const items = step.items.filter(item => item.kind === kind);
          return items.length > 0 && <section key={kind}>
            <h2 className={own.kindHeading}>{KIND_LABELS[kind]}</h2>
            <ul className={own.items}>
              {items.map(item => {
                const at = ready.find(entry => entry.id === item.id);
                const body = <><span className={own.itemMark} aria-hidden="true">{isDone(item.id) ? '✓' : ''}</span>
                  <span className={own.itemText}><b>{item.title}</b><small>{item.tag}</small></span>
                  <small>{at ? `約${at.minutes}分` : '準備中'}</small></>;
                return <li key={item.id}>{at
                  ? <Link href={englishPath(id, item.id)} className={own.item} data-done={isDone(item.id) || undefined}>{body}</Link>
                  : <span className={own.item} data-planned="">{body}</span>}</li>;
              })}
            </ul>
          </section>;
        })}
      </div>
    </ToolLayout>
  </>;
}
