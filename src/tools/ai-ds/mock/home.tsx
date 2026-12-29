import { useEffect, useState } from 'react';
import { useLocale } from 'use-intl';
import ToolLayout from '../../../components/tool-layout';
import PracticeBreadcrumb from '../../../components/practice/breadcrumb';
import { AI_DS_BOOK } from '../catalog';
import { MOCKS_NAME, MOCK_MINUTES, MOCK_SIZE } from './catalog';
import MockList from './list';
import { readAllStates, type MockState } from './progress';
import styles from './mock.module.css';

// /ai-ds/mock: the rounds, with where this browser left each. Reached from the book's tests (../tests.tsx); a trial, not indexed.
export const handle = { noindex: true };

export default function MockHome() {
  const locale = useLocale();
  const [states, setStates] = useState<Record<string, MockState>>({});
  useEffect(() => setStates(readAllStates()), []);
  return <>
    <title>{`${MOCKS_NAME} | PAIBOT.app`}</title>
    <ToolLayout title={MOCKS_NAME} about={false} aboveTitle={<PracticeBreadcrumb book={AI_DS_BOOK} crumbs={[{ label: 'テスト', href: `${AI_DS_BOOK.base}/test` }, { label: MOCKS_NAME }]} />}>
      <div lang="ja" className={styles.page}>
        <p>E資格の出題範囲を参考にして作った、手を動かす問題だけの模試です。1回{MOCK_SIZE}問で、計算とコードの穴埋めが半分ずつ、目安は{MOCK_MINUTES}分です。どの問題にも、途中を省かない解説と、4つの選択肢それぞれの理由がついています。</p>
        {locale !== 'ja' && <p>These mock exams are in Japanese only.</p>}
        <MockList states={states} />
        <h2 className={styles.heading}>本番との違い</h2>
        <ul className={styles.facts}>
          <li>本番は120分で約100問です。用語や考え方を問う問題もあります。この模試には、それは入っていません。</li>
          <li>コードはNumPyとPyTorchです。本番で選べるもう1つの枠組みのTensorFlowは、入っていません。</li>
          <li>問題はすべてPAIBOT.appが作ったものです。過去の試験や、市販の問題集の問題ではありません。日本ディープラーニング協会とは関係ありません。</li>
        </ul>
      </div>
    </ToolLayout>
  </>;
}
