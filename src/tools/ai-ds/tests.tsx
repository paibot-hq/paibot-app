import PracticeTests from '../../components/practice/tests';
import { Link } from '../../i18n/navigation';
import { AI_DS_BOOK } from './catalog';
import { MOCKS_NAME, MOCK_SIZE } from './mock/catalog';
import MockList from './mock/list';
import type { Route } from './+types/tests';
import styles from '../../routes/math-tests.module.css';

// /ai-ds/test: the tests, one for the whole book and one per exam (components/practice/tests.tsx), then the mocks of calculation and code.
export const handle = { noindex: true };

export default function AiDsTests(_: Route.ComponentProps) {
  return <PracticeTests book={AI_DS_BOOK}>
    <section className={styles.group} aria-labelledby="mocks" lang="ja">
      <h2 id="mocks" className={styles.groupName}>{MOCKS_NAME}（E資格の範囲）</h2>
      <MockList />
      <p className={styles.note}>1回{MOCK_SIZE}問の自作の模試です。計算とコードの穴埋めだけを、解説つきで練習します。<Link href={`${AI_DS_BOOK.base}/mock`}>この模試について</Link></p>
    </section>
  </PracticeTests>;
}
