import { useLocale, useTranslations } from 'use-intl';
import ToolLayout from '../../components/tool-layout';
import type { DynamicT } from '../../lib/apps';
import { allKakomon, KAKOMON_GROUPS, KAKOMON_NAME } from './problems';
import KakomonQuestion from './question';
import type { Route } from './+types/home';
import styles from './kakomon.module.css';

// /kakomon: every past question of the trial, by theme, each with its lesson. Not in the app catalog, noindex (./paths.ts).
export const loader = () => ({ views: allKakomon() });

export default function KakomonHome({ loaderData: { views } }: Route.ComponentProps) {
  const locale = useLocale();
  const t = useTranslations('App') as unknown as DynamicT;
  const titleOf = (lesson: string) => {
    const [, book, unit, item] = lesson.split('/');
    return t(`${book === 'math' ? 'math' : 'aiDs'}.units.${unit}.items.${item}.title`);
  };
  return <>
    <title>{`${KAKOMON_NAME} | PAIBOT.app`}</title>
    <ToolLayout title={KAKOMON_NAME} about={false}>
      <div lang="ja">
        <p className={styles.lead}>授業で学んだことが、実際の試験の問題で使えるかを確かめます。AI・データ・数学の授業に合う{views.length}問を選びました。<span className={styles.trial}>試作中</span></p>
        {locale !== 'ja' && <p className={styles.lead}>These questions are in Japanese only.</p>}
        <nav className={styles.groups} aria-label="分野">
          {KAKOMON_GROUPS.map(group => <a key={group.id} href={`#${group.id}`}>{group.title}</a>)}
        </nav>
        {KAKOMON_GROUPS.map(group => <section key={group.id} id={group.id} className={styles.group}>
          <h2>{group.title}</h2>
          {views.map((view, at) => view.problem.group === group.id && <div key={view.problem.id} className={styles.entry}>
            <h3><span className={styles.number}>{at + 1}</span>{titleOf(view.problem.lesson)}</h3>
            <KakomonQuestion view={view} lessonTitle={titleOf(view.problem.lesson)} />
          </div>)}
        </section>)}
        <p className={styles.credit}>問題は、独立行政法人情報処理推進機構（IPA）が公表している基本情報技術者試験の過去問題です。著作権はIPAにあります。解説は PAIBOT.app が書いたもので、IPAの公式の解説ではありません。</p>
      </div>
    </ToolLayout>
  </>;
}
