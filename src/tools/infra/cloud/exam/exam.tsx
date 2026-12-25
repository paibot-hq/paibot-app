import { data } from 'react-router';
import { examData, examSize } from '../../exam/exams';
import ExamPage from '../../exam/page';
import { getCloudTestPool } from '../problems';
import { CLOUD_EXAM_BOOK } from './exams';
import type { Route } from './+types/exam';

// /infra/cloud/exam/<clf|saa>: a full-length test (../../exam/page.tsx), with what is said of the real one.
const noStore = { 'Cache-Control': 'private, no-store' };
export function headers() { return noStore; }
export const handle = { noindex: true };
export const loader = ({ params, request }: Route.LoaderArgs) => data(examData(CLOUD_EXAM_BOOK, params.exam, request, getCloudTestPool()), { headers: noStore });

export default function CloudExamPage({ loaderData }: Route.ComponentProps) {
  const { exam } = loaderData;
  return <ExamPage key={exam.id} of={CLOUD_EXAM_BOOK} {...loaderData} bookTitle="クラウド問題集"
    intro={<p><span lang="en">{exam.certification}</span>（{exam.code}）の試験ガイドの範囲から、本番と同じ{examSize(exam)}問を、同じ分野の割合で出します。問題は自作で、受けるたびに選び直します。</p>}
    differences={<>
      <li>本番には、正しい答えを2つ以上選ぶ問題も出ます。ここでは、1つを選ぶ4択だけです。</li>
      <li>本番は1,000点満点に換算した点で決まり、{exam.pass}点で合格です。ここで分かるのは正解の数だけで、合否の見込みにはなりません。</li>
      <li>このテストは非公式で、Amazon とは関係がありません。</li>
    </>}
    passing={`本番の合格点（${exam.pass}点）は換算した点なので、正解の割合とそのままは比べられません。`} />;
}
