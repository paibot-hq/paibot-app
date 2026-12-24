import { data } from 'react-router';
import { useLocale, useTranslations } from 'use-intl';
import { canDraw, examData, examSize } from '../../exam/exams';
import ExamPage from '../../exam/page';
import { getContainersTestPool } from '../problems';
import { CONTAINERS_EXAM_BOOK } from './exams';
import type { Route } from './+types/exam';

// /infra/containers/exam/kcna: a full-length test (../../exam/page.tsx), with what is said of the real one. While the book has too few
// published problems for it, the page only says that it is being prepared.
const noStore = { 'Cache-Control': 'private, no-store' };
export function headers() { return noStore; }
export const handle = { noindex: true };
export const loader = ({ params, request }: Route.LoaderArgs) => {
  const pool = getContainersTestPool(), found = examData(CONTAINERS_EXAM_BOOK, params.exam, request, pool);
  return data({ ...found, open: canDraw(found.exam, CONTAINERS_EXAM_BOOK.book.catalog, pool) }, { headers: noStore });
};

export default function ContainersExamPage({ loaderData: { open, ...test } }: Route.ComponentProps) {
  const t = useTranslations('App.infraContainers.exam');
  const locale = useLocale();
  const { exam } = test, count = examSize(exam);
  return <ExamPage key={exam.id} of={CONTAINERS_EXAM_BOOK} {...test} bookTitle="コンテナ問題集"
    closed={open ? undefined : <p lang={locale} data-exam-preparing>{t('preparing')}</p>}
    intro={<>
      <p><span lang="en">{exam.certification}</span>（{exam.code}）の公開されている出題範囲から、{count}問を、同じ分野の割合で出します。問題は自作で、受けるたびに選び直します。</p>
      <p lang={locale}>{t('count', { count })}</p>
    </>}
    differences={<>
      <li>本番の合格は{exam.passPercent}%以上です。ここでの点は目安で、合否の見込みにはなりません。</li>
      <li>このテストは非公式です。The Linux Foundation や CNCF とは関係がなく、実際の試験問題は使っていません。</li>
    </>}
    passing={`合格の目安は${exam.passPercent}%（${count}問中${Math.ceil(count * exam.passPercent / 100)}問）です。`} />;
}
