import { useLoaderData } from 'react-router';
import { useLocale } from 'use-intl';
import ToolLayout from '../../components/tool-layout';
import { Link } from '../../i18n/navigation';
import { usePracticeDone } from '../../lib/practice-progress';
import { ENGLISH_NAME, ENGLISH_PLANNED, ENGLISH_PROGRESS, ENGLISH_STEPS, englishPath } from './catalog';
import { readyItems } from './content.server';
import { EnglishBreadcrumb } from './parts';
import own from './english.module.css';

// /english: the steps, each with what it brings, how far this browser has got and its first few lessons; then those to come.
export const loader = () => ({ ready: Object.fromEntries(ENGLISH_STEPS.map(step => [step.id, readyItems(step.id).length])) });

export default function EnglishHome() {
  const { ready } = useLoaderData<typeof loader>();
  const locale = useLocale();
  const done = usePracticeDone(ENGLISH_PROGRESS);
  return <>
    <title>{`${ENGLISH_NAME} | PAIBOT.app`}</title>
    <ToolLayout title={ENGLISH_NAME} about={false} aboveTitle={<EnglishBreadcrumb crumbs={[]} />}>
      <div className={own.page} lang="ja">
        <p className={own.lead}>「こう言うと、こう伝わる」を比べながら、英語をはじめから。短い授業のあとは、日本語を見てすぐ英語で言う練習です。<span className={own.trial}>試作中</span></p>
        {locale !== 'ja' && <p className={own.small}>These lessons are for speakers of Japanese and are written in Japanese.</p>}
        <ol className={own.steps}>
          {ENGLISH_STEPS.map(step => {
            const finished = step.items.filter(item => done.includes(`${step.id}/${item.id}/quiz`)).length;
            const count = ready[step.id];
            return <li key={step.id}>
              <Link href={englishPath(step.id)} className={own.stepCard} data-done={(count > 0 && finished === count) || undefined}>
                <span className={own.stepNumber} aria-hidden="true">{step.n}</span>
                <span className={own.stepBody}>
                  <b>ステップ{step.n} {step.title}</b>
                  <span>{step.description}</span>
                  <small>{count > 0 ? `授業${count}つ` : '準備中'}{finished > 0 && ` ・ ${finished}つ終了`}</small>
                </span>
              </Link>
            </li>;
          })}
          {ENGLISH_PLANNED.map(step => <li key={step.n} className={own.stepCard} data-planned="">
            <span className={own.stepNumber} aria-hidden="true">{step.n}</span>
            <span className={own.stepBody}><b>ステップ{step.n} {step.title}</b><span>{step.description}</span><small>準備中</small></span>
          </li>)}
        </ol>
        <p className={own.small}>どこから始めても大丈夫です。迷ったら、ステップ1の最初の授業をのぞいてみてください。1つ10分ほどです。英文の読み上げは、お使いの端末に入っている声を使います。</p>
      </div>
    </ToolLayout>
  </>;
}
