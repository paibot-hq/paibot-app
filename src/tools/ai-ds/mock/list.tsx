import { Link } from '../../../i18n/navigation';
import { MOCK_IDS, MOCK_MINUTES, MOCK_SIZE, mockPath, mockTitle } from './catalog';
import type { MockState } from './progress';
import styles from '../../../routes/math-tests.module.css';

// The rounds as cards, in the tests page's style, each with what this browser remembers of it.
export default function MockList({ states = {} }: { states?: Record<string, MockState> }) {
  return <ul className={styles.cards}>{MOCK_IDS.map(id => {
    const state = states[id];
    const answered = state?.run?.answers.filter(answer => answer !== null).length ?? 0;
    return <li key={id}><Link href={mockPath(id)} className={styles.card} data-mock={id}>
      <span className={styles.cardName}>{mockTitle(id)}</span>
      <span className={styles.cardNote}>{state?.run ? `${answered}問まで解いた` : state?.result ? '終わった' : `${MOCK_SIZE}問・${MOCK_MINUTES}分`}</span>
    </Link></li>;
  })}</ul>;
}
